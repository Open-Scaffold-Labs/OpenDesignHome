import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'migrate.js');
const run = (args, env = {}) =>
  spawnSync(process.execPath, [script, ...args], {
    env: { PATH: process.env.PATH, ...env }, // no DATABASE_URL: the runner must refuse before connecting
    encoding: 'utf8',
  });

test('the migration runner refuses to run without explicit approval', () => {
  const r = run(['up']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Refusing to run/);
  assert.match(r.stderr, /--yes-i-have-dales-approval/);
});

test('the migration runner refuses to run in CI even with approval', () => {
  const r = run(['up', '--yes-i-have-dales-approval'], { CI: 'true', DATABASE_URL: 'postgresql://127.0.0.1:1/none' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /CI/);
});

test('approval alone is not enough: a database URL is required', () => {
  const r = run(['status'], { MIGRATE_CONFIRM: 'yes' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /DATABASE_URL is required/);
});
