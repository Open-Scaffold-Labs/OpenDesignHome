import { runTenantSuite } from './helpers/tenantSuite.js';

// Connecting role bypasses row level security (superuser): isolation must hold from the app-layer guard alone.
runTenantSuite('guard-only', { bypassRls: true });
