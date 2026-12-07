import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDb, migrate, adminConn, MIGRATIONS_DIR, closeAll } from './helpers/pglite.js';
import { appliedVersions, migrateUp } from '../src/migrator.js';

afterEach(closeAll);

// A database in the pre-migration state: baseline schema, seeded dollar data, version 0001 recorded.
async function preMigrationDb() {
  const pg = await createDb();
  await pg.exec(fs.readFileSync(`${MIGRATIONS_DIR}/0001_baseline.up.sql`, 'utf8'));
  await seedPreMigration(pg);
  await pg.exec(`CREATE TABLE odh_schema_migrations (version TEXT PRIMARY KEY, name TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now());
    INSERT INTO odh_schema_migrations (version, name) VALUES ('0001', 'baseline')`);
  return pg;
}

const SHAPE_SQL = `
  SELECT table_name, column_name, data_type, is_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public' AND (table_name LIKE 'odh\\_%' OR table_name LIKE 'oia\\_%')
    AND table_name <> 'odh_schema_migrations'
  ORDER BY table_name, column_name`;
const FK_SQL = `
  SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def
  FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace ORDER BY 1, 2`;

async function shape(pg) {
  return {
    cols: (await pg.query(SHAPE_SQL)).rows,
    fks: (await pg.query(FK_SQL)).rows,
  };
}

async function seedPreMigration(pg) {
  await pg.exec(`
    INSERT INTO odh_users (id, username, "passwordHash", name) VALUES (7, 'u7', 'x', 'U Seven'), (9, 'u9', 'x', 'U Nine');
    INSERT INTO odh_challenges (id, title, room_type, ends_at) VALUES
      (1, 'Modern Living Room Refresh', 'living_room', now() + interval '1 day'),
      (2, 'Modern Living Room Refresh', 'living_room', now() + interval '1 day');
    INSERT INTO odh_furniture (id, name, category, price_usd, retail_price) VALUES
      (1, 'Cloud Sofa', 'sofas', 5495.00, 5495.00),
      (2, 'Wishbone Chair', 'chairs', 795.10, 895.99),
      (3, 'No Price', 'chairs', NULL, NULL);
    INSERT INTO odh_designs (id, user_id, challenge_id, design_data) VALUES (1, 7, 1, '{}');
    INSERT INTO odh_votes (voter_id, design_id, stars) VALUES (9, 1, 4);
    INSERT INTO oia_vendors (id, name) VALUES (1, 'Vendor');
    INSERT INTO oia_products (id, "vendorId", name, price, "retailPrice") VALUES (1, 1, 'P', 1234.56, 2000.00);
    INSERT INTO oia_floor_plans (id, "projectId", name, "createdBy") VALUES (1, 5, 'plan A', 9), (2, NULL, 'plan B', NULL);
    INSERT INTO oia_tear_sheets (id, "productId", name) VALUES (1, 1, 'sheet');
    INSERT INTO oia_project_tear_sheets ("projectId", "tearSheetId") VALUES (5, 1), (6, 1);
    INSERT INTO oia_favorites ("userId", "productId") VALUES (7, 1);
  `);
}

