# 02 · Enterprise Module Architecture

The ERP is a set of bounded business modules inside one deployable API (modular
monolith). Each module owns its tables, GraphQL types, services, policies, events and
tests. Modules communicate through service interfaces and domain events, never by
reaching into each other's tables.

## 1. Module map

| Code | Module | DB prefix | Depends on |
|------|--------|-----------|------------|
| IDN | Identity and access | existing + `iam_` | — |
| ORG | Enterprise administration | existing + `org_` | IDN |
| CRM | CRM and business development | `crm_` | ORG |
| CON | Contract management | `contract_` | ORG, CRM |
| PRJ | Project management | existing `Project`, `project_` | ORG, CON |
| EST | BOQ and estimation | `boq_`, `estimate_` | PRJ |
| CST | Budget and cost control | `cost_` | PRJ, EST, FIN, INV |
| PRC | Procurement | `proc_` | ORG, PRJ, CST, FIN |
| INV | Inventory and materials | `inv_` | PRC, PRJ, FIN |
| SIT | Site operations | `site_` | PRJ, INV, HR |
| WKF | Workforce and HR | `hr_` | ORG, PRJ |
| SUB | Subcontractors | `sub_` | PRJ, FIN |
| EQP | Equipment and fleet | `eq_` | PRJ, FIN, HR |
| FIN | Finance and accounting | `fin_` | ORG, all posting sources |
| QMS | Quality | `qms_` | PRJ, DOC |
| HSE | Health, safety, environment | `hse_` | PRJ, HR |
| DOC | Document management | existing `Document` + `doc_` | IDN, all modules |
| COM | Communication and collaboration | existing `Notification` + `col_` | all |
| RPT | Reporting and analytics | `rpt_` read models | all |
| LEG | Jurisdiction compliance | `leg_` | ORG, PRJ, WKF, HSE |
| PLT | Platform administration | existing super tables | IDN |

```mermaid
flowchart TB
  IDN --> ORG
  ORG --> CRM --> CON --> PRJ
  PRJ --> EST --> CST
  PRJ --> PRC --> INV
  INV --> CST
  PRJ --> SIT
  ORG --> WKF
  PRJ --> SUB
  PRJ --> EQP
  FIN --> CST
  PRC --> FIN
  INV --> FIN
  SUB --> FIN
  WKF --> FIN
  EQP --> FIN
  SIT --> DOC
  QMS --> DOC
  HSE --> DOC
  DOC --> COM
  all[all modules] --> RPT
  ORG --> LEG
  LEG --> RPT
  PLT --> ORG
```

## 2. Foundations

### IDN · Identity and access (REQ-IDN-01..04)

- Login (phone/email + password), Google, refresh rotation, device sessions,
  revocation, lockout.
- Invitation join, password recovery, email verification, TOTP MFA for privileged roles.
- `iam_role`, `iam_permission`, `iam_role_assignment` (scope: COMPANY, BRANCH,
  DEPARTMENT, PROJECT), `iam_policy` (ABAC attributes and limits).
- One person may hold several roles in different scopes (e.g. accountant company-wide,
  supervisor on one project).
- The existing `User.role` remains the primary role during migration; assignments
  become authoritative in Phase 1.

### ORG · Enterprise administration (REQ-ADM-01..10)

- Structure: `plt_group` (optional corporate group), `org_legal_entity` (one per tenant
  initially, its own books/tax identity/fiscal calendar/functional currency),
  `org_branch`, `org_department`, `org_cost_center`.
- `org_company_settings` (platform tenant profile) and `org_legal_entity_settings`
  (legal profile, TIN/VRN, functional currency, fiscal year, formats, module toggles).
- Tax: `org_tax_profile`, `org_tax_registration`; platform packs live in PLT
  (`plt_tax_rule_pack`, `plt_tax_code_version`).
- `fin_currency`, `fin_exchange_rate`, `org_sequence`.
- Every financial, statutory and contract table carries `legalEntityId`; ledgers are
  never mixed between legal entities.
- `org_approval_workflow`, `org_approval_step`, `org_approval_request`, `org_approval_action` (owned by the approval engine, used by all).
- Subscription: `plt_plan`, `plt_subscription`, `plt_module_entitlement`,
  `plt_usage_meter` (platform-level, managed by super admin, not tenant-RLS).
- Branch and department scope feeds every authorization decision.

## 3. Commercial modules

### CRM · CRM and business development (REQ-CRM-01..07)

- `crm_lead`, `crm_opportunity`, `crm_contact`, `crm_activity`, `crm_tender`,
  `crm_tender_submission`, `crm_quotation`, `crm_quotation_line`, `crm_communication`.
