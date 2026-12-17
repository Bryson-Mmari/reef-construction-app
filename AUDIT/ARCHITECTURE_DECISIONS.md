# Architecture Decisions

Two kinds of records: **Accepted** decisions that the existing code already makes,
and **Proposed** decisions this audit recommends. Accepted ones describe reality, not
an ideal.

---

## Accepted (existing)

### ADR-001 · Multi-tenant single database with a shared schema
- **Status:** Accepted
- **Context:** many construction companies use one deployment; the Prisma schema
  carries `companyId` on business tables (`schema.prisma`).
- **Decision:** one PostgreSQL database, per-row tenant column, application filtering
  through CASL `accessibleBy`, plus RLS policies as a second design layer.
- **Consequences:** simple operations and one migration path; a single missed filter is
  a data leak (SEC-01). RLS is currently dormant (DB-01).

### ADR-002 · GraphQL with one hand-written SDL string
- **Status:** Accepted
- **Context:** the API needs a flexible client contract for web and mobile.
- **Decision:** Apollo Server 4 with `typeDefs.ts` as a template string and resolver
  modules returning `any`.
- **Consequences:** fast iteration; no compile-time link between schema and resolvers
  (API-06).

### ADR-003 · Stateless access tokens plus per-device refresh tokens
- **Status:** Accepted
- **Context:** mobile and web sessions need long lives without a server-side session store.
- **Decision:** 15-minute JWT access tokens, 30-day refresh tokens stored hashed,
  rotated on every refresh, bound to a device ID; reuse revokes the device chain
  (`lib/auth.ts`, `lib/session.ts`, `auth.ts`).
- **Consequences:** good revocation and theft detection; logout cannot revoke an
  already issued access token (SEC-10); the user row is reloaded on each request so
  deactivation applies immediately.

### ADR-004 · Super admins are a separate identity
- **Status:** Accepted
- **Decision:** a `SuperAdmin` table, a separate `SUPER_JWT_SECRET`, a separate
  `x-super-authorization` header, a 2-hour token, and an emailed 6-digit code
  (`superAdmin.ts`, `context.ts`).
- **Consequences:** a company token can never reach platform operations; super admin
  operations are audited in `AuditLog`; no MFA beyond the email code (SEC-11).

### ADR-005 · Storage abstraction with a file registry
- **Status:** Accepted
- **Decision:** `StorageDriver` interface (local disk, S3), uploads recorded in
  `StoredFile`, magic-byte validation, protected download through the API
  (`storage/*`, `routes/files.ts`).
- **Consequences:** portable between hosts; download authorization is coarse
  (SEC-03); no retention or malware scanning (SEC-12).

### ADR-006 · Nuxt SPA for the dashboard
- **Status:** Accepted
- **Decision:** Nuxt 3 with `ssr: false`, Pinia auth store, token in memory
  (`construction-dashboard/nuxt.config.ts`).
- **Consequences:** simple deploy as static/SPA; no SEO needed behind login; no
  server-side rendering of protected data.

### ADR-007 · Flutter mobile app with Riverpod and GoRouter
- **Status:** Accepted in plan, not yet implemented (only packages and theme exist).
- **Decision:** Flutter, Riverpod for state, GoRouter for guarded routes, secure
  storage for the refresh token (`DOCS/Flutter App Setup, Login and Biometric Unlock.md`).
- **Consequences:** one codebase for Android and iOS; currently no user-facing mobile feature (MOB-01).

### ADR-008 · Audit written synchronously with privileged actions
- **Status:** Accepted
- **Decision:** `writeAudit` inserts the log in the same code path and the action fails
  if the log fails (`lib/audit.ts`).
- **Consequences:** no silent privileged action; the log is mutable by the API role
  until privileges are tightened (SEC-07).

### ADR-009 · Money as Decimal, exposed as strings
- **Status:** Accepted
- **Decision:** `Decimal(15,2)` in PostgreSQL, Prisma `Decimal`, string over GraphQL
  (`lib/money.ts`).
- **Consequences:** no floating-point drift; clients must parse strings; no ledger yet
  (DB-03).

### ADR-010 · PostGIS for location checks
- **Status:** Accepted
- **Decision:** geography columns and GiST indexes for project sites and report captures.
- **Consequences:** future spatial queries are possible; the current location logic is in JS (`lib/locationCheck.ts`), and `capturePoint` is not maintained for new rows (DB-04).

---

## Proposed (recommended)

### ADR-011 · Enforce RLS with a runtime role and request transaction
- **Status:** Proposed (addresses DB-01, SEC-01)
- **Decision:** the API connects as a non-owner role; every request runs in a
  transaction that executes `SET LOCAL app.company_id`; application filters remain.
- **Consequences:** a missed filter no longer leaks data; adds a transaction per
  request and requires all code paths (including REST) to use it.

### ADR-012 · Adopt typed GraphQL schema generation
- **Status:** Proposed (addresses API-06)
- **Decision:** use GraphQL codegen with typed resolvers (or a code-first builder such
  as Pothos), and a schema snapshot test.
- **Consequences:** refactors are compiler-checked; adds a build step.

### ADR-013 · Move jobs and counters out of the API process
- **Status:** Proposed (addresses API-10, SEC-05)
- **Decision:** Redis-backed rate limits and a worker (BullMQ or a cron container) for
  overdue tasks, cleanup and push.
- **Consequences:** safe horizontal scaling; one more service to operate.

### ADR-014 · DataLoader for relation fields
- **Status:** Proposed (addresses API-07)
- **Decision:** per-request loaders for user, project, client, media and counts.
- **Consequences:** constant query counts; more wiring.

### ADR-015 · Financial ledger and approval workflow
- **Status:** Proposed (addresses DB-03, API-13)
- **Decision:** keep expenses as operational records but post approved amounts to an
  append-only ledger; add status/approver; design invoices/payments before procurement.
- **Consequences:** real accounting and reporting; significantly more domain work.

### ADR-016 · Offline-first mobile outbox
- **Status:** Proposed (for MOB-01)
- **Decision:** the Flutter app writes to a local database (Drift/SQLite) with an
  outbox table; each mutation carries a client-generated ID (the API already uses
  `clientReportId`); the server is authoritative on conflicts; media uploads resume.
- **Consequences:** works on site without signal; needs conflict rules per entity and
  a sync state UI.

### ADR-017 · CI/CD and environment strategy
- **Status:** Proposed (addresses TEST-01, MOB-06)
- **Decision:** GitHub Actions (or equivalent) with Postgres service for tests;
  environments dev/staging/production; secrets in the platform store, never in the repo;
  container images for the API and dashboard.
- **Consequences:** repeatable releases; setup cost up front.

### ADR-018 · File access model with owning records
- **Status:** Proposed (addresses SEC-03, DB-02)
- **Decision:** `StoredFile` gains an owner type/id (or dedicated link tables) and an
  access class; downloads check the caller's ability on the owner.
- **Consequences:** correct least privilege for receipts, documents and photos; backfill
  needed for existing files.
