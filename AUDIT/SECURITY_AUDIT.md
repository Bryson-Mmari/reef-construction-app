# Security Audit

**Scope:** authentication, sessions, authorization, tenant isolation, file access,
audit, super admin, configuration.
**Method:** code inspection only (read-only). No exploit was executed against a live
system.

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 2 |
| Medium | 4 |
| Low | 6 |
| Info | 2 |

The authentication design is solid for this stage: short-lived JWT access tokens
(15 minutes), rotating refresh tokens hashed in the database with reuse detection,
device-bound sessions, separate super-admin tokens with a different secret, and
hashed invitation codes. The weaknesses are mostly in enforcement depth and
operational hardening.

---

### SEC-01 · High · Tenant isolation has no enforced database layer
- **Component:** API / database
- **Evidence:** RLS policies exist in `construction-api/prisma/migrations/20261213234057_postgis_and_rls/migration.sql`, but no code sets `app.company_id` (searched all of `construction-api/src`), and `.env` uses the `postgres` owner role, which bypasses RLS. Isolation relies on each resolver adding `companyId` filters (`context.ts:83-88`, `projectAccess.ts`).
- **Impact:** one missed filter exposes another company's projects, people, money or documents. Cross-tenant leaks are the highest business risk for an ERP.
- **Action:** create a least-privilege runtime DB role; run every request inside a transaction with `SET LOCAL app.company_id = '<uuid>'`; keep application filters as the first layer. Test with a query that deliberately omits the filter.
- **Dependencies:** DB-01; context refactor; migration for the role.
- **Acceptance criteria:** the API connects as a non-owner role; a raw `SELECT * FROM "Project"` inside a request returns only that company's rows; an automated isolation test covers it; audit evidence in `DATABASE_AUDIT.md`.

### SEC-02 · High · No account recovery, MFA or email verification for company users
- **Component:** auth
- **Evidence:** `typeDefs.ts:565-605` has no password-reset, email-verify or MFA mutations; passwords are only changed at registration. Google login exists (`loginWithGoogle`).
- **Impact:** a locked-out owner loses the company; a stolen password is enough to take over an account; no way to prove email ownership. Enterprise customers will require MFA.
- **Action:** add reset-by-email or reset-by-phone-code with single-use hashed tokens, email verification, and optional TOTP for owners/accountants. Reuse the super-admin code pattern (`SuperLoginCode`).
- **Dependencies:** SMTP/SMS provider; SEC-09 startup config.
- **Acceptance criteria:** a user can reset a forgotten password with a single-use code; codes expire and are attempt-limited; owners can enable TOTP; tests cover replay and expiry.

### SEC-03 · Medium · File downloads are authorized by project read alone
- **Component:** files REST route
- **Evidence:** `construction-api/src/routes/files.ts:123-130` checks only `can('read', subject('Project', ...))`. Uploads are stricter (`:49-70` check the subject for the file kind: Document, Expense, ProgressReport).
- **Impact:** any role that can read a project (worker, supervisor, client) can download any stored file of that project if it knows the key: budget receipts, internal documents, other people's photos. Keys are UUID-based but appear in API responses and can be shared.
- **Action:** authorize downloads by the owning record (document, expense, report media) and by the caller's ability on that subject, or store an access class on `StoredFile` and check it.
- **Dependencies:** `StoredFile` has no link to its owning record (DB-02); add one.
- **Acceptance criteria:** a worker cannot download a receipt or a document not addressed to them; a client can download only sent/signed documents; tests cover each role.

