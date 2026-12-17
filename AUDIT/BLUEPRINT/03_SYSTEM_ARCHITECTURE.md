# 03 · System Architecture

This document describes the 15 architecture layers. Each section states the current
state, the target design, the trade-offs and the ADR that records the decision.

```mermaid
flowchart TB
  subgraph Clients
    W[Web: Nuxt 3 SPA]
    M[Mobile: Flutter + Drift]
    P[Limited portal: client, subcontractor]
    I[Integrations: bank, SMS, e-sign]
  end
  subgraph Edge
    C[CDN / static hosting]
    LB[Reverse proxy / TLS]
  end
  subgraph API[API modular monolith]
    A[Apollo GraphQL]
    R[REST: files, reports]
    S[Domain modules]
    POL[Policy + approval engine]
  end
  subgraph Data
    PG[(PostgreSQL + PostGIS)]
    RD[(Redis)]
    OBJ[(Object storage)]
  end
  subgraph Async
    WK[Worker: jobs, outbox, sync, reports]
  end
  W --> C --> LB
  M --> LB
  P --> LB
  I <--> LB
  LB --> A
  LB --> R
  A --> S
  S --> POL
  S --> PG
  S --> RD
  R --> OBJ
  S --> OBJ
  PG --> WK
  WK --> RD
  WK --> PG
```

## 1. Application architecture

**Current:** one API (Express + Apollo), one Nuxt SPA, one Flutter app.

**Target:** the same three clients plus a worker, around one API.

- **Web (Nuxt 3 SPA):** feature folders per module, Pinia stores per session/domain,
  route middleware for auth and role, layout variants (`default`, `super`, `portal`,
  `plain`). Server-side rendering is not required behind login.
- **Mobile (Flutter):** offline-first field app, described in section 11 and
  `08_FLUTTER_MOBILE_BLUEPRINT.md`.
- **API:** modular monolith, stateless HTTP nodes behind a proxy.
- **Worker:** consumes outbox events, sends notifications, refreshes read models,
  runs overdue/retention/report jobs.

**Trade-off:** a monolith keeps transactions and deployments simple while the domain
is still being discovered; a microservice split now would multiply operational cost
without proven boundaries. The module rules in `02_ENTERPRISE_MODULE_ARCHITECTURE.md`
keep the option open.

## 2. Backend module architecture

```
construction-api/src/
  modules/
    identity/     admin/      crm/        contracts/
    projects/     estimating/ costing/    procurement/
    inventory/    site/       workforce/  subcontracts/
    equipment/    finance/    quality/    hse/
    documents/    collaboration/ reporting/ platform/
  shared/
    db/          money/      units/      sequences/
    approvals/   audit/      files/      notifications/
    events/      pagination/ errors/     policy/
  graphql/       schema composition
  routes/        files, reports
  workers/       outbox, jobs
```

Each module contains `schema.ts` (GraphQL fragment), `resolvers.ts`,
`service.ts` (business rules, transactions), `policy.ts` (CASL rules),
`events.ts`, `types.ts`, and `__tests__/`. Modules export a service interface; the
GraphQL layer only calls services.

**Rules:** no cross-module Prisma imports; orchestration services (e.g.
`contractCertificateService`) may call several module services inside one database
transaction; domain events are written to an outbox in the same transaction.

## 3. Database architecture

**Current:** single PostgreSQL schema, 24 models, company columns, RLS policies not
enforced.

**Target:** one PostgreSQL database, one Prisma schema, domain-prefixed tables
(`fin_`, `inv_`, `proc_`, `hr_`...) with existing core tables preserved. Logical
boundaries in naming, not separate databases, until a module proves it needs its own.
Full details and ERDs are in `04_DATABASE_BLUEPRINT.md`.

Key rules:

- Every tenant table has `companyId` (and `legalEntityId`, `branchId`,
  `departmentId` where relevant). `companyId` is the isolation boundary;
  `legalEntityId` separates books inside a tenant (ADR-125).
