# 05 · Security and Authorization

## 1. Principles

1. **Least privilege** at every layer: UI hides, API checks, database restricts.
2. **Deny by default**; permissions are granted explicitly by scoped role assignments.
3. **Defense in depth**: application policy + PostgreSQL RLS + file ownership.
4. **Accountability**: every sensitive action has an actor, a reason where relevant, and an audit record.
5. **No secrets in the repository**; configuration through the environment/secret store.
6. **Short-lived access, revocable sessions, protected recovery.**

## 2. Threat model summary

| Asset | Threat | Primary controls |
|-------|--------|------------------|
| Tenant data | cross-company read/write | scoped queries, RLS, isolation tests |
| Money | fraudulent posting, silent edit | approvals, double-entry, immutable ledger, SoD |
| Stock | theft/phantom stock | movement ledger, counts, approval of adjustments |
| Credentials | phishing, reuse, theft | bcrypt, lockout, MFA, rotation, revocation |
| Files | unauthorized download | owner-based ACL, signed access, audit |
| Platform | super-admin abuse | separate identity, email code, session reason, audit |
| Availability | upload/DoS abuse | limits, rate limits, queue, backups |
| Compliance | lost records | retention, backups, PITR, audit |

## 3. Identity lifecycle

```mermaid
stateDiagram-v2
  [*] --> Invited: admin invites
  Invited --> Active: join with code + verify email
  Active --> MFARequired: privileged role
  MFARequired --> Active: TOTP enrolled
  Active --> Locked: 10 wrong passwords
  Locked --> Active: 15 minutes / reset
  Active --> Suspended: company or user suspended
  Suspended --> Active: reactivated
  Active --> [*]: deactivated
```

- **Registration:** company owner creates the company; everyone else joins by invitation. Invitations are single/multi-use, hashed, expiring, role-limited by the inviter's role.
- **Login:** phone or email + password, or Google. Same generic error for unknown user and wrong password.
- **Password policy:** minimum 8 (target 12), common-password blocklist, bcrypt cost 12 (upgrade from 10).
- **Email verification:** required before sensitive actions (invite, reset, export).
- **MFA (POD-17):** TOTP is **required** for `OWNER`, `COMPANY_ADMIN`,
  `FINANCE_MANAGER` and finance-sensitive roles, and for any role with approval
  authority above a company threshold. A company policy may extend it to everyone.
  Recovery codes are hashed and single-use.
- **Recovery:** single-use hashed reset code sent by email/SMS, 15-minute expiry, attempt limit, all sessions revoked after reset.
- **Lockout:** 10 failed attempts → 15-minute lock (existing), plus per-IP limits.
- **Deactivation:** immediate at the next request because the context reloads the user; refresh tokens and device tokens revoked.

## 4. Tokens and sessions

| Item | Design |
|------|--------|
| Access token | JWT, 15 min, carries user/company/role hints; DB user reloaded per request |
| Refresh token | 48 random bytes, SHA-256 stored, 30 days, one per device, rotated on use |
| Reuse detection | a revoked token used again revokes the whole device chain |
| Device binding | `deviceId` from the app installation |
| Revocation | logout, revoke one device, logout all devices, admin deactivation |
| Super admin | separate secret, 2 h JWT, emailed 6-digit code. Web uses its own HttpOnly cookie; non-browser clients use `x-super-authorization`. Never mixed with tenant cookies. |
| Storage | **web (POD-18):** HttpOnly, Secure, SameSite cookies; nothing in localStorage/sessionStorage. **mobile:** refresh in Keychain/Keystore, access in memory (separate model) |
| Transport | HTTPS only in production |

Known limitation (audit SEC-10): a stolen access token stays valid up to 15 minutes after logout. Accepted until a deny-list or shorter life is required.

### 4.1 Web cookie session (POD-18, ADR-129)

| Attribute | Value |
|-----------|-------|
| Names | `reef_access`, `reef_refresh` (final names open, RI-07) |
| `HttpOnly` | always |
| `Secure` | always in production (HTTPS) |
| `SameSite` | `Lax` (cross-site POST never needed for the app) |
| `Path` | `/` for access; `/graphql` (or refresh endpoint) for refresh |
| `Domain` | API host only, no parent-domain wildcard |
| Expiry | access: 15 min; refresh: 30 days, rotated on use (final values open, FD-22) |
| CSRF | double-submit token (`csrf` cookie readable + `X-CSRF-Token` header) and `Origin`/`Referer` validation on every state-changing request |
| Logout | clear both cookies, revoke the refresh row, audit the event |
| Reuse | a revoked refresh cookie revokes the device chain (existing behavior) |

Mobile and API clients keep `Authorization: Bearer` and have no CSRF surface.

## 5. Authorization model (RBAC + ABAC)

### 5.1 Scopes

