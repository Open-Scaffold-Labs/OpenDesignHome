import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, migrate, grantApp, APP_ROLE, closeAll } from './helpers/pglite.js';

afterEach(closeAll);

const TENANT_TABLES = [
  'odh_users', 'odh_furniture', 'odh_challenges', 'odh_designs', 'odh_votes', 'odh_profiles', 'odh_leaderboard',
  'oia_vendors', 'oia_products', 'oia_project_tear_sheets', 'oia_material_samples', 'oia_activity_log', 'oia_project_selections',
];
const OWNER_TABLES = ['oia_projects', 'oia_floor_plans', 'oia_tear_sheets', 'oia_favorites'];

// One complete row set per tenant; owner rows belong to user (org*100 + 1).
const fixtures = (o) => `
  INSERT INTO odh_users (id, org_id, username, "passwordHash") VALUES (${o}01, ${o}, 'u${o}01', 'x'), (${o}02, ${o}, 'u${o}02', 'x');
  INSERT INTO odh_challenges (id, org_id, title, room_type, ends_at) VALUES (${o}0, ${o}, 'c${o}', 'kitchen', now());
  INSERT INTO odh_designs (id, org_id, user_id, challenge_id) VALUES (${o}0, ${o}, ${o}01, ${o}0);
  INSERT INTO odh_votes (org_id, voter_id, design_id, stars) VALUES (${o}, ${o}02, ${o}0, 3);
  INSERT INTO odh_furniture (id, org_id, name, category) VALUES (${o}0, ${o}, 'f${o}', 'sofas');
  INSERT INTO odh_profiles (org_id, user_id) VALUES (${o}, ${o}01);
  INSERT INTO odh_leaderboard (org_id, user_id, period, period_start) VALUES (${o}, ${o}01, 'weekly', '2026-11-30');
  INSERT INTO oia_vendors (id, org_id, name) VALUES (${o}0, ${o}, 'v${o}');
  INSERT INTO oia_products (id, org_id, "vendorId", name, price_cents) VALUES (${o}0, ${o}, ${o}0, 'p${o}', 1999);
  INSERT INTO oia_projects (id, org_id, owner_user_id, name) VALUES (${o}0, ${o}, ${o}01, 'pr${o}');
  INSERT INTO oia_floor_plans (id, org_id, "projectId", name, owner_user_id) VALUES (${o}0, ${o}, ${o}0, 'fp${o}', ${o}01);
  INSERT INTO oia_tear_sheets (id, org_id, "productId", name, owner_user_id) VALUES (${o}0, ${o}, ${o}0, 'ts${o}', ${o}01);
  INSERT INTO oia_project_tear_sheets (org_id, "projectId", "tearSheetId") VALUES (${o}, ${o}0, ${o}0);
  INSERT INTO oia_favorites (org_id, owner_user_id, "productId") VALUES (${o}, ${o}01, ${o}0);
  INSERT INTO oia_material_samples (org_id, "productId", name) VALUES (${o}, ${o}0, 'm${o}');
  INSERT INTO oia_activity_log (org_id, "projectId", "userId", action) VALUES (${o}, ${o}0, ${o}01, 'created');
  INSERT INTO oia_project_selections (org_id, "projectId", "productId", selected_price_cents) VALUES (${o}, ${o}0, ${o}0, 500);
`;

async function setup() {
  const pg = await createDb();
  await migrate(pg, 'up');
  await pg.exec(`INSERT INTO odh_orgs (id, slug, name) VALUES (2, 'b', 'B'), (3, 'c', 'C')`);
  await pg.exec(fixtures(1) + fixtures(2));
  await grantApp(pg);
  return pg;
}

// Runs fn as the non-superuser app role with the per-request settings applied in a transaction.
async function asTenant(pg, { org, user }, fn) {
  await pg.exec(`SET ROLE ${APP_ROLE}`);
  try {
    await pg.exec('BEGIN');
    if (org !== undefined) await pg.query(`SELECT set_config('app.org_id', $1, true)`, [String(org)]);
    if (user !== undefined) await pg.query(`SELECT set_config('app.user_id', $1, true)`, [String(user)]);
    try { return await fn(); } finally { await pg.exec('ROLLBACK'); }
  } finally {
    await pg.exec('RESET ROLE');
  }
}

