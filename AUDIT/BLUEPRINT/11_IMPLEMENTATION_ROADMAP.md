# 11 · Implementation Roadmap

This plan sequences the blueprint. It is dependency-driven, not date-driven; effort
bands are relative (S ≤ 2 weeks, M ≤ 2 months, L ≤ 4 months, XL > 4 months for a team
of 2-4 developers). No phase is promised before the previous foundation is accepted.

**Complete-product commitment (POD-21/22/G1):** every module in
`02_ENTERPRISE_MODULE_ARCHITECTURE.md` is in final scope. A phase may delay a module,
never delete it. "Phase complete" always means the workflow works end to end with
security, tests and documentation - not that screens or tables exist.

## 0. Existing functionality: retain, improve, redesign, new

| Classification | Items |
|----------------|-------|
| **Retain** | JWT + rotating refresh sessions, CASL core, company-scoped queries, project/stage/task/report APIs, file storage abstraction, notifications/push, PDF reports, super-admin platform, PostGIS location checks, audit log |
| **Improve** | Budget/expense validation and integrity; document versions/signature; team/invitations limits; web notifications page; project edit; task workflow; tests and CI; upload limits; health/observability |
| **Redesign** | RLS enforcement; file download authorization; `Client` into business partner; budget lines into cost control; document version field into `doc_version`; report/task progress state machine; super-admin sessions |
| **New** | Branches/departments, scoped roles, approval engine, currencies/tax/sequences, contracts, BOQ/estimating, procurement, inventory, workforce, subcontracts, equipment, finance/accounting, quality, HSE, reporting, mobile offline app |

## 1. Phase map

```mermaid
flowchart LR
  P0[Phase 0<br/>remediate + CI] --> P1[Phase 1<br/>admin, identity, approvals]
  P1 --> P2[Phase 2<br/>finance core]
  P2 --> P3[Phase 3<br/>projects, contracts, BOQ, cost]
  P3 --> P4[Phase 4<br/>procurement + inventory]
  P4 --> P5[Phase 5<br/>site, workforce, subcontracts, equipment]
  P5 --> P6[Phase 6<br/>quality, HSE, documents, collaboration]
  P6 --> P7[Phase 7<br/>reporting + BI]
  P1 --> PM[Phase M<br/>mobile offline]
  PM --> P8[Phase 8<br/>integrations + scale]
```

Web work runs continuously in each phase. Mobile starts after the Phase 1-2 API contracts
are stable and proceeds in parallel with Phases 3-6.

---

## Phase 0 · Foundation remediation and engineering hygiene (M)

**Objective:** remove the known defects and make every later change testable.

**Features:** none new; quality and security only.

**Backend tasks**
- Budget cap on `changeBudgetLine`, correct spent/remaining (API-01).
- File download owner-based ACL + `StoredFile` owner fields (SEC-03, ADR-108).
- Per-kind upload limit before buffering (SEC-04).
- Company-scoped phone checks and E.164 normalization (SEC-06).
- Zod validation for every mutation, consistent error codes (API-03, API-11).
- Project update schema fix (API-12).
- Invitation locking (API-08).
- Startup environment validation; bcrypt 12 (SEC-08, SEC-09).
- Web notifications link/page or remove; Reports tab (WEB-01, WEB-02).
- RLS runtime role spike (design + failing test), full work in Phase 1.

**Database tasks**
- Add `StoredFile.ownerType/ownerId/accessClass` (expand-only migration).
- Add `Expense.clientExpenseId` unique per author.
- Add indexes for the new lookups.
- No destructive migration; no RLS switch yet.

**Web tasks**
- Add `vue-tsc` typecheck script and fix errors.
- Notifications page (list + mark read) or hide the link.
- Reports tab.
- Use or remove `useAuth`/`ConfirmDialog`.

**Mobile tasks**
- Keep `flutter analyze`/`flutter test` green in CI (no feature work).

**Platform/release tasks**
- Baseline observability (structured logs, error reporting, metrics, alerts).
- Backup and restore drill; documented RPO/RTO.
- Safe migration process (expand/contract, staging rehearsal) and release checklist.
- CI/CD with a manual production gate.

