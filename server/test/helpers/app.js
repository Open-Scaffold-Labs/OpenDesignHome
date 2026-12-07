// Boots the real Express app against an in-process Postgres running as a non-superuser role.
import http from 'node:http';
import { createDb, migrate, grantApp, appBackend } from './pglite.js';

export async function startApp({ migrateFirst = true, seedOrgs = true, bypassRls = false } = {}) {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-secret';
  const pg = await createDb();
  if (migrateFirst) await migrate(pg, 'up');
  await grantApp(pg);
  if (migrateFirst && seedOrgs) {
    await pg.exec(`
      INSERT INTO odh_orgs (id, slug, name) VALUES (2, 'org-b', 'Org B');
      INSERT INTO odh_users (id, org_id, username, "passwordHash", name) VALUES
        (101, 1, 'alice', 'x', 'Alice'), (102, 1, 'amy', 'x', 'Amy'), (201, 2, 'bob', 'x', 'Bob');
    `);
  }
  const { default: db } = await import('../../src/db.js');
  db.setBackend(appBackend(pg, { bypassRls }));
  const { default: app } = await import('../../src/index.js');
  const { signToken } = await import('../../src/auth.js');
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const tokens = {
    alice: signToken({ id: 101, name: 'Alice', org_id: 1 }),
    amy: signToken({ id: 102, name: 'Amy', org_id: 1 }),
    bob: signToken({ id: 201, name: 'Bob', org_id: 2 }),
  };
  const call = async (who, method, path, payload) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${tokens[who]}` } : {}) },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
    return { status: res.status, body: json };
  };
  return { pg, server, call, tokens, close: () => new Promise((r) => server.close(r)) };
}
