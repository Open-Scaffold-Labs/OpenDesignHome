// End-state schema for FRESH installs only (no application tables present yet).
// Existing deployments are upgraded exclusively through the numbered files in /migrations,
// applied manually with `npm run migrate`. test/schema-parity.test.js asserts that this script
// and the migrations produce the same schema.
// Scope: this app's own tables only (odh_* / oia_*).

export const LATEST_SCHEMA_VERSION = '0003';
export const SCHEMA_VERSIONS = [
  ['0001', 'baseline'],
  ['0002', 'tenant_isolation'],
  ['0003', 'money_cents'],
];
export const DEFAULT_ORG_ID = 1;

export const FRESH_INSTALL_SQL = `
CREATE TABLE odh_orgs (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO odh_orgs (id, slug, name) VALUES (1, 'default', 'Default Organization');
SELECT setval(pg_get_serial_sequence('odh_orgs', 'id'), 1);

CREATE TABLE odh_users (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  username VARCHAR(100) UNIQUE NOT NULL,
  "passwordHash" VARCHAR(255) NOT NULL,
  name VARCHAR(200),
  role VARCHAR(50) DEFAULT 'user',
  created_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT odh_users_org_id_uq UNIQUE (org_id, id)
);

CREATE TABLE odh_furniture (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  seed_key TEXT,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(100) NOT NULL,
  style VARCHAR(100),
  brand VARCHAR(255),
  designer VARCHAR(255),
  collection_name VARCHAR(200),
  material_name VARCHAR(200),
  color_hex VARCHAR(7),
  width_inches DECIMAL(8,2),
  depth_inches DECIMAL(8,2),
  height_inches DECIMAL(8,2),
  price_usd_cents BIGINT CONSTRAINT odh_furniture_price_usd_cents_nonneg CHECK (price_usd_cents >= 0),
  retail_price_cents BIGINT CONSTRAINT odh_furniture_retail_price_cents_nonneg CHECK (retail_price_cents >= 0),
  affiliate_url TEXT,
  source_url TEXT,
  image_url TEXT,
  thumbnail_url TEXT,
  dimensions JSONB DEFAULT '{}',
  colors JSONB DEFAULT '[]',
  tags JSONB DEFAULT '[]',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT odh_furniture_org_seed_key_uq UNIQUE (org_id, seed_key),
  CONSTRAINT odh_furniture_org_id_uq UNIQUE (org_id, id)
);

CREATE TABLE odh_challenges (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  seed_key TEXT,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  room_type VARCHAR(100) NOT NULL,
  difficulty VARCHAR(20) DEFAULT 'casual',
  theme VARCHAR(255),
  constraints JSONB DEFAULT '{}',
  room_template JSONB DEFAULT '{}',
  sponsor_brand VARCHAR(255),
  max_entries INTEGER DEFAULT 1000,
  entry_count INTEGER DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active',
  starts_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMP NOT NULL,
  voting_ends_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT odh_challenges_org_seed_key_uq UNIQUE (org_id, seed_key),
  CONSTRAINT odh_challenges_org_id_uq UNIQUE (org_id, id)
);

CREATE TABLE odh_designs (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  user_id INTEGER,
  challenge_id INTEGER,
  title VARCHAR(255),
  design_data JSONB NOT NULL DEFAULT '{}',
  thumbnail_url TEXT,
  render_url TEXT,
  score DECIMAL(3,2) DEFAULT 0,
  vote_count INTEGER DEFAULT 0,
  rank INTEGER,
  status VARCHAR(20) DEFAULT 'submitted',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT odh_designs_org_id_uq UNIQUE (org_id, id),
  CONSTRAINT odh_designs_challenge_fk FOREIGN KEY (org_id, challenge_id)
    REFERENCES odh_challenges (org_id, id) ON DELETE RESTRICT
);

CREATE TABLE odh_votes (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  voter_id INTEGER,
  design_id INTEGER,
  stars INTEGER NOT NULL CHECK (stars >= 1 AND stars <= 5),
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(voter_id, design_id),
  CONSTRAINT odh_votes_design_fk FOREIGN KEY (org_id, design_id)
    REFERENCES odh_designs (org_id, id) ON DELETE CASCADE
);

CREATE TABLE odh_profiles (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  user_id INTEGER UNIQUE,
  display_name VARCHAR(100),
  bio TEXT,
  avatar_url TEXT,
  reputation INTEGER DEFAULT 0,
  designs_submitted INTEGER DEFAULT 0,
  challenges_won INTEGER DEFAULT 0,
  votes_cast INTEGER DEFAULT 0,
  favorite_style VARCHAR(100),
  badges JSONB DEFAULT '[]',
  is_pro BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE odh_leaderboard (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  user_id INTEGER,
  period VARCHAR(20) NOT NULL,
  period_start DATE NOT NULL,
  score DECIMAL(10,2) DEFAULT 0,
  rank INTEGER,
  designs_count INTEGER DEFAULT 0,
  avg_rating DECIMAL(3,2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_odh_designs_challenge ON odh_designs(challenge_id);
CREATE INDEX idx_odh_designs_user ON odh_designs(user_id);
CREATE INDEX idx_odh_votes_design ON odh_votes(design_id);
CREATE INDEX idx_odh_challenges_status ON odh_challenges(status);

CREATE TABLE oia_vendors (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  name VARCHAR(255) NOT NULL,
  "vendorCode" VARCHAR(50),
  type VARCHAR(50) DEFAULT 'furniture',
  website TEXT,
  "contactEmail" VARCHAR(255),
  "contactPhone" VARCHAR(50),
  notes TEXT,
  status VARCHAR(20) DEFAULT 'active',
  "logoUrl" TEXT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_vendors_org_id_uq UNIQUE (org_id, id)
);

CREATE TABLE oia_products (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  "vendorId" INTEGER,
  name VARCHAR(255) NOT NULL,
  sku VARCHAR(100),
  category VARCHAR(100),
  subcategory VARCHAR(100),
  description TEXT,
  width DECIMAL(8,2),
  depth DECIMAL(8,2),
  height DECIMAL(8,2),
  unit VARCHAR(10) DEFAULT 'inches',
  material VARCHAR(255),
  finish VARCHAR(255),
  color VARCHAR(100),
  "colorHex" VARCHAR(7),
  price_cents BIGINT CONSTRAINT oia_products_price_cents_nonneg CHECK (price_cents >= 0),
  retail_price_cents BIGINT CONSTRAINT oia_products_retail_price_cents_nonneg CHECK (retail_price_cents >= 0),
  "leadTime" VARCHAR(100),
  "imageUrl" TEXT,
  "thumbnailUrl" TEXT,
  "sourceUrl" TEXT,
  dimensions JSONB DEFAULT '{}',
  colors JSONB DEFAULT '[]',
  tags JSONB DEFAULT '[]',
  status VARCHAR(20) DEFAULT 'active',
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_products_org_id_uq UNIQUE (org_id, id),
  CONSTRAINT oia_products_vendor_fk FOREIGN KEY (org_id, "vendorId")
    REFERENCES oia_vendors (org_id, id) ON DELETE RESTRICT
);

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

CREATE TABLE oia_floor_plans (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  "projectId" INTEGER,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  "canvasData" JSONB DEFAULT '{}',
  width DECIMAL(8,2),
  height DECIMAL(8,2),
  unit VARCHAR(10) DEFAULT 'feet',
  thumbnail TEXT,
  status VARCHAR(20) DEFAULT 'draft',
  owner_user_id INTEGER NOT NULL,
  room VARCHAR(100),
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_floor_plans_org_id_uq UNIQUE (org_id, id),
  CONSTRAINT oia_floor_plans_project_fk FOREIGN KEY (org_id, "projectId")
    REFERENCES oia_projects (org_id, id) ON DELETE RESTRICT
);

CREATE TABLE oia_tear_sheets (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  owner_user_id INTEGER NOT NULL,
  "productId" INTEGER,
  name VARCHAR(255),
  room VARCHAR(100),
  notes TEXT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_tear_sheets_org_id_uq UNIQUE (org_id, id),
  CONSTRAINT oia_tear_sheets_product_fk FOREIGN KEY (org_id, "productId")
    REFERENCES oia_products (org_id, id) ON DELETE RESTRICT
);

CREATE TABLE oia_project_tear_sheets (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  "projectId" INTEGER,
  "tearSheetId" INTEGER,
  "furnitureItemId" VARCHAR(100),
  "position3D" JSONB DEFAULT '{}',
  rotation DECIMAL(5,2) DEFAULT 0,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_project_tear_sheets_sheet_fk FOREIGN KEY (org_id, "tearSheetId")
    REFERENCES oia_tear_sheets (org_id, id) ON DELETE CASCADE,
  CONSTRAINT oia_project_tear_sheets_project_fk FOREIGN KEY (org_id, "projectId")
    REFERENCES oia_projects (org_id, id) ON DELETE CASCADE
);

CREATE TABLE oia_favorites (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  owner_user_id INTEGER NOT NULL,
  "productId" INTEGER,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner_user_id, "productId"),
  CONSTRAINT oia_favorites_product_fk FOREIGN KEY (org_id, "productId")
    REFERENCES oia_products (org_id, id) ON DELETE CASCADE
);

CREATE TABLE oia_material_samples (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  "productId" INTEGER,
  name VARCHAR(255),
  material VARCHAR(255),
  finish VARCHAR(255),
  "colorHex" VARCHAR(7),
  "imageUrl" TEXT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_material_samples_product_fk FOREIGN KEY (org_id, "productId")
    REFERENCES oia_products (org_id, id) ON DELETE CASCADE
);

CREATE TABLE oia_activity_log (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  "projectId" INTEGER,
  "userId" INTEGER,
  action VARCHAR(50) NOT NULL,
  "entityType" VARCHAR(50),
  "entityId" TEXT,
  details JSONB DEFAULT '{}',
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_activity_log_project_fk FOREIGN KEY (org_id, "projectId")
    REFERENCES oia_projects (org_id, id) ON DELETE CASCADE
);
CREATE INDEX idx_oia_activity_log_org ON oia_activity_log (org_id);

CREATE TABLE oia_project_selections (
  id SERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES odh_orgs(id) ON DELETE RESTRICT,
  "projectId" INTEGER NOT NULL,
  "productId" INTEGER,
  room VARCHAR(100),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  selected_price_cents BIGINT CONSTRAINT oia_project_selections_selected_price_cents_nonneg CHECK (selected_price_cents >= 0),
  "specStatus" VARCHAR(30) DEFAULT 'specified',
  notes TEXT,
  "selectedDate" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT oia_project_selections_project_fk FOREIGN KEY (org_id, "projectId")
    REFERENCES oia_projects (org_id, id) ON DELETE CASCADE,
  CONSTRAINT oia_project_selections_product_fk FOREIGN KEY (org_id, "productId")
    REFERENCES oia_products (org_id, id) ON DELETE RESTRICT
);
CREATE INDEX idx_oia_project_selections_org ON oia_project_selections (org_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'odh_users', 'odh_furniture', 'odh_challenges', 'odh_designs', 'odh_votes', 'odh_profiles',
    'odh_leaderboard', 'oia_vendors', 'oia_products', 'oia_floor_plans', 'oia_tear_sheets',
    'oia_project_tear_sheets', 'oia_favorites', 'oia_material_samples'
  ] LOOP
    EXECUTE format('CREATE INDEX %I ON %I (org_id)', 'idx_' || t || '_org', t);
  END LOOP;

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

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'odh_auth_lookup_owner') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolsuper) THEN
      RAISE EXCEPTION 'fresh install aborted: role odh_auth_lookup_owner does not exist and "%" cannot create it; create it first (CREATE ROLE odh_auth_lookup_owner NOLOGIN NOSUPERUSER BYPASSRLS)', current_user;
    END IF;
    CREATE ROLE odh_auth_lookup_owner NOLOGIN NOSUPERUSER BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'odh_auth_lookup_owner' AND (rolbypassrls OR rolsuper)) THEN
    RAISE EXCEPTION 'fresh install aborted: role odh_auth_lookup_owner must have BYPASSRLS';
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
`;
