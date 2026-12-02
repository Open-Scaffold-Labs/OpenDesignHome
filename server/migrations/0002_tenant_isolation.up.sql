-- 0002 data isolation hardening (STD-56 draft).
-- Adds a tenant table (odh_orgs), org_id on every business table, owner_user_id on user-owned
-- tables, composite tenant-safe foreign keys, and row level security keyed on per-request settings.
--
-- Backfill (deterministic): every pre-existing row is assigned to the single default tenant
-- odh_orgs.id = 1 (slug 'default'). Ownerless user-owned rows are assigned to the bootstrap owner,
-- the lowest odh_users.id, or 0 when no user exists. Project ids found on existing floor plans /
-- project tear sheets get an oia_projects row (id preserved, name 'Project <id>').
--
-- Scope: this app's own tables only (odh_* / oia_*).

-- Helper (session-local, vanishes with the connection): drop single-column FKs on a column.
CREATE OR REPLACE FUNCTION pg_temp.odh_drop_fk(p_table regclass, p_column text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.conname FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = p_table AND c.contype = 'f' AND a.attname = p_column
      AND array_length(c.conkey, 1) = 1
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', p_table, r.conname);
  END LOOP;
END $$;

-- ── Tenant table + default tenant ──
CREATE TABLE odh_orgs (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO odh_orgs (id, slug, name) VALUES (1, 'default', 'Default Organization');
SELECT setval(pg_get_serial_sequence('odh_orgs', 'id'), 1);

-- ── org_id on every existing business table ──
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'odh_users', 'odh_furniture', 'odh_challenges', 'odh_designs', 'odh_votes', 'odh_profiles',
    'odh_leaderboard', 'oia_vendors', 'oia_products', 'oia_floor_plans', 'oia_tear_sheets',
    'oia_project_tear_sheets', 'oia_favorites', 'oia_material_samples'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN org_id BIGINT', t);
    EXECUTE format('UPDATE %I SET org_id = 1', t);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN org_id SET NOT NULL', t);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (org_id) REFERENCES odh_orgs(id) ON DELETE RESTRICT', t, t || '_org_fk');
    EXECUTE format('CREATE INDEX %I ON %I (org_id)', 'idx_' || t || '_org', t);
  END LOOP;
END $$;

-- ── Natural keys so seeding is an idempotent upsert (never delete-and-reinsert) ──
ALTER TABLE odh_challenges ADD COLUMN seed_key TEXT;
ALTER TABLE odh_furniture ADD COLUMN seed_key TEXT;

UPDATE odh_challenges c SET seed_key = 'challenge:' || trim(both '-' from lower(regexp_replace(c.title, '[^a-zA-Z0-9]+', '-', 'g')))
WHERE c.id IN (SELECT min(id) FROM odh_challenges GROUP BY org_id, trim(both '-' from lower(regexp_replace(title, '[^a-zA-Z0-9]+', '-', 'g'))));
UPDATE odh_furniture f SET seed_key = 'furniture:' || trim(both '-' from lower(regexp_replace(f.name, '[^a-zA-Z0-9]+', '-', 'g')))
WHERE f.id IN (SELECT min(id) FROM odh_furniture GROUP BY org_id, trim(both '-' from lower(regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g'))));

ALTER TABLE odh_challenges ADD CONSTRAINT odh_challenges_org_seed_key_uq UNIQUE (org_id, seed_key);
ALTER TABLE odh_furniture ADD CONSTRAINT odh_furniture_org_seed_key_uq UNIQUE (org_id, seed_key);

-- ── Owner columns on user-owned tables ──
UPDATE oia_floor_plans SET "createdBy" = COALESCE((SELECT min(id) FROM odh_users), 0) WHERE "createdBy" IS NULL;
ALTER TABLE oia_floor_plans RENAME COLUMN "createdBy" TO owner_user_id;
-- The floor plan routes persist a room label that the baseline table never had.
ALTER TABLE oia_floor_plans ADD COLUMN room VARCHAR(100);
ALTER TABLE oia_floor_plans ALTER COLUMN owner_user_id SET NOT NULL;

UPDATE oia_favorites SET "userId" = COALESCE((SELECT min(id) FROM odh_users), 0) WHERE "userId" IS NULL;
ALTER TABLE oia_favorites RENAME COLUMN "userId" TO owner_user_id;
ALTER TABLE oia_favorites ALTER COLUMN owner_user_id SET NOT NULL;

ALTER TABLE oia_tear_sheets ADD COLUMN owner_user_id INTEGER;
UPDATE oia_tear_sheets SET owner_user_id = COALESCE((SELECT min(id) FROM odh_users), 0);
ALTER TABLE oia_tear_sheets ALTER COLUMN owner_user_id SET NOT NULL;

-- ── New tables referenced by the code but never created ──
CREATE TABLE oia_projects (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  owner_user_id INTEGER NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'active',
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_projects_org_id_uq UNIQUE (org_id, id)
);
CREATE INDEX idx_oia_projects_org ON oia_projects (org_id);

INSERT INTO oia_projects (id, org_id, owner_user_id, name)
SELECT p.pid, 1,
  COALESCE(
    (SELECT f.owner_user_id FROM oia_floor_plans f WHERE f."projectId" = p.pid ORDER BY f.id LIMIT 1),
    (SELECT min(id) FROM odh_users), 0),
  'Project ' || p.pid
FROM (
  SELECT "projectId" AS pid FROM oia_floor_plans WHERE "projectId" IS NOT NULL
  UNION
  SELECT "projectId" FROM oia_project_tear_sheets WHERE "projectId" IS NOT NULL
) p;
SELECT setval(pg_get_serial_sequence('oia_projects', 'id'), COALESCE((SELECT max(id) FROM oia_projects), 0) + 1, false);

CREATE TABLE oia_activity_log (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  "projectId" INTEGER,
  "userId" INTEGER,
  action VARCHAR(50) NOT NULL,
  "entityType" VARCHAR(50),
  "entityId" TEXT,
  details JSONB DEFAULT '{}',
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_oia_activity_log_org ON oia_activity_log (org_id);

CREATE TABLE oia_project_selections (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  "projectId" INTEGER NOT NULL,
  "productId" INTEGER,
  room VARCHAR(100),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  "selectedPrice" DECIMAL(10,2),
  "specStatus" VARCHAR(30) DEFAULT 'specified',
  notes TEXT,
  "selectedDate" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_oia_project_selections_org ON oia_project_selections (org_id);

-- ── Composite uniqueness on parents so children can reference (org_id, id) ──
ALTER TABLE odh_users ADD CONSTRAINT odh_users_org_id_uq UNIQUE (org_id, id);
ALTER TABLE odh_furniture ADD CONSTRAINT odh_furniture_org_id_uq UNIQUE (org_id, id);
ALTER TABLE odh_challenges ADD CONSTRAINT odh_challenges_org_id_uq UNIQUE (org_id, id);
ALTER TABLE odh_designs ADD CONSTRAINT odh_designs_org_id_uq UNIQUE (org_id, id);
ALTER TABLE oia_vendors ADD CONSTRAINT oia_vendors_org_id_uq UNIQUE (org_id, id);
ALTER TABLE oia_products ADD CONSTRAINT oia_products_org_id_uq UNIQUE (org_id, id);
ALTER TABLE oia_floor_plans ADD CONSTRAINT oia_floor_plans_org_id_uq UNIQUE (org_id, id);
ALTER TABLE oia_tear_sheets ADD CONSTRAINT oia_tear_sheets_org_id_uq UNIQUE (org_id, id);

-- ── Composite tenant-safe FKs with deliberate ON DELETE ──
-- User designs are never cascade-deleted by challenge removal.
SELECT pg_temp.odh_drop_fk('odh_designs', 'challenge_id');
ALTER TABLE odh_designs ADD CONSTRAINT odh_designs_challenge_fk
  FOREIGN KEY (org_id, challenge_id) REFERENCES odh_challenges (org_id, id) ON DELETE RESTRICT;

-- Votes follow their design.
SELECT pg_temp.odh_drop_fk('odh_votes', 'design_id');
ALTER TABLE odh_votes ADD CONSTRAINT odh_votes_design_fk
  FOREIGN KEY (org_id, design_id) REFERENCES odh_designs (org_id, id) ON DELETE CASCADE;

SELECT pg_temp.odh_drop_fk('oia_products', 'vendorId');
ALTER TABLE oia_products ADD CONSTRAINT oia_products_vendor_fk
  FOREIGN KEY (org_id, "vendorId") REFERENCES oia_vendors (org_id, id) ON DELETE RESTRICT;

SELECT pg_temp.odh_drop_fk('oia_tear_sheets', 'productId');
ALTER TABLE oia_tear_sheets ADD CONSTRAINT oia_tear_sheets_product_fk
  FOREIGN KEY (org_id, "productId") REFERENCES oia_products (org_id, id) ON DELETE RESTRICT;

SELECT pg_temp.odh_drop_fk('oia_project_tear_sheets', 'tearSheetId');
ALTER TABLE oia_project_tear_sheets ADD CONSTRAINT oia_project_tear_sheets_sheet_fk
  FOREIGN KEY (org_id, "tearSheetId") REFERENCES oia_tear_sheets (org_id, id) ON DELETE CASCADE;
ALTER TABLE oia_project_tear_sheets ADD CONSTRAINT oia_project_tear_sheets_project_fk
  FOREIGN KEY (org_id, "projectId") REFERENCES oia_projects (org_id, id) ON DELETE CASCADE;

SELECT pg_temp.odh_drop_fk('oia_favorites', 'productId');
ALTER TABLE oia_favorites ADD CONSTRAINT oia_favorites_product_fk
  FOREIGN KEY (org_id, "productId") REFERENCES oia_products (org_id, id) ON DELETE CASCADE;

SELECT pg_temp.odh_drop_fk('oia_material_samples', 'productId');
ALTER TABLE oia_material_samples ADD CONSTRAINT oia_material_samples_product_fk
  FOREIGN KEY (org_id, "productId") REFERENCES oia_products (org_id, id) ON DELETE CASCADE;

ALTER TABLE oia_floor_plans ADD CONSTRAINT oia_floor_plans_project_fk
  FOREIGN KEY (org_id, "projectId") REFERENCES oia_projects (org_id, id) ON DELETE RESTRICT;

ALTER TABLE oia_project_selections ADD CONSTRAINT oia_project_selections_project_fk
  FOREIGN KEY (org_id, "projectId") REFERENCES oia_projects (org_id, id) ON DELETE CASCADE;
ALTER TABLE oia_project_selections ADD CONSTRAINT oia_project_selections_product_fk
  FOREIGN KEY (org_id, "productId") REFERENCES oia_products (org_id, id) ON DELETE RESTRICT;

ALTER TABLE oia_activity_log ADD CONSTRAINT oia_activity_log_project_fk
  FOREIGN KEY (org_id, "projectId") REFERENCES oia_projects (org_id, id) ON DELETE CASCADE;

-- ── Row level security ──
-- Per-request settings (set with set_config(..., true) inside a transaction):
--   app.org_id   tenant derived server-side from the authenticated session
--   app.user_id  authenticated user (used by owner policies)
-- With no setting present the policies match no rows.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'odh_users', 'odh_furniture', 'odh_challenges', 'odh_designs', 'odh_votes', 'odh_profiles',
    'odh_leaderboard', 'oia_vendors', 'oia_products', 'oia_project_tear_sheets',
    'oia_material_samples', 'oia_activity_log', 'oia_project_selections'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY odh_tenant_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::bigint)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::bigint)$p$, t);
  END LOOP;

  -- User-owned tables: tenant AND owner.
  FOREACH t IN ARRAY ARRAY['oia_projects', 'oia_floor_plans', 'oia_tear_sheets', 'oia_favorites'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY odh_owner_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::bigint
             AND owner_user_id = NULLIF(current_setting('app.user_id', true), '')::integer)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::bigint
             AND owner_user_id = NULLIF(current_setting('app.user_id', true), '')::integer)$p$, t);
  END LOOP;
END $$;

ALTER TABLE odh_orgs ENABLE ROW LEVEL SECURITY;
ALTER TABLE odh_orgs FORCE ROW LEVEL SECURITY;
CREATE POLICY odh_tenant_isolation ON odh_orgs
  USING (id = NULLIF(current_setting('app.org_id', true), '')::bigint)
  WITH CHECK (id = NULLIF(current_setting('app.org_id', true), '')::bigint);

-- Pre-session credential lookup: the tenant is not known until the user is identified, so login
-- resolves the user through a narrow definer function instead of widening the users policy.
-- The function is owned by a dedicated NOLOGIN role that bypasses row level security (a plain
-- owner would itself be filtered by the forced policies and find no rows) and holds nothing but
-- SELECT on odh_users. Execute is revoked from PUBLIC; grant it to the application role.
-- Creating the role needs a superuser; otherwise an administrator creates it beforehand:
--   CREATE ROLE odh_auth_lookup_owner NOLOGIN NOSUPERUSER BYPASSRLS;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'odh_auth_lookup_owner') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper) THEN
      RAISE EXCEPTION 'migration 0002 aborted: role odh_auth_lookup_owner does not exist and "%" cannot create it; create it first (CREATE ROLE odh_auth_lookup_owner NOLOGIN NOSUPERUSER BYPASSRLS)', current_user;
    END IF;
    CREATE ROLE odh_auth_lookup_owner NOLOGIN NOSUPERUSER BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'odh_auth_lookup_owner' AND (rolbypassrls OR rolsuper)) THEN
    RAISE EXCEPTION 'migration 0002 aborted: role odh_auth_lookup_owner must have BYPASSRLS';
  END IF;
END $$;

GRANT SELECT ON odh_users TO odh_auth_lookup_owner;

CREATE FUNCTION odh_auth_lookup(p_username text)
RETURNS TABLE (id integer, org_id bigint, username varchar, name varchar, "passwordHash" varchar)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.org_id, u.username, u.name, u."passwordHash" FROM odh_users u WHERE u.username = p_username
$$;

DO $$
DECLARE had_create boolean := has_schema_privilege('odh_auth_lookup_owner', 'public', 'CREATE');
BEGIN
  -- Ownership transfer needs CREATE on the schema for the new owner; grant it only for this statement.
  IF NOT had_create THEN EXECUTE 'GRANT CREATE ON SCHEMA public TO odh_auth_lookup_owner'; END IF;
  ALTER FUNCTION odh_auth_lookup(text) OWNER TO odh_auth_lookup_owner;
  IF NOT had_create THEN EXECUTE 'REVOKE CREATE ON SCHEMA public FROM odh_auth_lookup_owner'; END IF;
END $$;
REVOKE ALL ON FUNCTION odh_auth_lookup(text) FROM PUBLIC;

DROP FUNCTION pg_temp.odh_drop_fk(regclass, text);
