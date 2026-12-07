-- 0001 baseline: the schema as it existed before data isolation hardening.
-- Every statement is IF NOT EXISTS so applying this to an existing deployment is a no-op.
-- Scope: this app's own tables only (odh_* and oia_* prefixes).

CREATE TABLE IF NOT EXISTS odh_users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(100) UNIQUE NOT NULL,
  "passwordHash" VARCHAR(255) NOT NULL,
  name VARCHAR(200),
  role VARCHAR(50) DEFAULT 'user',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS odh_furniture (
  id SERIAL PRIMARY KEY,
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
  price_usd DECIMAL(10,2),
  retail_price DECIMAL(10,2),
  affiliate_url TEXT,
  source_url TEXT,
  image_url TEXT,
  thumbnail_url TEXT,
  dimensions JSONB DEFAULT '{}',
  colors JSONB DEFAULT '[]',
  tags JSONB DEFAULT '[]',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS odh_challenges (
  id SERIAL PRIMARY KEY,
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
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS odh_designs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER,
  challenge_id INTEGER REFERENCES odh_challenges(id) ON DELETE CASCADE,
  title VARCHAR(255),
  design_data JSONB NOT NULL DEFAULT '{}',
  thumbnail_url TEXT,
  render_url TEXT,
  score DECIMAL(3,2) DEFAULT 0,
  vote_count INTEGER DEFAULT 0,
  rank INTEGER,
  status VARCHAR(20) DEFAULT 'submitted',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS odh_votes (
  id SERIAL PRIMARY KEY,
  voter_id INTEGER,
  design_id INTEGER REFERENCES odh_designs(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK (stars >= 1 AND stars <= 5),
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(voter_id, design_id)
);

CREATE TABLE IF NOT EXISTS odh_profiles (
  id SERIAL PRIMARY KEY,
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

CREATE TABLE IF NOT EXISTS odh_leaderboard (
  id SERIAL PRIMARY KEY,
  user_id INTEGER,
  period VARCHAR(20) NOT NULL,
  period_start DATE NOT NULL,
  score DECIMAL(10,2) DEFAULT 0,
  rank INTEGER,
  designs_count INTEGER DEFAULT 0,
  avg_rating DECIMAL(3,2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_odh_designs_challenge ON odh_designs(challenge_id);
CREATE INDEX IF NOT EXISTS idx_odh_designs_user ON odh_designs(user_id);
CREATE INDEX IF NOT EXISTS idx_odh_votes_design ON odh_votes(design_id);
CREATE INDEX IF NOT EXISTS idx_odh_challenges_status ON odh_challenges(status);

CREATE TABLE IF NOT EXISTS oia_vendors (
  id SERIAL PRIMARY KEY,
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
  "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oia_products (
  id SERIAL PRIMARY KEY,
  "vendorId" INTEGER REFERENCES oia_vendors(id),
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
  price DECIMAL(10,2),
  "retailPrice" DECIMAL(10,2),
  "leadTime" VARCHAR(100),
  "imageUrl" TEXT,
  "thumbnailUrl" TEXT,
  "sourceUrl" TEXT,
  dimensions JSONB DEFAULT '{}',
  colors JSONB DEFAULT '[]',
  tags JSONB DEFAULT '[]',
  status VARCHAR(20) DEFAULT 'active',
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oia_floor_plans (
  id SERIAL PRIMARY KEY,
  "projectId" INTEGER,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  "canvasData" JSONB DEFAULT '{}',
  width DECIMAL(8,2),
  height DECIMAL(8,2),
  unit VARCHAR(10) DEFAULT 'feet',
  thumbnail TEXT,
  status VARCHAR(20) DEFAULT 'draft',
  "createdBy" INTEGER,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oia_tear_sheets (
  id SERIAL PRIMARY KEY,
  "productId" INTEGER REFERENCES oia_products(id),
  name VARCHAR(255),
  room VARCHAR(100),
  notes TEXT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oia_project_tear_sheets (
  id SERIAL PRIMARY KEY,
  "projectId" INTEGER,
  "tearSheetId" INTEGER REFERENCES oia_tear_sheets(id),
  "furnitureItemId" VARCHAR(100),
  "position3D" JSONB DEFAULT '{}',
  rotation DECIMAL(5,2) DEFAULT 0,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oia_favorites (
  id SERIAL PRIMARY KEY,
  "userId" INTEGER,
  "productId" INTEGER REFERENCES oia_products(id),
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("userId", "productId")
);

CREATE TABLE IF NOT EXISTS oia_material_samples (
  id SERIAL PRIMARY KEY,
  "productId" INTEGER REFERENCES oia_products(id),
  name VARCHAR(255),
  material VARCHAR(255),
  finish VARCHAR(255),
  "colorHex" VARCHAR(7),
  "imageUrl" TEXT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
