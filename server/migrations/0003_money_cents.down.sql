-- Reverses 0003: restores dollar columns from the cents columns (old = cents / 100) and drops the
-- cents columns. The restored type is NUMERIC(14,2), wider than the original DECIMAL(10,2): the
-- API accepts amounts up to 100 billion dollars, which a DECIMAL(10,2) column cannot hold.

-- The tables below carry forced row level security. A role without BYPASSRLS would see no rows,
-- so the conversion would touch nothing and then drop the source column. Refuse to run unless
-- the migration role is a superuser or has BYPASSRLS.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'migration 0003 rollback aborted: role "%" must be a superuser or have BYPASSRLS so the money conversion can see every row', current_user;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.odh_money_down(p_table text, p_old text, p_new text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE missed bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = p_table AND column_name = p_new
  ) THEN
    RETURN;
  END IF;
  EXECUTE format('ALTER TABLE %I ADD COLUMN %I NUMERIC(14,2)', p_table, p_old);
  EXECUTE format('UPDATE %I SET %I = (%I::numeric / 100) WHERE %I IS NOT NULL', p_table, p_old, p_new, p_new);
  -- Never drop the cents column unless every value was carried over.
  EXECUTE format('SELECT count(*) FROM %I WHERE %I IS NOT NULL AND %I IS NULL', p_table, p_new, p_old) INTO missed;
  IF missed > 0 THEN
    RAISE EXCEPTION 'migration 0003 rollback aborted: % row(s) of %.% were not restored', missed, p_table, p_new;
  END IF;
  EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', p_table, p_table || '_' || p_new || '_nonneg');
  EXECUTE format('ALTER TABLE %I DROP COLUMN %I', p_table, p_new);
END $$;

SELECT pg_temp.odh_money_down('odh_furniture', 'price_usd', 'price_usd_cents');
SELECT pg_temp.odh_money_down('odh_furniture', 'retail_price', 'retail_price_cents');

SELECT pg_temp.odh_money_down('oia_products', 'price', 'price_cents');
SELECT pg_temp.odh_money_down('oia_products', 'retailPrice', 'retail_price_cents');
SELECT pg_temp.odh_money_down('oia_products', 'basePrice', 'base_price_cents');

SELECT pg_temp.odh_money_down('oia_project_selections', 'selectedPrice', 'selected_price_cents');

SELECT pg_temp.odh_money_down('oia_tear_sheets', 'tradePrice', 'trade_price_cents');
SELECT pg_temp.odh_money_down('oia_tear_sheets', 'retailPrice', 'retail_price_cents');
SELECT pg_temp.odh_money_down('oia_material_samples', 'cost', 'cost_cents');

DROP FUNCTION pg_temp.odh_money_down(text, text, text);
