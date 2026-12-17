# 10 · Reporting and Analytics

## 1. Principles

1. **One source of truth per number.** Financial figures come from the ledger,
   stock from movements, cost from cost transactions. Reports never re-invent them.
2. **Read models, not ad-hoc joins on live tables** for dashboards and large reports.
3. **Every query is tenant-scoped**, even inside materialized views.
4. **A number has a definition.** KPI formulas are documented once and reused.
5. **Exports are governed:** permission-checked, audited, rate-limited.
6. **Drill-down:** every summary links to the detail list that produced it.

## 2. Data architecture

```mermaid
flowchart LR
  OLTP[(Operational tables)] --> EVT[Domain events / outbox]
  EVT --> RM[Read-model refresher<br/>worker]
  RM --> MV[(Materialized views<br/>rpt_*)]
  OLTP --> MV
  MV --> API[GraphQL report queries]
  API --> DASH[Web dashboards]
  API --> EXP[Exports PDF/XLSX/CSV]
  RM --> SCH[Scheduled reports]
```

- Transactional tables remain the truth; read models are disposable and rebuildable.
- Refresh: incremental on relevant events where possible, full refresh nightly for heavy views.
- Each materialized view has `companyId` as its first dimension and an index on it.
- Export jobs run in the worker and store the generated file.
- A reconciliation report compares read models with the source tables daily and alerts on drift.

## 3. Dimensions and filters

Company (platform tenant), legal entity, branch, department, project, site, cost code,
client, supplier, subcontractor, employee, equipment, warehouse, item, account,
period/date range, currency (transaction vs reporting), status.

Each legal entity reports its own books. A group or consolidated view is a separate,
explicitly labelled report that applies approved consolidation rules (FX translation,
intercompany elimination) and is never mixed into a legal entity's statements
(ADR-125).

Filters are typed per report and persisted in the URL. Amounts are converted to the
company reporting currency at the document rate, with the rate shown.

## 4. KPI definitions

| KPI | Formula | Source |
|-----|---------|--------|
| Contract value | Contract + approved variations | `contract_contract`, `contract_variation` |
| Certified revenue | Net certified amounts | `contract_certificate` |
| Recognized revenue | Policy-based (certified or % completion) | Ledger (`fin_journal_line` revenue) |
| Project cost | Direct cost (materials, labour, subcontract, equipment, overhead) | `cost_transaction` / ledger |
| Gross profit | Recognized revenue − project cost | Ledger |
| Gross margin % | Gross profit / recognized revenue × 100 | Ledger |
| Budget utilization % | (Actual + committed) / approved budget × 100 | `cost_budget_line`, `cost_transaction`, `cost_commitment` |
| Cost variance | Budget − (actual + committed) | same |
| Cost-to-complete (CTC) | Forecast final cost − actual cost | `cost_forecast` |
| Estimate at completion (EAC) | Actual + committed + CTC | `cost_forecast` |
| Schedule variance | Earned value − planned value (or milestone %) | `project_activity`, `project_baseline` |
| Progress % | Weighted approved progress | `project_activity`, tasks |
| AR aging | Unpaid customer invoices by days (0-30/31-60/61-90/90+) | `fin_customer_invoice` |
| AP aging | Unpaid supplier invoices by days | `fin_supplier_invoice` |
| DSO | AR / revenue × days | Ledger + AR |
| DPO | AP / purchases × days | Ledger + AP |
| Cash position | Bank + cash balances | Ledger/bank accounts |
| Inventory value | Sum of stock movement values | `inv_stock_movement` |
| Inventory turnover | Issues / average stock value | movements |
| Stock accuracy | Counted vs system qty | counts |
| Procurement cycle time | PO approved → GRN | procurement |
| Supplier on-time % | On-time GRNs / total | procurement |
| Labour hours | Sum of timesheet hours | `hr_timesheet_line` |
| Labour cost | Payroll allocated + allowances | payroll/ledger |
| Equipment utilization % | Used hours / available hours | `eq_usage_log` |
| Equipment cost per hour | Owning + operating cost / hours | `eq_cost_rate` |
| Safety LTIFR | Lost-time injuries × 1,000,000 / hours worked | HSE + timesheets |
| Incident severity rate | Lost days × 1,000 / hours worked | HSE |
| NCR closure rate | Closed NCRs / raised NCRs | QMS |
| Subcontract certified vs paid | Valuations − payments | SUB + FIN |
| Realized FX gain/loss | Settlement rate − document rate on paid items | Ledger |
| Unrealized FX gain/loss | Revaluation of open foreign balances | Ledger/revaluation |
| Material wastage % | Wasted qty / issued qty × 100 | Stock movements |
| BOQ material variance | (Consumed + wasted) − BOQ allowed qty (by item) | BOQ + movements |
| Stock-to-GL variance | Movement value − inventory control account | INV + FIN |
| Project profitability | Revenue − cost − retention adjustments | Ledger by project |