**Dependencies:** current stacked branches merged or squashed first.

**Risks:** touching authorization on a working API; mitigate with the existing permission/isolation tests plus new regression tests per fix.

**Testing:** regression test per finding; `tsc`, API suite, Flutter checks, web typecheck.

**Acceptance:** every High/Medium security/business finding from the audit that is in scope has a test; CI runs on every change; RLS spike documented; a restore drill is recorded; a release checklist exists.

---

## Phase 1 · Enterprise administration, identity and approvals (L)

**Objective:** the organizational and governance foundation every module uses.

**Features:** platform tenant/group/legal-entity model (one legal entity per tenant initially), branches, departments, scoped roles, permission policies, approval engine, currencies/rates, **platform tax rule packs + legal-entity tax profiles**, sequences, fiscal years/periods, **mandatory MFA for privileged roles**, recovery, email verification, **HTTP-only cookie web sessions with CSRF**, subscription entitlements (basic).

**Backend tasks**
- Extend `Company`, `User`; add `org_legal_entity`, `plt_group`/group relationship, `org_*`, `iam_*`, `fin_currency`, `fin_exchange_rate`, `plt_tax_rule_pack`, `plt_tax_code`, `plt_tax_code_version`, `org_tax_profile`, `org_tax_registration`, `org_sequence`.
- Cookie session transport + CSRF for the web; mobile keeps its bearer model.
- Tax resolution service: code version valid on the transaction date, snapshotted on posted lines.
- Approval engine (submit/decide/cancel/delegate), snapshot and history.
- Scoped authorization in CASL; `requirePermission` guard; policy tests.
- MFA TOTP, recovery codes, password reset, email verification.
- Enforce RLS with the runtime role and request transaction (ADR-103).
- Redis-backed rate limits (ADR-110).
- Notification outbox + worker skeleton.

**Database tasks**
- New tables in `04_DATABASE_BLUEPRINT.md` §3; RLS policies for each.
- Migrate `User.role` into primary assignments; backfill branch/department defaults.
- Period and currency backfill for existing companies.

**Web tasks**
- Admin section: company, legal entities, branches, departments, users, roles, approvals, currencies, exchange rates, tax profiles, sequences.
- Super admin tax rule pack management.
- Role-aware navigation from the new assignment model.
- Approval inbox + approval panel.
- MFA/recovery screens.

**Mobile tasks**
- Login/join/unlock against the new identity; token store; router guards (Phase M start).

**Dependencies:** Phase 0.

**Risks:** authorization regressions, RLS switch, approval complexity. Mitigate with dual-run tests and 3 default workflow templates only.

**Testing:** permission matrix (role × scope × action), RLS isolation, approval state machine, MFA/recovery, sequence concurrency.

**Acceptance:** a user with a branch-scoped role sees only that branch's data; an approval can be submitted, approved and rejected with full history; a cross-tenant query returns nothing under the runtime role; MFA enrollment works.

---

## Phase 2 · Finance core (XL)

**Objective:** a trustworthy double-entry accounting backbone.

**Features:** chart of accounts, fiscal periods, journal, posting rules, AR (invoices/receipts/credit notes), AP (bills/payments/debit notes), **cash, bank and mobile-money accounts** + reconciliation, petty cash, expense approval/posting, tax posting, retention/advance accounts, **multi-currency with realized/unrealized FX**, trial balance, P&L, balance sheet, cash flow, project profitability.

**Backend tasks**
- `fin_*` tables and services; balance trigger; period guard; immutability; legal-entity scope.
- `fin_mobile_money_account/transaction/statement_line`; FX gain/loss and revaluation services.
- Posting service with source uniqueness; reversal.
- AR/AP payment allocation; aging.
- Bank statement import and matching.
- Expense workflow integration with the approval engine.
- Financial statements.
- Seed a default chart of accounts (Tanzania-oriented template).

**Database tasks**
- Finance tables, privileges (API role cannot update/delete posted rows), indexes.
- Backfill existing `Expense` and `BudgetLine` into the new model (expand/contract).

