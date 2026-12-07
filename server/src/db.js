import pkg from 'pg';
const { Pool } = pkg;

const isProduction = !!process.env.VERCEL || process.env.NODE_ENV === 'production';

// Logging helpers: a connection string can carry a password, so it is never logged. At most the
// host, port and database name are reported, and errors are reduced to their message and code.
export function describeDbTarget(url = process.env.DATABASE_URL) {
  if (!url) return 'default local database';
  try {
    const u = new URL(url);
    return `${u.hostname || 'localhost'}:${u.port || '5432'}/${decodeURIComponent(u.pathname.replace(/^\//, ''))}`;
  } catch {
    return 'unparseable DATABASE_URL';
  }
}

export function safeError(err) {
  const secret = process.env.DATABASE_URL;
  let message = String(err?.message ?? err);
  if (secret) message = message.split(secret).join('[redacted]');
  return `${message}${err?.code ? ` (${err.code})` : ''}`;
}

// The pool is created lazily so that tests can install an in-process backend and never open a
// network connection. Under NODE_ENV=test a real pool is refused outright.
let backend = null;

function getBackend() {
  if (backend) return backend;
  if (process.env.NODE_ENV === 'test') {
    throw new Error('No test database backend installed (db.setBackend)');
  }
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://localhost:5432/openfirehouse',
    ssl: isProduction ? { rejectUnauthorized: false } : false,
  });
  pool.on('error', (err) => {
    console.error('Unexpected error on idle client:', safeError(err));
  });
  backend = pool;
  return backend;
}

const db = {
  query: (...args) => getBackend().query(...args),
  connect: (...args) => getBackend().connect(...args),
  setBackend(b) {
    backend = b;
  },
};

export default db;
