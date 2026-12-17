# API Audit

**Stack:** Node.js 20, Express 4, Apollo Server 4, GraphQL 16, Prisma 6, PostgreSQL,
TypeScript (strict). Entry point `construction-api/src/index.ts`.
**Surface:** 29 queries, 43 mutations (25 + 4 queries and 39 + 4 mutations), 24 Prisma
models, 15 resolver modules (about 2,900 lines), 6 test files (about 1,170 lines).
**Verification run:** `npx tsc --noEmit` → exit 0.

## 1. Structure

```
src/
  index.ts              Express + Apollo, CORS, helmet, rate limits, REST routes
  context.ts            JWT verification, DB user reload, CASL ability
  abilities/            defineAbility.ts, guard.ts
  graphql/typeDefs.ts   single schema string
  graphql/resolvers/    auth, clients, projects, stages, reports, budget,
                        expenses, documents, team, notifications, superAdmin,
                        overview, health, index
  lib/                  auth, session, audit, money, invite, geo, locationCheck,
                        projectAccess, mail, google, names, prisma
  routes/               files.ts (upload/download), reports.ts (PDF)
  security/             headers, limits, operationLimit
  storage/              local, s3, rules, check, index
  notifications/        notify, push, audience
  reports/              buildPdf, loadReportData, photos
  jobs/overdue.ts       cron in the API process
```

Every query and mutation declared in `typeDefs.ts` has a resolver. No dead schema
entries were found.

## 2. What is done well

- A single context builder verifies both token families and reloads the user from the
  database, so role changes, deactivation and company suspension apply on the next
  request (`context.ts:44-97`).
- CASL abilities are central for reads (`abilities/defineAbility.ts`) and used through
  `accessibleBy` for list queries.
- `loadProject` gives the same "not found" answer for missing and forbidden projects
  (`lib/projectAccess.ts`).
- Zod validates the main write inputs (project, stage, task, report, client).
- Money stays `Decimal` in the database and strings on the wire (`lib/money.ts`).
- Refresh-token rotation with reuse detection, and device-bound sessions
  (`lib/session.ts`, `auth.ts:433-486`).
- Report submission has file ownership checks, idempotency by `clientReportId`, a GPS
  location check, and a transaction for the report + task status
  (`reports.ts:43-167`).
- Notifications are best-effort and never break the main action
  (`notifications/notify.ts`).
- Production errors are masked (`index.ts:25-36`).

## 3. Findings

### API-01 · High · Budget line changes bypass the project budget cap, and return wrong totals
- **Component:** money / `changeBudgetLine`
- **Evidence:** `createBudgetLine` checks the sum against `project.totalBudget` (`resolvers/budget.ts:126-138`), but `changeBudgetLine` (`:166-215`) never compares the new total. It also returns `spentAmount: '0'` and `remaining: '0'` regardless of real expenses (`:208-213`).
- **Impact:** a user can raise a line far above the project budget, invalidating the budget summary and any financial report. The wrong response can confuse the UI and any API consumer.
- **Action:** in one transaction, lock the project's lines, compute the new total, reject if it exceeds `totalBudget`, and return the real spent/remaining (reuse the summary mapping).
- **Dependencies:** none.
- **Acceptance criteria:** changing a line above the cap fails with a clear error; the returned `remaining` equals `planned - spent`; a test covers both.

### API-02 · High · Workflow does not close tasks or stages
- **Component:** work / reports, stages
- **Evidence:** approving a report only writes `task.progressPercent` (`reports.ts:198-204`); it never sets the task `DONE` at 100%. Stage status is never derived from its tasks (`stages.ts` has no such code). `updateTaskStatus` lets a manager set `DONE` with no approved report (`:204-221`). A later report can lower progress because there is no monotonic check.
- **Impact:** project progress, stage status and the overview "overdue tasks" count drift from reality; a task can be "done" without evidence or "pending" while fully reported.
- **Action:** define the state machine (task DONE requires an approved report at 100% or a manager override with note; stage DONE requires all tasks done; progress is max of approved reports), implement it in transactions, and show it in the UI.
- **Dependencies:** product decision; affects `ProgressReport`, `Task`, `Stage`.
- **Acceptance criteria:** an approved 100% report moves its task to DONE; a stage cannot be done with open tasks; progress never decreases; tests cover each transition.