```
Platform tenant (Company)
├── Corporate group (optional, above tenants, reporting only)
├── Legal entity (books, tax identity, fiscal calendar, functional currency)
│   ├── Branch (office)
│   │   └── Department
│   ├── Project
│   │   ├── Project team (members with roles)
│   │   ├── Site(s)
│   │   └── Client portal link
│   └── Warehouse / Cost center
```

A role assignment is `(userId, roleId, scopeType, scopeId, limits, validity)`.
The same user can be Accountant company-wide, Supervisor on project A and Client
contact nowhere else. Permissions are the union of active assignments, intersected
with ABAC attributes.

### 5.2 ABAC attributes used by policies

- Project membership and role on that project.
- Client link (`ClientUser`) for portal users.
- Ownership of the record (`authorId`, `createdById`, `assigneeId`).
- Document status (client signs only SENT documents).
- Approval limit amount/currency on the assignment.
- Separation-of-duties flags (creator ≠ approver, etc.).
- Branch/department scope.
- Legal-entity scope (a person may be limited to some legal entities).
- Employment status (active employee only).

### 5.3 Role catalog

| Role | Default scope | Summary |
|------|---------------|---------|
| OWNER | Company | Everything in the tenant, including settings and deactivation; cannot deactivate the last owner |
| DIRECTOR | Company | Read everything, approve high-value documents, no user administration |
| COMPANY_ADMIN | Company | Users, roles, settings, approvals, branches, subscription |
| PROJECT_MANAGER | Project/company | Project plan, budget submission, team, procurement requests, approvals within limit |
| QUANTITY_SURVEYOR | Project | BOQ, measurements, valuations, certificates (prepare), reports |
| ENGINEER | Project | Technical execution, reports review, documents, tasks |
| SUPERVISOR | Project | Site reports, attendance, task assignment, material requests |
| WORKER | Project | Own tasks, own reports, attendance |
| ACCOUNTANT | Company/project | Journals, AR/AP, reconciliation; posting within limit |
| FINANCE_MANAGER | Company | Approve/post financial documents, close periods |
| PROCUREMENT_OFFICER | Company/branch | Requisitions, RFQs, POs; approval by limit |
| STOREKEEPER | Warehouse/project | Receipts, issues, transfers, counts |
| HR_OFFICER | Company | Employees, contracts, attendance, leave, timesheets, payroll drafts |
| SAFETY_OFFICER | Project/company | Risk assessments, inspections, incidents, actions |
| QUALITY_OFFICER | Project/company | Inspection plans, results, NCRs, actions |
| EQUIPMENT_MANAGER | Company | Equipment, usage, maintenance, rentals |
| CLIENT | Project | Read-only project progress, documents sent to them, certificates, invoices |
| SUBCONTRACTOR | Project | Own work packages, valuations, documents |
| AUDITOR | Company (read-only) | Read finance, approvals, audit; no writes |
| SUPER_ADMIN | Platform | Platform only, never tenant queries without an audited support session |

### 5.4 Sensitive operations and required control

| Operation | Who | Extra control |
|-----------|-----|---------------|
| Post journal entry | Accountant/Finance Manager | approval for entries from documents; immutable after posting |
| Reverse journal entry | Finance Manager | reason + link to original |
| Close/lock period | Finance Manager | reason, all entries posted |
| Approve purchase order | PM/Procurement + limit | approval workflow; SoD creator ≠ approver |
| Approve payment | Finance Manager/Director | limit, bank details verified |
| Adjust stock | Storekeeper + Manager | reason, count evidence, approval |
| Approve payroll | HR + Finance | dual approval |
| Sign document | Client/authorized staff | note/evidence, hash stored |
| Assign roles / deactivate user | Owner/Admin | audit; last owner protected |
| Suspend company | Super admin | reason + open support session |
| Export data | Admin/Auditor | audit, rate limit |
| Change bank account | Finance Manager | approval + audit |

### 5.5 Separation of duties

- Requisition creator cannot approve their own requisition above a threshold.
- PO approver cannot be the same person who created it for values above the limit.
- Journal entries from documents are approved by someone other than the creator when
  the company enforces SoD (default for finance).
- Payroll preparer ≠ payslip approver.
- Stock adjustment requester ≠ approver.
- Role assignment changes are audited and cannot grant the assigner more than they hold
  (no privilege escalation) unless performed by an owner.

## 6. Tenant, project and department isolation

- `companyId` from the authenticated context only.
- RLS: runtime non-owner role, `SET LOCAL app.company_id` (and `app.user_id`,
  `app.project_ids` for optional project policies) per request transaction.
- Project access through `ProjectMember`/role assignment; clients through
  `ClientUser`; subcontractors through work-package assignment.
- Legal-entity access through role assignments; financial reads and postings are
  always filtered by the allowed legal entities.