### SEC-04 · Medium · Uploads buffer up to 150 MB in memory before the per-kind limit
- **Component:** files REST route
- **Evidence:** `routes/files.ts:10-13` (`multer.memoryStorage`, `fileSize: 150 MB`), while the per-kind limit (`:72`, `storage/rules.ts:30-35`, 25 MB for documents/receipts/photos) is checked only after the whole file is in memory.
- **Impact:** an authenticated user can force 150 MB allocations per request; with several parallel uploads the API can run out of memory. Uploads are rate limited (60 per 10 minutes) but that is still gigabytes.
- **Action:** set the multer limit to the maximum allowed (150 MB) only for `kind=video`; read `kind` before accepting the body where possible, require `Content-Length`, and consider streaming to disk/S3.
- **Dependencies:** upload route refactor.
- **Acceptance criteria:** a 100 MB document upload is rejected before buffering it, and a memory test shows bounded usage.

### SEC-05 · Medium · Rate limiting is per process and in memory
- **Component:** API
- **Evidence:** `security/limits.ts` uses the default express-rate-limit memory store; `security/operationLimit.ts:17` keeps counters in a `Map`.
- **Impact:** limits reset on restart and are not shared between instances. Behind multiple API replicas an attacker gets N times the attempts. The same applies to login lockout counters in the DB (those are shared and fine).
- **Action:** back both with Redis (or the database for operation limits) before running more than one instance; document single-instance assumption meanwhile.
- **Dependencies:** Redis in deployment.
- **Acceptance criteria:** two API instances share one counter; a restart does not reset the login limit.

