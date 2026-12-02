-- Reverses 0002: restores the baseline shape (single-column FKs with their original ON DELETE rules,
-- no tenant keys, no owner renames, no RLS).
--
-- Safety: this rollback only runs when nothing but baseline-equivalent data would be lost. It
-- aborts (RAISE EXCEPTION, nothing is changed) when any of the following exist:
--   * rows in oia_project_selections or oia_activity_log (tables created by 0002),
--   * projects other than the placeholders 0002 derived from existing project ids,
--   * tenants other than the default one, or rows belonging to a non-default tenant,
--   * floor plans carrying a room label (column added by 0002).
-- Export or remove that data first, then re-run. The row counts need the migration role to see
-- every row, so the role must be a superuser or have BYPASSRLS (forced RLS would hide rows).

DO $$
DECLARE t text; n bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'migration 0002 rollback aborted: role "%" must be a superuser or have BYPASSRLS so the data checks can see every row', current_user;
  END IF;

  FOREACH t IN ARRAY ARRAY['oia_project_selections', 'oia_activity_log'] LOOP
    EXECUTE format('SELECT count(*) FROM %I', t) INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION 'migration 0002 rollback aborted: % holds % row(s) that the rollback would discard; export or remove them first', t, n;
    END IF;
  END LOOP;

  SELECT count(*) INTO n FROM oia_projects p
  WHERE NOT (p.org_id = 1 AND p.name = 'Project ' || p.id AND p.description IS NULL);
  IF n > 0 THEN
    RAISE EXCEPTION 'migration 0002 rollback aborted: oia_projects holds % project(s) that the rollback would discard; export or remove them first', n;
  END IF;

  SELECT count(*) INTO n FROM odh_orgs WHERE NOT (id = 1 AND slug = 'default');
  IF n > 0 THEN
    RAISE EXCEPTION 'migration 0002 rollback aborted: % non-default tenant(s) exist; the rollback would discard them', n;
  END IF;

  FOREACH t IN ARRAY ARRAY[
    'odh_users', 'odh_furniture', 'odh_challenges', 'odh_designs', 'odh_votes', 'odh_profiles',
    'odh_leaderboard', 'oia_vendors', 'oia_products', 'oia_floor_plans', 'oia_tear_sheets',
    'oia_project_tear_sheets', 'oia_favorites', 'oia_material_samples'
  ] LOOP
    EXECUTE format('SELECT count(*) FROM %I WHERE org_id <> 1', t) INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION 'migration 0002 rollback aborted: % holds % row(s) of a non-default tenant; the rollback would merge tenants', t, n;
    END IF;
  END LOOP;

  SELECT count(*) INTO n FROM oia_floor_plans WHERE room IS NOT NULL;
  IF n > 0 THEN
    RAISE EXCEPTION 'migration 0002 rollback aborted: % floor plan(s) carry a room label that the rollback would discard', n;
  END IF;
END $$;

-- The lookup function is dropped and its only grant revoked. The NOLOGIN role itself is cluster
-- wide, holds no other privileges and is left in place (it may be shared across databases).
DROP FUNCTION IF EXISTS odh_auth_lookup(text);
REVOKE SELECT ON odh_users FROM odh_auth_lookup_owner;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'odh_users', 'odh_furniture', 'odh_challenges', 'odh_designs', 'odh_votes', 'odh_profiles',
    'odh_leaderboard', 'oia_vendors', 'oia_products', 'oia_floor_plans', 'oia_tear_sheets',
    'oia_project_tear_sheets', 'oia_favorites', 'oia_material_samples'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS odh_tenant_isolation ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS odh_owner_isolation ON %I', t);
    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- Tables created by 0002 (dropping them removes their FKs and policies).
DROP TABLE oia_activity_log;
DROP TABLE oia_project_selections;

