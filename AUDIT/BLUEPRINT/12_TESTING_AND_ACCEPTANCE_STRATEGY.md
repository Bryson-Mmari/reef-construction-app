# 12 · Testing and Acceptance Strategy

## 1. Principles

1. **Test the invariants, not only the happy paths** (money balances, stock, tenancy, approvals).
2. **Every audit finding gets a regression test**.
3. **The server is authoritative**: permission and validation tests live in the API.
4. **Offline is a first-class test dimension** for mobile.
5. **No claim without execution**: a test is "passing" only with a CI run to point to.
6. **Fast feedback**: static checks and unit tests on every change; integration and e2e on every pull request; performance and UAT per phase.

## 2. Current baseline (from the audit)

| Check | Status |
|-------|--------|
| API `tsc --noEmit` | Pass |
| Flutter `analyze` | Pass |
| Flutter `test` | 1 template test passes |
| API Vitest suite | Exists, not run during the audit (test-DB truncation) |
| Web tests/typecheck | Missing |
| CI | Missing |

The first testing deliverable is CI that runs what exists (Phase 0).

## 3. Test levels and tooling

| Level | Scope | Tools | Gate |
|-------|-------|-------|------|
| Static | TS compile, lint, schema snapshot, Flutter analyze, `vue-tsc` | `tsc`, ESLint, `vue-tsc`, `flutter analyze` | every commit |
| Unit | Services, posting rules, valuation, approval resolution, policies, money, validators | Vitest (API), Flutter test | every commit |
| Integration | GraphQL resolvers against real Postgres, module services, transactions, RLS | Vitest + disposable Postgres | every PR |
| Contract | GraphQL schema snapshot, generated client compile | codegen | every PR |
| Component | Shared Vue components, mobile widgets | Vue Test Utils, Flutter widget tests | every PR |
| E2E web | Login → role nav → core flows | Playwright | every PR (smoke), nightly (full) |
| Mobile integration | Screens, camera/GPS fakes, secure storage | Flutter integration_test, fake GraphQL server | every PR |
| Sync simulation | Offline queue, replay, conflicts | Custom Dart harness + fake server | every PR |
| Performance | API latency, dashboard, mobile cold start | k6/autocannon, Flutter profile | per phase |
| Security | Authz matrix, RLS, file ACL, token lifecycle, rate limits | Vitest | every PR + pen test per gate |
| Accounting invariants | Balanced entries, TB, period locks, reversals | Property-based + integration | every PR |
| Inventory invariants | Movements = balances, transfers, valuation | Property-based + integration | every PR |
| Migration | Upgrade a copy of a real database, backfill, rollback plan | Scripted staging run | per release |
| Accessibility | axe on main web screens | Playwright + axe | per phase |
| Backup/restore | Restore drill | Scripted | quarterly |
| UAT | Business scenarios with real users | Manual scripts | per phase gate |

## 4. Test environments

| Environment | Purpose | Data |
|-------------|---------|------|
| Local | Development, unit/integration | Disposable Postgres (docker-compose), factories |
| CI | Automated gates | Ephemeral Postgres + Redis services |
| Staging | Migration rehearsal, e2e, UAT | Anonymized copy of production or seeded demo data |
| Production | Smoke + monitoring only | Real data, no destructive tests |

Test data is created by factories (`makeCompany`, `makeUser`, `makeProject` exist and
are extended), never by copying production data into a developer machine.

## 5. Test data factories

Extend `construction-api/tests/helpers/factory.ts` with factories per domain:
`makeBranch`, `makeDepartment`, `makeRoleAssignment`, `makeContract`,
`makeBoq`, `makeBudget`, `makeWarehouse`, `makeItem`, `makePurchaseOrder`,
`makeGoodsReceipt`, `makeAccount`, `makeJournal`, `makeInvoice`, `makeTimesheet`,
`makePayrollRun`, `makeSubcontractValuation`, `makeInspection`, `makeIncident`.
Each returns consistent related records and can be composed for scenario tests.

## 6. CI/CD pipeline