### SEC-06 · Medium · Phone-number checks are global and leak registration existence
- **Component:** auth
- **Evidence:** `auth.ts:62-64` (`registerCompany`), `:93` (`login` finds the first user by phone across companies) and `:304` (`joinWithCode`) query `phone` without `companyId`, while the schema uniqueness is per company (`schema.prisma:165-166`).
- **Impact:** the same phone cannot register in two companies; the error "This phone is already registered" reveals that an account exists elsewhere; login could pick the wrong company's user if duplicates ever exist.
- **Action:** scope checks to the company (or to the invitation's company), keep a global check only for login with a neutral message, and normalize phone numbers (E.164).
- **Dependencies:** phone normalization utility.
- **Acceptance criteria:** two companies can have users with the same phone; registration and join errors do not reveal cross-company existence.

### SEC-07 · Low · Audit log is not append-only at the database level
- **Component:** database / audit
- **Evidence:** `AuditLog` (`schema.prisma:486-503`); the API role owns the table, so it can `UPDATE`/`DELETE` even though no mutation does.
- **Impact:** a compromised API process or a careless migration can rewrite history, which undermines the audit's purpose.
- **Action:** grant the runtime role `INSERT`/`SELECT` only on `AuditLog`, revoke `UPDATE`/`DELETE`, and archive to an external store.
- **Dependencies:** SEC-01 DB role.
- **Acceptance criteria:** `DELETE FROM "AuditLog"` fails for the API role; a test asserts the privilege.

### SEC-08 · Low · bcrypt cost is 10
- **Component:** auth
- **Evidence:** `lib/auth.ts:34`.
- **Impact:** acceptable today, but lower than the 12+ usually expected for enterprise passwords.
- **Action:** raise to 12 (rehash on next login to avoid a big-bang migration).
- **Dependencies:** none.
- **Acceptance criteria:** new hashes use cost 12; old hashes upgrade transparently on login.

### SEC-09 · Low · Required secrets are not validated at startup
- **Component:** API configuration
- **Evidence:** `lib/auth.ts:5` and `:70` cast `process.env.JWT_SECRET` / `SUPER_JWT_SECRET` as strings; no schema validates env at boot.
- **Impact:** a missing secret fails later with a 500 instead of refusing to start; a weak or shared secret is not detected.
- **Action:** validate env with Zod at startup (required secrets, min length, distinct values, production URLs).
- **Dependencies:** none.
- **Acceptance criteria:** the API refuses to start when a secret is missing, short or equal to the other one.

### SEC-10 · Low · Access tokens survive logout for up to 15 minutes
- **Component:** auth
- **Evidence:** `lib/auth.ts:16-17` (15-minute JWT); `logout` revokes refresh tokens only (`auth.ts:494-520`); `context.ts` has no token deny-list.
- **Impact:** a stolen access token keeps working briefly after logout. Deactivation is different: `context.ts` reloads the user, so it stops immediately.
- **Action:** accept as a documented trade-off, or add a short-lived revoked-token list (the `RefreshToken.replacedBy` chain already helps for refresh).
- **Dependencies:** none.
- **Acceptance criteria:** documented in the security guide with the 15-minute window; or jti deny-list tested.

### SEC-11 · Low · Super-admin token is long-lived and IP restriction is optional
- **Component:** super admin
- **Evidence:** `lib/auth.ts:72-73` (2-hour token); `context.ts` reads `SUPER_ALLOWED_IPS` but it is empty by default.
- **Impact:** a stolen super token gives full platform access for two hours from any address. The emailed code protects login, not an already issued token.
- **Action:** keep the 2-hour life, make the allowlist opt-in but recommended for production, and log every super query.
- **Dependencies:** none.
- **Acceptance criteria:** with `SUPER_ALLOWED_IPS` set, a token from another IP is rejected (documented test in the super admin guide).

### SEC-12 · Low · No malware scanning of uploaded documents
- **Component:** files
- **Evidence:** `storage/rules.ts:38-42` checks magic bytes only.
- **Impact:** a DOCX/PDF with malware can be stored and later opened by another user. Construction documents are shared between companies.
- **Action:** scan uploads (ClamAV or a cloud scanner) before making them downloadable, at least for `document`.
- **Dependencies:** worker/queue.
- **Acceptance criteria:** an EICAR test file is rejected; clean files still work.

### SEC-13 · Low · No GraphQL cost limit
- **Component:** API
- **Evidence:** `index.ts:22` limits depth to 8 only; nested lists (`projects { members { user } stages { tasks } }`) can fan out with N+1 resolvers.
- **Impact:** an authenticated user can force many database queries with one small request (availability, not data loss).
- **Action:** add a cost/complexity limit and DataLoaders (API-08).
- **Dependencies:** none.
- **Acceptance criteria:** a request over the cost budget is rejected; the normal dashboard queries stay under it.

### SEC-14 · Info · Strong controls already in place
- **Component:** API security
- **Evidence:** Two JWT secrets and separate identities for users and super admins (`lib/auth.ts:63-82`); refresh tokens stored as SHA-256 hashes, rotated per device, reuse revokes the device chain (`auth.ts:433-486`); super-admin login codes hashed, 5 attempts, 10-minute expiry, rate limited (`superAdmin.ts`, `operationLimit.ts`); magic-byte file type detection and path-traversal-safe local storage (`storage/rules.ts`, `storage/local.ts`); GraphQL depth limit, production error masking, helmet in production (`index.ts`); reasons required for budget changes, document rejection and company suspension, with time-boxed support sessions (`budget.ts`, `documents.ts`, `superAdmin.ts`).
- **Impact:** positive; these are the controls the rest of the audit builds on.
- **Action:** keep them covered by regression tests as the schema changes.
- **Dependencies:** none.
- **Acceptance criteria:** the permission, isolation, location and auth tests continue to pass after each roadmap phase.

### SEC-15 · Info · Deliberate trade-offs to keep documented
- **Component:** API / mobile deployment
- **Evidence:** mobile/CLI requests without an `Origin` header are allowed by CORS (`security/headers.ts`); plain HTTP is allowed in Android debug builds only (`construction_app/android/app/src/debug/AndroidManifest.xml`); GraphQL introspection is on outside production (`index.ts:23`).
- **Impact:** each is intentional and acceptable if documented; none is a vulnerability by itself.
- **Action:** record them in the security runbook (release builds must use HTTPS, production has introspection off, CORS list is per-deployment).
- **Dependencies:** none.
- **Acceptance criteria:** the runbook states all three and the production checklist verifies them.
