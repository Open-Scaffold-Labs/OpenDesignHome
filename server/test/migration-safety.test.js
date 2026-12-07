import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDb, migrate, adminConn, grantApp, APP_ROLE, MIGRATIONS_DIR, closeAll } from './helpers/pglite.js';
import { appliedVersions, migrateUp, migrateDown } from '../src/migrator.js';

afterEach(closeAll);

const LOOKUP_OWNER = 'odh_auth_lookup_owner';

// A database with every migration applied, then 0003 reverted: the state a deployment is in
// between the tenant and money migrations, holding dollar data.
async function atTenantVersion() {
  const pg = await createDb();
  await migrate(pg, 'up');
  await migrate(pg, 'down');
  assert.deepEqual(await appliedVersions(adminConn(pg)), ['0001', '0002']);
  await pg.exec(`
    INSERT INTO odh_furniture (id, org_id, name, category, price_usd, retail_price) VALUES (1, 1, 'Sofa', 'sofas', 5495.00, 6000.50);
    INSERT INTO oia_vendors (id, org_id, name) VALUES (1, 1, 'V');
    INSERT INTO oia_products (id, org_id, "vendorId", name, price) VALUES (1, 1, 1, 'P', 19.99);
  `);
  return pg;
}

// A role that owns every application relation but neither is a superuser nor bypasses RLS.
async function plainMigrationRole(pg, name = 'odh_migrator') {
  await pg.exec(`CREATE ROLE ${name} NOLOGIN NOSUPERUSER NOBYPASSRLS`);
  // Owned sequences follow their table.
  const rels = (await pg.query(`SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'`)).rows;
  for (const r of rels) await pg.exec(`ALTER TABLE ${r.relname} OWNER TO ${name}`);
  await pg.exec(`GRANT ALL ON SCHEMA public TO ${name}`);
  return name;
}

async function asRole(pg, role, fn) {
  await pg.exec(`SET ROLE ${role}`);
  try { return await fn(); } finally { await pg.exec('RESET ROLE'); }
}

const columns = async (pg, table) =>
  (await pg.query(`SELECT column_name FROM information_schema.columns WHERE table_name = $1`, [table])).rows.map((r) => r.column_name);

test('0003 up refuses a migration role that cannot bypass RLS, and loses no money data', async () => {
  const pg = await atTenantVersion();
  const role = await plainMigrationRole(pg);
  await assert.rejects(asRole(pg, role, () => migrateUp(adminConn(pg), MIGRATIONS_DIR)), /BYPASSRLS/);
  assert.deepEqual(await appliedVersions(adminConn(pg)), ['0001', '0002'], 'history unchanged');
  const cols = await columns(pg, 'odh_furniture');
  assert.ok(cols.includes('price_usd') && !cols.includes('price_usd_cents'), 'schema unchanged');
  assert.equal((await pg.query(`SELECT price_usd::text p FROM odh_furniture WHERE id = 1`)).rows[0].p, '5495.00');

  await pg.exec(`ALTER ROLE ${role} BYPASSRLS`);
  assert.deepEqual(await asRole(pg, role, () => migrateUp(adminConn(pg), MIGRATIONS_DIR)), ['0003']);
  assert.equal((await pg.query(`SELECT price_usd_cents::text p, retail_price_cents::text r FROM odh_furniture WHERE id = 1`)).rows[0].p, '549500');
  assert.equal((await pg.query(`SELECT price_cents::text p FROM oia_products WHERE id = 1`)).rows[0].p, '1999');
  await pg.close();
});

test('0003 down refuses a migration role that cannot bypass RLS, and loses no money data', async () => {
  const pg = await createDb();
  await migrate(pg, 'up');
  await pg.exec(`
    INSERT INTO odh_furniture (id, org_id, name, category, price_usd_cents) VALUES (1, 1, 'Sofa', 'sofas', 549500);
    INSERT INTO oia_vendors (id, org_id, name) VALUES (1, 1, 'V');
    INSERT INTO oia_products (id, org_id, "vendorId", name, price_cents) VALUES (1, 1, 1, 'P', 1999);
  `);
  const role = await plainMigrationRole(pg);
  await assert.rejects(asRole(pg, role, () => migrateDown(adminConn(pg), MIGRATIONS_DIR)), /BYPASSRLS/);
  assert.deepEqual(await appliedVersions(adminConn(pg)), ['0001', '0002', '0003']);
  assert.equal((await pg.query(`SELECT price_usd_cents::text p FROM odh_furniture WHERE id = 1`)).rows[0].p, '549500');
  assert.ok(!(await columns(pg, 'odh_furniture')).includes('price_usd'));
  await pg.close();
});

