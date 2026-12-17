# System Audit: Enterprise Construction ERP

**Audit date:** 17 December 2026
**Scope:** whole repository at branch `audit/enterprise-erp-readiness` (stacked on `mobile/flutter-app-setup`)
**Mode:** read-only inspection. No code, schema, data or configuration was changed by this audit.

**Severity scale**

| Level | Meaning |
|-------|---------|
| Critical | exploitable now, or the product cannot be trusted with real money or data |
| High | serious weakness or a core feature that does not exist |
| Medium | real gap that will hurt at scale, on mobile, or in daily use |
| Low | polish, maintainability or defense in depth |
| Info | observation or recommendation |

---

## Repository baseline (Part 1)

**Layout:**

```
reef-constraction-app/
├── construction-api/        Node/Express/Apollo/Prisma API, tests, Dockerfiles
├── construction-dashboard/  Nuxt 3 web dashboard
├── construction_app/        Flutter mobile app (Part A only)
├── DOCS/                    26 guides and change documents
├── AUDIT/                   this audit set
└── README.md
```

**Git:** remote `origin` = `github.com/Bryson-Mmari/reef-construction-app`.
26 local branches: `main` (all backend change branches merged) plus 8 unmerged
stacked feature branches (`frontend/nuxt-dashboard` → ... →
`mobile/flutter-app-setup`) and history branches already merged. Branch dependencies
are linear: each dashboard branch is based on the previous one, and the Flutter branch
is based on the super-admin branch. Nothing was pushed during this work.

**Uncommitted/untracked:** only `DOCS/Flutter App Setup, Login and Biometric Unlock.md`
(untracked, left untouched by this audit) and the new `AUDIT/` folder. The working tree
is otherwise clean.

**Dependencies:** API uses npm with a committed `package-lock.json`; the web app uses
pnpm with an **untracked** `pnpm-lock.yaml` and `pnpm-workspace.yaml`; Flutter uses pub
with a committed `pubspec.lock`. The web lockfile should be committed for reproducible
builds.

**Documentation:** `DOCS/` holds the specification and change guides (26 files). It is
the source of product intent; this audit measured the code against it.

**Duplicates/obsolete code:** no parallel module implementations. Two unused web
files were found (`composables/useAuth.ts`, `components/ConfirmDialog.vue`, WEB-09).
Merged history branches are not duplicates.

**Authoritative implementation per module:** see the table at the end of
`FEATURE_MATRIX.md`.

---

## 1. Executive summary

The repository is a three-part product: a GraphQL API (`construction-api`), a Nuxt web
dashboard (`construction-dashboard`) and a Flutter mobile app (`construction_app`).
The API is the strongest part: a coherent Prisma schema, CASL-based permissions,
company-scoped queries, JWT access tokens with rotating refresh tokens, a separate
super-admin identity, an audit log, local/S3 file storage and a real (if small) test
suite. It compiles cleanly (`tsc --noEmit` passes).

The product is **not yet enterprise-ready**. The main reasons:

1. **The mobile app is a shell.** Only Part A of the Flutter guide exists: project,
   theme, localization, platform settings. There is no router, no auth, no API client,
   no secure storage and no screens. `lib/main.dart` is still the counter demo.
2. **The web dashboard covers only part of the API.** It has overview, projects,
   review queue, budget, documents, team and super admin, but no notifications page
   (although the sidebar links to one), no task list, no report submission, no client
   management, no project editing and no account/session settings.
3. **Tenant isolation has a second lock that is not wired in.** RLS policies exist in
   the migrations, but the API never sets `app.company_id`, and the development
   database user is the table owner, so RLS never applies. Isolation depends entirely
   on every resolver filtering by `companyId`.
4. **There are real business-logic holes.** A budget line can be changed above the
   project budget through `changeBudgetLine`, although creation checks the cap. There
   is no approval, ledger or accounting trail behind expenses. Reports do not close
   tasks. Nothing enforces the workflow between stages, tasks and reports.
5. **Several enterprise domains do not exist at all:** procurement, inventory,
   workforce/attendance, payroll, health and safety, quality inspections, offline
   mobile sync, analytics and multi-instance production concerns.

The foundation is credible for a construction-tracking MVP, and the security
primitives are mostly well chosen. Closing the High items and building the mobile
app are the prerequisites before piloting with real companies.

---

## 2. Actual implementation status

| Area | Status | Evidence |
|------|--------|----------|
| API (GraphQL, auth, permissions) | Implemented, production-shaped | `construction-api/src` |
| Database (24 models, 17 migrations) | Implemented | `construction-api/prisma/schema.prisma` |
| Web dashboard | Partial | 14 pages in `construction-dashboard/pages` |
| Flutter app | Setup only (Part A) | `construction_app/lib` has 8 files |
| Automated API tests | Present, not run in this audit | `construction-api/tests` (6 files) |
| Web tests | Missing | no test runner in `construction-dashboard/package.json` |
| Mobile tests | Default template only | `construction_app/test/widget_test.dart` |
| CI pipeline | Missing | no CI configuration found |
| Production deployment | API container only | `construction-api/Dockerfile`, `docker-compose.yml` |

Verified in this audit: `npx tsc --noEmit` passes, `flutter analyze` reports no
issues, `flutter test` passes 1 default test. The API test suite was not run because
its setup truncates the test database, which the audit rules forbid; see
`TESTING_AUDIT.md`.

---

## 3. Critical technical weaknesses