- Customers reuse `Client` (extended to `BusinessPartner` semantics; see DB blueprint).
- Stage pipeline configurable; conversion of a won quotation creates a `Contract` draft.
- Notifications: deadline reminders, follow-ups, tender results.
- Rules: a quotation version is immutable once sent; conversion requires approval.

### CON · Contract management (REQ-CON-01..06)

- `contract_contract`, `contract_line`, `contract_milestone`, `contract_variation`,
  `contract_amendment`, `contract_claim`, `contract_certificate`,
  `contract_certificate_line`.
- Retention `%`, advance amount, currency, payment terms, expiry.
- Certificate approval produces a receivable invoice in FIN (one transaction).
- Rules: certified amount ≤ contract value + approved variations; retention and
  advance recovery computed, not typed.

### PRJ · Project management (REQ-PRJ-01..07)

- Existing `Project` extended: code, branch, contract, currency, status, dates.
- `project_site` (multiple sites with coordinates/radius), `project_milestone`,
  `project_wbs_node` (WBS + cost code link), `project_activity` (schedule),
  `project_activity_dependency`, `project_baseline`, `project_assignment`.
- Gantt data served from activities and baselines; progress derived from approved work.
- Phase lifecycle: PLANNING → SIGNING → CONSTRUCTION → HANDOVER → CLOSED (existing enum
  plus CLOSED; migration decision in roadmap).
- Rules: construction cannot start without a signed contract; closure requires final
  account and handover documents.

### EST · BOQ and estimation (REQ-EST-01..05)

- `boq_boq` (versioned per project), `boq_section`, `boq_item`,
- `estimate_estimate`, `estimate_line` (cost type MATERIAL/LABOUR/EQUIPMENT/OTHER),
  `estimate_summary` (direct, indirect, overhead, margin),
- `estimate_revision`, `boq_revision`.
- Units come from `inv_uom`; items link to cost codes and optionally stock items.
- Rules: a BOQ revision keeps the previous version; measured quantities certified in
  certificates cannot exceed BOQ quantity unless an approved variation exists.

## 4. Execution modules

### CST · Budget and cost control (REQ-CST-01..05)

- `cost_code` (hierarchy), `cost_budget`, `cost_budget_line` (extends the existing
  `BudgetLine` concept), `cost_budget_revision`, `cost_commitment`,
  `cost_transaction` (derived from ledger and stock), `cost_forecast`.
- Project total budget = sum of approved budget lines; a change above it is rejected
  (audit finding API-01).
- Commitments = open PO value + subcontract remaining; actual = posted ledger lines
  tagged with project/cost code.
- Forecast = actual + committed + cost-to-complete (manual or derived).

### PRC · Procurement (REQ-PRC-01..06)

- `proc_requisition`, `proc_requisition_line`, `proc_rfq`, `proc_rfq_supplier`,
  `proc_quote`, `proc_quote_line`, `proc_purchase_order`, `proc_po_line`,
  `proc_grn`, `proc_grn_line`, `proc_supplier_invoice`, `proc_supplier_return`,
  `proc_contract`, `proc_supplier_rating`.
- Suppliers are `Client`-like business partners with type SUPPLIER (see DB).
- Flow: requisition → approval → RFQ → comparison → PO → GRN → supplier invoice →
  payment request. Every step has status, approver and audit.
- Rules: PO cannot exceed approved requisition without re-approval; GRN quantity
  cannot exceed PO quantity (over-delivery tolerance configurable); invoice needs GRN.

### INV · Inventory and materials (REQ-INV-01..08)

- `inv_warehouse` (central/project store), `inv_material_category`, `inv_uom`,
  `inv_uom_conversion`, `inv_item`, `inv_stock_movement` (immutable),
  `inv_stock_balance` (cache), `inv_reservation`, `inv_stock_count`,
  `inv_stock_count_line`, `inv_reorder_policy`.
- Movement types: RECEIPT, ISSUE, TRANSFER_OUT/IN, RETURN, ADJUSTMENT, CONSUMPTION,
  OPENING.
- Every movement has quantity, unit cost, total value, source type/id, warehouse,
  project, actor, timestamp, and optionally `boqItemId`/`costCodeId`.
- Movement creation is online-only (the mobile app captures drafts): permissions,
  availability, valuation and approval are checked by the server with row locking
  (POD-06/08).
- Valuation: weighted average per item + warehouse, including transfers, returns,
  landed costs, adjustments and counts (POD-07).
