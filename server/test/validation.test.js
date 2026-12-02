import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers/app.js';
import * as v from '../src/validation.js';

test('every exported write schema is strict (rejects unknown keys)', () => {
  const schemas = Object.entries(v).filter(([k, s]) => k.endsWith('Body') && typeof s?.safeParse === 'function');
  assert.ok(schemas.length >= 25);
  for (const [name, schema] of schemas) {
    const probe = schema.safeParse({ __unknown_key__: 1 });
    assert.equal(probe.success, false, name);
    // a valid-looking payload plus an unknown key must fail on the unknown key specifically
    const minimal = {
      username: 'u', password: 'p', title: 't', room_type: 'r', ends_at: '2030-01-01', challenge_id: 1, design_data: {},
      design_id: 1, stars: 3, name: 'n', projectId: 1, productId: 1, floorPlanId: 1, codes: ['a'], url: 'https://example.com/a',
      productName: 'p', recipientEmail: 'a@example.com',
    };
    const r = schema.safeParse({ ...minimal, __unknown_key__: 1 });
    assert.equal(r.success, false, `${name} with unknown key`);
    assert.ok(r.error.issues.some((i) => i.code === 'unrecognized_keys' || i.keys?.includes('__unknown_key__')), `${name}: reports the unknown key`);
  }
});

let ctx;
before(async () => { ctx = await startApp(); });
after(async () => { await ctx?.close(); await ctx?.pg.close(); });

test('write routes answer 400 for unknown keys', async () => {
  const { call } = ctx;
  const extra = { sneaky: true };
  const routes = [
    ['POST', '/api/auth/register', { username: 'zed', password: 'pw', ...extra }],
    ['POST', '/api/auth/login', { username: 'alice', password: 'pw', ...extra }],
    ['POST', '/api/challenges', { title: 't', room_type: 'kitchen', ends_at: '2030-01-01', ...extra }],
    ['POST', '/api/designs', { challenge_id: 1, design_data: {}, ...extra }],
    ['PATCH', '/api/designs/1', { title: 'x', ...extra }],
    ['POST', '/api/vote', { design_id: 1, stars: 3, ...extra }],
    ['PATCH', '/api/profile', { bio: 'x', ...extra }],
    ['POST', '/api/products/vendors', { name: 'v', ...extra }],
    ['PUT', '/api/products/vendors/1', { name: 'v', ...extra }],
    ['POST', '/api/products', { name: 'p', ...extra }],
    ['POST', '/api/products/products', { name: 'p', ...extra }],
    ['PUT', '/api/products/products/1', { name: 'p', ...extra }],
    ['POST', '/api/products/by-codes', { codes: ['a'], ...extra }],
    ['POST', '/api/products/selections', { projectId: 1, ...extra }],
    ['PUT', '/api/products/selections/1', { notes: 'x', ...extra }],
    ['POST', '/api/products/samples', { name: 's', ...extra }],
    ['PUT', '/api/products/samples/1', { name: 's', ...extra }],
    ['POST', '/api/products/import-url', { url: 'https://example.com/p', ...extra }],
    ['POST', '/api/products/import-manual', { name: 'm', ...extra }],
    ['POST', '/api/products/favorites/toggle', { productId: 1, ...extra }],
    ['POST', '/api/products/1/analyze-image', { ...extra }],
    ['POST', '/api/products/1/generate-thumbnail', { ...extra }],
    ['POST', '/api/products/send-approval-email', { productName: 'p', recipientEmail: 'a@example.com', ...extra }],
    ['POST', '/api/room-planner', { name: 'f', ...extra }],
    ['PUT', '/api/room-planner/1', { name: 'f', ...extra }],
    ['POST', '/api/room-planner/projects', { name: 'f', ...extra }],
    ['POST', '/api/room-planner/import-from-floor-plan', { floorPlanId: 1, ...extra }],
    ['POST', '/api/room-planner/preview-conversion', { floorPlanId: 1, ...extra }],
    ['POST', '/api/room-planner/process-images', { imageUrl: 'https://example.com/i.png', ...extra }],
    ['DELETE', '/api/products/selections/1', extra],
    ['DELETE', '/api/products/samples/1', extra],
    ['DELETE', '/api/room-planner/1', extra],
  ];
  for (const [method, path, payload] of routes) {
    const r = await call('alice', method, path, payload);
    assert.equal(r.status, 400, `${method} ${path}`);
    assert.equal(r.body.error, 'Invalid request body', `${method} ${path}`);
    assert.ok(r.body.issues.some((i) => /sneaky/.test(i.message) || /Unrecognized key/i.test(i.message)), `${method} ${path} names the unknown key`);
  }
});

test('auth: register/login work under row level security and carry the signed tenant', async () => {
  const { call } = ctx;
  const jwt = (await import('jsonwebtoken')).default;
  const bcrypt = (await import('bcryptjs')).default;
  const reg = await call(null, 'POST', '/api/auth/register', { username: 'newuser', password: 'secret1', displayName: 'New User' });
  assert.equal(reg.status, 200);
  assert.equal(jwt.verify(reg.body.token, 'test-secret').org_id, 1);
  assert.equal((await call(null, 'POST', '/api/auth/register', { username: 'newuser', password: 'x' })).status, 400, 'duplicate');
  const login = await call(null, 'POST', '/api/auth/login', { username: 'newuser', password: 'secret1' });
  assert.equal(login.status, 200);
  assert.equal(jwt.verify(login.body.token, 'test-secret').org_id, 1);
  assert.equal((await call(null, 'POST', '/api/auth/login', { username: 'newuser', password: 'nope' })).status, 401);
  assert.equal((await call(null, 'POST', '/api/auth/login', { username: 'ghost', password: 'nope' })).status, 401);

  // a user of another tenant gets that tenant in the token
  await ctx.pg.query(`UPDATE odh_users SET "passwordHash" = $1 WHERE id = 201`, [await bcrypt.hash('bobpw', 4)]);
  const bob = await call(null, 'POST', '/api/auth/login', { username: 'bob', password: 'bobpw' });
  assert.equal(jwt.verify(bob.body.token, 'test-secret').org_id, 2);
  ctx.tokens.bob2 = bob.body.token;
  const me = await fetch(`http://127.0.0.1:${ctx.server.address().port}/api/auth/me`, { headers: { Authorization: `Bearer ${bob.body.token}` } });
  assert.equal((await me.json()).username, 'bob');
});

test('DELETE routes accept an empty body and still delete', async () => {
  const { call, pg } = ctx;
  const project = (await call('alice', 'POST', '/api/room-planner/projects', { name: 'Delete me' })).body;
  const plan = (await call('alice', 'POST', '/api/room-planner', { name: 'Gone', projectId: project.id })).body;
  const selection = (await call('alice', 'POST', '/api/products/selections', { projectId: project.id, selectedPrice: 1 })).body;
  const sample = (await call('alice', 'POST', '/api/products/samples', { name: 'Swatch' })).body;
  for (const path of [`/api/room-planner/${plan.id}`, `/api/products/selections/${selection.id}`, `/api/products/samples/${sample.id}`]) {
    assert.ok([200, 204].includes((await call('alice', 'DELETE', path)).status), path);
    assert.equal((await call('alice', 'DELETE', path)).status, 404, `${path} is gone`);
  }
  assert.equal((await pg.query(`SELECT count(*)::int n FROM oia_floor_plans WHERE id = ${plan.id}`)).rows[0].n, 0);
});