test('0003 down restores a numeric type wide enough for every amount the API accepts', async () => {
  const pg = await createDb();
  await migrate(pg, 'up');
  await pg.exec(`
    INSERT INTO odh_furniture (id, org_id, name, category, price_usd_cents, retail_price_cents) VALUES
      (1, 1, 'Max', 'sofas', 10000000000000, 9999999999999),
      (2, 1, 'Over the old limit', 'sofas', 10000000000, 1);
  `);
  await migrate(pg, 'down');
  const rows = (await pg.query(`SELECT id, price_usd::text p, retail_price::text r FROM odh_furniture ORDER BY id`)).rows;
  assert.deepEqual(rows, [
    { id: 1, p: '100000000000.00', r: '99999999999.99' },
    { id: 2, p: '100000000.00', r: '0.01' },
  ]);
  const col = (await pg.query(`SELECT numeric_precision p, numeric_scale s FROM information_schema.columns WHERE table_name='odh_furniture' AND column_name='price_usd'`)).rows[0];
  assert.deepEqual(col, { p: 14, s: 2 });
  assert.deepEqual(await migrate(pg, 'up'), ['0003'], 'and it converts back to the same cents');
  assert.equal((await pg.query(`SELECT price_usd_cents::text p FROM odh_furniture WHERE id = 1`)).rows[0].p, '10000000000000');
  await pg.close();
});

test('0002 down aborts instead of discarding data created after the migration', async () => {
  const pg = await atTenantVersion();
  const scenarios = [
    ['saved selections', `INSERT INTO oia_projects (id, org_id, owner_user_id, name) VALUES (50, 1, 7, 'Kitchen');
      INSERT INTO oia_project_selections (org_id, "projectId") VALUES (1, 50)`, /oia_project_selections|oia_projects/],
    ['saved selections on a placeholder project', `INSERT INTO oia_projects (id, org_id, owner_user_id, name) VALUES (51, 1, 7, 'Project 51');
      INSERT INTO oia_project_selections (org_id, "projectId") VALUES (1, 51)`, /oia_project_selections/],
    ['activity log entries', `INSERT INTO oia_projects (id, org_id, owner_user_id, name) VALUES (52, 1, 7, 'Project 52');
      INSERT INTO oia_activity_log (org_id, "projectId", action) VALUES (1, 52, 'created')`, /oia_activity_log/],
    ['user projects', `INSERT INTO oia_projects (id, org_id, owner_user_id, name) VALUES (53, 1, 7, 'Beach house')`, /oia_projects/],
    ['another tenant', `INSERT INTO odh_orgs (id, slug, name) VALUES (2, 'org-b', 'Org B')`, /non-default tenant/],
    ['rows of another tenant', `INSERT INTO odh_orgs (id, slug, name) VALUES (2, 'org-b', 'Org B');
      INSERT INTO oia_vendors (id, org_id, name) VALUES (2, 2, 'B vendor')`, /non-default tenant/],
    ['floor plan room labels', `INSERT INTO oia_floor_plans (id, org_id, name, owner_user_id, room) VALUES (9, 1, 'fp', 7, 'Kitchen')`, /room label/],
  ];
  for (const [label, setup, message] of scenarios) {
    await pg.exec(setup);
    await assert.rejects(migrate(pg, 'down'), (err) => message.test(err.message) && /aborted/.test(err.message), label);
    assert.deepEqual(await appliedVersions(adminConn(pg)), ['0001', '0002'], `${label}: still at 0002`);
    assert.ok((await columns(pg, 'oia_vendors')).includes('org_id'), `${label}: schema untouched`);
    assert.equal((await pg.query(`SELECT count(*)::int n FROM pg_class WHERE relname = 'odh_orgs'`)).rows[0].n, 1, `${label}: tenant table kept`);
    await pg.exec(`
      DELETE FROM oia_activity_log; DELETE FROM oia_project_selections; DELETE FROM oia_floor_plans WHERE id = 9;
      DELETE FROM oia_vendors WHERE id = 2; DELETE FROM oia_projects; DELETE FROM odh_orgs WHERE id <> 1;`);
  }
  assert.equal((await pg.query(`SELECT count(*)::int n FROM oia_vendors WHERE id = 1`)).rows[0].n, 1, 'baseline data kept');
  // With only default-tenant data and derivable placeholders the rollback is allowed.
  await pg.exec(`INSERT INTO oia_floor_plans (id, org_id, "projectId", name, owner_user_id) VALUES (10, 1, 77, 'fp', 7)`.replace('"projectId", ', '').replace('1, 77,', '1,'));
  assert.deepEqual(await migrate(pg, 'down'), ['0002']);
  await pg.close();
});