test('migrations apply from empty and record versions', async () => {
  const pg = await createDb();
  const applied = await migrate(pg, 'up');
  assert.deepEqual(applied, ['0001', '0002', '0003']);
  assert.deepEqual(await appliedVersions(adminConn(pg)), ['0001', '0002', '0003']);
  assert.deepEqual(await migrate(pg, 'up'), [], 'second run is a no-op');
  const { rows } = await pg.query(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' AND c.relname NOT LIKE 'odh\\_%' AND c.relname NOT LIKE 'oia\\_%'`);
  assert.equal(rows[0].n, 0, 'only this app\'s own tables are created');
});

test('every business table has a NOT NULL org_id, forced RLS and a policy', async () => {
  const pg = await createDb();
  await migrate(pg, 'up');
  const tables = (await pg.query(`SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
      (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
    FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind='r'
      AND (c.relname LIKE 'odh\\_%' OR c.relname LIKE 'oia\\_%') AND c.relname <> 'odh_schema_migrations'`)).rows;
  assert.ok(tables.length >= 17);
  for (const t of tables) {
    assert.ok(t.relrowsecurity && t.relforcerowsecurity, `${t.relname} RLS enabled and forced`);
    assert.equal(t.policies, 1, `${t.relname} has exactly one policy`);
    if (t.relname === 'odh_orgs') continue;
    const col = (await pg.query(`SELECT is_nullable FROM information_schema.columns WHERE table_name=$1 AND column_name='org_id'`, [t.relname])).rows[0];
    assert.equal(col?.is_nullable, 'NO', `${t.relname}.org_id NOT NULL`);
  }
  const allowAll = (await pg.query(`SELECT count(*)::int AS n FROM pg_policy WHERE pg_get_expr(polqual, polrelid) = 'true'`)).rows[0].n;
  assert.equal(allowAll, 0, 'no allow-all policies');
});

test('upgrade from the pre-migration schema backfills tenant, owners and converts dollars to cents', async () => {
  const pg = await preMigrationDb();
  assert.deepEqual(await migrateUp(adminConn(pg), MIGRATIONS_DIR), ['0002', '0003']);

  // tenant backfill
  assert.equal((await pg.query(`SELECT count(*)::int n FROM odh_orgs`)).rows[0].n, 1);
  for (const t of ['odh_users', 'odh_furniture', 'odh_challenges', 'odh_designs', 'odh_votes', 'oia_vendors', 'oia_products', 'oia_floor_plans', 'oia_tear_sheets', 'oia_favorites']) {
    const r = (await pg.query(`SELECT count(*) FILTER (WHERE org_id = 1)::int AS ok, count(*)::int AS total FROM ${t}`)).rows[0];
    assert.equal(r.ok, r.total, `${t} rows all backfilled to the default org`);
  }
  // owners: explicit createdBy kept, null -> lowest user id (7)
  const fps = (await pg.query(`SELECT id, owner_user_id FROM oia_floor_plans ORDER BY id`)).rows;
  assert.deepEqual(fps.map((r) => r.owner_user_id), [9, 7]);
  assert.equal((await pg.query(`SELECT owner_user_id FROM oia_tear_sheets`)).rows[0].owner_user_id, 7);
  // projects materialised for referenced project ids, owner = creator of earliest floor plan
  const projects = (await pg.query(`SELECT id, owner_user_id, name FROM oia_projects ORDER BY id`)).rows;
  assert.deepEqual(projects, [{ id: 5, owner_user_id: 9, name: 'Project 5' }, { id: 6, owner_user_id: 7, name: 'Project 6' }]);
  // seed keys: duplicate challenge titles only key the lowest id
  const keys = (await pg.query(`SELECT id, seed_key FROM odh_challenges ORDER BY id`)).rows;
  assert.deepEqual(keys, [{ id: 1, seed_key: 'challenge:modern-living-room-refresh' }, { id: 2, seed_key: null }]);
  // existing designs/votes untouched
  assert.equal((await pg.query(`SELECT count(*)::int n FROM odh_designs`)).rows[0].n, 1);
  assert.equal((await pg.query(`SELECT count(*)::int n FROM odh_votes`)).rows[0].n, 1);

  // money
  const f = (await pg.query(`SELECT id, price_usd_cents::text p, retail_price_cents::text r FROM odh_furniture ORDER BY id`)).rows;
  assert.deepEqual(f, [
    { id: 1, p: '549500', r: '549500' },
    { id: 2, p: '79510', r: '89599' },
    { id: 3, p: null, r: null },
  ]);
  const p = (await pg.query(`SELECT price_cents::text p, retail_price_cents::text r FROM oia_products`)).rows[0];
  assert.deepEqual(p, { p: '123456', r: '200000' });
  const cols = (await pg.query(`SELECT column_name FROM information_schema.columns WHERE table_name='odh_furniture'`)).rows.map((r) => r.column_name);
  assert.ok(!cols.includes('price_usd') && !cols.includes('retail_price'));
  await assert.rejects(pg.query(`UPDATE odh_furniture SET price_usd_cents = -1 WHERE id = 1`), /nonneg|check/i);
});

test('down migrations restore the prior shape and dollar values', async () => {
  const base = await preMigrationDb();
  const before = await shape(base);

  const full = await preMigrationDb();
  assert.deepEqual(await migrate(full, 'up'), ['0002', '0003']);
  assert.deepEqual(await migrate(full, 'down', { steps: 2 }), ['0003', '0002']);
  assert.deepEqual(await appliedVersions(adminConn(full)), ['0001']);

  const after = await shape(full);
  assert.deepEqual(after.cols, before.cols, 'columns, types and nullability match the baseline');
  assert.deepEqual(after.fks, before.fks, 'foreign keys match the baseline');
  const f = (await full.query(`SELECT id, price_usd::text p, retail_price::text r FROM odh_furniture ORDER BY id`)).rows;
  assert.deepEqual(f, [{ id: 1, p: '5495.00', r: '5495.00' }, { id: 2, p: '795.10', r: '895.99' }, { id: 3, p: null, r: null }]);
  assert.equal((await full.query(`SELECT "createdBy" FROM oia_floor_plans WHERE id = 1`)).rows[0].createdBy, 9);
  assert.equal((await full.query(`SELECT count(*)::int n FROM odh_designs`)).rows[0].n, 1);
  const rls = (await full.query(`SELECT count(*)::int n FROM pg_class WHERE relrowsecurity AND relnamespace='public'::regnamespace`)).rows[0].n;
  assert.equal(rls, 0);
  // and it re-applies cleanly
  assert.deepEqual(await migrate(full, 'up'), ['0002', '0003']);
});
