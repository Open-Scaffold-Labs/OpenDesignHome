import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import { startApp } from './helpers/app.js';
import { describeDbTarget, safeError } from '../src/db.js';

const authModule = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'auth.js');

let ctx;
const fx = {};
before(async () => {
  ctx = await startApp();
  const { call } = ctx;
  fx.project = (await call('alice', 'POST', '/api/room-planner/projects', { name: 'Private project' })).body;
  fx.plan = (await call('alice', 'POST', '/api/room-planner', { name: 'Private plan', projectId: fx.project.id, canvasData: { walls: [1] } })).body;
});
after(async () => {
  await ctx?.close();
  await ctx?.pg.close();
});

const rawCall = async (method, path_, headers = {}, payload) => {
  const res = await fetch(`http://127.0.0.1:${ctx.server.address().port}${path_}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  return res.status;
};

test('secured routes answer 401 without a session', async () => {
  const reads = [
    '/api/auth/me', '/api/challenges', '/api/designs/my', '/api/furniture', '/api/profile', '/api/leaderboard',
    '/api/products', '/api/products/vendors', '/api/products/selections', '/api/products/favorites',
    '/api/room-planner', '/api/room-planner/projects', `/api/room-planner/${fx.plan.id}`,
    `/api/renderer3d/project/${fx.project.id}/products`,
  ];
  for (const p of reads) assert.equal(await rawCall('GET', p), 401, `GET ${p}`);
  assert.equal(await rawCall('POST', '/api/room-planner', {}, { name: 'anon plan' }), 401);
  assert.equal(await rawCall('PUT', `/api/room-planner/${fx.plan.id}`, {}, { name: 'overwritten' }), 401);
  assert.equal(await rawCall('DELETE', `/api/room-planner/${fx.plan.id}`), 401);
});

test('an unauthenticated caller cannot read or change a private floor plan', async () => {
  const { call, pg } = ctx;
  await rawCall('PUT', `/api/room-planner/${fx.plan.id}`, {}, { name: 'overwritten' });
  await rawCall('DELETE', `/api/room-planner/${fx.plan.id}`);
  const row = (await pg.query(`SELECT name FROM oia_floor_plans WHERE id = ${fx.plan.id}`)).rows;
  assert.deepEqual(row, [{ name: 'Private plan' }]);
  assert.equal((await call('alice', 'GET', `/api/room-planner/${fx.plan.id}`)).body.name, 'Private plan');
});

test('malformed or wrongly signed credentials are rejected', async () => {
  const claims = { id: 101, username: 'Alice', org_id: 1 };
  const bad = {
    'wrong secret': jwt.sign(claims, 'not-the-secret'),
    'token signed with some other key': jwt.sign(claims, 'not-the-configured-secret'),
    'unsigned (alg none)': `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.`,
    garbage: 'not.a.token',
  };
  for (const [label, token] of Object.entries(bad)) {
    assert.equal(await rawCall('GET', '/api/room-planner', { Authorization: `Bearer ${token}` }), 401, label);
  }
  assert.equal(await rawCall('GET', '/api/room-planner', { Authorization: 'Bearer' }), 401, 'no token after scheme');
  assert.equal(await rawCall('GET', '/api/room-planner', { Authorization: `Basic ${ctx.tokens.alice}` }), 401, 'wrong scheme');
  assert.equal(await rawCall('GET', '/api/room-planner', { Authorization: `Bearer ${ctx.tokens.alice}` }), 200);
});

test('a token cannot select another tenant through the request', async () => {
  const { call } = ctx;
  assert.deepEqual((await call('bob', 'GET', '/api/room-planner?org_id=1&owner_user_id=101')).body, []);
  const forged = jwt.sign({ id: 201, username: 'Bob', org_id: 1 }, 'guess');
  assert.equal(await rawCall('GET', '/api/room-planner', { Authorization: `Bearer ${forged}`, 'x-org-id': '1' }), 401);
});

test('the signing secret has no fallback: required in production, random elsewhere', async () => {
  const { resolveSecret } = await import('../src/auth.js');
  assert.throws(() => resolveSecret({ NODE_ENV: 'production' }), /JWT_SECRET is required in production/);
  assert.throws(() => resolveSecret({ NODE_ENV: 'production', JWT_SECRET: '   ' }), /JWT_SECRET is required/);
  assert.throws(() => resolveSecret({ VERCEL: '1' }), /JWT_SECRET is required/);
  assert.equal(resolveSecret({ NODE_ENV: 'production', JWT_SECRET: 'configured' }), 'configured');
  const a = resolveSecret({ NODE_ENV: 'development' });
  const b = resolveSecret({ NODE_ENV: 'development' });
  assert.match(a, /^[0-9a-f]{96}$/);
  assert.notEqual(a, b, 'generated per process, not a constant');
  assert.notEqual(a, 'your-shared-secret-key');
});

test('the server refuses to start in production without a signing secret', () => {
  const run = (env) =>
    spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(authModule)}); console.log('started')`], {
      env: { PATH: process.env.PATH, ...env },
      encoding: 'utf8',
    });
  const refused = run({ NODE_ENV: 'production' });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /JWT_SECRET is required in production/);
  assert.doesNotMatch(refused.stdout, /started/);
  const ok = run({ NODE_ENV: 'production', JWT_SECRET: 'configured-for-test' });
  assert.equal(ok.status, 0);
  assert.doesNotMatch(ok.stdout + ok.stderr, /configured-for-test/);
  const dev = run({ NODE_ENV: 'development' });
  assert.equal(dev.status, 0);
  assert.match(dev.stdout, /started/);
  assert.doesNotMatch(dev.stdout + dev.stderr, /[0-9a-f]{64}/, 'a generated secret is never printed');
});

test('log helpers never reveal connection credentials', () => {
  const url = 'postgresql://app_user:S3cr3t%40pw@db.example.test:6543/appdb?sslmode=require';
  const target = describeDbTarget(url);
  assert.equal(target, 'db.example.test:6543/appdb');
  for (const needle of ['S3cr3t', 'app_user', 'sslmode']) assert.ok(!target.includes(needle), needle);
  assert.equal(describeDbTarget('not a url'), 'unparseable DATABASE_URL');

  process.env.DATABASE_URL = url;
  try {
    const err = Object.assign(new Error(`could not connect using ${url}`), { code: 'ECONNREFUSED' });
    const logged = safeError(err);
    assert.ok(!logged.includes('S3cr3t') && !logged.includes(url));
    assert.match(logged, /ECONNREFUSED/);
  } finally {
    delete process.env.DATABASE_URL;
  }
});
