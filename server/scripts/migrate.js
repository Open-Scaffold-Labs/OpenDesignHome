#!/usr/bin/env node
// Usage: npm run migrate -- <up|down|status> [--steps N] --yes-i-have-dales-approval
//        (or MIGRATE_CONFIRM=yes). Never invoked at boot or by CI; refuses to run without approval.
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { describeDbTarget, safeError } from '../src/db.js';
import { migrateUp, migrateDown, appliedVersions, listMigrations } from '../src/migrator.js';

const args = process.argv.slice(2);
const cmd = args.find((a) => !a.startsWith('--')) || 'status';
const approved = args.includes('--yes-i-have-dales-approval') || process.env.MIGRATE_CONFIRM === 'yes';

if (!approved) {
  console.error('Refusing to run: migrations change the database schema and need explicit approval.');
  console.error('Re-run with --yes-i-have-dales-approval (or MIGRATE_CONFIRM=yes) once approved.');
  process.exit(2);
}
if (process.env.CI) {
  console.error('Refusing to run migrations from CI.');
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required.');
  process.exit(2);
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.VERCEL || process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});
const conn = { exec: (sql) => client.query(sql), query: (sql, p) => client.query(sql, p) };

try {
  console.log(`Target database: ${describeDbTarget()}`);
  await client.connect();
  if (cmd === 'up') {
    const done = await migrateUp(conn, dir, { log: console.log });
    console.log(done.length ? `Applied: ${done.join(', ')}` : 'Nothing to apply.');
  } else if (cmd === 'down') {
    const i = args.indexOf('--steps');
    const steps = i >= 0 ? parseInt(args[i + 1], 10) || 1 : 1;
    const done = await migrateDown(conn, dir, { steps, log: console.log });
    console.log(done.length ? `Reverted: ${done.join(', ')}` : 'Nothing to revert.');
  } else if (cmd === 'status') {
    const done = new Set(await appliedVersions(conn));
    for (const m of listMigrations(dir)) console.log(`${done.has(m.version) ? 'applied' : 'pending'}  ${m.version}_${m.name}`);
  } else {
    console.error(`Unknown command: ${cmd}`);
    process.exitCode = 2;
  }
} catch (err) {
  console.error(safeError(err));
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
