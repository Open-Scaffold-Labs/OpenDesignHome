import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
// fileURLToPath removed — not compatible with Vercel CJS compilation
import db, { safeError } from './db.js';
import { authMiddleware, publicTenant, signToken } from './auth.js';
import { tenantScope, withTenant } from './tenant.js';
import { ensureSchema, seedCatalog } from './boot.js';
import { DEFAULT_ORG_ID } from './schema.js';
import { body, registerBody, loginBody } from './validation.js';
import challengesRouter from './routes/challenges.js';
import designsRouter from './routes/designs.js';
import voteRouter from './routes/vote.js';
import furnitureRouter from './routes/furniture.js';
import profileRouter from './routes/profile.js';
import leaderboardRouter from './routes/leaderboard.js';
import publicChallengesRouter from './routes/public-challenges.js';
import productsRouter from './routes/products.js';
import roomPlannerRouter from './routes/roomPlanner.js';
import renderer3dRouter from './routes/renderer3d-products.js';
import scoringRouter from './routes/scoring.js';

const app = express();
const PORT = 3029;

// Middleware
app.use(cors());
app.use(express.json());

// Single init promise — awaited by middleware before handling requests.
// Fresh installs get the end-state schema; existing deployments are never altered at boot.
let schemaState = 'unknown';
const dbReady = (async () => {
  schemaState = await ensureSchema();
  if (schemaState === 'ready') await seedCatalog(DEFAULT_ORG_ID);
})().catch((err) => {
  schemaState = 'error';
  console.error('DB init failed:', safeError(err));
});

// Wait for DB init on every request (resolves instantly after first cold start)
app.use(async (req, res, next) => {
  await dbReady;
  if (schemaState !== 'ready') {
    return res.status(503).json({ error: 'Service unavailable: database schema not ready' });
  }
  next();
});

// Auth endpoints
app.post('/api/auth/register', body(registerBody), async (req, res) => {
  const { username, password, displayName } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    // New accounts join the default tenant; the tenant is never taken from the request.
    const user = await withTenant({ orgId: DEFAULT_ORG_ID, userId: 0 }, async (c) => {
      const result = await c.query(
        'INSERT INTO odh_users (org_id, username, "passwordHash", name) VALUES ($1, $2, $3, $4) RETURNING id, org_id, username, name',
        [DEFAULT_ORG_ID, username, hashedPassword, displayName || username]
      );
      return result.rows[0];
    });
    res.json({ token: signToken(user), user: { id: user.id, username: user.name } });
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Username already taken' });
    console.error('Register error:', err.message, err.code || '');
    res.status(400).json({ error: 'Registration failed' });
  }
});

