# Security decisions

Dated record of design decisions that shape how this app handles data. Newest first.

## 2026-11-30 — Data isolation hardening and integer-cents money (STD-56 draft)

### What changed

- **Tenant keys.** New tenant table `odh_orgs`. Every business table (`odh_*`, `oia_*`) carries `org_id BIGINT NOT NULL` with a foreign key to it. Parent tables are unique on `(org_id, id)` and children reference `(org_id, <parent>_id)`, so a row cannot point at another tenant's row.
- **Owner keys.** Per-user tables (`oia_projects`, `oia_floor_plans`, `oia_tear_sheets`, `oia_favorites`) carry `owner_user_id NOT NULL`. `oia_floor_plans."createdBy"` and `oia_favorites."userId"` were renamed to it.
- **Tables that were referenced by code but not created** are now part of the schema: `oia_projects`, `oia_activity_log`, `oia_project_selections`.
- **Idempotent seeding.** Challenge and furniture seeding is an upsert keyed on `(org_id, seed_key)` with `DO NOTHING`. Boot never deletes rows, and `odh_designs.challenge_id` is `ON DELETE RESTRICT`, so user designs and votes are never removed as a side effect of catalog changes.
- **Deliberate `ON DELETE` rules.** Votes follow their design (`CASCADE`); designs, products, vendors and floor plans are protected (`RESTRICT`); join rows follow their parent (`CASCADE`).
- **Integer-cents money.** `odh_furniture.price_usd/retail_price` and `oia_products.price/retailPrice` (plus `oia_project_selections.selectedPrice`) are now `BIGINT` cents columns (`*_cents`, `CHECK >= 0`). The API still accepts and returns dollar fields (for example `price_usd`, `basePrice`); conversion is exact decimal-string arithmetic at the edge (`server/src/money.js`), never binary floating point.
- **Strict input validation.** Every write route validates its body with a zod `.strict()` schema (`server/src/validation.js`); unknown keys are rejected with 400. This includes DELETE routes, which accept only an empty body.
- **Authentication.** Every secured route requires a verified bearer token; a missing token is a 401 (there is no development identity path). The signing secret comes only from `JWT_SECRET`: production (`NODE_ENV=production` or Vercel) refuses to start without it, and other environments use a random per-process secret that is never printed. Tokens are verified as HS256 only. The client's development bypass is switched off.
- **Logging.** Connection strings are never logged; at most host, port and database name are, and errors are reduced to message and code.
- **Price conversion.** Dollars convert by parsing the decimal string of the amount (numbers are expanded without rounding), rounding half away from zero at the cent. There is currently no per-unit rate column that needs sub-cent precision; if one is added it must be stored exactly (for example in micro-units) and not rounded to cents.
- The leaderboard queries now join `odh_users`, this app's own table.

### Tenant source of truth

The tenant is derived server-side from the authenticated session: the signed token carries `org_id`, written at login from the user's own row (`odh_users.org_id`). It is never read from a request body, query string or header. Tokens issued before this change carry no `org_id` and resolve to the default tenant (`odh_orgs.id = 1`), which is correct because every pre-existing deployment is single-tenant. New registrations join the default tenant. Unauthenticated public listings are served from the default tenant only.

### Two layers: row level security plus an app-layer guard

1. **RLS** — `ENABLE` + `FORCE ROW LEVEL SECURITY` on every tenant table with per-tenant policies keyed on `current_setting('app.org_id', true)`. Per-user tables use per-owner policies that also require `app.user_id`. Settings are applied with `set_config(..., true)` inside a transaction opened per request/statement (`server/src/tenant.js`). With no setting, policies match no rows. There are no allow-all policies.
2. **App-layer guard** — every query in the routes filters on `org_id` (and `owner_user_id` for per-user data) from `req.tenant`, so isolation holds even when the connecting role bypasses RLS. Tests cover both modes (`tenant-api` and `tenant-api-guard-only`).

Pre-session credential lookup (login) cannot know the tenant yet; it goes through a narrow `SECURITY DEFINER` function, `odh_auth_lookup(username)`, with execute revoked from `PUBLIC` (grant it to the application role). The function is owned by a dedicated `NOLOGIN` role, `odh_auth_lookup_owner`, that has `BYPASSRLS` and `SELECT` on `odh_users` only; an ordinary owner would itself be filtered by the forced policies and find no users. Creating that role needs a superuser; otherwise an administrator creates it first (`CREATE ROLE odh_auth_lookup_owner NOLOGIN NOSUPERUSER BYPASSRLS`). Fresh-install boot has the same requirement.

