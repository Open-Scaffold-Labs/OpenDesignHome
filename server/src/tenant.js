// Tenant scoping: the tenant (org) and user come from the authenticated session (req.user, set by
// the auth middleware from the signed token), never from the request body or query string.
// Every query runs inside a transaction that sets the per-request settings the row level
// security policies read (app.org_id, app.user_id); routes additionally filter on org_id so the
// app-layer guard holds even when the connecting role bypasses row level security.
import db from './db.js';

export function tenantOf(req) {
  const orgId = Number(req.user?.org_id);
  const userId = Number(req.user?.id);
  if (!Number.isSafeInteger(orgId) || orgId <= 0 || !Number.isSafeInteger(userId) || userId < 0) {
    const err = new Error('Missing tenant context');
    err.status = 401;
    throw err;
  }
  return { orgId, userId };
}

export async function withTenant({ orgId, userId }, fn) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.org_id', $1, true), set_config('app.user_id', $2, true)", [
      String(orgId),
      String(userId),
    ]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* connection already unusable */ }
    throw err;
  } finally {
    await client.release();
  }
}

// Express middleware: attaches req.tenant and req.tdb after authentication.
//   req.tdb.query(sql, params)  one statement in a tenant-scoped transaction
//   req.tdb.tx(fn)              several statements in one tenant-scoped transaction (fn gets a client)
export function tenantScope(req, res, next) {
  try {
    const tenant = tenantOf(req);
    req.tenant = tenant;
    req.tdb = {
      query: (sql, params) => withTenant(tenant, (c) => c.query(sql, params)),
      tx: (fn) => withTenant(tenant, fn),
    };
    next();
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
}
