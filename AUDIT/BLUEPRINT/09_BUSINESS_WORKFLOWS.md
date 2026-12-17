# 09 · Business Workflows

Each workflow lists actors, preconditions, steps, approvals, records, financial and
inventory effects, notifications, audit events, and failure paths. Statuses are
canonical and shared with the API and the screens.

Legend: **AR** accounts receivable, **AP** accounts payable, **GRNI** goods received
not invoiced, **VAT** value added tax, **WHT** withholding tax.

Product-owner decisions are referenced as POD-xx from
`15_PRODUCT_OWNER_DECISION_REGISTER.md`. Legal steps are jurisdiction-aware and marked
`LEGAL_REVIEW_REQUIRED`; no statutory rate or deadline is asserted here.

---

## WF-01 · Lead → Opportunity → Tender → Estimate → Contract → Project

**Actors:** sales/BD officer, estimator, quantity surveyor, director, client.
**Preconditions:** company and users configured; client exists or is created.

**Steps**

1. Lead captured (`crm_lead`: source, contact, value, owner).
2. Qualification: lead → opportunity (`crm_opportunity`: value, probability, stage).
3. Client asks for a tender: create `crm_tender` with notice/deadline and documents.
4. Estimator builds `estimate_estimate` from the tender documents (BOQ/estimate lines).
5. Quotation `crm_quotation` generated from the estimate (versioned, priced).
6. Client submits or the tender is submitted (`crm_tender_submission`).
7. Quotation approved internally, sent, and accepted by the client.
8. Contract drafted (`contract_contract`) from the quotation, signed (document + signature).
9. Project created (`Project`) linked to the contract; team assigned; phase PLANNING.

**Approval stages**

- Quotation: sales manager → director (margin below threshold requires director).
- Contract: director/owner.

**Records created:** lead, opportunity, tender, estimate, quotation, contract,
project, documents, activity events.

**Financial effects:** none until a fee/retention is invoiced. Contract value becomes
the baseline for certificates.

**Inventory effects:** none.

**Notifications:** tender deadline, quotation approved, contract signed, project created.

**Audit events:** `crm.lead.created`, `crm.opportunity.won`, `crm.quotation.approved`,
`contract.signed`, `project.created`.

**Failure/cancellation:** lost tender → opportunity LOST with reason; rejected
quotation → new version; unsigned contract → project stays PLANNING and cannot start.

---

## WF-02 · Project → BOQ → Budget → Approval → Execution

**Actors:** project manager, QS, engineer, finance, director.
**Preconditions:** contract exists; project in PLANNING/SIGNING.

**Steps**

1. BOQ imported or entered (`boq_boq` + sections + items); approved version.
2. WBS and cost codes created (`project_wbs_node`, `cost_code`).
3. Estimate/cost build-up reviewed; budget drafted (`cost_budget` + lines by cost code).
4. Budget submitted for approval (`org_approval_request`).
5. Approved: budget version active, project baseline set (schedule + budget).
6. Contract signing gate: phase SIGNING → CONSTRUCTION only with a SIGNED contract document.
7. Execution: requisitions, reports, expenses, certificates reference the budget.
8. Budget revisions follow the same approval; a revision above the project budget is
   rejected unless the project budget was increased.

**Approval stages:** PM submits → finance checks → director/owner approves above
threshold.

**Records created:** BOQ, WBS, budget, approval request/actions, baseline.

**Financial effects:** no posting at approval; later commitments and expenses post.

**Inventory effects:** none.

**Notifications:** budget submitted/approved, phase changed, budget threshold warnings.

**Audit events:** `boq.approved`, `budget.submitted`, `budget.approved`,
`project.phase_changed`.

**Failure:** rejected budget → back to DRAFT with the reason; missing signed contract
→ phase change refused.

---

## WF-03 · Requisition → RFQ → Supplier Selection → PO → Goods Receipt → Supplier Invoice → Payment

**Actors:** site/PM (requester), procurement officer, approver, storekeeper, supplier,
accountant.
**Preconditions:** project and budget lines exist; supplier registered.

**Steps**

1. Requisition (`proc_requisition` + lines: item/description, qty, unit, cost code).
2. Approval: PM → procurement → director above the limit.
3. RFQ (`proc_rfq`) sent to suppliers (`proc_rfq_supplier`); quotes recorded
   (`proc_quote` + lines).