## 5. Report catalog

### 5.1 Company performance (`REQ-RPT-01`, executive)

| Report | Content | Audience |
|--------|---------|----------|
| Company scorecard | Active projects, revenue, cost, margin, cash, AR/AP, safety/quality | Director |
| Project portfolio | Each project: contract, certified, cost, margin, progress, health (red/amber/green) | Executives/PMs |
| Branch performance | Same metrics grouped by branch | Executives |
| Department performance | Cost and headcount by department | Admin/executives |

### 5.2 Project performance and profitability (`REQ-RPT-03`)

| Report | Content |
|--------|---------|
| Project P&L | Contract value, certified revenue, variations, cost by category, gross profit, margin |
| Budget vs actual vs committed | By cost code, variance, utilization, forecast |
| Cost-to-complete forecast | EAC, CTC, expected margin at completion |
| Progress and schedule | Planned vs actual, milestones, S-curve (earned value) |
| Material reconciliation | Issued vs consumed vs returned vs counted, by warehouse and project |
| BOQ material usage and wastage | BOQ qty/rate, issued, consumed, wasted, variance qty/value by project and item |
| Inventory valuation | Movement-derived balance vs average cost vs GL control account |
| Certificate and billing status | Certified, invoiced, received, retention, advance |
| Subcontract status | Agreement value, valued, certified, paid, retention held |
| Project cash flow | Inflows (certificates/receipts) vs outflows (suppliers, payroll, subs) |

### 5.3 Financial performance (`REQ-RPT-04`, `REQ-FIN-08/09`)

| Report | Content |
|--------|---------|
| Trial balance | By account/period with opening, debit, credit, closing |
| Income statement | Revenue, direct cost, gross profit, overheads, operating profit |
| Balance sheet | Assets, liabilities, equity at period end |
| Cash flow statement | Operating, investing, financing (direct or indirect) |
| General ledger detail | Account drill-down with source document |
| AR aging / AP aging | By client/supplier and bucket |
| Customer statement | Invoices, receipts, balance per client |
| Supplier statement | Bills, payments, balance per supplier |
| Cash and bank position | Accounts, balances, unreconciled items |
| Tax report | VAT output/input, WHT, net payable by period, by tax-code version |
| Tax rule usage | Documents by tax code version and rate; review status; no silent recalculation |
| Mobile-money reconciliation | Statement lines vs transactions vs GL, unmatched items |
| Compliance status | Applicable rules, evidence, expiries, legal-review status by jurisdiction |
| Retention and advances | Held/received, recovered, balances |
| Journal audit | Manual entries, reversals, approvals |

### 5.4 Procurement and inventory (`REQ-RPT-01`)

| Report | Content |
|--------|---------|
| Purchase orders | Open, partially received, received, invoiced, committed value |
| Procurement tracker | Requisition → PO → GRN → invoice → payment, cycle times |
| Supplier performance | Price, delivery, quality ratings |
| Stock balances | By warehouse/item, qty, value, average cost |
| Stock movements | Ledger by item/period/source |
| Slow-moving and low stock | Age since last issue, reorder alerts |
| Stock count variances | System vs counted, value impact |
| Material consumption by project | Issued, consumed, WIP |

### 5.5 Workforce and equipment

| Report | Content |
|--------|---------|
| Headcount and attendance | By department/project/day |
| Timesheet and labour cost | Hours by project/cost code, overtime |
| Payroll summary | Gross, deductions, net, employer cost by period |
| Leave balances | |
| Equipment utilization | Hours, idle, fuel, cost per project |
| Maintenance due | Schedule and overdue |
| Fuel anomalies | Consumption vs hours |

### 5.6 Contracts, quality, safety