### API-03 · Medium · Validation is inconsistent across mutations
- **Component:** API input layer
- **Evidence:** Zod is used for project/stage/task/report/client/register inputs, but not for `changeBudgetLine`, `addExpense`, `createBudgetLine`, `setCompanyActive`, `setUserActive`, `team` filters or `createInvitation` fields. `new Date(input.spentOn)` (`expenses.ts:92`) throws a raw Prisma error for an invalid date. Zod failures surface as long developer messages.
- **Impact:** bad data reaches the database or produces unhelpful 500-style GraphQL errors; financial rows accept arbitrary descriptions/dates.
- **Action:** one Zod schema per input at the resolver edge, mapped to a consistent `BAD_REQUEST` error; validate dates and positive amounts.
- **Dependencies:** none.
- **Acceptance criteria:** every mutation validates its input; invalid date/amount returns `BAD_REQUEST` with a short message; tests cover one invalid case per mutation group.

### API-04 · Medium · Most list queries have no pagination
- **Component:** API schema
- **Evidence:** `projects`, `tasks`, `clients`, `team`, `documents`, `stages`, `myTasks` return unbounded lists (`typeDefs.ts:117-135`); only reports, expenses, notifications, review queue and super-admin lists take `skip`/`take`.
- **Impact:** a company with thousands of projects/documents will overload the API and the web client; the dashboard also loads everything and filters in the browser.
- **Action:** add cursor or offset pagination with a default page size (e.g. 50), and update the web pages.
- **Dependencies:** none.
- **Acceptance criteria:** each list accepts `skip`/`take` (or a cursor) with a hard maximum; the dashboard paginates instead of loading all.

### API-05 · Medium · Authorization rules are duplicated outside CASL
- **Component:** API authorization
- **Evidence:** `MANAGERS = ['OWNER','ENGINEER','SUPERVISOR']` is repeated in `reports.ts:39`, `stages.ts:9`; `['OWNER','ENGINEER']` appears in `projects.ts`, `auth.ts`, `documents.ts:172`, `clients.ts:15`; `createStage` uses one pair while `updateStage` uses the MANAGERS list (`stages.ts:80`, `:103`).
- **Impact:** role policy drifts between endpoints (e.g. a supervisor can update a stage but not create one), and a permission change must be made in many files.
- **Action:** express every rule as a CASL ability (or a single policy module) and use `ability.can` everywhere.
- **Dependencies:** none.
- **Acceptance criteria:** role checks outside `defineAbility.ts` are gone; a permission test matrix covers each role × action.

### API-06 · Medium · Hand-written schema with `any` resolvers invites drift
- **Component:** API types
- **Evidence:** `typeDefs.ts` is a single template string; resolver arguments are `any` throughout; `Document.signedByName` needed a manual field resolver (`documents.ts:307-316`); `Project.totalBudget` can be `null` in the schema but the resolver returns a string for some roles (`projects.ts:245-250`).
- **Impact:** schema and runtime disagree silently; clients discover it at runtime; refactors are unsafe.
- **Action:** adopt GraphQL codegen (or a code-first schema builder) and type resolvers with generated types; add a schema snapshot test.
- **Dependencies:** none.
- **Acceptance criteria:** resolvers are typed, `tsc` catches a removed field, and the schema snapshot is reviewed on change.

### API-07 · Medium · N+1 queries on nested fields
- **Component:** API performance
- **Evidence:** `Project.client` (`projects.ts:232-233`), `Stage.tasks/taskCount/doneCount` (`stages.ts:224-237`), `Task.assignee/reportCount` (`:240-247`), `ProgressReport.author/media` (`reports.ts:308-312`), `Document.signedByName` (`documents.ts:307-316`), and `team` loads project members per user.
- **Impact:** a project page fans out into dozens or hundreds of queries; latency grows with data size.
- **Action:** add DataLoader per request for the repeated lookups and include relations in the parent query.
- **Dependencies:** API-06 helps typing.
- **Acceptance criteria:** a query for 100 projects executes a constant number of SQL statements (logged and asserted).

### API-08 · Medium · Invitation use-count has a race
- **Component:** invitations
- **Evidence:** `joinWithCode` reads the invitation, then creates the user and increments `usedCount` inside a transaction (`auth.ts:256-406`) without locking the row; two simultaneous joins with a single-use code can both pass the `usedCount < maxUses` check. `acceptInvitation` has the same pattern (`:409-470`).
- **Impact:** a multi-use or single-use code can be used more times than intended.
- **Action:** conditional update (`updateMany where usedCount < maxUses`) and check the count, or `SELECT ... FOR UPDATE` inside the transaction.
- **Dependencies:** none.
- **Acceptance criteria:** two parallel joins with `maxUses: 1` result in exactly one user; a concurrency test proves it.