4. Comparison: best offer by price/delivery/quality; selection documented.
5. Purchase order (`proc_purchase_order` + lines), approved by limit.
6. Goods received (`proc_grn` + lines) at the warehouse; each line creates an
   `inv_stock_movement` RECEIPT.
7. Supplier invoice (`proc_supplier_invoice`) matched to PO/GRN (three-way match:
   PO line qty/price ↔ GRN qty ↔ invoice).
8. Invoice approved and posted to AP; payment request; payment (`fin_supplier_payment`)
   by bank transfer, cash or mobile money (`fin_mobile_money_transaction`).

**Approval stages:** requisition, PO (amount bands), supplier invoice, payment.

**Records created:** requisition, RFQ, quotes, PO, GRN, movements, supplier invoice,
payment, approval trail.

**Financial effects**

| Event | Debit | Credit |
|-------|-------|--------|
| GRN (accrual) | Inventory / project cost | GRNI |
| Supplier invoice | GRNI or expense, VAT input | AP |
| Payment | AP | Bank |

**Inventory effects:** receipt increases `inv_stock_balance` and the movement ledger.
Foreign-currency invoices keep transaction and functional amounts; the rate difference on payment is a realized FX gain/loss.

**Notifications:** requisition approved, PO approved, delivery expected, invoice due,
payment made.

**Audit events:** `proc.requisition.submitted`, `proc.po.approved`,
`inv.receipt.posted`, `fin.supplier_invoice.posted`, `fin.payment.posted`.

**Failure/cancellation:** rejected requisition → cancelled with reason; supplier
short-delivery → GRN partial, PO stays PARTIALLY_RECEIVED; invoice mismatch → hold
until corrected; return → `proc_supplier_return` + StockMovement RETURN.

---

## WF-04 · Goods Receipt → Warehouse → Project Store → Material Issue → Site Consumption

**Actors:** storekeeper, site supervisor, engineer, accounting.
**Preconditions:** PO exists; warehouse configured.

**Steps (every step is server-confirmed while online; offline capture is draft only)**

1. GRN at the central warehouse (or directly at a project store) → server posts the
   RECEIPT movement after checking the PO, quantity tolerance and permissions.
2. Transfer to the project store (`TRANSFER_OUT` + `TRANSFER_IN`, same
   `transferGroupId`, identical value at source average cost).
3. Material issue to the site/task/BOQ item/cost code (`ISSUE`) against a site
   request or requisition, signed by the receiver; the server locks the balance and
   refuses to go below zero.
4. Consumption recorded against the BOQ item with consumed quantity, wastage quantity
   and reason; the daily report shows it.
5. Period count reconciles system vs physical (`inv_stock_count`); the variance is
   approved before an ADJUSTMENT movement is posted.
6. BOQ/budget variance report compares planned quantity × rate with issued, consumed
   and wasted quantity.

**Approval stages:** issue above a quantity/value limit, stock adjustment, count.

**Records created:** GRN, transfers, issues, daily report consumption lines, count.

**Financial effects:** issue posts project material cost (Dr cost / Cr inventory).
Adjustments post variance to a stock adjustment account.

**Inventory effects:** balances decrease at issue; transfers are value-neutral;
counts create ADJUSTMENT movements; wastage increases project material cost and the
variance. No provisional local deduction is ever shown as a balance (POD-06).

**Notifications:** low stock, pending issue approval, count variance.

**Audit events:** `inv.transfer`, `inv.issue`, `inv.count.posted`, `inv.adjustment`.

**Failure:** issue exceeds balance → rejected (`STOCK_INSUFFICIENT`, never negative,
POD-08); concurrent issues serialize on the balance row; wrong item → reversal
movement; lost goods → incident + approved adjustment with reason; offline draft
rejected on sync → shown as held for resolution.

---

## WF-05 · Site Activity → Daily Report → Supervisor Review → Progress Approval

**Actors:** worker/engineer, supervisor, PM, client (visibility).
**Preconditions:** project in CONSTRUCTION; task assigned; user on the project.

**Steps**

1. Worker/engineer performs work and captures progress: photos, GPS, notes,
   progress %, labour, plant, materials.
2. Mobile creates a `ProgressReport` (status PENDING_REVIEW) plus a
   `site_daily_report` entry (labour, weather, activities).
