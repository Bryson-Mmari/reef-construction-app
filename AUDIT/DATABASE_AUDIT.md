# Database Audit

**Engine:** PostgreSQL 18 with PostGIS (`construction-api/Dockerfile.postgres`)
**ORM:** Prisma 6.19.3 (`construction-api/prisma/schema.prisma`, 606 lines)
**Migrations:** 17 applied migrations in `construction-api/prisma/migrations/`
**Scale:** 24 models, 12 enums, 37 `@@index`, 7 composite `@@unique`, 6 field `@unique`

## 1. Data architecture

The database is a single shared schema for all tenants. Every business table carries a
`companyId` (directly or through its project), UUID primary keys (chosen so phones can
create rows offline), `Decimal(15,2)` money in Tanzanian shillings, and
latitude/longitude columns with PostGIS `geography(Point,4326)` companions for
distance checks.

### Model inventory

| Domain | Models |
|--------|--------|
| Company and people | `Company`, `User`, `Invitation`, `Client`, `ClientUser` |
| Projects | `Project`, `ProjectMember` |
| Documents | `Document` |
| Money | `BudgetLine`, `BudgetChange`, `Expense` |
| Work | `Stage`, `Task`, `ProgressReport`, `Media` |
| Platform | `SuperAdmin`, `SupportSession`, `AuditLog`, `SuperLoginCode` |
| Sessions and files | `RefreshToken`, `StoredFile` |
| Notifications | `Notification`, `DeviceToken`, `NotificationPreference` |

## 2. ERD (core relations)

```mermaid
erDiagram
  Company ||--o{ User : has
  Company ||--o{ Client : has
  Company ||--o{ Project : has
  Company ||--o{ Invitation : has
  Client ||--o{ Project : orders
  Client ||--o{ ClientUser : links
  User ||--o{ ClientUser : represents
  User ||--o{ ProjectMember : joins
  Project ||--o{ ProjectMember : has
  Project ||--o{ Stage : has
  Project ||--o{ Task : has
  Project ||--o{ Document : has
  Project ||--o{ BudgetLine : has
  Project ||--o{ Expense : has
  Project ||--o{ ProgressReport : has
  Project ||--o{ Invitation : optional
  Stage ||--o{ Task : groups
  Stage ||--o{ BudgetLine : optional
  Task ||--o{ ProgressReport : receives
  User ||--o{ TheTask : assigned
  ProgressReport ||--o{ Media : contains
  BudgetLine ||--o{ Expense : optional
  BudgetLine ||--o{ BudgetChange : history
  User ||--o{ Expense : records
  User ||--o{ RefreshToken : sessions
  User ||--o{ Notification : receives
  User ||--o{ DeviceToken : devices
  User ||--o{ NotificationPreference : settings
  SuperAdmin ||--o{ SupportSession : opens
  SuperAdmin ||--o{ AuditLog : writes
  SuperAdmin ||--o{ SuperLoginCode : receives
  Invitation }o--|| User : createdBy
```

(`TheTask` above stands for `Task.assignee`; Mermaid needs a distinct name for the
second User relation.)

## 3. Constraints and indexes

- **Primary keys:** UUID (`@default(uuid())`) on all 24 models.
- **Tenant-aware uniques:** `User @@unique([companyId, email])`,
  `@@unique([companyId, phone])`; `ProjectMember @@unique([projectId, userId])`;
  `NotificationPreference @@unique([userId, type])`; `DeviceToken
  @@unique([userId, deviceId])`; `ProgressReport @@unique([authorId,
  clientReportId])` for offline retry safety.
- **Secrets are hashed:** `Invitation.codeHash @unique`,
  `RefreshToken.tokenHash @unique`, `StoredFile.key @unique`.
- **Indexes** cover `companyId` on every tenant table, plus hot paths such as
  `ProgressReport(projectId, status)`, `Task(stageId)`, `Task(assigneeId)`,
  `AuditLog(companyId, createdAt)` and a GiST index on `Project.sitePoint`.
- **Foreign keys:** 35, all `ON DELETE RESTRICT ON UPDATE CASCADE` (Prisma default for
  required relations). There is no delete mutation for companies or projects, so the
  restrict behaviour is acceptable today but blocks future cleanup features.

## 4. Migration history

