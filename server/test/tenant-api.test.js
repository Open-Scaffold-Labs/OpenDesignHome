import { runTenantSuite } from './helpers/tenantSuite.js';

// Row level security active (connecting role is not a superuser) plus the app-layer guard.
runTenantSuite('rls+guard');