- RLS on every tenant table, enforced with a runtime role and `SET LOCAL`.
- `fin_journal_entry/line` and `inv_stock_movement` are append-only.
- Audit columns (`createdAt/By`, `updatedAt/By`, `archivedAt`) on mutable tables.
- Idempotency table for offline and retried mutations.

**Trade-off:** a single database is simpler to operate and keeps cross-domain
transactions (invoice + journal + stock) atomic. Read replicas and partitioned
tables handle scale; splitting databases is a later, evidence-driven decision.

## 4. API architecture

- One GraphQL endpoint (`/graphql`) composed from module schema fragments, plus REST
  for file upload/download and PDF generation (binary streams).
- Typed resolvers generated from the schema (codegen) instead of `any`.
- Relay-style connections (`edges`, `pageInfo`) for all lists; hard maximum page size.
- Mutations take an `input`, return a payload with the entity and field errors, and
  accept an `idempotencyKey` where retries are possible.
- Optimistic concurrency with `version`/`updatedAt` on editable business documents.
- Error codes: `BAD_REQUEST`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`,
  `RATE_LIMITED`, `INTERNAL_SERVER_ERROR`.
- Depth limit, query cost limit and persisted-query allowlist optionally in production.
- Deprecation policy: fields marked `@deprecated` for at least one release.

Details in `06_API_AND_INTEGRATION_DESIGN.md`.

## 5. Authentication architecture

```mermaid
sequenceDiagram
  participant App
  participant API
  participant DB
  App->>API: login(identifier, password, device)
  API->>DB: verify bcrypt, user active, company active
  API->>DB: create refresh token (hash) for device
  API-->>App: access JWT (15 min) + refresh token (30 days)
  App->>API: refreshSession(refresh, device)
  API->>DB: validate hash, device, not revoked
  alt token reused
    API->>DB: revoke device chain
    API-->>App: UNAUTHENTICATED
  else valid
    API->>DB: revoke old, issue new (rotation)
    API-->>App: new pair
  end