test('0002 down needs a role that can see every row, otherwise it aborts', async () => {
  const pg = await atTenantVersion();
  await pg.exec(`INSERT INTO oia_projects (id, org_id, owner_user_id, name) VALUES (60, 1, 7, 'Real project');
    INSERT INTO oia_project_selections (org_id, "projectId") VALUES (1, 60)`);
  const role = await plainMigrationRole(pg);
  await assert.rejects(asRole(pg, role, () => migrateDown(adminConn(pg), MIGRATIONS_DIR)), /BYPASSRLS/);
  assert.equal((await pg.query(`SELECT count(*)::int n FROM oia_project_selections`)).rows[0].n, 1);
  assert.deepEqual(await appliedVersions(adminConn(pg)), ['0001', '0002']);
  await pg.close();
});

test('the login lookup function is owned by a dedicated role that bypasses RLS and has nothing else', async () => {
  const pg = await createDb();
  await migrate(pg, 'up');
  const owner = (await pg.query(`SELECT r.rolname, r.rolsuper, r.rolbypassrls, r.rolcanlogin, r.rolcreaterole, r.rolcreatedb
    FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner WHERE p.proname = 'odh_auth_lookup'`)).rows[0];
  assert.deepEqual(owner, { rolname: LOOKUP_OWNER, rolsuper: false, rolbypassrls: true, rolcanlogin: false, rolcreaterole: false, rolcreatedb: false });
  const grants = (await pg.query(`SELECT table_name, privilege_type FROM information_schema.role_table_grants WHERE grantee = $1 ORDER BY 1, 2`, [LOOKUP_OWNER])).rows;
  assert.deepEqual(grants, [{ table_name: 'odh_users', privilege_type: 'SELECT' }]);
  assert.equal((await pg.query(`SELECT has_schema_privilege($1, 'public', 'CREATE') c`, [LOOKUP_OWNER])).rows[0].c, false, 'schema CREATE was only transient');
  const acl = (await pg.query(`SELECT proacl::text a FROM pg_proc WHERE proname = 'odh_auth_lookup'`)).rows[0].a;
  assert.ok(!/^\{=/.test(acl) && !acl.includes(',='), `no PUBLIC execute: ${acl}`);

  // The app role (no RLS bypass, no tenant setting) still resolves users of every tenant for login.
  await pg.exec(`INSERT INTO odh_orgs (id, slug, name) VALUES (2, 'b', 'B');
    INSERT INTO odh_users (id, org_id, username, "passwordHash") VALUES (1, 1, 'ann', 'x'), (2, 2, 'ben', 'x')`);
  await grantApp(pg);
  const seen = await asRole(pg, APP_ROLE, async () => ({
    own: (await pg.query(`SELECT count(*)::int n FROM odh_users`)).rows[0].n,
    ann: (await pg.query(`SELECT org_id::int o FROM odh_auth_lookup('ann')`)).rows,
    ben: (await pg.query(`SELECT org_id::int o FROM odh_auth_lookup('ben')`)).rows,
    none: (await pg.query(`SELECT 1 FROM odh_auth_lookup('nobody')`)).rows.length,
  }));
  assert.deepEqual(seen, { own: 0, ann: [{ o: 1 }], ben: [{ o: 2 }], none: 0 });
  await pg.close();
});

test('the lookup function is not executable by PUBLIC, and rollback revokes its only grant', async () => {
  const pg = await createDb();
  await migrate(pg, 'up');
  await pg.exec(`INSERT INTO odh_users (id, org_id, username, "passwordHash") VALUES (1, 1, 'ann', 'x')`);
  await assert.rejects(asRole(pg, APP_ROLE, () => pg.query(`SELECT * FROM odh_auth_lookup('ann')`)), /permission denied/);
  await migrate(pg, 'down', { steps: 2 });
  assert.equal((await pg.query(`SELECT count(*)::int n FROM pg_proc WHERE proname = 'odh_auth_lookup'`)).rows[0].n, 0);
  const grants = (await pg.query(`SELECT count(*)::int n FROM information_schema.role_table_grants WHERE grantee = $1`, [LOOKUP_OWNER])).rows[0].n;
  assert.equal(grants, 0, 'privileges are back to what they were before 0002');
  assert.deepEqual(await migrate(pg, 'up'), ['0002', '0003'], 're-applies with the role left in place');
  await pg.close();
});

test('0002 up fails clearly when the lookup owner role cannot bypass RLS', async () => {
  const pg = await createDb();
  await pg.exec(`CREATE ROLE ${LOOKUP_OWNER} NOLOGIN NOSUPERUSER NOBYPASSRLS`);
  await assert.rejects(migrate(pg, 'up'), /must have BYPASSRLS/);
  assert.deepEqual(await appliedVersions(adminConn(pg)), ['0001']);
  await pg.close();
});

function tempMigrations(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'odh-migrations-'));
  for (const [name, sql] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), sql);
  return dir;
}