test('the application role is a plain role: not superuser, no RLS bypass', async () => {
  const pg = await setup();
  const r = (await pg.query(`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = $1`, [APP_ROLE])).rows[0];
  assert.deepEqual(r, { rolsuper: false, rolbypassrls: false });
});

test('RLS: tenant B sees only its own rows in every tenant table', async () => {
  const pg = await setup();
  for (const t of [...TENANT_TABLES, ...OWNER_TABLES]) {
    const orgs = await asTenant(pg, { org: 2, user: 201 }, async () =>
      (await pg.query(`SELECT DISTINCT org_id::int AS o FROM ${t}`)).rows.map((r) => r.o));
    assert.deepEqual(orgs, [2], `${t} exposes only org 2`);
  }
  const own = await asTenant(pg, { org: 2 }, async () => (await pg.query('SELECT id::int FROM odh_orgs')).rows);
  assert.deepEqual(own, [{ id: 2 }]);
});

test('RLS: no tenant setting means no rows and no writes', async () => {
  const pg = await setup();
  for (const t of [...TENANT_TABLES, ...OWNER_TABLES]) {
    const n = await asTenant(pg, {}, async () => (await pg.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n);
    assert.equal(n, 0, `${t} is empty without a tenant`);
  }
  await asTenant(pg, {}, async () => {
    await assert.rejects(pg.query(`INSERT INTO oia_vendors (org_id, name) VALUES (1, 'x')`), /row-level security/);
  });
});

test('RLS: tenant B cannot update or delete tenant A rows, or insert into tenant A', async () => {
  const pg = await setup();
  const touched = {};
  await asTenant(pg, { org: 2, user: 201 }, async () => {
    for (const t of [...TENANT_TABLES, ...OWNER_TABLES]) {
      const u = await pg.query(`UPDATE ${t} SET org_id = org_id WHERE org_id = 1`);
      const d = await pg.query(`DELETE FROM ${t} WHERE org_id = 1`);
      touched[t] = [u.affectedRows, d.affectedRows];
    }
    await assert.rejects(pg.query(`INSERT INTO oia_vendors (org_id, name) VALUES (1, 'x')`), /row-level security/);
  });
  await asTenant(pg, { org: 2, user: 201 }, async () => {
    await assert.rejects(pg.query(`UPDATE oia_vendors SET org_id = 1 WHERE org_id = 2`), /row-level security/, 'cannot move a row to another tenant');
  });
  for (const [t, [u, d]] of Object.entries(touched)) assert.deepEqual([u, d], [0, 0], t);
  const orgA = (await pg.query(`SELECT (SELECT count(*) FROM oia_vendors WHERE org_id = 1)::int AS v, (SELECT count(*) FROM odh_designs WHERE org_id = 1)::int AS d`)).rows[0];
  assert.deepEqual(orgA, { v: 1, d: 1 });
});

test('RLS: owner tables also isolate users inside one tenant', async () => {
  const pg = await setup();
  await pg.exec(`INSERT INTO oia_floor_plans (org_id, name, owner_user_id) VALUES (1, 'other', 102)`);
  for (const t of OWNER_TABLES) {
    const owners = await asTenant(pg, { org: 1, user: 101 }, async () =>
      (await pg.query(`SELECT DISTINCT owner_user_id AS o FROM ${t}`)).rows.map((r) => r.o));
    assert.deepEqual(owners, [101], `${t}: only the caller's rows`);
  }
  await asTenant(pg, { org: 1, user: 102 }, async () => {
    const r = await pg.query(`SELECT name FROM oia_floor_plans`);
    assert.deepEqual(r.rows, [{ name: 'other' }]);
    const u = await pg.query(`UPDATE oia_floor_plans SET name = 'x' WHERE owner_user_id = 101`);
    assert.equal(u.affectedRows, 0);
    await assert.rejects(pg.query(`INSERT INTO oia_floor_plans (org_id, name, owner_user_id) VALUES (1, 'spoof', 101)`), /row-level security/);
  });
});

test('composite FKs refuse a cross-tenant reference (even with row security bypassed)', async () => {
  const pg = await setup();
  const cases = [
    [`INSERT INTO odh_designs (org_id, user_id, challenge_id) VALUES (2, 201, 10)`, 'design -> other tenant challenge'],
    [`INSERT INTO odh_votes (org_id, voter_id, design_id, stars) VALUES (2, 202, 10, 4)`, 'vote -> other tenant design'],
    [`INSERT INTO oia_products (org_id, "vendorId", name) VALUES (2, 10, 'x')`, 'product -> other tenant vendor'],
    [`INSERT INTO oia_tear_sheets (org_id, "productId", name, owner_user_id) VALUES (2, 10, 'x', 201)`, 'tear sheet -> other tenant product'],
    [`INSERT INTO oia_project_tear_sheets (org_id, "projectId", "tearSheetId") VALUES (2, 10, 20)`, 'project tear sheet -> other tenant project'],
    [`INSERT INTO oia_project_tear_sheets (org_id, "projectId", "tearSheetId") VALUES (2, 20, 10)`, 'project tear sheet -> other tenant sheet'],
    [`INSERT INTO oia_favorites (org_id, owner_user_id, "productId") VALUES (2, 201, 10)`, 'favorite -> other tenant product'],
    [`INSERT INTO oia_material_samples (org_id, "productId", name) VALUES (2, 10, 'x')`, 'sample -> other tenant product'],
    [`INSERT INTO oia_floor_plans (org_id, "projectId", name, owner_user_id) VALUES (2, 10, 'x', 201)`, 'floor plan -> other tenant project'],
    [`INSERT INTO oia_project_selections (org_id, "projectId", "productId") VALUES (2, 10, 20)`, 'selection -> other tenant project'],
    [`INSERT INTO oia_activity_log (org_id, "projectId", action) VALUES (2, 10, 'x')`, 'log -> other tenant project'],
    [`UPDATE oia_products SET "vendorId" = 10 WHERE id = 20`, 'repointing an existing row'],
  ];
  for (const [sql, label] of cases) {
    await assert.rejects(pg.exec(sql), /foreign key constraint/, label);
  }
  // same-tenant references still work
  await pg.exec(`INSERT INTO oia_products (org_id, "vendorId", name) VALUES (2, 20, 'ok')`);
});

test('deleting a challenge never cascades to user designs; deleting a design removes its votes', async () => {
  const pg = await setup();
  await assert.rejects(pg.exec(`DELETE FROM odh_challenges WHERE id = 10`), /foreign key constraint/);
  assert.equal((await pg.query(`SELECT count(*)::int n FROM odh_designs WHERE id = 10`)).rows[0].n, 1);
  await pg.exec(`DELETE FROM odh_designs WHERE id = 10`);
  assert.equal((await pg.query(`SELECT count(*)::int n FROM odh_votes WHERE org_id = 1`)).rows[0].n, 0);
  await assert.rejects(pg.exec(`DELETE FROM oia_vendors WHERE id = 10`), /foreign key constraint/);
});

test('every NOT NULL tenant/owner constraint holds and money CHECKs reject negatives', async () => {
  const pg = await setup();
  await assert.rejects(pg.exec(`INSERT INTO oia_vendors (name) VALUES ('x')`), /null value in column "org_id"/);
  await assert.rejects(pg.exec(`INSERT INTO oia_floor_plans (org_id, name) VALUES (1, 'x')`), /owner_user_id/);
  await assert.rejects(pg.exec(`INSERT INTO oia_favorites (org_id, "productId") VALUES (1, 10)`), /owner_user_id/);
  await assert.rejects(pg.exec(`INSERT INTO oia_tear_sheets (org_id, name) VALUES (1, 'x')`), /owner_user_id/);
  await assert.rejects(pg.exec(`INSERT INTO odh_furniture (org_id, name, category, price_usd_cents) VALUES (1, 'n', 'c', -1)`), /nonneg|check/i);
});
