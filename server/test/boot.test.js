import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDb, grantApp, appBackend, MIGRATIONS_DIR, migrate, closeAll } from './helpers/pglite.js';

afterEach(closeAll);

process.env.NODE_ENV = 'test';
const { default: db } = await import('../src/db.js');
const { ensureSchema, seedCatalog, slug } = await import('../src/boot.js');
const { FURNITURE_SEED, CHALLENGE_SEED } = await import('../src/seeds.js');

const count = async (pg, sql) => (await pg.query(sql)).rows[0].n;

test('fresh install creates the end-state schema, records versions and seeds idempotently', async () => {
  const pg = await createDb();
  db.setBackend(appBackend(pg, { bypassRls: true }));
  assert.equal(await ensureSchema(), 'ready');
  assert.deepEqual((await pg.query('SELECT version FROM odh_schema_migrations ORDER BY 1')).rows.map((r) => r.version), ['0001', '0002', '0003']);
  assert.equal(await ensureSchema(), 'ready', 'second boot is a no-op');

  await seedCatalog(1);
  assert.equal(await count(pg, 'SELECT count(*)::int n FROM odh_challenges'), CHALLENGE_SEED.length);
  assert.equal(await count(pg, 'SELECT count(*)::int n FROM odh_furniture'), FURNITURE_SEED.length);
  const cloud = (await pg.query(`SELECT price_usd_cents::text p FROM odh_furniture WHERE seed_key = 'furniture:cloud-sofa'`)).rows[0];
  assert.equal(cloud.p, '549500');
  assert.equal(slug('Dream Kitchen Makeover'), 'dream-kitchen-makeover');
});

test('re-seeding never deletes or overwrites rows, and never cascades to user designs or votes', async () => {
  const pg = await createDb();
  await migrate(pg, 'up');
  await grantApp(pg);
  db.setBackend(appBackend(pg, { bypassRls: true }));
  await seedCatalog(1);

  const challenge = (await pg.query(`SELECT id FROM odh_challenges ORDER BY id LIMIT 1`)).rows[0].id;
  await pg.exec(`
    INSERT INTO odh_users (id, org_id, username, "passwordHash") VALUES (5, 1, 'u5', 'x'), (6, 1, 'u6', 'x');
    INSERT INTO odh_designs (id, org_id, user_id, challenge_id) VALUES (1, 1, 5, ${challenge});
    INSERT INTO odh_votes (org_id, voter_id, design_id, stars) VALUES (1, 6, 1, 5);
    UPDATE odh_furniture SET name = 'Edited name', is_active = false WHERE seed_key = 'furniture:cloud-sofa';
    DELETE FROM odh_challenges WHERE seed_key = 'challenge:cozy-bedroom-retreat';
    UPDATE odh_challenges SET title = 'Renamed' WHERE seed_key = 'challenge:spa-bathroom-oasis';
  `);
  const before = await count(pg, 'SELECT count(*)::int n FROM odh_furniture');

  await seedCatalog(1);
  await seedCatalog(1);

  assert.equal(await count(pg, 'SELECT count(*)::int n FROM odh_designs'), 1, 'user design kept');
  assert.equal(await count(pg, 'SELECT count(*)::int n FROM odh_votes'), 1, 'vote kept');
  assert.equal(await count(pg, 'SELECT count(*)::int n FROM odh_furniture'), before, 'no duplicates');
  assert.equal((await pg.query(`SELECT name, is_active FROM odh_furniture WHERE seed_key = 'furniture:cloud-sofa'`)).rows[0].name, 'Edited name', 'existing rows are not overwritten');
  assert.equal((await pg.query(`SELECT title FROM odh_challenges WHERE seed_key = 'challenge:spa-bathroom-oasis'`)).rows[0].title, 'Renamed');
  assert.equal(await count(pg, `SELECT count(*)::int n FROM odh_challenges WHERE seed_key = 'challenge:cozy-bedroom-retreat'`), 1, 'missing seed row is restored');
  assert.equal(await count(pg, 'SELECT count(*)::int n FROM odh_challenges'), CHALLENGE_SEED.length);
});