**Web tasks**
- Chart of accounts, journal composer, invoices/bills, receipts/payments, bank reconciliation, periods, financial statements, expense approval.

**Mobile tasks**
- None required (expenses can be recorded offline as drafts if approved later).

**Dependencies:** Phase 1 (approvals, currency, periods, RLS).

**Risks:** accounting model mistakes are expensive. Mitigate with an accountant's sign-off on the chart and posting rules, invariant tests, and parallel run with a spreadsheet for one pilot project.

**Testing:** every posting example in `04_DATABASE_BLUEPRINT.md` §8.6; trial balance balances after random operations; period lock; reversal; AR/AP aging; permission matrix (accountant vs PM).

**Acceptance:** a pilot project's month can be closed with a balanced trial balance, a P&L matching a manual reconciliation, and no posted row editable by the API role.

---

## Phase 3 · Projects, contracts, BOQ, budgets and cost control (L)

**Objective:** the commercial and delivery core from contract to cost control.

**Features:** CRM lead/opportunity/quotation, tender, contracts + variations + certificates, project WBS/schedule/milestones, BOQ + estimates, budgets + revisions, commitments, cost transactions, forecasts.

**Backend tasks**
- `crm_*`, `contract_*`, `boq_*`, `estimate_*`, `cost_*`, project extensions.
- Certificate → customer invoice → journal orchestration.
- Project phase lifecycle with gates.
- Cost transaction derivation from journal and stock events.
- Schedule baseline and progress.

**Database tasks**
- New tables per DB blueprint §4-5; migrate existing `BudgetLine` and `BudgetChange`.
- RLS policies.

**Web tasks**
- CRM pipeline, tender, quotation.
- Contract detail, variation, certificate.
- Project schedule, BOQ, budget, cost report.
- Certificate approval UI.

**Mobile tasks**
- Project/task read; measurement capture (photos + qty) queued offline.

**Dependencies:** Phase 2 (invoices/journal), Phase 1 (approvals).

**Risks:** BOQ import formats, certificate math, schedule scope. Mitigate with Excel templates and pilot data.

**Testing:** BOQ math, certificate retention/advance, budget cap, cost roll-up vs ledger, project isolation.

**Acceptance:** generate a certificate, approve it, create the invoice and journal, and see the project cost and profitability update in one traceable chain.

---

## Phase 4 · Procurement and inventory (XL)

**Objective:** materials traceable from request to site consumption.

**Features:** requisitions, RFQs/quotes, POs, GRNs, supplier invoices/returns, warehouses, items, **online-confirmed movements**, balances, transfers, issues, counts, reservations, reorder, **weighted-average valuation incl. landed cost**, **BOQ-linked consumption with wastage**, inventory-to-ledger reconciliation.

**Backend tasks**
- `proc_*`, `inv_*` tables and services.
- Movement ledger + balance cache in one transaction with row locking (never negative).
- Weighted average valuation (receipts, issues, transfers, returns, adjustments, counts, reversals).
- Material consumption links `boqItemId` + `costCodeId` + wastage; variance read model.
- PO/GRN/invoice matching.
- Reorder and low-stock events.
- Cost posting to project and finance.

**Database tasks**
- Inventory and procurement tables, immutability privileges, balance rebuild job.
- RLS.

**Web tasks**
- Requisition → RFQ → PO screens; GRN; stores; movements; counts; supplier pages.

**Mobile tasks**
- Storekeeper: capture stock operations offline as **drafts**; the server confirms or rejects them on sync (no local balance change).
- Supervisor: material request.

**Dependencies:** Phase 3 (projects/cost codes), Phase 2 (posting).

**Risks:** stock reconciliation, offline issues, valuation errors. Mitigate with invariants and a nightly rebuild.

**Testing:** sum(movements) = balance after randomized operations; transfer neutrality; issue limits; PO/GRN tolerance; offline replay no duplicates.

**Acceptance:** a PO is fully received, stocked, transferred, issued to a project, costed in the ledger, and the stock balance reconciles to the movements.

---

## Phase 5 · Site operations, workforce, subcontracts, equipment (XL)

**Objective:** run the site and the labour force.

