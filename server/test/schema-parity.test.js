import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, migrate, adminConn, closeAll } from './helpers/pglite.js';
import { FRESH_INSTALL_SQL, SCHEMA_VERSIONS, LATEST_SCHEMA_VERSION } from '../src/schema.js';
import { listMigrations, appliedVersions } from '../src/migrator.js';
import { MIGRATIONS_DIR } from './helpers/pglite.js';

afterEach(closeAll);

async function describeSchema(pg) {
  const q = async (sql) => (await pg.query(sql)).rows;
  const own = `(c.relname LIKE 'odh\\_%' OR c.relname LIKE 'oia\\_%') AND c.relname <> 'odh_schema_migrations'`;
  return {
    columns: await q(`SELECT table_name, column_name, data_type, is_nullable, character_maximum_length, numeric_precision, numeric_scale
      FROM information_schema.columns WHERE table_schema='public' AND table_name LIKE 'o%\\_%' AND table_name <> 'odh_schema_migrations'
      ORDER BY 1, 2`),
    constraints: await q(`SELECT c.relname AS tbl, pg_get_constraintdef(k.oid) AS def
      FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
      WHERE c.relnamespace = 'public'::regnamespace AND ${own} ORDER BY 1, 2`),
    indexes: await q(`SELECT tablename, regexp_replace(indexdef, 'INDEX \\S+ ON', 'INDEX ON') AS def
      FROM pg_indexes WHERE schemaname = 'public' AND tablename <> 'odh_schema_migrations' ORDER BY 1, 2`),
    rls: await q(`SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity FROM pg_class c
      WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' AND ${own} ORDER BY 1`),
    policies: await q(`SELECT c.relname, p.polcmd, pg_get_expr(p.polqual, p.polrelid) AS using_expr,
      pg_get_expr(p.polwithcheck, p.polrelid) AS check_expr FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid ORDER BY 1, 2`),
    orgs: await q(`SELECT id::int, slug FROM odh_orgs`),
    lookupFunction: await q(`SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args, p.prosecdef, p.proconfig::text AS config,
      r.rolname AS owner, r.rolsuper, r.rolbypassrls, r.rolcanlogin, p.proacl::text AS acl
      FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner WHERE p.proname = 'odh_auth_lookup'`),
    lookupGrants: await q(`SELECT table_name, privilege_type FROM information_schema.role_table_grants
      WHERE grantee = 'odh_auth_lookup_owner' ORDER BY 1, 2`),
  };
}

test('fresh-install schema matches the migrations end state', async () => {
  const viaMigrations = await createDb();
  await migrate(viaMigrations, 'up');
  const fresh = await createDb();
  await fresh.exec(FRESH_INSTALL_SQL);
  const a = await describeSchema(viaMigrations);
  const b = await describeSchema(fresh);
  for (const key of Object.keys(a)) assert.deepEqual(b[key], a[key], `${key} differ between fresh install and migrations`);
  assert.equal(a.lookupFunction.length, 1, 'the lookup function exists');
  await viaMigrations.close();
  await fresh.close();
});

test('schema version constants track the migration files', () => {
  const files = listMigrations(MIGRATIONS_DIR);
  assert.deepEqual(SCHEMA_VERSIONS, files.map((m) => [m.version, m.name]));
  assert.equal(LATEST_SCHEMA_VERSION, files.at(-1).version);
});

test('recording fresh-install versions lets the runner skip everything', async () => {
  const pg = await createDb();
  await pg.exec(FRESH_INSTALL_SQL);
  const conn = adminConn(pg);
  await appliedVersions(conn);
  for (const [v, n] of SCHEMA_VERSIONS) await pg.query('INSERT INTO odh_schema_migrations (version, name) VALUES ($1, $2)', [v, n]);
  assert.deepEqual(await migrate(pg, 'up'), []);
});