test('a migration and its history record commit together or not at all', async () => {
  const pg = await createDb();
  const conn = adminConn(pg);
  const exists = async (t) => (await pg.query(`SELECT to_regclass($1) AS t`, [t])).rows[0].t !== null;

  const failing = tempMigrations({
    '0001_half.up.sql': 'CREATE TABLE half_done (id int); SELECT 1 / 0;',
    '0001_half.down.sql': 'DROP TABLE half_done;',
  });
  await assert.rejects(migrateUp(conn, failing), /Migration 0001_half failed/);
  assert.equal(await exists('half_done'), false, 'statements before the failure are rolled back');
  assert.deepEqual(await appliedVersions(conn), []);

  const badHistory = tempMigrations({
    '0001_dup.up.sql': `CREATE TABLE dup_table (id int);\nINSERT INTO odh_schema_migrations (version, name) VALUES ('0001', 'dup');`,
    '0001_dup.down.sql': 'DROP TABLE dup_table;',
  });
  await assert.rejects(migrateUp(conn, badHistory), /failed/);
  assert.equal(await exists('dup_table'), false, 'a failing history insert rolls the migration back');
  assert.deepEqual(await appliedVersions(conn), []);

  const good = tempMigrations({
    '0001_ok.up.sql': 'CREATE TABLE ok_table (id int)',
    '0001_ok.down.sql': 'DROP TABLE ok_table',
  });
  assert.deepEqual(await migrateUp(conn, good), ['0001'], 'the connection is usable after failures');
  assert.equal(await exists('ok_table'), true);
  assert.deepEqual(await appliedVersions(conn), ['0001']);

  const badDown = tempMigrations({
    '0001_ok.up.sql': 'CREATE TABLE ok_table (id int)',
    '0001_ok.down.sql': 'DROP TABLE ok_table; SELECT 1 / 0;',
  });
  await assert.rejects(migrateDown(conn, badDown), /Down migration 0001_ok failed/);
  assert.equal(await exists('ok_table'), true, 'a failed rollback leaves the table');
  assert.deepEqual(await appliedVersions(conn), ['0001'], 'and keeps its history record');
  assert.deepEqual(await migrateDown(conn, good), ['0001']);
  assert.equal(await exists('ok_table'), false);
  assert.deepEqual(await appliedVersions(conn), []);
  await pg.close();
});
