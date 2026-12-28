# Phase 7 reporting implementation

## Delivered

- The executive scorecard is limited to owners and accountants.
- Revenue and expenses use posted and reversed journal lines within the selected period. Net profit is revenue less ledger expenses.
- Cash position sums signed posted balances for chart accounts 1000, 1010, and 1020.
- Receivables and payables use posted and partially paid invoices, total less paid amount.
- Inventory value comes from stock balances. Reconciliation compares it with signed posted balance on chart account 1200.
- Trial-balance reconciliation compares posted/reversed journal debit and credit totals as of the selected date.
- Project progress uses the weighted mean of project activities, with a task-progress mean fallback for projects without activities. Health is GREEN at no more than 10 points behind elapsed schedule, AMBER at 10–20 points behind, RED when further behind or past end date, and UNPLANNED when dates are absent. Completed projects are GREEN.
- CSV export logs `report.exported` to the company activity stream before returning the file to the browser.
- Owners and accountants can create/cancel recurring executive, trial balance, income statement, receivables aging, and payables aging schedules. The worker attaches a CSV and writes a sent/failed delivery record. Schedule and delivery tables have tenant RLS policies.
- Focused reporting tests reconcile ledger and stock sources, verify role/tenant isolation and weighted/task-fallback health math, and deliver each of the five schedule templates.
- Validation on 2026-12-28: Prisma validation, GraphQL codegen, TypeScript API build, and Nuxt production build passed. The Phase 7 migration deployed to the isolated `construction_test` database. Focused tests passed: reporting 3/3, HSE 7/7, and financial statements 7/7.

## Existing report surfaces reused

The system already has financial statements and aging, tax and cash flow reports, project profitability/cost reports, stock balances and movements, payroll, HSE, and quality registers. They remain in their module pages and use their existing source queries.

## Open Phase 7 acceptance work

- The entire report catalog in `BLUEPRINT/10_REPORTING_AND_ANALYTICS.md` is not exposed through one consistent filtered/exportable report interface.
- Project portfolio and branch/department scorecards, cost-to-complete and cash forecasts, and several procurement/workforce/equipment analytics are not complete.
- Materialized read models, refresh/reconciliation workers, large background exports, and 100k-row performance evidence remain open.
- Production-sized KPI reconciliation and full cross-module acceptance evidence remain open; tests currently prove the focused ledger/inventory source cases in the isolated test database.
- A complete API regression run did not finish in the shared Vitest runner; focused suites completed independently. Re-run the full suite in CI or a stable isolated runner before release acceptance.
- Scheduled delivery is currently CSV-only and supports five report templates.

Phase 7 therefore has implementation progress but has not passed its standard phase gate.
