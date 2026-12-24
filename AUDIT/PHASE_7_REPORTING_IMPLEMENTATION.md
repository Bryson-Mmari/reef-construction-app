# Phase 7 reporting implementation

## Delivered

- The executive scorecard is limited to owners and accountants.
- Revenue and expenses use posted and reversed journal lines within the selected period. Net profit is revenue less ledger expenses.
- Cash position sums signed posted balances for chart accounts 1000, 1010, and 1020.
- Receivables and payables use posted and partially paid invoices, total less paid amount.
- Inventory value comes from stock balances. Reconciliation compares it with signed posted balance on chart account 1200.
- Trial-balance reconciliation compares posted/reversed journal debit and credit totals as of the selected date.
- CSV export logs `report.exported` to the company activity stream before returning the file to the browser.
- Owners and accountants can create/cancel recurring executive scorecard schedules. The worker attaches a CSV and writes a sent/failed delivery record. Schedule and delivery tables have tenant RLS policies.

## Existing report surfaces reused

The system already has financial statements and aging, tax and cash flow reports, project profitability/cost reports, stock balances and movements, payroll, HSE, and quality registers. They remain in their module pages and use their existing source queries.

## Open Phase 7 acceptance work

- The entire report catalog in `BLUEPRINT/10_REPORTING_AND_ANALYTICS.md` is not exposed through one consistent filtered/exportable report interface.
- The executive portfolio includes the latest 100 projects, contract value plus approved variations, approved/invoiced certificate totals, posted period revenue/cost, and arithmetic mean task progress. It does not yet calculate a weighted progress KPI or project health status.
- Project portfolio and branch/department scorecards, cost-to-complete and cash forecasts, and several procurement/workforce/equipment analytics are not complete.
- Materialized read models, refresh/reconciliation workers, large background exports, and 100k-row performance evidence remain open.
- Automated KPI source reconciliation and cross-module integration evidence remain open. No database integration tests ran during this implementation because the test database endpoint was unavailable.
- Scheduled delivery currently supports only the executive dashboard CSV template.

Phase 7 therefore has implementation progress but has not passed its standard phase gate.
