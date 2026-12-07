// Startup: fresh-install bootstrap and idempotent catalog seeding.
//
// - Fresh install (no application tables yet): creates the end-state schema in one transaction.
// - Existing deployment: never alters the schema. If numbered migrations are pending the app reports
//   'migration-pending' and refuses requests; migrations are applied manually with `npm run migrate`.
// - Seeding is upsert-by-natural-key (DO NOTHING on conflict). It never deletes rows.
import db from './db.js';
import { withTenant } from './tenant.js';
import { dollarsToCents } from './money.js';
import { FRESH_INSTALL_SQL, SCHEMA_VERSIONS, LATEST_SCHEMA_VERSION, DEFAULT_ORG_ID } from './schema.js';
import { FURNITURE_SEED, CHALLENGE_SEED } from './seeds.js';

export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const MIGRATIONS_DDL = `CREATE TABLE IF NOT EXISTS odh_schema_migrations (
  version TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);`;

// Every relation this app owns. Boot bootstraps only when none of them exist; any one of them
// (including a lone migrations table) means the database is not empty and is left untouched.
const APP_TABLES_SQL = `SELECT count(*)::int AS n FROM pg_class c
  WHERE c.relnamespace = current_schema()::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
    AND (c.relname LIKE 'odh\\_%' OR c.relname LIKE 'oia\\_%')`;

const MIGRATE_HINT =
  'Apply the numbered migrations with the confirmed runner (npm run migrate -- up --yes-i-have-dales-approval) ' +
  'after approval. The server never alters an existing schema at boot.';

export async function ensureSchema() {
  const probe = await db.query(APP_TABLES_SQL);
  if (probe.rows[0].n === 0) {
    // Truly empty database: create the end-state schema and record versions in one implicit
    // transaction. The advisory lock and the in-script re-check keep two cold starts from racing.
    const versions = SCHEMA_VERSIONS.map(([v, n]) => `('${v}', '${n}')`).join(', ');
    await db.query(
      `SELECT pg_advisory_xact_lock(727401);
DO $guard$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = current_schema()::regnamespace
      AND c.relkind IN ('r', 'p', 'v', 'm', 'f') AND (c.relname LIKE 'odh\\_%' OR c.relname LIKE 'oia\\_%')) THEN
    RAISE EXCEPTION 'database is no longer empty; refusing to bootstrap';
  END IF;
END $guard$;
${FRESH_INSTALL_SQL}\n${MIGRATIONS_DDL}\nINSERT INTO odh_schema_migrations (version, name) VALUES ${versions};`
    );
    console.log('Fresh install: schema created at version', LATEST_SCHEMA_VERSION);
    return 'ready';
  }

  // Existing database: read-only checks, never DDL.
  const found = await db.query(`SELECT to_regclass('public.odh_schema_migrations') AS migrations`);
  let current = null;
  if (found.rows[0].migrations) {
    const r = await db.query('SELECT max(version) AS v FROM odh_schema_migrations');
    current = r.rows[0].v;
  }
  if (current !== LATEST_SCHEMA_VERSION) {
    console.error(`Schema version ${current ?? 'unversioned'} != ${LATEST_SCHEMA_VERSION}. ${MIGRATE_HINT}`);
    return 'migration-pending';
  }
  return 'ready';
}

export async function seedCatalog(orgId = DEFAULT_ORG_ID) {
  await withTenant({ orgId, userId: 0 }, async (c) => {
    const challenges = await c.query(
      `SELECT count(*)::int AS n FROM odh_challenges WHERE org_id = $1 AND seed_key = ANY($2)`,
      [orgId, CHALLENGE_SEED.map((x) => `challenge:${slug(x[0])}`)]
    );
    if (challenges.rows[0].n < CHALLENGE_SEED.length) {
      const day = 24 * 60 * 60 * 1000;
      for (const [title, description, room_type, difficulty, theme, days] of CHALLENGE_SEED) {
        await c.query(
          `INSERT INTO odh_challenges (org_id, seed_key, title, description, room_type, difficulty, theme, ends_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (org_id, seed_key) DO NOTHING`,
          [orgId, `challenge:${slug(title)}`, title, description, room_type, difficulty, theme, new Date(Date.now() + days * day)]
        );
      }
    }

    const furniture = await c.query(
      `SELECT count(*)::int AS n FROM odh_furniture WHERE org_id = $1 AND seed_key = ANY($2)`,
      [orgId, FURNITURE_SEED.map((x) => `furniture:${slug(x.name)}`)]
    );
    if (furniture.rows[0].n < FURNITURE_SEED.length) {
      for (const item of FURNITURE_SEED) {
        await c.query(
          `INSERT INTO odh_furniture (org_id, seed_key, name, category, style, brand, designer, collection_name,
             material_name, color_hex, width_inches, depth_inches, height_inches, price_usd_cents,
             retail_price_cents, image_url, tags, is_active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,true)
           ON CONFLICT (org_id, seed_key) DO NOTHING`,
          [
            orgId, `furniture:${slug(item.name)}`, item.name, item.category, item.style, item.brand, item.designer,
            item.collection, item.material, item.color, item.w, item.d, item.h,
            dollarsToCents(item.price), dollarsToCents(item.retail), item.img, JSON.stringify(item.tags),
          ]
        );
      }
    }
  });
}