**Features:** daily reports, diaries, instructions, attendance, timesheets, labour allocation, payroll (export first, jurisdiction-aware deductions), subcontracts/valuations/certificates, equipment register/usage/maintenance/fuel/rentals.

**Backend tasks**
- `site_*`, `hr_*`, `sub_*`, `eq_*` tables/services.
- Payroll run + posting; timesheet locking.
- Subcontract valuation → AP + project cost.
- Equipment usage → cost.
- Report workflow state machine (task/stage progress).

**Database tasks**
- New tables, RLS, indexes.

**Web tasks**
- Daily report, attendance grid, timesheets, payroll run, subcontract agreement/valuation, equipment register.

**Mobile tasks**
- Attendance, daily report, timesheet, task start, inspection photos (offline queue).

**Dependencies:** Phase 3-4; Phase 1 approvals.

**Risks:** payroll rules vary; subcontract math; offline conflict. Mitigate with payroll export first and a clear valuation template.

**Testing:** timesheet → payroll totals; valuation → cost/journal; equipment cost allocation; offline attendance dedupe.

**Acceptance:** a month of attendance and timesheets produces a payroll run that posts, and a subcontract valuation produces a certificate, AP, and project cost.

---

## Phase 6 · Quality, HSE, documents and collaboration (L)

**Objective:** control, evidence and communication.

**Features:** inspection plans/checklists/results/NCRs/actions, risk assessments/toolbox/inspections/incidents/actions/PPE, document types/versions/approvals/signatures/access/retention, comments/mentions/activity timeline, notifications across web/mobile/email/SMS, **jurisdiction compliance register/evidence/reports**.

**Backend tasks**
- `qms_*`, `hse_*`, `doc_*`, `col_*`, shared `act_corrective_action`.
- Outbox + worker notifications; templates EN/SW.
- Signature evidence and immutable versions.

**Database tasks**
- New tables, RLS.

**Web tasks**
- Inspections, NCRs, incident register, document library/viewer/signature, notifications, comments.

**Mobile tasks**
- Inspection checklists, incident reporting, document view, notifications.

**Dependencies:** Phases 1-5 (projects, staff, files).

**Risks:** photo upload volume, signature expectations. Mitigate with compression, retention, and legal review of signature evidence.

**Testing:** NCR blocks completion when configured; incident notification; document ACL by role; signature evidence hash.

**Acceptance:** an NCR from inspection to corrective action to closure is fully traceable, and a signed document version cannot be modified.

---

## Phase 7 · Reporting and BI (L)

**Objective:** give management trustworthy numbers.

**Features:** all reports in `10_REPORTING_AND_ANALYTICS.md`, dashboards per role, exports, scheduled reports, KPI reconciliation.

**Backend tasks**
- Read models/materialized views, refresh worker, report queries, export templates, scheduling.
- Reconciliation job and alerts.

**Web tasks**
- Dashboards, report pages, filters, exports, scheduled report admin.

**Mobile tasks**
- A small set of KPI cards for managers (optional).

**Dependencies:** data from Phases 2-6.

**Risks:** wrong numbers erode trust. Mitigate with KPI definitions and reconciliation tests against the ledger.

**Testing:** each KPI equals its source query; dashboard performance with a large dataset; tenant filters in every view.

**Acceptance:** the executive dashboard reconciles with the trial balance and stock ledger for the pilot company.

---

## Phase M · Mobile offline field app (L)

**Objective:** field staff can work without signal.

Runs after the Phase 1-2 API contract is stable, in parallel with Phases 3-7.

**Features:** all of `08_FLUTTER_MOBILE_BLUEPRINT.md`: auth/unlock, local DB, pull sync, outbox push, media, reports, daily reports, attendance, inspections, incidents, stores, notifications, conflicts.

**Backend tasks:** sync delta query, idempotency table, change log, device registration, mobile-specific upload endpoints.

**Database tasks:** `sync_change`, `sync_device`, `org_idempotency_key`.

**Mobile tasks:** the full app in eight increments (section 17 of the mobile blueprint).

**Web tasks:** sync/monitoring admin view for support.

**Dependencies:** Phases 1-2 (identity), Phase 4-6 for each feature's API.