3. Server computes distance and location flags on sync.
4. Supervisor reviews the queue (photos, flags, notes); approve or reject with a note.
5. Approval updates task progress (monotonic), possibly marks the task DONE at 100%.
6. Daily report approved; project progress and dashboards refresh.

**Approval stages:** supervisor/engineer review; unverified location approval requires
a note.

**Records created:** ProgressReport, Media, daily report + lines, activity events.

**Financial effects:** none directly; labour hours feed payroll/cost.

**Inventory effects:** materials used are linked to issues; consumption updates.

**Notifications:** report submitted, unverified alert, approved/rejected.

**Audit events:** `site.report.submitted`, `site.report.reviewed`,
`site.daily_report.approved`.

**Failure:** rejected → worker sees the reason and resubmits a new report; duplicate
retry → same report via `clientReportId`; offline submissions → queued and flagged.

---

## WF-06 · Client Measurement → Payment Certificate → Customer Invoice → Receipt

**Actors:** QS, PM, client representative, accountant, director.
**Preconditions:** contract signed; BOQ and measurements exist.

**Steps**

1. Joint measurement of work (`boq_item.measuredQty`, completion records).
2. Certificate prepared (`contract_certificate` + lines: qty × rate).
3. Certificate checked: gross ≤ contract + variations; retention %, advance recovery.
4. Client approves/signs the certificate (document signature).
5. Customer invoice generated (`fin_customer_invoice`) from the certificate.
6. Invoice posted: AR, revenue, VAT, retention.
7. Receipt recorded against the invoice; bank reconciliation.

**Approval stages:** QS prepares → PM → client representative signs → finance posts.

**Records created:** measurement, certificate, signed document, invoice, receipt.
VAT comes from the applicable platform tax-code version, snapshotted on the invoice lines (POD-04). Receipts in a different currency create realized FX gain/loss.

**Financial effects** (amounts in functional currency; foreign-currency documents also keep their transaction amount)

| Event | Debit | Credit |
|-------|-------|--------|
| Certificate/invoice | AR | Contract revenue, VAT output |
| Retention | Retention receivable | AR (or revenue reduction) |
| Advance recovery | Advance from customer | AR |
| Receipt | Bank | AR |

**Inventory effects:** none.

**Notifications:** certificate due, signed, invoice due, receipt received.

**Audit events:** `contract.certificate.prepared`, `contract.certificate.signed`,
`fin.customer_invoice.posted`, `fin.receipt.posted`.

**Failure:** client rejects certificate → revise lines, new version; invoice unpaid →
aging and reminders; over-certification → blocked.

---

## WF-07 · Subcontract Agreement → Work Execution → Valuation → Payment

**Actors:** PM, QS, subcontractor, finance.
**Preconditions:** subcontractor registered; agreement approved; work package defined.

**Steps**

1. Agreement (`sub_agreement`) with packages, rates, retention, advance.
2. Work executed; progress reported (`sub_progress`) with evidence.
3. Valuation (`sub_valuation` + lines: measured qty × rate).
4. Deductions: retention %, advance recovery, penalties, previous payments.
5. Certificate approved (`sub_certificate`) → AP and project cost posted.
6. Payment (`fin_supplier_payment` or dedicated subcontract payment).
7. Close-out: final account, retention release.

**Approval stages:** QS → PM → finance/director by amount.

**Records created:** agreement, progress, valuation, certificate, payment.

**Financial effects**

| Event | Debit | Credit |
|-------|-------|--------|
| Valuation/certificate | Subcontract cost | Subcontract payable, retention payable |
| Advance paid | Advance to subcontractor | Bank |
| Advance recovery | Subcontract payable | Advance to subcontractor |
| Payment | Subcontract payable | Bank |

**Inventory effects:** materials supplied by the company to the subcontractor are
issued from the store to the work package (tracked for reconciliation).

**Notifications:** valuation submitted, approved, payment due.

**Audit events:** `sub.valuation.submitted`, `sub.certificate.approved`,
`fin.subcontract_payment`.

**Failure:** disputed measurement → revised valuation; subcontractor abandons →
terminate agreement, final measurement, claims register.

---

## WF-08 · Employee Attendance → Timesheet → Payroll Processing

**Actors:** worker/supervisor, HR, finance.
**Preconditions:** employee record and contract; rates configured.