```

- Access JWT: short-lived, carries user/company/role for convenience; the API reloads
  the user from the DB on every request, so deactivation and company suspension take
  effect immediately.
- Refresh token: random 48 bytes, SHA-256 stored, per-device, rotated with reuse
  detection (already implemented).
- MFA: TOTP for privileged roles (to build), plus super-admin email code (exists).
- Recovery: single-use hashed reset codes by email/SMS (to build).
- **Web (POD-18):** the API sets `HttpOnly`, `Secure` (production), `SameSite=Lax`
  cookies for the session. No token is stored in `localStorage` or `sessionStorage`.
  State-changing requests need a CSRF token (double-submit header/cookie) and an
  allowed `Origin`/`Referer`. The refresh cookie is rotated with reuse detection;
  logout clears cookies and revokes the session (ADR-129).
- **Mobile (separate model):** the refresh token stays in Keychain/Keystore and the
  access token in memory only; biometric unlock gates the stored refresh token.

**Trade-off:** cookies remove the XSS token-theft path but add CSRF and cookie-domain
concerns; the mobile bearer model adds token-handling risk but has no browser CSRF
surface. The 15-minute access-token window remains (audit SEC-10).

## 6. Authorization architecture

Two layers:

1. **RBAC + ABAC (CASL):** role assignments per scope (company/branch/department/
   project) plus attributes (project membership, client links, own-record ownership,
   approval limits, separation of duties).
2. **PostgreSQL RLS:** company-level backstop.

Policy rules live in each module's `policy.ts`; every resolver calls a guard
(`requirePermission(ctx, action, subject)`). Never trust the UI. Approval limits are
attributes on the role assignment (`maxApprovalAmount`, currency) and are checked by
the approval engine.

## 7. Tenant isolation architecture

- `companyId` on every tenant row, from `ctx.user.companyId`, never from client input.
- Legal-entity scope: financial, contract and statutory rows also carry
  `legalEntityId`, checked against the user's allowed entities; books are never mixed.
- Application filters first (`accessibleBy`).
- RLS second: API runs in a transaction with
  `SET LOCAL app.company_id`, `app.user_id`, `app.project_ids` (and
  `app.legal_entity_id` for books-level policies); policies compare `companyId`.
- Files: `StoredFile.companyId` + owner record check.
- Super admin bypass is explicit and audited; it never reuses the tenant role.
- Tests: a cross-tenant matrix for every module (read, update, delete, file).
- Shared caches/keys include the company ID.

**Migration strategy:** dual-run with the owner role while adding the runtime role,
then switch in staging, run the isolation suite, then production. Any query that
relies on the bypass fails loudly and is fixed before the switch.

## 8. File storage architecture

- `StoredFile` registry: key, company, project, owner type/id, content type, size,
  checksum, driver, uploaded by, access class.
- Bytes: local disk in development, S3-compatible object storage in production.
- Keys: `companyId/projectId/kind/uuid.ext`; no user-supplied paths.
- Upload: authenticated, magic-byte validation, per-kind size limit, optional malware
  scan, checksum stored.
- Download: short-lived signed API URL or authenticated stream; authorization checks
  the caller's ability on the owner record (document, expense, report...).
- Retention: documents per policy, photos archived, orphan cleanup job.
- Backups cover the object store bucket.

## 9. Notification architecture

- `Notification` rows (in-app) + `DeviceToken` (push) + preferences.
- Domain event → outbox → worker → channels: in-app, push (FCM), email (SMTP),
  SMS (provider).
- Templates per event type and language, with deep links (`targetType/targetId`).
- Digest and quiet hours per company.
- Retry with backoff; delivery log (`col_email_message`, `col_sms_message`).
- Web shows a live badge by polling or GraphQL subscription; mobile gets FCM.

## 10. Background job architecture

- Outbox pattern: domain events written in the same DB transaction, worker drains them.
- Queue: Redis (BullMQ) with idempotent job keys.
- Jobs: notification delivery, push, email/SMS, overdue tasks, document/report PDFs,
  read-model refresh, stock balance reconciliation, retention/cleanup, sync deltas,
  scheduled reports, FX rates, backup verification.
- Cron lives in the worker, not the API (fixes audit API-10).
- Monitoring: queue depth, failed jobs, retry dashboard; dead-letter queue with replay.

## 11. Mobile architecture

Flutter, Riverpod, GoRouter, Drift (SQLite), flutter_secure_storage, graphql client,
FCM, local_auth, camera + geolocator. Feature folders per module, repositories per
domain, sync service, outbox, conflict queue. Offline matrix and screens are in
`08_FLUTTER_MOBILE_BLUEPRINT.md`.

## 12. Offline synchronization architecture

```mermaid
flowchart LR
  UI[Flutter UI] --> REPO[Repository]
  REPO --> LOCAL[(Drift SQLite)]
  REPO --> OUTBOX[(Outbox)]
  OUTBOX --> SYNC[Sync engine]
  SYNC --> API[GraphQL API]
  API --> KEYS[(Idempotency keys)]
  API --> DELTA[(Change stream / sync cursor)]
  DELTA --> SYNC
  SYNC --> LOCAL
  SYNC --> CONFLICT[Conflict queue]
  CONFLICT --> UI