```mermaid
flowchart LR
  A[Commit / PR] --> B[API: install, prisma generate, tsc, lint]
  B --> C[API tests + Postgres service]
  C --> D[Web: pnpm install, vue-tsc, component tests]
  D --> E[Flutter: analyze, test]
  E --> F[Schema snapshot / codegen diff]
  F --> G[Build API image]
  G --> H[Staging: migrate + e2e smoke]
  H --> I[UAT / manual gate]
  I --> J[Production release]
```

- Migrations run in staging first and must be expand/contract compatible.
- Production release is a manual gate with a backup confirmation.
- Nightly: full e2e, performance smoke, dependency audit.
- Artifacts: API image, web build, Flutter APK, test reports, coverage.

## 7. Coverage targets

| Area | Target |
|------|--------|
| API statements | ≥ 70% overall, ≥ 90% on finance/inventory/auth/authorization services |
| Web | typecheck 100%; component tests for shared components; e2e for the main flows |
| Flutter | auth/sync/outbox ≥ 80%; widget tests for the main screens |
| Permission matrix | 100% of role × sensitive action rows |
| Workflows WF-01..12 | at least one end-to-end automated path each |

Coverage is a guide, not a goal: invariant tests matter more than a number.

## 8. Invariant and property tests

- Journal: for random sequences of postings, each entry balances and the trial balance sums to zero; no posting to a closed period; reversals cancel exactly.
- Stock quantity: official stock quantity is never negative, for any item/warehouse, under any sequence or concurrency of issues, transfers, returns, adjustments and counts.
- Concurrency: concurrent stock issues against one balance are serialized (row lock or conditional update); the extra requests fail cleanly and the balance stays >= 0.
- Movement/balance reconciliation: for every item/warehouse, `balance.quantity = SUM(movement.quantity)` and `balance.value = SUM(movement.value)` after random operations.
- Valuation/GL reconciliation: the movement-ledger value equals the inventory control account balance (plus documented variance accounts); weighted-average unit cost is consistent with total value / total quantity.
- Reversals: a reversal creates an opposite immutable movement, leaves the original row intact, and restores exactly the original quantity and value.
- Offline drafts: no offline stock draft changes an official stock balance or movement before the server accepts it.
- Cost: project cost equals the sum of posted ledger lines tagged to the project.
- AR/AP: invoice total = sum(lines); paid ≤ total; aging sums to the outstanding balance.
- Approval: a request cannot reach APPROVED without all required steps; rejected stays rejected.
- Tenant: for every module, a user of company A gets NOT_FOUND for B's IDs; a user restricted to legal entity 1 cannot read entity 2's books (same tenant).
- Tax: a posted document keeps its tax rate/version after the platform publishes a new rate; resolving by date returns the right version.
- FX: realized gain/loss on settlement equals the rate difference; a revaluation entry reverses exactly next period.
- Valuation: after receipts, issues, transfers, returns, landed costs, adjustments and counts, `balance.value = sum(movement.value)` and the GL inventory control account matches the movement total.
- No negative stock: N concurrent issues against one balance never drive it below zero; the extra ones fail cleanly.
- BOQ material variance: issued = consumed + returned + wastage ± remaining, and variance equals (consumed + wasted − BOQ allowed).
- File ACL: each role can download only the files it is entitled to.
- Offline: replaying an outbox twice creates exactly one record.

## 9. Security testing

- Authorization matrix per role/scope/action (generated table).
- RLS tests with the runtime role: raw cross-tenant selects return nothing.
- Token lifecycle: expiry, refresh rotation, reuse revocation, logout, deactivation, suspended company.
- Super-admin separation: user token in the super header is rejected and vice versa.
- File access by role and owner.
- Rate limits shared across instances.
- Cookie session: HttpOnly/Secure/SameSite attributes, no token in web storage, CSRF header required, Origin check, rotation and reuse detection, logout clears and revokes.
- Legal-entity scope: cross-entity reads and postings are rejected.
- Tax snapshot: historical documents never change when packs are updated.
- Mobile stock drafts cannot change official balances before server confirmation.
- Input abuse: huge strings, invalid decimals, negative money, invalid dates, malformed UUIDs.
- Dependency and secret scanning in CI.
- External penetration test before Gate 3.