### API-09 · Medium · Multi-step side effects are not atomic
- **Component:** documents / files
- **Evidence:** `saveReportAsDocument` saves the file, creates `StoredFile`, then creates `Document` outside a transaction (`documents.ts:273-298`); an upload leaves an orphan `StoredFile` if the document mutation fails (`routes/files.ts` then `uploadDocument`).
- **Impact:** orphaned files consume storage and can be downloaded by project members; partial state is hard to reconcile.
- **Action:** create the `StoredFile` + `Document` in one transaction (file write first, DB after; delete the file on failure) and add a cleanup job for unreferenced files.
- **Dependencies:** none.
- **Acceptance criteria:** a failed document upload leaves no stored file row or disk file; a dry-run cleanup lists zero orphans.

### API-10 · Medium · Background work runs inside the API process
- **Component:** jobs / notifications
- **Evidence:** `index.ts:77` calls `startOverdueJob()`, which schedules `node-cron` in the API (`jobs/overdue.ts:48-66`); push sending runs inline (`notifications/push.ts`).
- **Impact:** every API replica runs the job (duplicate notifications), a restart skips runs, and a slow push blocks a request.
- **Action:** move to a queue/worker (BullMQ or a separate cron container) with idempotent job keys.
- **Dependencies:** Redis or a scheduler in deployment.
- **Acceptance criteria:** two API instances send one overdue notification per task; the job can run without the API.

### API-11 · Low · Inconsistent GraphQL error codes
- **Component:** error handling
- **Evidence:** `forbid()` and `requireUser` set `FORBIDDEN`/`UNAUTHENTICATED` (`guard.ts`), but many resolvers throw plain `GraphQLError` (default `INTERNAL_SERVER_ERROR`) for user mistakes, e.g. `'A reason is required'` (`budget.ts:172`), `'Project not found'` (`projectAccess.ts` sets `NOT_FOUND` correctly), `toDecimal` throws a plain `Error` (`money.ts`).
- **Impact:** clients cannot distinguish a user error from a server error; the super admin UI and dashboard show "Something went wrong" in production.
- **Action:** use a small error helper with `BAD_REQUEST`, `NOT_FOUND`, `FORBIDDEN`, `CONFLICT` codes.
- **Dependencies:** none.
- **Acceptance criteria:** every expected error has a stable code; the web client maps them to messages.

### API-12 · Low · `updateProject` requires a `clientId` it silently ignores
- **Component:** projects
- **Evidence:** `updateProject` parses the full `projectSchema` (clientId required, `projects.ts:12-23`) but only writes name/type/description/coordinates/radius/budget/dates (`:126-155`), and never checks a new client belongs to the company.
- **Impact:** API consumers must send a field that has no effect; changing a project's client is impossible; confusion and wasted work.
- **Action:** either support client change with a company check, or split create/update schemas so `clientId` is not required on update.
- **Dependencies:** none.
- **Acceptance criteria:** update works without clientId; if client change is supported, it is validated and audited.

### API-13 · Low · No idempotency keys on money writes
- **Component:** expenses (see DB-03)
- **Evidence:** `addExpense` (`expenses.ts:51-136`) always creates a row; offline retry or double tap duplicates it.
- **Action / acceptance:** as DB-03.
- **Dependencies:** none.

### API-14 · Low · Orphan open support sessions accumulate
- **Component:** super admin
- **Evidence:** `companyDetail` creates a `SupportSession` on every call (`superAdmin.ts`), and the dashboard only ends the last one on leave; expired sessions are never cleaned.
- **Impact:** audit noise and unbounded growth; old sessions stay `endedAt: null` forever.
- **Action:** reuse an existing open session if one exists, and add a cleanup job that closes expired ones.
- **Dependencies:** none.
- **Acceptance criteria:** opening the same company twice within an hour reuses one session; expired sessions get `endedAt` set.

### API-15 · Low · Notification delivery is not real-time and has no retry
- **Component:** notifications
- **Evidence:** `notifyLater` fires and forgets (`notify.ts:73-75`); the web polls nothing (no page), mobile has no FCM client.
- **Impact:** users miss updates; a failed push is lost silently.
- **Action:** add a persisted outbox with retry, and GraphQL subscriptions or polling for the web.
- **Dependencies:** none.
- **Acceptance criteria:** a failed push is retried; the web shows a new notification without a reload (or documented polling).

## 4. Missing API capabilities

- Password reset / MFA / email verification (SEC-02).
- Expense approval, invoices, payments, procurement (enterprise domains).
- Search across projects/documents (only per-list `contains`).
- Batch/bulk operations (creating many expenses or members).
- File deletion / retention.
- Webhooks / integrations.
- GraphQL subscriptions.
- Company settings mutation (name, logo, currency).
- Project archive/delete.
- Task comments or activity feed.
