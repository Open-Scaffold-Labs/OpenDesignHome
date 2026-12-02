// Numbered SQL migration runner (library). The CLI wrapper is scripts/migrate.js.
// A "conn" is { exec(sql) } where exec runs one or more statements (no parameters),
// plus { query(sql, params) } returning { rows }. A conn must be a single database connection:
// each migration and its history-table record are sent as ONE script (BEGIN ... COMMIT) so they
// commit together or not at all, and a concurrent runner is excluded by a transaction advisory lock.
import fs from 'fs';
import path from 'path';

export const MIGRATIONS_TABLE = 'odh_schema_migrations';

export function listMigrations(dir) {
  const files = fs.readdirSync(dir);
  const byVersion = new Map();
  for (const f of files) {
    const m = f.match(/^(\d{4})_([a-z0-9_]+)\.(up|down)\.sql$/);
    if (!m) continue;
    const [, version, name, dir_] = m;
    const entry = byVersion.get(version) || { version, name };
    entry[dir_] = path.join(dir, f);
    byVersion.set(version, entry);
  }
  const list = [...byVersion.values()].sort((a, b) => a.version.localeCompare(b.version));
  for (const e of list) {
    if (!e.up || !e.down) throw new Error(`Migration ${e.version}_${e.name} needs both .up.sql and .down.sql`);
  }
  return list;
}

async function ensureTable(conn) {
  await conn.exec(`CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
    version TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
}

export async function appliedVersions(conn) {
  await ensureTable(conn);
  const r = await conn.query(`SELECT version FROM ${MIGRATIONS_TABLE} ORDER BY version`);
  return r.rows.map((x) => x.version);
}

const LOCK_KEY = 727402;

// Versions and names come from file names matching /^\d{4}_[a-z0-9_]+$/ (see listMigrations), so
// they are safe to inline in the script.
async function runAtomically(conn, sql, historySql) {
  try {
    await conn.exec(`BEGIN;\nSELECT pg_advisory_xact_lock(${LOCK_KEY});\n${sql}\n;\n${historySql};\nCOMMIT;`);
  } catch (err) {
    try { await conn.exec('ROLLBACK'); } catch { /* connection already unusable */ }
    throw err;
  }
}

export async function migrateUp(conn, dir, { log = () => {} } = {}) {
  const done = new Set(await appliedVersions(conn));
  const applied = [];
  for (const m of listMigrations(dir)) {
    if (done.has(m.version)) continue;
    log(`up   ${m.version}_${m.name}`);
    try {
      await runAtomically(
        conn,
        fs.readFileSync(m.up, 'utf8'),
        `INSERT INTO ${MIGRATIONS_TABLE} (version, name) VALUES ('${m.version}', '${m.name}')`
      );
    } catch (err) {
      throw new Error(`Migration ${m.version}_${m.name} failed: ${err.message}`);
    }
    applied.push(m.version);
  }
  return applied;
}

export async function migrateDown(conn, dir, { steps = 1, log = () => {} } = {}) {
  const done = new Set(await appliedVersions(conn));
  const targets = listMigrations(dir).filter((m) => done.has(m.version)).reverse().slice(0, steps);
  const reverted = [];
  for (const m of targets) {
    log(`down ${m.version}_${m.name}`);
    try {
      await runAtomically(
        conn,
        fs.readFileSync(m.down, 'utf8'),
        `DELETE FROM ${MIGRATIONS_TABLE} WHERE version = '${m.version}'`
      );
    } catch (err) {
      throw new Error(`Down migration ${m.version}_${m.name} failed: ${err.message}`);
    }
    reverted.push(m.version);
  }
  return reverted;
}