| # | Migration | Purpose |
|---|-----------|---------|
| 1 | `20261213233957_init` | 14 tables, enums |
| 2 | `20261213234057_postgis_and_rls` | geography columns, GiST indexes, RLS on 19 tables |
| 3 | `20261214001525_user_first_last_name` | split name |
| 4 | `20261214002850_user_company_wide_access` | accountant access |
| 5 | `20261214003046_task_report_project_ids` | denormalized project ids |
| 6 | `20261214005744_client_user_links` | multi-client logins |
| 7 | `20261214010000_client_user_rls` | RLS for client links |
| 8 | `20261214010244_super_admin` | super admins, support sessions, audit |
| 9 | `20261214010738_refresh_tokens_and_super_codes` | device sessions, codes |
| 10 | `20261214011000_refresh_token_rls` | RLS for sessions |
| 11 | `20261214013936_stored_files` | file registry |
| 12 | `20261214014500_stored_file_rls` | RLS for files |
| 13 | `20261214015315_reports_location_flags` | capture fields, flags |
| 14 | `20261214053038_notifications` | notification tables |
| 15 | `20261214053538_notification_rls` | RLS for notifications |
| 16 | `20261214060806_login_lockout` | failed logins, lock |
| 17 | `20261215063546_document_signed_by` | signer and note |

History is linear and consistent; the local database is in sync (`prisma migrate dev`
was last run on 15 December 2026). There are no down migrations (Prisma does not
generate them), so rollback means restoring a backup.

## 5. Tenant isolation

- **Application layer:** every resolver is expected to filter by `ctx.user.companyId`.
  Most do; CASL `accessibleBy()` is used for reads.
- **Database layer:** 19 tables have `ENABLE ROW LEVEL SECURITY` with policies reading
  `app.company_id()`. Tables without RLS: `SuperAdmin`, `SupportSession`, `AuditLog`,
  `SuperLoginCode`, `NotificationPreference` (no `companyId` column).
- **Actual enforcement: none.** The API never runs `SET LOCAL app.company_id`, and the
  configured database user is `postgres`, the schema owner, which bypasses RLS. The
  migration comment itself says RLS is dormant in local development. If the API were
  switched to a non-owner role today, every query would return nothing, because the
  session variable is never set.

## 6. Financial data structures

`BudgetLine.plannedAmount`, `BudgetChange.oldAmount/newAmount`,
`Expense.amount` and `Project.totalBudget` are `Decimal(15,2)` (maximum about 9.99
trillion TZS). Money crosses GraphQL as strings, never floats. There is no ledger,
no double-entry, no invoice/payment tables and no approval state on expenses. The
budget-change history is an append-only-by-convention table; nothing stops an API bug
from updating it.

## 7. Referential integrity

35 foreign keys cover the Prisma relations, but several important references are
plain strings with no constraint:

| Column | Table | Why it matters |
|--------|-------|----------------|
| `fileUrl` | `Document` | can point at a missing or foreign file |
| `fileKey` | `Media` | same |
| `receiptUrl` | `Expense` | same |
| `uploadedBy` | `Document`, `StoredFile` | no user FK |
| `signedById` | `Document` | signer can be deleted/renamed silently |
| `changedBy` | `BudgetChange` | history actor not protected |
| `companyId` | `AuditLog` | intentional (log survives company changes), but names require lookups |

File references are validated at write time by `assertFileInProject`
(`construction-api/src/storage/check.ts`), which reduces the risk, but nothing
prevents a later inconsistent state.

## 8. Findings

### DB-01 · High · Row-level security is dormant and not wired to requests
- **Component:** database / API context
- **Evidence:** RLS policies in `prisma/migrations/20261213234057_postgis_and_rls/migration.sql`; no `app.company_id` assignment anywhere in `construction-api/src` (verified by search); dev `DATABASE_URL` uses the owner role.
- **Impact:** a single missing `companyId` filter in any resolver leaks another company's data. The second lock the design promises does not exist.
- **Action:** create a non-owner runtime role, wrap each GraphQL/REST request in a transaction that runs `SET LOCAL app.company_id`, and test cross-tenant reads.
- **Dependencies:** SEC-01; needs a migration for the role and a context change.
- **Acceptance criteria:** with the runtime role, a query without an explicit company filter returns only the session tenant; an automated isolation test proves it; the owner role is not used by the API.