- Balances are derived from movements (cache reconciled nightly). Valuation is
  weighted average per item/warehouse in the first release.
- Rules: negative stock is never allowed (POD-08); issues require an approved
  requisition or project allocation; transfers are two linked movements; consumption
  links the BOQ item and cost code and records wastage for variance reporting
  (POD-10).

### SIT · Site operations (REQ-SIT-01..05)

- `site_daily_report`, `site_diary`, `site_instruction`, `site_photo`,
  `site_weather`, `site_attendance`, `site_work_completion`, `site_challenge`,
  `site_supervisor_review`.
- Progress reports reuse the existing `ProgressReport` + `Media` with GPS flags.
- Daily report captures labour, plant, materials used, activities, weather, delays.
- Offline-first on mobile: drafts and submissions queue.
- Rules: a progress report needs at least one photo; supervisor approval before it
  updates task progress.

### WKF · Workforce and HR (REQ-WKF-01..05)

- `hr_employee`, `hr_position`, `hr_employment_contract`, `hr_attendance`,
  `hr_shift`, `hr_leave_type`, `hr_leave_request`, `hr_timesheet`,
  `hr_timesheet_line`, `hr_labour_allocation`, `hr_payroll_run`, `hr_payslip`,
  `hr_allowance`, `hr_training`, `hr_certification`, `hr_performance_review`.
- Timesheet lines link to project, cost code, task or work package.
- Payroll posts a journal entry (labour cost, statutory liabilities, net payable).
- Attendance comes from mobile check-in (GPS optional) or supervisor entry.

### SUB · Subcontractors (REQ-SUB-01..05)

- `sub_subcontractor` (business partner), `sub_agreement`, `sub_work_package`,
  `sub_progress`, `sub_valuation`, `sub_valuation_line`, `sub_certificate`,
  `sub_claim`, `sub_evaluation`.
- Valuation: measured quantities × agreement rates → gross → retention → advance
  recovery → net certified. Posts payable + project cost to FIN.
- Rules: certified ≤ agreement value + approved variations; retention held until
  final account.

### EQP · Equipment and fleet (REQ-EQP-01..04)

- `eq_equipment`, `eq_vehicle`, `eq_allocation`, `eq_usage_log`, `eq_fuel_record`,
  `eq_maintenance_schedule`, `eq_maintenance_order`, `eq_inspection`,
  `eq_breakdown`, `eq_rental_agreement`, `eq_cost_rate`.
- Usage hours/km feed project cost (internal charge-out rate or rental cost).
- Rules: equipment cannot be allocated to two projects at once; maintenance due
  blocks allocation (configurable).

### LEG · Jurisdiction compliance (REQ-LEG-01..13)

- `leg_rule` (jurisdiction, authority, legal source/provision, applicability,
  responsible role, evidence type, workflow, review status, last verified),
  `leg_rule_version` (effective/end dates, source publication), `leg_evidence`
  (document/record link, expiry), `leg_review` (reviewer, outcome, date),
  `leg_jurisdiction`.
- Mainland Tanzania and Zanzibar are separate jurisdiction records; international
  packs are additive.
- Unverified rules are `LEGAL_REVIEW_REQUIRED`; the system implements controls and
  registers, never an invented rate or deadline (POD-G2, ADR-130).

## 5. Support modules

### FIN · Finance and accounting (REQ-FIN-01..10)

- Master: `fin_account` (chart of accounts), `fin_fiscal_year`,
  `fin_accounting_period`, `fin_tax_code`, `fin_currency` (shared with ORG),
  `fin_posting_rule`.
- Ledger: `fin_journal_entry` (immutable once posted), `fin_journal_line`,
  `fin_journal_source` (link to the originating document).
- Receivables: `fin_customer_invoice`, `fin_customer_invoice_line`,
  `fin_receipt`, `fin_credit_note`.
- Payables: `fin_supplier_invoice`, `fin_supplier_invoice_line`,
  `fin_supplier_payment`, `fin_debit_note`.
- Cash: `fin_bank_account`, `fin_bank_statement`, `fin_bank_reconciliation`,
  `fin_petty_cash`, `fin_cash_transaction`, and mobile money:
  `fin_mobile_money_account`, `fin_mobile_money_transaction`,
  `fin_mobile_money_statement_line`.
- Expenses: existing `Expense` extended with approval status and journal link.
- Rules: every entry balances (debit = credit) per currency; period must be open;
  posted entries can only be reversed; a reversal links both ways; no hard delete.
- Statements: trial balance, income statement, balance sheet, cash flow, project
  profitability — all derived from the ledger.