**Operational note:** RLS only constrains roles that are neither superusers nor `BYPASSRLS`. The application should connect with a dedicated, non-bypass role; until then the app-layer guard is the enforcing layer.

### Migration safety

- Numbered migrations live in `server/migrations/` as `NNNN_name.up.sql` / `.down.sql` and are applied by `npm run migrate -- up|down|status` (in `server/`), recording versions in `odh_schema_migrations`.
- **They have not been applied to any real database.** The runner refuses to run unless `--yes-i-have-dales-approval` (or `MIGRATE_CONFIRM=yes`) is given, refuses in CI, and is never invoked at boot.
- Migrations are scoped to this app's own tables only and each runs in a transaction.
- **Backfill (deterministic):** every existing row gets `org_id = 1` (the `default` tenant created by the migration). Ownerless user-owned rows are assigned to the lowest `odh_users.id` (or `0` if there are no users). Project ids already used by floor plans or project tear sheets get an `oia_projects` row (`Project <id>`, owned by the earliest floor plan's owner). Duplicate seed rows: only the lowest id receives the `seed_key`.
- **Money conversion:** `ROUND(old * 100)::bigint`, then the dollar column is dropped, but only after every non-null value is verified as carried over. Down restores `NUMERIC(14,2)` (wider than the original `DECIMAL(10,2)`, which could not hold amounts the API accepts above $99,999,999.99) with the same verification.
- **Migration role.** Several tables force row level security, so a role that is neither superuser nor `BYPASSRLS` would see no rows. `0003` (up and down) and the `0002` rollback check this first and abort with a clear error before changing anything.
- **Rollback of 0002 aborts rather than discards.** It raises an exception, changing nothing, when any of these exist: rows in `oia_project_selections` or `oia_activity_log`; projects other than the `Project <id>` placeholders the migration derived; tenants other than the default one or rows belonging to them; floor plans with a room label. Export or remove that data first. The tenant-lookup role is left in place (it is cluster wide and holds no privileges after rollback; its only grant is revoked).
- **Atomic runs.** The runner sends each migration and its history record as one `BEGIN … COMMIT` script on a single connection, under an advisory lock, so they commit together or not at all.
- **Boot.** Bootstrap runs only when the database has no application tables at all (any `odh_*`/`oia_*` relation, including a lone migrations table, blocks it); it re-checks inside the same transaction under an advisory lock. Otherwise boot only reads, reports `migration-pending`, and points to `npm run migrate -- up --yes-i-have-dales-approval`.
- **Fresh installs:** boot creates the end-state schema (`server/src/schema.js`) only when no application tables exist; a parity test keeps it identical to the migrations. An existing, un-migrated database makes the app answer 503 and log that migrations are pending — it never alters an existing schema at boot.
- Production rollout needs Dale's explicit yes: deploy order is migrate (approved), then deploy the code. The pre-migration code does not run against the migrated schema.
- Tests run against an in-process Postgres (PGlite); no network database is contacted.

### Not fixed

- `POST /api/scoring/tier2` stays unauthenticated: it is stateless and touches no stored data.
- `GET /api/renderer3d/tearsheet/:id` still returns `SELECT *` rows, which expose raw cents columns where present, and the renderer routes read tear-sheet columns that the baseline schema does not define (tracked below). Reason: reconciling them needs a schema decision, not a safe fix in this pass.

### Remaining follow-ups

- Foreign keys from user-id columns (`odh_designs.user_id`, `odh_votes.voter_id`, `odh_profiles.user_id`, `odh_leaderboard.user_id`, owner columns) to `odh_users`, after an orphan audit; `UNIQUE (org_id, user_id, period, period_start)` on `odh_leaderboard` after a duplicate audit.
- Dollar values embedded in client-authored JSON (`odh_designs.design_data`) are not converted.
- Role-based authorization for catalog administration (for example challenge creation) within a tenant.
- Several `oia_*` routes reference columns the schema does not define (renderer/tear-sheet columns, product import fields, vendor contact fields, favorite scopes); align schema and routes. Tenant filters are already in place on them.
- Seeding creates catalog data for the default tenant only; a per-tenant onboarding path is needed before a second tenant is created. Tenant creation and membership management are not part of this change.
- A dedicated non-bypass database role for the application, with execute on `odh_auth_lookup`.