**Risks:** conflicts, data loss, device variance. Mitigate with a sync simulator, field trial, and conflict UX.

**Testing:** offline/online simulation, conflict injection, media resume, background sync on a real device.

**Acceptance:** a worker completes a full day offline (reports, attendance, photos) and syncs with zero duplicates and zero lost records.

---

## Phase 8 · Integrations and scale-out (L)

**Objective:** connect to the outside world and run at scale.

**Features:** SMS, mobile money, bank feeds, e-signature provider, webhooks, accounting/BI export, multi-instance API + worker, observability, backups/DR drills, retention jobs, **additional jurisdiction packs and localization**.

**Dependencies:** Phases 1-7.

**Risks:** provider contracts, reconciliation, operational complexity.

**Testing:** integration fakes + sandbox, failover, restore drill.

**Acceptance:** a payment callback reconciles to a receipt; the platform runs two API replicas and one worker with no duplicate jobs; a restore drill meets RTO.

---

## Standard phase gate (applies to every phase)

No phase is accepted until all of these exist:

| Gate item | Evidence |
|-----------|----------|
| Functional acceptance | Every listed feature demonstrated end to end on seeded data |
| API acceptance | Schema, resolvers, authorization and error handling reviewed; contract snapshot |
| Database acceptance | Migration rehearsed on a production copy; constraints and indexes verified; rollback plan |
| UI acceptance | Web and mobile screens (as applicable) meet the UX checklist, loading/empty/error states |
| Security tests | Role matrix, tenant isolation, file ACL, token/session tests for the phase |
| Integration tests | Cross-module workflows of the phase pass in CI |
| Regression tests | Full previous suite green; no dropped module |
| Documentation | Module doc, API changes, runbook, traceability matrix updated |
| Explicit release gate | Product owner (and accountant/legal reviewer where applicable) signs the gate |

## 2. Effort summary

| Phase | Band | Main uncertainty |
|-------|------|------------------|
| 0 | M | hidden regressions |
| 1 | L | RLS switch, approval config |
| 2 | XL | accounting sign-off |
| 3 | L | BOQ/certificate complexity |
| 4 | XL | stock integrity |
| 5 | XL | payroll and subcontract rules |
| 6 | L | document/signature scope |
| 7 | L | data volume |
| M | L | offline conflicts |
| 8 | L | providers |

## 3. Milestones and gates

| Gate | After | Evidence required |
|------|-------|-------------------|
| G0 Secure foundation | Phase 0 | Audit High/Medium fixed with tests, CI green |
| G1 Governance ready | Phase 1 | RLS test, approval demo, MFA demo, cookie+CSRF test, legal-entity isolation test, tax pack resolution test |
| G2 Books closed | Phase 2 | Pilot month closed with balanced TB |
| G3 Project-to-cash | Phase 3 | Certificate → invoice → receipt trace |
| G4 Supply chain | Phase 4 | PO → stock → cost reconciliation; no negative stock under concurrency; BOQ wastage report |
| G5 Full operations | Phase 5 | Payroll and subcontract certificate posted |
| G6 Compliance | Phase 6 | NCR/incident traceability |
| G7 Trusted numbers | Phase 7 | KPI reconciliation report |
| G8 Field-ready | Phase M | Offline field trial report |
| G9 Scale-ready | Phase 8 | DR drill + multi-instance run |

## 4. Cross-phase engineering standards

- Trunk-based-ish flow with short feature branches; the current stacked branches merged first.
- Every module ships with tests, documentation and seed data.
- No schema change without an expand/contract migration plan and a backup.
- No module starts before its dependency gate is accepted.
- Each phase ends with a demo on seeded data and an updated traceability matrix.
- Performance budget: API p95 < 500 ms on list/detail at 100k rows per tenant.

## 5. What not to do

- Do not build 18 modules in parallel.
- Do not build the mobile app before the sync API contract exists.
- Do not extend raw expenses into accounting; wait for the ledger.
- Do not add microservices before a module proves a scaling need.
- Do not switch the DB role to RLS without a staging dual-run.
- Do not promise customers dates before a phase gate is passed.