- Department/branch scope in role assignments, enforced in policies.
- Files, caches, queue keys and search indexes include the company ID.
- Cross-tenant tests per module (read, update, delete, file, report).
- Super admin bypass is separate, explicit, reasoned and audited.

## 7. File access

- `StoredFile` carries `companyId`, `ownerType`, `ownerId`, `accessClass`.
- Download requires the caller's ability on the owner record (document, expense,
  progress report, certificate), not merely project read.
- Signed or short-lived URLs; no public buckets.
- Upload validated by magic bytes, size per kind, optional malware scan, checksum.
- Filenames never used as paths.
- Retention and orphan cleanup by the worker.

This closes audit finding SEC-03.

## 8. API security

- Helmet in all environments (CSP can be relaxed for the Apollo explorer in dev).
- CORS allowlist; mobile has no Origin.
- Rate limits backed by Redis: general, auth, upload, report, super admin.
- GraphQL depth and cost limits; introspection off in production.
- Input validation with Zod at every mutation; output shaped by explicit types.
- Error masking in production; no stack traces or SQL.
- Body size limits; file limits per kind.
- Idempotency keys and optimistic concurrency for retries.
- Webhooks signed (HMAC) with timestamp and replay window.

## 9. Secrets and configuration

- No secrets in Git. `.env` is ignored; `.env.example` contains placeholders only.
- Production secrets in the hosting secret manager; rotated per policy.
- Startup validation: required secrets present, minimum length, distinct secrets.
- JWT secrets separated (user vs super admin) and never logged.
- Database credentials for the runtime role, migration role and backup role are different.
- Encrypted backups and off-site copies.

## 10. Audit and governance

Two distinct logs:

1. **Platform audit (`AuditLog`)** for super admin actions: login, view company,
   changes, support session start/end. Append-only privileges. Super admin name and
   company name resolved for display.
2. **Business activity (`col_activity_event`)** for tenant actions: created, approved,
   posted, paid, signed, status changes. Each sensitive event records actor,
   **acting role**, tenant and organizational scope, timestamp, operation and record,
   **before/after values** where applicable, **reason/comment** where required, the
   **approval chain and decisions**, and a **correlation/idempotency reference**
   (POD-19). Visible to the company.
3. **Document approvals** and **journal sources** provide their own immutable trails.

Governance: quarterly access review (who holds which role), monthly audit review by
the owner, incident response procedure, data retention schedule, privacy policy.

## 11. Backups, retention and disaster recovery

- Managed PostgreSQL with daily full backup + WAL/PITR (RPO ≤ 15 min).
- Object storage versioning and lifecycle.
- Encrypted, off-site, tested restore quarterly (RTO ≤ 4 h).
- Retention policy per data class (see `04_DATABASE_BLUEPRINT.md` section 12).
- Deletion/export procedure for a company that leaves the service (with statutory
  finance retention).

## 12. How this addresses the audit findings

| Audit finding | Blueprint response |
|---------------|--------------------|
| SEC-01 / DB-01 RLS dormant | Enforced runtime role + request transaction + cross-tenant tests (`05` §6, ADR-103) |
| SEC-02 no recovery/MFA | Identity lifecycle (`05` §3) and REQ-IDN-02/03 |
| SEC-03 file downloads too broad | Owner-based file ACL (`05` §7, ADR-108) |
| SEC-04 upload memory | Per-kind limits and streaming in `06` |
| SEC-05 in-memory limits | Redis-backed limits (`03` §10, ADR-110) |
| SEC-06 global phone checks | Company-scoped identity checks, E.164 normalization |
| SEC-07 mutable audit | Append-only privileges (`05` §10) |
| SEC-08 bcrypt 10 | Target 12 with transparent rehash |
| SEC-09 env validation | Startup validation (`05` §9) |
| SEC-10 access-token window | Documented and accepted; revisit with deny-list |
| SEC-11 super token lifetime | IP allowlist optional, short-lived token, full audit |
| SEC-12 malware scanning | Scanned uploads in `05` §7 |
| SEC-13 GraphQL cost | Cost limit (`05` §8) |
| POD-18 (new) web tokens in localStorage | HttpOnly cookie session + CSRF (`05` §4.1, ADR-129) |
| POD-19 (new) audit detail | Activity event with role/scope/before-after/reason/approval/correlation (`05` §10) |

## 13. Security roadmap gates

- **Gate 1 (before external pilots):** RLS enforced, file ACL fixed, secrets validated, MFA for owners, recovery flow, rate limits shared, isolation tests green.
- **Gate 2 (before financial data):** ledger invariants, SoD, period close, audit privileges, penetration test.
- **Gate 3 (before enterprise contracts):** data-protection review, retention/DR evidence, access review, incident response runbook, third-party security assessment.
