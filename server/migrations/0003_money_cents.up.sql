-- 0003 integer-cents money.
-- Converts every dollar money column on this app's tables to BIGINT cents:
--   new = ROUND(old * 100)::bigint, then the dollar column is dropped.
-- Columns that the code references but a given deployment may not have are converted only when
-- present. The matching down migration restores DECIMAL(10,2) dollar columns from the cents.
-- Scope: this app's own tables only (odh_* / oia_*).

-- The tables below carry forced row level security. A role without BYPASSRLS would see no rows,
-- so the conversion would touch nothing and then drop the source column. Refuse to run unless
-- the migration role is a superuser or has BYPASSRLS.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = current_user AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'migration 0003 aborted: role "%" must be a superuser or have BYPASSRLS so the money conversion can see every row', current_user;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.odh_money_up(p_table text, p_old text, p_new text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE missed bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = p_table AND column_name = p_old
  ) THEN
    RETURN;
  END IF;
  EXECUTE format('ALTER TABLE %I ADD COLUMN %I BIGINT', p_table, p_new);
  EXECUTE format('UPDATE %I SET %I = ROUND((%I)::numeric * 100)::bigint WHERE %I IS NOT NULL', p_table, p_new, p_old, p_old);
  -- Never drop the source column unless every value was carried over.
  EXECUTE format('SELECT count(*) FROM %I WHERE %I IS NOT NULL AND %I IS NULL', p_table, p_old, p_new) INTO missed;
  IF missed > 0 THEN
    RAISE EXCEPTION 'migration 0003 aborted: % row(s) of %.% were not converted', missed, p_table, p_old;
  END IF;
  EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I >= 0)', p_table, p_table || '_' || p_new || '_nonneg', p_new);
  EXECUTE format('ALTER TABLE %I DROP COLUMN %I', p_table, p_old);
END $$;

SELECT pg_temp.odh_money_up('odh_furniture', 'price_usd', 'price_usd_cents');
SELECT pg_temp.odh_money_up('odh_furniture', 'retail_price', 'retail_price_cents');

SELECT pg_temp.odh_money_up('oia_products', 'price', 'price_cents');
SELECT pg_temp.odh_money_up('oia_products', 'retailPrice', 'retail_price_cents');
SELECT pg_temp.odh_money_up('oia_products', 'basePrice', 'base_price_cents');

SELECT pg_temp.odh_money_up('oia_project_selections', 'selectedPrice', 'selected_price_cents');

SELECT pg_temp.odh_money_up('oia_tear_sheets', 'tradePrice', 'trade_price_cents');
SELECT pg_temp.odh_money_up('oia_tear_sheets', 'retailPrice', 'retail_price_cents');
SELECT pg_temp.odh_money_up('oia_material_samples', 'cost', 'cost_cents');

DROP FUNCTION pg_temp.odh_money_up(text, text, text);