-- Composite FKs out.
ALTER TABLE odh_designs DROP CONSTRAINT odh_designs_challenge_fk;
ALTER TABLE odh_votes DROP CONSTRAINT odh_votes_design_fk;
ALTER TABLE oia_products DROP CONSTRAINT oia_products_vendor_fk;
ALTER TABLE oia_tear_sheets DROP CONSTRAINT oia_tear_sheets_product_fk;
ALTER TABLE oia_project_tear_sheets DROP CONSTRAINT oia_project_tear_sheets_sheet_fk;
ALTER TABLE oia_project_tear_sheets DROP CONSTRAINT oia_project_tear_sheets_project_fk;
ALTER TABLE oia_favorites DROP CONSTRAINT oia_favorites_product_fk;
ALTER TABLE oia_material_samples DROP CONSTRAINT oia_material_samples_product_fk;
ALTER TABLE oia_floor_plans DROP CONSTRAINT oia_floor_plans_project_fk;
DROP TABLE oia_projects;

-- Original single-column FKs (names match what the baseline created).
ALTER TABLE odh_designs ADD CONSTRAINT odh_designs_challenge_id_fkey
  FOREIGN KEY (challenge_id) REFERENCES odh_challenges(id) ON DELETE CASCADE;
ALTER TABLE odh_votes ADD CONSTRAINT odh_votes_design_id_fkey
  FOREIGN KEY (design_id) REFERENCES odh_designs(id) ON DELETE CASCADE;
ALTER TABLE oia_products ADD CONSTRAINT "oia_products_vendorId_fkey"
  FOREIGN KEY ("vendorId") REFERENCES oia_vendors(id);
ALTER TABLE oia_tear_sheets ADD CONSTRAINT "oia_tear_sheets_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES oia_products(id);
ALTER TABLE oia_project_tear_sheets ADD CONSTRAINT "oia_project_tear_sheets_tearSheetId_fkey"
  FOREIGN KEY ("tearSheetId") REFERENCES oia_tear_sheets(id);
ALTER TABLE oia_favorites ADD CONSTRAINT "oia_favorites_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES oia_products(id);
ALTER TABLE oia_material_samples ADD CONSTRAINT "oia_material_samples_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES oia_products(id);

-- Composite uniqueness out.
ALTER TABLE odh_users DROP CONSTRAINT odh_users_org_id_uq;
ALTER TABLE odh_furniture DROP CONSTRAINT odh_furniture_org_id_uq;
ALTER TABLE odh_challenges DROP CONSTRAINT odh_challenges_org_id_uq;
ALTER TABLE odh_designs DROP CONSTRAINT odh_designs_org_id_uq;
ALTER TABLE oia_vendors DROP CONSTRAINT oia_vendors_org_id_uq;
ALTER TABLE oia_products DROP CONSTRAINT oia_products_org_id_uq;
ALTER TABLE oia_floor_plans DROP CONSTRAINT oia_floor_plans_org_id_uq;
ALTER TABLE oia_tear_sheets DROP CONSTRAINT oia_tear_sheets_org_id_uq;

-- Owner columns back to their baseline names and nullability.
ALTER TABLE oia_floor_plans DROP COLUMN room;
ALTER TABLE oia_floor_plans ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE oia_floor_plans RENAME COLUMN owner_user_id TO "createdBy";
ALTER TABLE oia_favorites ALTER COLUMN owner_user_id DROP NOT NULL;
ALTER TABLE oia_favorites RENAME COLUMN owner_user_id TO "userId";
ALTER TABLE oia_tear_sheets DROP COLUMN owner_user_id;

-- Natural keys out.
ALTER TABLE odh_challenges DROP CONSTRAINT odh_challenges_org_seed_key_uq;
ALTER TABLE odh_furniture DROP CONSTRAINT odh_furniture_org_seed_key_uq;
ALTER TABLE odh_challenges DROP COLUMN seed_key;
ALTER TABLE odh_furniture DROP COLUMN seed_key;

-- Tenant key out.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'odh_users', 'odh_furniture', 'odh_challenges', 'odh_designs', 'odh_votes', 'odh_profiles',
    'odh_leaderboard', 'oia_vendors', 'oia_products', 'oia_floor_plans', 'oia_tear_sheets',
    'oia_project_tear_sheets', 'oia_favorites', 'oia_material_samples'
  ] LOOP
    EXECUTE format('ALTER TABLE %I DROP COLUMN org_id', t);
  END LOOP;
END $$;

DROP TABLE odh_orgs;
