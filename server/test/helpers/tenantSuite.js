import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './app.js';

export function runTenantSuite(label, startOpts = {}) {
let ctx;
const fx = {};

before(async () => {
  ctx = await startApp(startOpts);
  const { call } = ctx;

  const challenges = await call('alice', 'GET', '/api/challenges');
  assert.equal(challenges.status, 200);
  fx.challengeId = challenges.body[0].id;

  fx.design = (await call('alice', 'POST', '/api/designs', { challenge_id: fx.challengeId, title: 'A room', design_data: { items: [] } })).body;
  fx.project = (await call('alice', 'POST', '/api/room-planner/projects', { name: 'Alice project' })).body;
  fx.plan = (await call('alice', 'POST', '/api/room-planner', { name: 'Plan A', projectId: fx.project.id, canvasData: { walls: [] } })).body;
  fx.vendor = (await call('alice', 'POST', '/api/products/vendors', { name: 'Vendor A', email: 'a@example.com' })).body;
  fx.product = (await call('alice', 'POST', '/api/products/products', { name: 'Chair A', basePrice: '19.99', vendorId: fx.vendor.id })).body;
  fx.selection = (await call('alice', 'POST', '/api/products/selections', { projectId: fx.project.id, productId: fx.product.id, selectedPrice: 12.5, quantity: 2 })).body;
  await call('alice', 'POST', '/api/products/favorites/toggle', { productId: fx.product.id });
  await call('alice', 'PATCH', '/api/profile', {});
  await call('alice', 'GET', '/api/profile');
});

after(async () => { await ctx?.close(); await ctx?.pg.close(); });

test(`${label}: tenant scoping: setup created tenant A data`, () => {
  for (const k of ['design', 'project', 'plan', 'vendor', 'product', 'selection']) assert.ok(fx[k]?.id, `${k} created`);
  assert.equal(Number(fx.design.org_id), 1);
});

test(`${label}: tenant B cannot read tenant A rows through the API`, async () => {
  const { call } = ctx;
  assert.deepEqual((await call('bob', 'GET', '/api/designs/my')).body, []);
  assert.equal((await call('bob', 'GET', `/api/designs/${fx.design.id}`)).status, 404);
  assert.deepEqual((await call('bob', 'GET', `/api/designs/challenge/${fx.challengeId}`)).body, []);
  assert.deepEqual((await call('bob', 'GET', '/api/challenges')).body, []);
  assert.equal((await call('bob', 'GET', `/api/challenges/${fx.challengeId}`)).status, 404);
  assert.deepEqual((await call('bob', 'GET', '/api/furniture')).body, []);
  assert.deepEqual((await call('bob', 'GET', '/api/products/vendors')).body, []);
  assert.deepEqual((await call('bob', 'GET', '/api/products')).body, []);
  assert.equal((await call('bob', 'GET', `/api/products/${fx.product.id}`)).status, 404);
  assert.deepEqual((await call('bob', 'GET', '/api/room-planner')).body, []);
  assert.equal((await call('bob', 'GET', `/api/room-planner/${fx.plan.id}`)).status, 404);
  assert.deepEqual((await call('bob', 'GET', `/api/products/selections?projectId=${fx.project.id}`)).body, []);
  assert.deepEqual((await call('bob', 'GET', '/api/products/favorites')).body, []);
  // The renderer routes query tear-sheet columns the schema does not define (pre-existing); either way no rows may leak.
  const r3d = await call('bob', 'GET', `/api/renderer3d/project/${fx.project.id}/products`);
  assert.ok(!r3d.body.data || r3d.body.data.length === 0);
  assert.equal((await call('bob', 'GET', '/api/profile/101')).status, 404);
});

test(`${label}: tenant B cannot update or delete tenant A rows through the API`, async () => {
  const { call, pg } = ctx;
  assert.equal((await call('bob', 'PATCH', `/api/designs/${fx.design.id}`, { title: 'hijack' })).status, 404);
  assert.equal((await call('bob', 'PUT', `/api/room-planner/${fx.plan.id}`, { name: 'hijack' })).status, 404);
  assert.equal((await call('bob', 'DELETE', `/api/room-planner/${fx.plan.id}`)).status, 404);
  assert.equal((await call('bob', 'PUT', `/api/products/vendors/${fx.vendor.id}`, { name: 'hijack' })).status, 404);
  assert.equal((await call('bob', 'PUT', `/api/products/products/${fx.product.id}`, { name: 'hijack' })).status, 404);
  assert.equal((await call('bob', 'PUT', `/api/products/selections/${fx.selection.id}`, { notes: 'hijack' })).status, 404);
  assert.equal((await call('bob', 'DELETE', `/api/products/selections/${fx.selection.id}`)).status, 404);
  assert.equal((await call('bob', 'POST', '/api/vote', { design_id: fx.design.id, stars: 5 })).status, 404);
  const rows = (await pg.query(`SELECT (SELECT title FROM odh_designs WHERE id=${fx.design.id}) AS d,
    (SELECT name FROM oia_floor_plans WHERE id=${fx.plan.id}) AS f, (SELECT name FROM oia_vendors WHERE id=${fx.vendor.id}) AS v,
    (SELECT name FROM oia_products WHERE id=${fx.product.id}) AS p`)).rows[0];
  assert.deepEqual(rows, { d: 'A room', f: 'Plan A', v: 'Vendor A', p: 'Chair A' });
});

test(`${label}: owner scoping: another user in the same tenant cannot read or change private rows`, async () => {
  const { call } = ctx;
  assert.deepEqual((await call('amy', 'GET', '/api/room-planner')).body, []);
  assert.equal((await call('amy', 'GET', `/api/room-planner/${fx.plan.id}`)).status, 404);
  assert.equal((await call('amy', 'PUT', `/api/room-planner/${fx.plan.id}`, { name: 'x' })).status, 404);
  assert.equal((await call('amy', 'DELETE', `/api/room-planner/${fx.plan.id}`)).status, 404);
  assert.deepEqual((await call('amy', 'GET', '/api/room-planner/projects')).body, []);
  assert.deepEqual((await call('amy', 'GET', `/api/products/selections?projectId=${fx.project.id}`)).body, []);
  assert.equal((await call('amy', 'PUT', `/api/products/selections/${fx.selection.id}`, { notes: 'x' })).status, 404);
  assert.deepEqual((await call('amy', 'GET', '/api/products/favorites')).body, []);
  assert.equal((await call('amy', 'POST', '/api/room-planner', { name: 'p', projectId: fx.project.id })).status, 404, 'cannot attach to a project she does not own');
  assert.equal((await call('amy', 'POST', '/api/products/selections', { projectId: fx.project.id, selectedPrice: 1 })).status, 404);
  assert.equal((await call('amy', 'PATCH', `/api/designs/${fx.design.id}`, { title: 'x' })).status, 404);
  // shared org catalog stays visible inside the tenant
  assert.equal((await call('amy', 'GET', '/api/products')).body.length, 1);
  assert.equal((await call('amy', 'GET', `/api/designs/${fx.design.id}`)).status, 200);
});

test(`${label}: the owner still has full access`, async () => {
  const { call } = ctx;
  assert.equal((await call('alice', 'GET', `/api/room-planner/${fx.plan.id}`)).body.name, 'Plan A');
  const upd = await call('alice', 'PUT', `/api/room-planner/${fx.plan.id}`, { name: 'Plan A2', canvasData: { walls: [1] } });
  assert.equal(upd.body.name, 'Plan A2');
  assert.deepEqual(upd.body.canvasData, { walls: [1] });
  assert.equal((await call('alice', 'GET', `/api/products/selections?projectId=${fx.project.id}`)).body.length, 1);
  assert.equal((await call('alice', 'GET', '/api/products/favorites/ids')).body.products[fx.product.id][0], 'personal');
});

test(`${label}: the tenant comes from the signed session, not from the request`, async () => {
  const { call, base } = ctx;
  // org_id / owner fields in bodies are rejected by the strict schemas
  assert.equal((await call('bob', 'POST', '/api/designs', { challenge_id: fx.challengeId, design_data: {}, org_id: 1 })).status, 400);
  assert.equal((await call('bob', 'POST', '/api/room-planner', { name: 'x', owner_user_id: 101 })).status, 400);
  // a challenge from another tenant is rejected by the composite foreign key
  const r = await call('bob', 'POST', '/api/designs', { challenge_id: fx.challengeId, design_data: {} });
  assert.equal(r.status, 400);
  // query-string tenant hints are ignored
  assert.deepEqual((await call('bob', 'GET', '/api/products?org_id=1')).body, []);
  assert.deepEqual((await call('bob', 'GET', '/api/room-planner?org_id=1&owner_user_id=101')).body, []);
  void base;
});

test(`${label}: a vendor from another tenant cannot be referenced (composite FK)`, async () => {
  const { call } = ctx;
  const r = await call('bob', 'POST', '/api/products/products', { name: 'Chair B', vendorId: fx.vendor.id });
  assert.equal(r.status, 400);
  assert.equal((await call('bob', 'POST', '/api/products/selections', { projectId: fx.project.id })).status, 404);
  const own = await call('bob', 'POST', '/api/room-planner/projects', { name: 'Bob project' });
  const sel = await call('bob', 'POST', '/api/products/selections', { projectId: own.body.id, productId: fx.product.id });
  assert.equal(sel.status, 400, 'product belongs to another tenant');
});

test(`${label}: money: dollars at the edge, integer cents in storage, exact round trip`, async () => {
  const { call, pg } = ctx;
  const furn = (await call('alice', 'GET', '/api/furniture')).body;
  const cloud = furn.find((f) => f.name === 'Cloud Sofa');
  assert.equal(cloud.price_usd, '5495.00');
  assert.equal(cloud.retail_price, '5495.00');
  const stored = (await pg.query(`SELECT price_usd_cents::text c FROM odh_furniture WHERE name='Cloud Sofa'`)).rows[0].c;
  assert.equal(stored, '549500');

  assert.equal(fx.product.price, '19.99');
  assert.equal(fx.product.basePrice, '19.99');
  assert.equal((await pg.query(`SELECT price_cents::text c FROM oia_products WHERE id=${fx.product.id}`)).rows[0].c, '1999');
  assert.equal(fx.selection.selectedPrice, '12.50');
  assert.equal((await pg.query(`SELECT selected_price_cents::text c FROM oia_project_selections WHERE id=${fx.selection.id}`)).rows[0].c, '1250');

  const p = await call('alice', 'POST', '/api/products/products', { name: 'Float case', basePrice: 0.1 + 0.2, retailPrice: '1234567.89' });
  assert.equal(p.body.price, '0.30');
  assert.equal(p.body.retailPrice, '1234567.89');
  const back = await call('alice', 'GET', `/api/products/${p.body.id}`);
  assert.equal(back.body.price, '0.30');
  assert.equal(back.body.retailPrice, '1234567.89');

  assert.equal((await call('alice', 'POST', '/api/products/products', { name: 'bad', basePrice: -5 })).status, 400);
  assert.equal((await call('alice', 'POST', '/api/products/products', { name: 'bad', basePrice: 'abc' })).status, 400);
  const brands = (await call('alice', 'GET', '/api/furniture/brands')).body;
  assert.match(brands[0].min_price, /^\d+\.\d{2}$/);
});

test(`${label}: unauthenticated public listing is limited to the default tenant`, async () => {
  const { call } = ctx;
  const r = await call(null, 'GET', '/api/public/challenges');
  assert.equal(r.status, 200);
  assert.ok(r.body.length >= 6);
  assert.ok(r.body.every((c) => Number(c.org_id) === 1));
});

test(`${label}: tokens issued before tenant keys existed resolve to the default tenant`, async () => {
  const jwt = (await import('jsonwebtoken')).default;
  const legacy = jwt.sign({ id: 101, username: 'Alice' }, 'test-secret');
  const res = await fetch(`http://127.0.0.1:${ctx.server.address().port}/api/designs/my`, { headers: { Authorization: `Bearer ${legacy}` } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).length, 1);
});
}
