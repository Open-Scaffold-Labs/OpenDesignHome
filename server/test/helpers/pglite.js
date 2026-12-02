// Test helper: in-process Postgres (PGlite) with a pg-compatible facade.
// PGlite is a single connection, so a mutex serialises "clients" the way a pool would.
import path from 'path';
import { fileURLToPath } from 'url';
import { PGlite } from '@electric-sql/pglite';
import { migrateUp, migrateDown } from '../../src/migrator.js';

export const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations');
export const APP_ROLE = 'odh_app';

// Every database created here is tracked so a test file can release them all after each test
// (each PGlite instance holds a WebAssembly heap; unreleased ones exhaust memory in a full run).
const open = new Set();
export async function closeAll() {
  for (const pg of [...open]) {
    open.delete(pg);
    try { await pg.close(); } catch { /* already closed */ }
  }
}

export async function createDb() {
  const pg = new PGlite();
  open.add(pg);
  await pg.exec(`CREATE ROLE ${APP_ROLE} NOLOGIN NOSUPERUSER NOBYPASSRLS`);
  return pg;
}

// Admin connection (superuser): used for migrations and fixture seeding.
export function adminConn(pg) {
  return { exec: (sql) => pg.exec(sql), query: (sql, p) => pg.query(sql, p) };
}

export async function migrate(pg, direction = 'up', opts = {}) {
  const conn = adminConn(pg);
  return direction === 'up' ? migrateUp(conn, MIGRATIONS_DIR, opts) : migrateDown(conn, MIGRATIONS_DIR, opts);
}

export async function grantApp(pg) {
  await pg.exec(`
    GRANT ALL ON ALL TABLES IN SCHEMA public TO ${APP_ROLE};
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO ${APP_ROLE};
    GRANT EXECUTE ON FUNCTION odh_auth_lookup(text) TO ${APP_ROLE};
  `);
}

// pg-compatible backend running as the non-superuser app role (RLS applies).
export function appBackend(pg, { bypassRls = false } = {}) {
  let tail = Promise.resolve();
  const lock = () => {
    let release;
    const next = new Promise((r) => (release = r));
    const prev = tail;
    tail = prev.then(() => next);
    return prev.then(() => release);
  };
  const run = async (sql, params) => {
    const r = await pg.query(sql, params);
    return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
  };
  const asApp = async (fn) => {
    if (bypassRls) return fn();
    await pg.exec(`SET ROLE ${APP_ROLE}`);
    try { return await fn(); } finally { await pg.exec('RESET ROLE'); }
  };
  return {
    // Single statements outside a transaction.
    async query(sql, params) {
      const release = await lock();
      try {
        return await asApp(async () => {
          if (params !== undefined) return run(sql, params);
          // No parameters: may be a multi-statement script (simple query protocol, as with pg).
          const results = await pg.exec(sql);
          const last = results.at(-1) || { rows: [] };
          return { rows: last.rows, rowCount: last.affectedRows ?? last.rows.length };
        });
      } finally { release(); }
    },
    async connect() {
      const release = await lock();
      if (!bypassRls) await pg.exec(`SET ROLE ${APP_ROLE}`);
      return {
        query: (sql, params) => run(sql, params),
        release: async () => { if (!bypassRls) await pg.exec('RESET ROLE'); release(); },
      };
    },
  };
}