### QMS · Quality (REQ-QMS-01..04)

- `qms_inspection_plan`, `qms_checklist`, `qms_checklist_item`,
  `qms_inspection_request`, `qms_inspection_result`, `qms_ncr`,
  `qms_material_certificate`, `qms_approval`, and the shared `act_corrective_action`.
- NCR blocks related work completion or material use until closed (configurable).
- Corrective actions are shared with HSE through a common `Action` shape.

### HSE · Health, safety and environment (REQ-HSE-01..05)

- `hse_policy`, `hse_risk_assessment`, `hse_hazard`, `hse_toolbox_talk`,
  `hse_attendance`, `hse_inspection`, `hse_incident`, `hse_accident_register`,
  `hse_ppe_issue`, `hse_environment_monitoring`, and the shared `act_corrective_action`.
- Incident severity matrix, investigation, regulatory notification flag.
- Rules: a serious incident notifies executives immediately and cannot be closed
  without a corrective action.

### DOC · Document management (REQ-DOC-01..04)

- Existing `Document` extended; new `doc_version`, `doc_link` (project, contract,
  invoice, report...), `doc_approval`, `doc_signature`, `doc_access_rule`,
  `doc_retention_policy`.
- File bytes live in `StoredFile`/object storage; `doc_version.fileId` is the link.
- Rules: signed versions are immutable; access is by document type + role + project.

### COM · Communication and collaboration (REQ-COM-01..05)

- Existing `Notification`, `DeviceToken`, `NotificationPreference`; new `col_comment`,
  `col_mention`, `col_activity_event`, `col_email_message`, `col_sms_message`,
  `col_approval_notification`.
- `ActivityEvent` is the business timeline (`created`, `approved`, `paid`...) and is
  separate from the platform `AuditLog` (super-admin actions).
- Delivery through an outbox and worker, never inline.

### RPT · Reporting and analytics (REQ-RPT-01..06)

- Read models/materialized views per domain: project cost/revenue, procurement,
  inventory, workforce, equipment, contract, cash, AR/AP, quality, HSE.
- Dashboards per persona, filters, CSV/XLSX/PDF export, scheduled email reports.
- All read models carry `companyId` and are refreshed by the worker; tenant filters
  are mandatory even inside views.

### PLT · Platform administration

- Existing super admin: companies, support sessions, audit, suspend/reactivate.
- New: subscriptions/plans, module entitlements, usage meters, platform invoices.
- Never mixed with tenant data in one query without an explicit platform context.

## 6. Module rules

1. A module may read another module only through its exported service or via an
   event, never by importing its Prisma queries.
2. Every mutation belongs to exactly one module and is logged in that module's audit
   stream (business activity) plus the platform audit when privileged.
3. Shared foundations (money, units, sequences, approvals, files, notifications,
   audit) are libraries, not modules depending on business modules.
4. A module must be extractable into a service later: no cross-module transactions
   except through explicitly documented orchestration services (e.g. certificate →
   invoice → journal).
5. Each module ships with its own GraphQL schema fragment, resolvers, policy tests
   and seed factory.
6. The product-owner decisions in `15_PRODUCT_OWNER_DECISION_REGISTER.md` are the
   product scope. Every module here is in final scope (POD-21/22); a phase may delay
   a module but cannot remove it.

## 7. First releasable vertical slice per module

A vertical slice is a delivery increment, not the final scope. All
product-owner-approved requirements remain in the final ERP (POD-21/22), no module
may be permanently excluded because it is not in an early release, and every module
must eventually satisfy its full approved requirements and acceptance criteria.

To avoid a multi-year big bang, each module defines a first vertical slice that can
ship within a phase:

| Module | First slice |
|--------|-------------|
| ORG | Company settings, branches, departments, role assignments |
| CRM | Lead → opportunity → quotation |
| CON | Contract + variation + certificate |
| PRJ | Project with WBS, milestones, assignments |
| EST | BOQ import + estimate |
| CST | Approved budget + actual from ledger |
| PRC | Requisition → PO → GRN |
| INV | Warehouse + receipt/issue/transfer |
| FIN | Chart of accounts + journal + AR/AP + statements |
| SIT | Daily report + progress report |
| WKF | Employees + attendance + timesheets |
| SUB | Agreement + valuation |
| EQP | Register + usage |
| QMS | Checklist inspection + NCR |
| HSE | Incident report + corrective action |
| DOC | Versioned documents + signature |
| COM | Comments + notifications |
| RPT | Project and finance dashboard |
| LEG | Compliance register + permit expiry alerts |