| Report | Content |
|--------|---------|
| Contract register | Value, variations, certified, paid, expiry |
| Legal entity pack | TB, P&L, BS, cash flow per legal entity |
| Group consolidation (proposed) | Translated entity statements, eliminations, consolidated TB |
| Certificate register | Status, due, signed, invoiced, paid |
| Quality register | Inspections, pass rate, NCRs, overdue actions |
| HSE register | Incidents by type/severity, LTIFR, open actions, training |
| Compliance | Expiring certifications, documents, permits |

### 5.7 Forecasts and analytics (`REQ-RPT-06`)

- Project completion forecast (EAC, expected finish date).
- Cash-flow forecast (certificates, receivables, payables, payroll).
- Revenue forecast from pipeline (CRM).
- Budget overrun prediction from commitments and burn rate.
- Supplier delivery forecast.

## 6. Dashboards

| Dashboard | Cards |
|-----------|-------|
| Executive | Revenue MTD/YTD, gross margin, cash, AR/AP, active projects, portfolio table, safety/quality |
| Project manager | My projects, budget utilization, upcoming milestones, pending approvals, open reports, incidents |
| Finance | Cash, overdue AR/AP, reconciliation status, period status, VAT, top debtors/creditors |
| Procurement | Open requisitions, PO commitments, deliveries this week, supplier performance |
| Stores | Stock value, low stock, pending receipts/issues, count variances |
| HR | Headcount, attendance, hours by project, payroll |
| HSE/Quality | Open incidents/NCRs, overdue actions, trends |
| Client portal | Project progress, milestones, documents to sign, certificate/invoice status |

Each dashboard: period filter, project/branch filter, export, and drill-down links.

## 7. Exports and scheduled reports

- Formats: CSV, XLSX, PDF (existing PDF engine is extended with report templates).
- Online exports are permission-checked and audited (`report.exported`).
- Monetary reports state the currency and the rate date; foreign-currency detail shows both amounts.
- Scheduled reports (`plt`/`rpt_schedule`): owner, recipients, template, filters,
  frequency (daily/weekly/monthly), language, format; delivered by the worker and
  logged.
- Large exports run as background jobs with a notification when ready.
- Statement packs per client/supplier.

## 8. Report read models

| Read model | Grain | Refresh |
|------------|-------|---------|
| `rpt_project_summary` | project | on certificate, expense, PO, stock issue, payroll |
| `rpt_cost_by_code` | project + cost code + period | daily/event |
| `rpt_financial_summary` | company + account + period | after each posting |
| `rpt_ar_aging` / `rpt_ap_aging` | company + party + bucket | hourly |
| `rpt_cash_position` | company + bank account | after each transaction |
| `rpt_procurement_summary` | project + supplier + period | hourly |
| `rpt_inventory_summary` | warehouse + item | after movements |
| `rpt_workforce_summary` | project + period | daily |
| `rpt_equipment_summary` | equipment + period | daily |
| `rpt_hse_summary` / `rpt_quality_summary` | project + period | daily |
| `rpt_project_progress` | project | after approvals |

Materialized views are prefixed `mv_` when implemented as PostgreSQL materialized
views; refresh is concurrent where supported.

## 9. Security and governance

- Reports respect the same RBAC/ABAC as detail pages (legal entity, project scope,
  money visibility). Tax rule content is read-only for tenants.
- Clients see only their projects and approved/sent documents; subcontractors only their packages.
- Exports include the company and user in the audit; bulk export is rate-limited.
- No PII in logs; download URLs are short-lived.
- Report definitions are versioned; a KPI change is documented and dated.

## 10. Performance

- Dashboards read materialized views with indexes on `(companyId, ...)`.
- Heavy charts aggregate in SQL, not in the browser.
- List reports paginate; exports stream.
- Read replica for analytics when volume requires (Phase 7+).
- Cached reference dimensions per company.

## 11. Future BI

When customers need self-service analytics: export to a warehouse (e.g. BigQuery/
Postgres read replica) with a documented schema, then connect Metabase/Superset.
Do not let BI tools query the OLTP database directly.

## 12. Acceptance criteria

- Every listed report exists with filters, totals, drill-down and export.
- KPI formulas match the ledger/stock sources to the cent in reconciliation tests.
- Dashboards load under 2 seconds with 100k projects in the staging dataset.
- Tenant isolation tests cover each read model.
- Scheduled reports deliver and are logged.
