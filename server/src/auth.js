import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { DEFAULT_ORG_ID } from './schema.js';

// The signing secret must be configured explicitly in production; there is no built-in fallback.
// Outside production a random per-process secret is generated (tokens do not survive a restart).
export function resolveSecret(env = process.env) {
  const configured = typeof env.JWT_SECRET === 'string' ? env.JWT_SECRET.trim() : '';
  if (configured) return configured;
  if (env.NODE_ENV === 'production' || env.VERCEL) {
    throw new Error('JWT_SECRET is required in production. Set it in the environment before starting the server.');
  }
  return crypto.randomBytes(48).toString('hex');
}

const JWT_SECRET = resolveSecret();
const ALGORITHMS = ['HS256'];

// The tenant is signed into the token at login (from the user's own row). Tokens issued before
// tenant keys existed carry no org_id; every pre-existing user belongs to the default tenant, so
// those resolve to it. The tenant is never read from the request body, query or headers.
export function signToken(user) {
  return jwt.sign({ id: user.id, username: user.name, org_id: Number(user.org_id) }, JWT_SECRET, {
    expiresIn: '30d',
    algorithm: 'HS256',
  });
}

// Every secured route requires a verified session: no token, no access.
export const authMiddleware = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const [scheme, token] = header.split(' ');
  if (!/^Bearer$/i.test(scheme || '') || !token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ALGORITHMS });
    const orgId = decoded.org_id === undefined ? DEFAULT_ORG_ID : Number(decoded.org_id);
    req.user = { ...decoded, org_id: orgId };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Unauthenticated endpoints that list public catalog data serve the default tenant only.
export const publicTenant = (req, res, next) => {
  req.user = { id: 0, username: 'public', org_id: DEFAULT_ORG_ID };
  next();
};