## 10. Performance testing

Profiles: 100 concurrent users; 1,000 companies/100k users/1M reports dataset
(staging); heavy dashboard queries; PO/stock posting; report export.

Budgets: API list/detail p95 < 500 ms; dashboard p95 < 2 s; mutation p95 < 1 s
(excluding PDF/export); mobile sync of 500 rows < 30 s on 3G; app cold start < 3 s.
Track query counts to catch N+1 regressions.

## 11. Mobile and offline testing

- Unit: outbox ordering, retry, conflict rules, token refresh.
- Widget: login, unlock, report form, sync status, conflict screen.
- Fake server scenarios: offline → reconnect; server rejects one item; duplicate replay; token expiry mid-push; media upload failure.
- Device tests: camera/GPS mocks, biometric prompt (manual on a real device), background sync, storage limits.
- Field trial: one supervisor and one storekeeper for a full working day offline, then reconcile.

## 12. UAT and acceptance per workflow

Each workflow in `09_BUSINESS_WORKFLOWS.md` has a UAT script: precondition, steps,
expected records/effects, and a sign-off role.

| Workflow | UAT scenario | Acceptance |
|----------|--------------|------------|
| WF-01 | Lead to signed contract and project | Contract value matches the quotation; project linked |
| WF-02 | BOQ, budget submitted and approved | Budget approved; phase gate enforced |
| WF-03 | Requisition to paid supplier invoice | Three-way match; stock and AP correct |
| WF-04 | GRN to site consumption | Stock balance = movements; project cost posted |
| WF-05 | Report submitted offline, reviewed online | Photos/GPS intact; task progress updated |
| WF-06 | Measurement to certificate, invoice, receipt | Retention/advance correct; AR cleared |
| WF-07 | Subcontract valuation to payment | Retention held; project cost posted |
| WF-08 | Attendance to payroll | Payslips match hours; journal balanced |
| WF-09 | Expense to posted journal | Approval trail; P&L updated |
| WF-10 | Completion to handover and closure | Final account zero, retention released, project read-only |
| WF-11 | Approval engine | Full history; limits enforced; SoD |
| WF-12 | Offline sync | No duplicates or losses; conflicts visible; stock drafts stay pending until confirmed |
| WF-13 | Compliance evidence and review | Unverified rules show LEGAL_REVIEW_REQUIRED; evidence expiry alerts |

UAT data: a seeded demo company with a full project (contract, BOQ, vendors, stores,
staff) and a client user.

## 13. Defect management and exit criteria

Severity: S1 data loss/security/cannot operate; S2 major function broken; S3 minor;
S4 cosmetic.

A phase is accepted only when:

- No open S1 or S2 defects.
- All acceptance criteria in the phase are demonstrated.
- Coverage and invariant tests are green.
- UAT signed by the product owner and (for finance) the accountant.
- Security findings for the phase have regression tests.
- The traceability matrix `14_REQUIREMENTS_TRACEABILITY_MATRIX.md` is updated.

## 14. Release readiness checklist

- [ ] CI green: tsc, lint, API tests, web typecheck, Flutter analyze/test
- [ ] Migrations rehearsed on a production copy; backup taken
- [ ] Invariant and tenant tests green
- [ ] Performance budget met on staging
- [ ] UAT signed
- [ ] Rollback plan and previous image ready
- [ ] Monitoring/alerts deployed
- [ ] Release notes and documentation updated
- [ ] No secrets or debug flags in the build

## 15. Risks

| Risk | Mitigation |
|------|------------|
| Test suite too slow | Parallel workers, database cloning, targeted e2e |
| Flaky tests | Deterministic factories, fixed clock, retries only for infra |
| Unrealistic staging data | Generated large dataset + anonymized subset |
| Accounting tests pass but books are wrong | Accountant UAT and parallel run |
| Offline tests miss real device behavior | Field trial before release |
| Tax/legal rules asserted without verification | Legal reviewer sign-off; tests use fixture packs only, never invented rates |
| Valuation rounding drifts from GL | Property tests + reconciliation report in CI |