| ID | Finding | Reference |
|----|---------|-----------|
| API-01 | `changeBudgetLine` bypasses the project budget cap enforced on create, and returns fake `spentAmount`/`remaining` (`'0'`) | `construction-api/src/graphql/resolvers/budget.ts:126-138`, `:166-215` |
| API-02 | No workflow closes tasks: approving a 100% report never sets the task DONE; stage status is never derived | `construction-api/src/graphql/resolvers/reports.ts:198-204`, `stages.ts` |
| SEC-01 | RLS is dormant: `app.company_id` is never set, and the dev DB role bypasses policies | `prisma/migrations/20261213234057_postgis_and_rls/migration.sql`; no `SET LOCAL` in `src` |
| MOB-01 | The Flutter app has no authentication, routing, storage or screens | `construction_app/lib/main.dart` (counter demo) |
| WEB-01 | The sidebar links to `/notifications`, which does not exist | `construction-dashboard/layouts/default.vue`; `pages/` |
| API-07 | Most list queries have no pagination (projects, tasks, clients, team, documents) | `typeDefs.ts:117-135` |

---

## 4. Security risks

Full detail in `SECURITY_AUDIT.md`. Summary:

- **High:** tenant isolation has no enforced second layer (SEC-01); no password reset
  or MFA for company users (SEC-02).
- **Medium:** file download is authorized by project read alone, not by the file's
  subject (SEC-03); upload buffers up to 150 MB in memory before the per-kind limit
  (SEC-04); rate limits are per-process and in memory (SEC-05); phone-number checks
  are global across companies and leak existence (SEC-06).
- **Low:** audit table is not append-only at the database level (SEC-07); bcrypt cost
  10 (SEC-08); no startup validation of required secrets (SEC-09); logout leaves the
  access token valid for up to 15 minutes (SEC-10).

Strengths worth keeping: two separate JWT secrets for user and super admin tokens,
refresh-token rotation with reuse detection, hashed refresh tokens and invite codes,
super-admin email codes with attempt limits, magic-byte file type detection,
path-traversal-safe local storage, GraphQL depth limit, Zod validation in the core
mutations, and reason requirements for sensitive actions.

---

## 5. Missing business capabilities

| Domain | Exists | Missing |
|--------|--------|---------|
| Multi-company / multi-project | Company, project, membership, roles | Company settings, branding upload, plan/billing |
| Financial accounting | Budget lines, expenses, budget changes | Approval, invoices, payments, ledger, reconciliation, exports |
| Procurement | Nothing | Suppliers, purchase orders, goods received |
| Inventory | Nothing | Materials, stock, stores, movements |
| Workforce | Users, roles, tasks | Attendance, timesheets, payroll, leave |
| Quality | Progress reports and review | Checklists, inspections, non-conformance |
| Health and safety | Nothing | Incidents, permits to work, safety briefings |
| Offline mobile | Nothing | Local queue, sync, conflict handling |
| Reporting/analytics | Overview counts, PDF progress report | Financial and operational analytics |
| Notifications | API + push + overdue job | Web notifications screen, real-time delivery |

---

## 6. Database architecture assessment

Full detail in `DATABASE_AUDIT.md`. In short: 24 Prisma models, UUID primary keys,
35 foreign keys, per-company indexes, Decimal(15,2) money, PostGIS geography points
and 19 tables with RLS policies. Weaknesses: RLS is not enforced, several file and
actor references are plain strings without foreign keys, no idempotency keys on
financial writes, no ledger, and the `capturePoint` geography column is only
backfilled by the migration and never set for new reports.

---

## 7. Web and mobile maturity

- **Web:** functional admin console for a subset of the API. Strong visual
  consistency and good role-aware navigation, but missing several whole screens and
  any automated tests or typecheck. See `WEB_AUDIT.md`.
- **Mobile:** setup only. No user can log in from it. See `MOBILE_AUDIT.md`.

---

## 8. Recommended architecture changes

Full reasoning in `ARCHITECTURE_DECISIONS.md`. The important ones:

1. Make RLS real: a dedicated non-owner database role, and a request-scoped
   transaction that sets `app.company_id`.
2. Replace hand-written GraphQL types + `any` resolvers with a typed approach
   (codegen or a schema builder) to stop type drift.
3. Move notifications, overdue jobs and rate limiting out of the API process before
   running more than one instance.
4. Add a DataLoader layer for relation fields.
5. Design the mobile offline sync (outbox + conflict rules) before writing screens.
6. Add a financial ledger and approval workflow instead of extending raw expense rows.

---

## 9. Prioritized implementation roadmap

Full plan in `IMPLEMENTATION_ROADMAP.md`. The order:

| Phase | Goal | Complexity |
|-------|------|-----------|
| 0 | Fix High/Medium security and business-logic defects | M |
| 1 | Production hardening (RLS, env validation, rate-limit store, audit immutability, CI) | M |
| 2 | Finish the Flutter app (Parts B/C: auth, storage, API client, screens) | L |
| 3 | Complete the web workflows (notifications, tasks, reports, clients, project edit, settings) | L |
| 4 | Financial workflows (expense approval, ledger, invoices, procurement) | XL |
| 5 | Enterprise modules (inventory, workforce, HSE, quality, analytics) | XL each |
| 6 | Scale-out deployment and offline operations | L |

---

## 10. Estimated complexity and dependencies

- Phase 0 is independent and should start now; it touches the API only.
- Phase 1 depends on Phase 0 decisions (DB role and context transaction).
- Phase 2 depends on the remaining Flutter guide (Part B/C), which is not in the
  repository yet, and on the biometric API mutations already present.
- Phase 3 is independent of 2 but should reuse the same GraphQL changes.
- Phase 4 depends on a documented accounting model; do not extend expenses before
  the ledger design is agreed.
- Phases 5 and 6 depend on real customer requirements and on Phases 1-4.

An engineering team of one senior full-stack developer plus one mobile developer
would need roughly 3-4 months for Phases 0-3, and several more for 4-6.