test('boot never alters an existing schema: unmigrated databases report migration-pending', async () => {
  const pg = await createDb();
  await pg.exec(fs.readFileSync(`${MIGRATIONS_DIR}/0001_baseline.up.sql`, 'utf8'));
  await pg.exec(`INSERT INTO odh_furniture (name, category, price_usd) VALUES ('Legacy', 'sofas', 10.50)`);
  db.setBackend(appBackend(pg, { bypassRls: true }));
  assert.equal(await ensureSchema(), 'migration-pending');
  const cols = (await pg.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'odh_furniture'`)).rows.map((r) => r.column_name);
  assert.ok(cols.includes('price_usd') && !cols.includes('org_id'), 'schema untouched');
  assert.equal((await pg.query(`SELECT to_regclass('public.odh_orgs') AS t`)).rows[0].t, null);
});

const tableNames = async (pg) =>
  (await pg.query(`SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY 1`)).rows.map((r) => r.relname);

// A backend that records every statement it is asked to run.
function recording(pg) {
  const inner = appBackend(pg, { bypassRls: true });
  const log = [];
  return {
    log,
    query: (sql, params) => { log.push(sql); return inner.query(sql, params); },
    connect: () => inner.connect(),
  };
}

test('any existing application table blocks bootstrap, even when odh_users is missing', async () => {
  for (const existing of ['oia_vendors', 'odh_furniture', 'odh_schema_migrations']) {
    const pg = await createDb();
    await pg.exec(`CREATE TABLE ${existing} (id int, version text)`);
    const backend = recording(pg);
    db.setBackend(backend);
    assert.equal(await ensureSchema(), 'migration-pending', existing);
    assert.deepEqual(await tableNames(pg), [existing], `${existing}: nothing was created`);
    assert.ok(backend.log.every((sql) => /^\s*SELECT/i.test(sql)), `${existing}: boot only reads`);
    assert.ok(!backend.log.some((sql) => /\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE)\b/i.test(sql)), `${existing}: no DDL or writes`);
    await pg.close();
  }
});

test('a pending-migration report points at the confirmed runner', async () => {
  const pg = await createDb();
  await pg.exec(fs.readFileSync(`${MIGRATIONS_DIR}/0001_baseline.up.sql`, 'utf8'));
  db.setBackend(appBackend(pg, { bypassRls: true }));
  const messages = [];
  const original = console.error;
  console.error = (...a) => messages.push(a.join(' '));
  try { assert.equal(await ensureSchema(), 'migration-pending'); } finally { console.error = original; }
  assert.match(messages.join('\n'), /npm run migrate -- up --yes-i-have-dales-approval/);
  await pg.close();
});

test('tables outside this app do not prevent a fresh install', async () => {
  const pg = await createDb();
  await pg.exec('CREATE TABLE unrelated_table (id int)');
  db.setBackend(appBackend(pg, { bypassRls: true }));
  assert.equal(await ensureSchema(), 'ready');
  assert.ok((await tableNames(pg)).includes('odh_users'));
  await pg.close();
});

test('two cold starts racing on an empty database bootstrap exactly once', async () => {
  const pg = await createDb();
  db.setBackend(appBackend(pg, { bypassRls: true }));
  const results = await Promise.allSettled([ensureSchema(), ensureSchema()]);
  assert.ok(results.some((r) => r.status === 'fulfilled' && r.value === 'ready'));
  for (const r of results.filter((x) => x.status === 'rejected')) assert.match(String(r.reason?.message), /no longer empty|already exists/);
  assert.deepEqual((await pg.query('SELECT version FROM odh_schema_migrations ORDER BY 1')).rows.map((r) => r.version), ['0001', '0002', '0003']);
  assert.equal(await ensureSchema(), 'ready');
  await pg.close();
});