**Steps**

1. Daily attendance (mobile or supervisor grid): check-in/out or hours, project.
2. Weekly/monthly timesheet aggregates hours by project/cost code, overtime, leave.
3. Supervisor approves; HR reviews; payroll locks the period.
4. Payroll run calculates gross (basic + overtime + allowances), statutory deductions
   from a reviewed, effective-dated jurisdiction rule set (`LEGAL_REVIEW_REQUIRED`;
   Mainland Tanzania vs Zanzibar may differ), and net. The exact deduction rates and
   ceilings are configuration, not code constants (statutory treatment pending, FD-23).
5. Finance approves; payslips issued; journal posted.
6. Payment exported or paid via bank/mobile money.

**Approval stages:** supervisor → HR → finance manager (dual control for the run).

**Records created:** attendance, timesheet lines, payroll run, payslips.

**Financial effects**

| Event | Debit | Credit |
|-------|-------|--------|
| Payroll | Labour cost by project (from timesheet allocation), payroll expense | Payroll payable, statutory liabilities (PAYE, NSSF, WCF...) |
| Payment | Payroll payable | Bank |

**Inventory effects:** none.

**Notifications:** timesheet due, payroll ready for approval, payslip available.

**Audit events:** `hr.timesheet.approved`, `hr.payroll.calculated`,
`hr.payroll.posted`, `fin.payroll_payment`.

**Failure:** missing timesheet → payroll blocked for that employee; correction after
posting → adjustment run, never edit the posted run.

---

## WF-09 · Expense Recording → Approval → Journal Posting → Financial Reporting

**Actors:** any staff with expense permission, approver, accountant.
**Preconditions:** project and budget line; receipt file uploaded.

**Steps**

1. Expense recorded (`Expense`: project, budget line/cost code, amount, date,
   description, receipt file).
2. Approval by the PM/finance limit (separation of duties).
3. Accountant posts: journal entry with expense account by category, VAT if
   applicable, credit cash/bank or AP.
4. Expense linked to the journal (`journalEntryId`); budget actual updated.
5. Reporting: project cost, P&L, budget variance.

**Approval stages:** PM → finance (limit), director above the limit.

**Records created:** expense, approval trail, journal entry/lines, activity event.

**Financial effects**

| Event | Debit | Credit |
|-------|-------|--------|
| Expense (paid) | Expense / project cost, VAT input | Cash / bank |
| Expense (payable) | Expense / project cost, VAT input | AP |

**Inventory effects:** none (a material expense goes through procurement instead).

**Notifications:** submitted, approved/rejected, posted.

**Audit events:** `fin.expense.created`, `fin.expense.approved`, `fin.expense.posted`.

**Failure:** rejected → reason, editable and resubmittable; duplicate → `clientExpenseId`
returns the original; missing receipt above a threshold → blocked.

---

## WF-10 · Project Completion → Final Account → Handover → Closure

**Actors:** PM, QS, engineer, client, finance, director.
**Preconditions:** all work complete; final measurements; open items listed.

**Steps**

1. Completion checklist: tasks done, inspections passed, punch list closed.
2. Final measurement and final account: contract + variations − previous
   certificates − retention + claims.
3. Client sign-off and handover documents (as-built drawings, warranties,
   operation manuals, keys) uploaded and signed.
4. Final certificate and invoice; retention release conditions checked.
5. Finance: clear project WIP, recognize final profit, close cost codes.
6. Project archived (read-only), teams released, equipment returned.
7. Post-completion review: profit, lessons learned.

**Approval stages:** PM → QS → client sign-off → director for final account.

**Records created:** completion record, final account, handover pack, final
certificate/invoice, closure approval.

**Financial effects:** final certificate/invoice; retention receivable collected;
project cost closed; profit recognized.

**Inventory effects:** remaining project stock transferred or written off with
approval; equipment returned.

**Notifications:** handover due, final account ready, retention release.

**Audit events:** `project.completion_requested`, `project.handed_over`,
`project.closed`, `fin.retention_released`.

**Failure:** client refuses handover → punch list, keep project in HANDOVER; open
financial items → closure blocked.

---

## WF-11 · Approval engine (cross-cutting)

**Actors:** requester, approvers by role/limit, finance, owner.
**Preconditions:** an approval workflow is configured for the entity type.

**Steps**