### DB-02 · Medium · File and actor references have no foreign keys
- **Component:** database
- **Evidence:** `schema.prisma:280-300` (`Document.fileUrl`, `uploadedBy`, `signedById`), `:323-334` (`BudgetChange.changedBy`), `:436-451` (`Media.fileKey`), `:336-354` (`Expense.receiptUrl`), `:542-556` (`StoredFile.uploadedBy`).
- **Impact:** orphaned or cross-tenant references can appear; history can lose its actor.
- **Action:** add relations (with `onDelete: SetNull` or `Restrict` as appropriate) or a documented polymorphic file registry.
- **Dependencies:** data backfill for existing rows.
- **Acceptance criteria:** deleting a referenced user/file is either blocked or explicitly nulls the field; no dangling keys remain in a check query.

### DB-03 · Medium · No idempotency or approval state on financial writes
- **Component:** database / money module
- **Evidence:** `Expense` (`schema.prisma:336-354`) has no unique client key, status or approver; `BudgetChange` has no immutability guard.
- **Impact:** a retried request (mobile offline queue, double tap) can duplicate an expense; no separation between recording and approving money.
- **Action:** add `clientExpenseId` unique per author, `status` (RECORDED/APPROVED/REJECTED), approver fields, and revoke UPDATE/DELETE on `BudgetChange` from the API role.
- **Dependencies:** expense workflow design (API-02, Phase 4).
- **Acceptance criteria:** a duplicated mutation returns the original row; only an authorized approver can change status; budget changes cannot be edited by the API role.

### DB-4 · Low · `ProgressReport.capturePoint` is never populated for new rows
- **Component:** database / reports
- **Evidence:** the geography column is added by raw SQL in `20261213234057_postgis_and_rls` and backfilled there; `submitReport` (`reports.ts:105-135`) writes only `captureLat`/`captureLng`, and the location check uses `lib/locationCheck.ts`, not PostGIS.
- **Impact:** the `ProgressReport_capturePoint_gist_idx` index is dead weight and spatial queries on reports would miss all new data.
- **Action:** either set `capturePoint` on insert (raw SQL in the transaction) or drop the column and index until needed.
- **Dependencies:** none.
- **Acceptance criteria:** every new report has a non-null `capturePoint` equal to its coordinates, or the column is removed by a migration.

### DB-05 · Low · `Invitation.status = EXPIRED` is never persisted
- **Component:** database / invitations
- **Evidence:** `InviteStatus` enum includes `EXPIRED` (`schema.prisma:94-99`), but `auth.ts` only writes `PENDING`/`USED` (and `CANCELLED` on cancel); `team.ts` computes `EXPIRED` for display.
- **Impact:** the table shows stale `PENDING` rows forever; queries filtering by status are misleading.
- **Action:** mark expired invitations in a job or on read, or document that `EXPIRED` is virtual.
- **Dependencies:** none.
- **Acceptance criteria:** a stored expired invitation is not reported as pending by any query.

### DB-06 · Low · No soft delete or archival strategy
- **Component:** database
- **Evidence:** all 35 FKs are `ON DELETE RESTRICT`; no `deletedAt` fields; no delete mutations for company/project.
- **Impact:** cleanup and GDPR-style removal are blocked; data grows forever.
- **Action:** decide per entity: archive flags for projects/documents, retention policy for reports/photos, and a documented deletion procedure.
- **Dependencies:** none.
- **Acceptance criteria:** a documented retention policy exists and a test deletes an archived project end to end.

### DB-07 · Low · `ProjectMember` has no `companyId`
- **Component:** database / RLS
- **Evidence:** `schema.prisma:266-276`; its RLS policy must join `Project`.
- **Impact:** tenant filters and indexes are less direct; RLS policy is more complex.
- **Action:** add `companyId` (backfilled from Project) if RLS is enforced.
- **Dependencies:** none.
- **Acceptance criteria:** the RLS policy uses the column directly and queries stay index-friendly.

### DB-08 · Low · Missing operational indexes and constraints
- **Component:** database
- **Evidence:** no index on `Invitation(projectId)`, `Expense(budgetLineId)`, `Document(signedById)`, `BudgetChange(budgetLineId)`; `ClientUser.companyId` exists but `ProjectMember` has no company index; `NotificationPreference` has no company context.
- **Impact:** acceptable at current size; relation loads will slow as data grows.
- **Action:** review with `EXPLAIN ANALYZE` after real data volumes, not pre-emptively.
- **Dependencies:** none.
- **Acceptance criteria:** every relation field used in a `where` or join has a supporting index or a written justification.