app.post('/api/auth/login', body(loginBody), async (req, res) => {
  const { username, password } = req.body;
  try {
    // Pre-session lookup: the tenant is not known until the user is identified.
    const result = await db.query('SELECT * FROM odh_auth_lookup($1)', [username]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    const user = result.rows[0];
    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    res.json({ token: signToken(user), user: { id: user.id, username: user.name } });
  } catch (err) {
    res.status(500).json({ error: 'Login failed' });
  }
});

app.get('/api/auth/me', authMiddleware, tenantScope, async (req, res) => {
  try {
    const result = await req.tdb.query(
      'SELECT id, username, name FROM odh_users WHERE id = $1 AND org_id = $2',
      [req.tenant.userId, req.tenant.orgId]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// Mount routes (each authenticated route runs inside a tenant scope derived from the session)
const secured = [authMiddleware, tenantScope];
app.use('/api/challenges', ...secured, challengesRouter);
app.use('/api/designs', ...secured, designsRouter);
app.use('/api/vote', ...secured, voteRouter);
app.use('/api/furniture', ...secured, furnitureRouter);
app.use('/api/profile', ...secured, profileRouter);
app.use('/api/leaderboard', ...secured, leaderboardRouter);
app.use('/api/public/challenges', publicTenant, tenantScope, publicChallengesRouter);
app.use('/api/products', ...secured, productsRouter);
app.use('/api/room-planner', ...secured, roomPlannerRouter);
app.use('/api/renderer3d', ...secured, renderer3dRouter);
app.use('/api/scoring', scoringRouter); // No auth required — scoring is stateless

// ── Image proxy (disk cache locally, CDN edge cache on Vercel) ──
const IS_SERVERLESS = !!process.env.VERCEL;
const IMAGE_CACHE_DIR = IS_SERVERLESS ? '/tmp/.image-cache' : path.join(process.cwd(), 'server', '.image-cache');
if (!IS_SERVERLESS && !fs.existsSync(IMAGE_CACHE_DIR)) fs.mkdirSync(IMAGE_CACHE_DIR, { recursive: true });

app.get('/api/image-proxy', (req, res) => {
  const { url, w, h } = req.query;
  if (!url) return res.status(400).json({ error: 'url parameter required' });

  // Allow common image CDNs used by product data
  const allowed = ['images.unsplash.com', 'images.prismic.io', 'www.desousahughes.com', 'desousahughes.com', 'plus.unsplash.com', 'source.unsplash.com'];
  try {
    const parsed = new URL(url);
    if (!allowed.includes(parsed.hostname)) {
      return res.status(403).json({ error: `Domain not allowed: ${parsed.hostname}` });
    }
  } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }

  let targetUrl = url;
  if (w || h) {
    const sep = url.includes('?') ? '&' : '?';
    if (w && h) targetUrl = `${url}${sep}w=${w}&h=${h}`;
    else if (w) targetUrl = `${url}${sep}w=${w}`;
    else targetUrl = `${url}${sep}h=${h}`;
  }

  // Local disk cache (skipped on serverless — Vercel CDN handles caching via Cache-Control)
  if (!IS_SERVERLESS) {
    const hash = crypto.createHash('md5').update(targetUrl).digest('hex');
    const ext = targetUrl.match(/\.(jpg|jpeg|png|webp|gif)/i)?.[1] || 'jpg';
    const cachePath = path.join(IMAGE_CACHE_DIR, `${hash}.${ext}`);
    if (fs.existsSync(cachePath)) {
      const mimeMap = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
      res.setHeader('Content-Type', mimeMap[ext] || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      return fs.createReadStream(cachePath).pipe(res);
    }
  }

  const streamToClient = (sourceRes) => {
    res.setHeader('Content-Type', sourceRes.headers['content-type'] || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=604800');

    if (!IS_SERVERLESS) {
      // Write to disk cache while streaming
      const hash = crypto.createHash('md5').update(targetUrl).digest('hex');
      const ext = targetUrl.match(/\.(jpg|jpeg|png|webp|gif)/i)?.[1] || 'jpg';
      const cachePath = path.join(IMAGE_CACHE_DIR, `${hash}.${ext}`);
      const fileStream = fs.createWriteStream(cachePath);
      sourceRes.pipe(fileStream);
    }
    sourceRes.pipe(res);
  };

  const protocol = targetUrl.startsWith('https') ? https : http;
  protocol.get(targetUrl, { headers: { 'User-Agent': 'OpenDesignHome/1.0' } }, (proxyRes) => {
    if (proxyRes.statusCode >= 300 && proxyRes.statusCode < 400 && proxyRes.headers.location) {
      protocol.get(proxyRes.headers.location, { headers: { 'User-Agent': 'OpenDesignHome/1.0' } }, (rRes) => {
        streamToClient(rRes);
      }).on('error', () => res.status(502).json({ error: 'Upstream error' }));
      return;
    }
    if (proxyRes.statusCode !== 200) {
      return res.status(proxyRes.statusCode).json({ error: 'Upstream error' });
    }
    streamToClient(proxyRes);
  }).on('error', () => res.status(502).json({ error: 'Upstream error' }));
});

// Health check + debug
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`OpenDesign Studio server running on port ${PORT}`);
  });
}

export default app;