1. A document is submitted; the workflow snapshot resolves ordered steps from
   amount/company/branch/department.
2. Approvers act (approve/reject/delegate) with a note where required.
3. Final approval sets the request APPROVED and fires an event (`budget.approved`,
   `po.approved`, `payment.approved`...).
4. Rejection returns the document to DRAFT with the reason; a new submission creates
   a new request version.

**Rules:** creator cannot approve their own request above the threshold; every action
is append-only with actor/time/note; delegation is explicit and audited; an approval
request is cancelled if the document changes.

**Records:** `org_approval_request`, `org_approval_action`; document status updates.

**Audit events:** `approval.submitted`, `approval.approved`, `approval.rejected`,
`approval.delegated`, `approval.cancelled`.

---

## WF-12 · Offline field sync (cross-cutting)

**Actors:** field user, sync engine, server.
**Preconditions:** the person has logged in once online on this device.

**Steps**

1. User works offline; every action is saved locally and queued in the outbox.
   Inventory operations are saved as **drafts**, and the app never changes the cached
   official balance from them (POD-06).
2. On reconnect the app refreshes the token if needed, uploads media, pushes the
   outbox in order with idempotency keys, then pulls changes since the last cursor.
   Stock drafts are submitted one by one; the server answers accepted, held or
   rejected, and the app refreshes balances only from the server answer.
3. Conflicts are queued for review; server-wins records show the reason.
4. The sync status screen shows pending/rejected counts.

**Failure:** token expired and refresh fails → lock and require login; server
validation error → item moved to conflicts; network loss → retry with backoff; app
killed → outbox persists.

**Audit events:** `sync.push`, `sync.pull`, `sync.conflict` (server-side).

---

## WF-13 · Compliance rule → evidence → review (cross-cutting)

**Actors:** compliance officer, legal entity owner, external legal/tax professional.
**Preconditions:** a jurisdiction and legal entity exist.

**Steps**

1. A rule version exists with jurisdiction, authority, source, effective dates,
   applicability and review status (platform or tenant-maintained).
2. The system evaluates applicability for a legal entity/project (not every rule
   applies to everyone).
3. Responsible staff upload evidence (permit, certificate, filing, register) with
   expiry dates.
4. Expiry alerts and missing-evidence tasks are raised.
5. A qualified reviewer verifies the source and marks the rule `VERIFIED` with a date;
   otherwise it stays `LEGAL_REVIEW_REQUIRED`.
6. Compliance reports show applicable rules, evidence status, expiries and gaps.

**Records:** `leg_rule`, `leg_rule_version`, `leg_evidence`, `leg_review`.

**Financial/inventory effects:** none directly; permits may block procurement or site
operations when expired (configurable).

**Notifications:** evidence expiring, review overdue, new rule version.

**Audit events:** `leg.evidence.recorded`, `leg.rule.reviewed`, `leg.rule.published`.

**Failure:** unverified rule → shown as review required, never as "compliant"; expired
permit → alert and optional block.

## Workflow status summary

| Workflow | Key statuses |
|----------|--------------|
| WF-01 | LEAD → OPPORTUNITY → TENDER → QUOTED → WON → CONTRACT → PROJECT |
| WF-02 | BOQ APPROVED → BUDGET PENDING → APPROVED → ACTIVE |
| WF-03 | REQUISITION → APPROVED → RFQ → PO → PARTIAL/RECEIVED → INVOICED → PAID |
| WF-04 | RECEIVED → TRANSFERRED → ISSUED → CONSUMED → COUNTED |
| WF-05 | PENDING_REVIEW → APPROVED/REJECTED |
| WF-06 | MEASURED → CERTIFIED → SIGNED → INVOICED → PARTLY/PAID |
| WF-07 | AGREED → IN_PROGRESS → VALUED → CERTIFIED → PAID → CLOSED |
| WF-08 | PRESENT → TIMESHEET SUBMITTED → APPROVED → PAYROLL LOCKED → POSTED → PAID |
| WF-09 | RECORDED → APPROVED → POSTED → REPORTED |
| WF-10 | COMPLETION REQUESTED → HANDED OVER → FINAL ACCOUNT → CLOSED |
| WF-13 | RULE → APPLICABLE → EVIDENCE RECORDED → VERIFIED/LEGAL_REVIEW_REQUIRED |
