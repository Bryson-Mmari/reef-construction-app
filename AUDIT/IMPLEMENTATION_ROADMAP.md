# Implementation Roadmap

Derived from the findings in `SYSTEM_AUDIT.md`, `API_AUDIT.md`, `SECURITY_AUDIT.md`,
`DATABASE_AUDIT.md`, `WEB_AUDIT.md`, `MOBILE_AUDIT.md` and `TESTING_AUDIT.md`.

**Complexity:** S = up to 2 days, M = 3-10 days, L = 2-6 weeks, XL = 6+ weeks for a
small team. Estimates assume one senior full-stack developer plus one mobile developer
where relevant.

**Prerequisite:** the eight feature branches (`frontend/nuxt-dashboard` through
`mobile/flutter-app-setup`) are stacked and unmerged. Merge them in order (or squash
them) before starting, so the roadmap works on one line of history.

---

## Phase 0 · Correctness and security quick wins (M, 1-2 weeks)

Goal: stop the defects that can corrupt money or leak data, before adding features.

| # | Item | Findings | Est. |
|---|------|----------|------|
| 0.1 | Enforce the budget cap on `changeBudgetLine` and return real totals | API-01 | S |
| 0.2 | File download authorization by owning record + access class | SEC-03, ADR-018, DB-02 | M |
| 0.3 | Upload limit per kind before buffering | SEC-04 | S |
| 0.4 | Scope phone checks, normalize to E.164, neutral messages | SEC-06 | S |
| 0.5 | Validate all mutation inputs (Zod) and unify error codes | API-03, API-11 | M |
| 0.6 | Fix `updateProject` schema (clientId required but ignored) | API-12 | S |
| 0.7 | Remove or build the Notifications link; fix the empty Reports tab | WEB-01, WEB-02 | S |
| 0.8 | Validate required env secrets at startup; bcrypt cost 12 | SEC-09, SEC-08 | S |
| 0.9 | Lock invitation rows against over-use | API-08 | S |
| 0.10 | Document data retention and the 15-minute access-token window | SEC-10, DB-06 | S |

**Exit criteria:** every High/Medium fix in 0.1-0.9 has a regression test; `tsc` and
the API suite pass in CI (Phase 1.5 can come first if needed).

---

## Phase 1 · Production hardening (M, 2-4 weeks)

Goal: make the platform safe to run for several companies and more than one instance.

| # | Item | Findings | Depends on |
|---|------|----------|------------|
| 1.1 | Non-owner DB role + request transaction setting `app.company_id`; RLS test | DB-01, SEC-01, ADR-011 | 0.2 |
| 1.2 | Redis-backed rate limits and operation limits | SEC-05 | infrastructure |
| 1.3 | Worker for overdue/cleanup/push instead of in-process cron | API-10, ADR-013 | infrastructure |
| 1.4 | Append-only audit privileges + retention | SEC-07 | 1.1 |
| 1.5 | CI: API tests with Postgres service, Flutter analyze/test, web typecheck | TEST-01, TEST-06 | web typecheck |
| 1.6 | GraphQL codegen / typed resolvers + schema snapshot | API-06, ADR-012 | none |
| 1.7 | DataLoader for nested relations | API-07, ADR-014 | 1.6 |
| 1.8 | Pagination on all list queries + web use | API-04, WEB-11 | none |
| 1.9 | Cover the security paths with tests; coverage threshold | TEST-02, TEST-05 | 1.5 |
| 1.10 | Password reset, email verification, optional TOTP | SEC-02 | SMTP/SMS |

**Exit criteria:** a staging deployment with two API replicas passes the isolation,
permission and auth suites; no in-memory state is required for correctness.

---

## Phase 2 · Mobile MVP (L, 4-8 weeks)

Goal: workers and clients can actually use the product.

| # | Item | Findings | Depends on |
|---|------|----------|------------|
| 2.1 | Decide the final application ID/domain | MOB-04 | business |
| 2.2 | Token store, API client with refresh, auth controller, providers | MOB-01 | API auth stable |
| 2.3 | GoRouter with guards; splash, login, join, unlock, offline, home | MOB-01 | 2.2 |
| 2.4 | Biometric unlock with PIN/password fallback | MOB-01 | 2.2 |
| 2.5 | Project/task list and report submission with camera + location | WEB-07 | API exists |
| 2.6 | Push notifications (FCM) + device registration | API-15 | Firebase project |
| 2.7 | Tests for the auth controller, refresh and router | MOB-05, TEST-04 | 2.2 |
| 2.8 | Flavors dev/prod + CI build | MOB-06 | CI |

**Exit criteria:** a worker logs in on a real Android phone, submits a report with a photo, a manager reviews it, and the session survives restarts and token expiry.

---

## Phase 3 · Web workflow completion (L, 3-6 weeks)

Goal: the dashboard covers the whole API for office users.