```

- Every offline mutation gets a client UUID and an `idempotencyKey`; the server stores
  the key + result and returns the same result on retry.
- Pull sync: per-company monotonic `change_seq` on syncable tables, a device cursor,
  tombstones for deletions, delta payloads.
- Conflict rules: server wins for balances, approvals, stock and money; field-level
  merge for drafts; otherwise the local record is kept in a conflict queue for a human.
- Media uploads are chunked/resumable and linked only after the record syncs.
- Only creation/drafts are offline; postings, approvals and payments require online
  confirmation. **Stock operations are drafts only** until the server confirms them;
  the app never shows a provisional deduction as a balance (POD-06, ADR-128).
  Explicit matrix in `08_FLUTTER_MOBILE_BLUEPRINT.md`.

## 13. Integration architecture

- Outbound: REST webhooks with HMAC signatures + retries from the worker.
- Email/SMS: provider adapters (SMTP exists; SMS to choose).
- Push: Firebase Cloud Messaging (exists on API).
- Payments/mobile money: M-Pesa, Tigo Pesa, Airtel Money adapters (open decision);
  mobile-money accounts are first-class cash accounts with reconciliation (POD-15).
- Bank: statement import (CSV/OFX) first, bank feeds later.
- E-signature: internal evidence first; external provider later.
- Accounting export: XLSX/CSV and SAF-T-like export; direct integrations later.
- Google login already exists; document storage S3.
- Every integration has an adapter interface, a fake for tests, and a delivery log.

## 14. Deployment architecture

- Environments: local, dev/staging, production.
- API: Docker image (existing Dockerfile), 2+ replicas behind a TLS proxy.
- Worker: same image, different command, 1+ replicas.
- Web: static SPA on CDN (or Nuxt server if SSR is ever enabled).
- PostgreSQL: managed service with PostGIS; automated backups; private network.
- Redis managed; S3-compatible bucket; secrets in the platform secret store.
- Migrations: `prisma migrate deploy` as a release step, backwards-compatible
  expand/contract pattern (add column → deploy → backfill → use → remove).
- CI/CD: lint, typecheck, tests, build image, migrate in staging, manual production gate.
- Rollback: previous image + forward-only DB migrations.

## 15. Monitoring and backup architecture

- **Logs:** structured JSON with request ID, tenant ID (never passwords/tokens).
- **Metrics:** API latency, errors, DB connections, queue depth, job failures,
  sync lag, storage size. Prometheus + Grafana.
- **Tracing:** OpenTelemetry across API → DB → worker.
- **Errors:** Sentry (or equivalent) for API, web and mobile.
- **Health:** `/healthz` (exists), plus DB/Redis/storage checks.
- **Alerts:** error rate, p95 latency, queue backlog, failed jobs, disk/bucket usage,
  failed logins spike, RLS bypass attempt.
- **Backups:** managed PostgreSQL daily full + WAL/PITR (RPO 15 min), object storage
  versioning/lifecycle, encrypted off-site copies, quarterly restore drill, migration
  backup before each release. Documented RTO 4 h.
- **Data privacy:** retention policies, deletion procedure, access review.

## Architecture trade-off register

| Decision | Benefit | Cost | ADR |
|----------|---------|------|-----|
| Modular monolith | Simple transactions and deploys | One failure domain | ADR-101 |
| RLS plus app filters | Defense in depth | Transaction per request, DB role management | ADR-103 |
| Double-entry ledger | Auditable finance | More tables and posting rules | ADR-106 |
| Movement-based inventory | Auditable stock | More writes, balance cache | ADR-107 |
| GraphQL codegen | Type safety | Build step | ADR-102 |
| Outbox + Redis worker | Reliable async, scale | More infrastructure | ADR-110 |
| Offline-first mobile | Field reality | Conflict complexity | ADR-111 |
| Shared DB, prefixed tables | Simple ops | Coupling risk | ADR-113 |
| Tenant = company, legal entity inside | Simple isolation, separate books | More scope columns | ADR-125 |
| Central tax rule packs | Consistent legal content | Platform maintenance burden | ADR-126 |
| Cookie sessions + CSRF | XSS-safe tokens | CSRF/cookie config | ADR-129 |
| Online-confirmed stock | Authoritative stock | Offline storekeeper waits | ADR-128 |