| # | Item | Findings | Depends on |
|---|------|----------|------------|
| 3.1 | Notifications page (list, mark read, settings) | WEB-01, WEB-03, API-15 | pagination |
| 3.2 | My tasks + task detail; project task management | WEB-03 | API-02 decisions |
| 3.3 | Clients section | WEB-04 | none |
| 3.4 | Project edit page | WEB-05, API-12 | 0.6 |
| 3.5 | Settings: profile, device sessions, notification preferences, language | WEB-06, WEB-12 | SEC-02 |
| 3.6 | Report submission form on the web | WEB-07 | none |
| 3.7 | Workflow state machine (task/stage/report) end to end | API-02 | product decisions |
| 3.8 | Web tests: vue-tsc, component tests, one e2e flow | TEST-03, WEB-08 | CI |
| 3.9 | Accessibility pass (labels, table headers, axe) | WEB-10 | none |
| 3.10 | Replace native confirm/delete dead code | WEB-09 | none |

**Exit criteria:** every page in `FEATURE_MATRIX.md` that says "Partial" for web becomes "Yes", with tests.

---

## Phase 4 · Financial ERP (XL, 8-16 weeks)

Goal: money is auditable, not just recorded.

| # | Item | Findings | Depends on |
|---|------|----------|------------|
| 4.1 | Document the accounting model (chart of accounts, postings) | ADR-015 | finance stakeholder |
| 4.2 | Expense approval workflow + idempotency | DB-03, API-13 |
| 4.3 | Append-only ledger and reconciliation | ADR-015 |
| 4.4 | Invoices, payments, receipts, credit notes | FEATURE_MATRIX |
| 4.5 | Procurement: suppliers, purchase orders, goods received | FEATURE_MATRIX |
| 4.6 | Financial reports and exports (PDF, Excel) | reporting |
| 4.7 | Budget revisions with approval | API-01 |

**Exit criteria:** an accountant can record, approve, pay and reconcile an expense against a project budget, and every amount is traceable to a ledger entry.

---

## Phase 5 · Enterprise modules (XL each, parallelizable)

Choose with customers; each is 6+ weeks.

- **Inventory:** materials, stores, stock movements, low-stock alerts, link to procurement.
- **Workforce:** attendance, timesheets, leave, payroll export, certifications.
- **Health and safety:** incidents, inspections, permits to work, briefings, PPE.
- **Quality:** inspection checklists, non-conformance reports, snags, handover packs.
- **Analytics:** financial and operational dashboards, scheduled reports, data warehouse export.

Each starts with its own audit document (entities, roles, workflows) before code.

---

## Phase 6 · Scale and offline operations (L, 4-8 weeks)

| # | Item | Findings |
|---|------|----------|
| 6.1 | Offline-first mobile outbox with conflict rules | ADR-016 |
| 6.2 | Observability: structured logs, metrics, tracing, alerts | production |
| 6.3 | Backups, restore drills, disaster recovery | production |
| 6.4 | Multi-instance deployment, queues, object storage | ADR-013 |
| 6.5 | Load tests and performance budgets | TEST-07 |
| 6.6 | Data retention jobs (reports, media, notifications, sessions) | DB-06 |

---

## Priority matrix (top 15 items)

| Rank | Item | Why | Findings |
|------|------|-----|----------|
| 1 | File download ACL | cross-role data exposure now | SEC-03 |
| 2 | Budget cap on change | money integrity now | API-01 |
| 3 | RLS enforcement | one missed filter = tenant leak | SEC-01, DB-01 |
| 4 | Mobile auth + screens | product is unusable on phones | MOB-01 |
| 5 | Workflow state machine | progress and tasks are wrong | API-02 |
| 6 | Notifications page | dead navigation for every user | WEB-01 |
| 7 | Input validation | financial garbage data | API-03 |
| 8 | CI pipeline | prevents regressions while fixing everything else | TEST-01 |
| 9 | Upload memory limit | availability | SEC-04 |
| 10 | Password reset/MFA | enterprise requirement | SEC-02 |
| 11 | Typed schema/codegen | enables safe refactors | API-06 |
| 12 | Pagination | scale | API-04 |
| 13 | Worker/Redis | multi-instance correctness | API-10, SEC-05 |
| 14 | Ledger/approval | real accounting | ADR-015 |
| 15 | Offline sync | site reality | ADR-016 |

## Sequencing summary

```
Merge branch stack
  └─ Phase 0 (M) ── Phase 1 (M) ── Phase 2 (L) ── Phase 3 (L) ── Phase 4 (XL) ── Phase 5 (XL each) ── Phase 6 (L)
                     └─ Phase 3 can run in parallel with Phase 2
```

Phases 0 and 1 are prerequisites for trusting the system with real company data.
Phase 2 is what makes the product usable by site staff. Phase 4 is what makes it an
ERP rather than a project tracker.
