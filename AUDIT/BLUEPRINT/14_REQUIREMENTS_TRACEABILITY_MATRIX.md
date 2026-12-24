# 14 · Requirements Traceability Matrix

Each row connects a business requirement to its module, workflow, database entities,
API operations, web screen, mobile screen and test strategy. API operations and
screens marked with `*` are planned in this blueprint; unmarked ones exist today.

**Modules:** ADM, CRM, CON, PRJ, EST, CST, PRC, INV, SIT, WKF, SUB, EQP, FIN, QMS,
HSE, DOC, COM, RPT, IDN, PLT, FIL.

**Test IDs**

| ID | Meaning |
|----|---------|
| T-STATIC | tsc, lint, vue-tsc, flutter analyze |
| T-UNIT | unit tests (services, math, policies) |
| T-INT | integration tests against PostgreSQL |
| T-CONTRACT | GraphQL schema snapshot / codegen |
| T-COMP | component/widget tests |
| T-E2E | Playwright end-to-end |
| T-MOB | Flutter integration tests |
| T-SYNC | offline sync simulation |
| T-PERF | performance/load |
| T-SEC | authorization, token and file ACL security suite |
| T-RLS | tenant isolation under the runtime role |
| T-FIN | accounting invariants |
| T-STK | inventory invariants |
| T-UAT-WFxx | UAT script for workflow xx |

## Matrix

| Business requirement | Module | Workflow | Database entities | API operations | Web screens | Mobile screens | Tests |
|---|---|---|---|---|---|---|---|
| REQ-IDN-01 login, refresh, devices | IDN | WF-12 | User, RefreshToken, DeviceToken | login, refreshSession, logout, revokeSession, logoutAllDevices, mySessions | /login, /settings/devices* | Login, Unlock | T-INT, T-SEC (cookie/CSRF/token lifecycle), T-MOB |
| REQ-IDN-02 join, recovery, verification | IDN | WF-01 | Invitation, User, RefreshToken, iam_reset_code* | joinWithCode, acceptInvitation, requestPasswordReset*, resetPassword*, verifyEmail* | /join, /forgot-password*, /verify-email* | Join | T-E2E, T-SEC, T-UAT-WF01 |
| REQ-IDN-03 MFA | IDN | WF-12 | User.mfa*, iam_recovery_code* | enableMfa*, confirmMfa*, disableMfa*, regenerateRecoveryCodes* | /settings/security* | Unlock, Settings | T-SEC |
| REQ-IDN-04 scoped roles and policies | IDN | WF-11 | iam_role, iam_permission, iam_role_assignment, iam_policy | team, assignRole*, revokeRole*, iamRoles* | /admin/users*, /admin/roles* | Role-aware tabs | T-SEC, T-RLS |
| REQ-PLT-01 super admin and support | PLT | WF-11 | SuperAdmin, SupportSession, AuditLog, SuperLoginCode | superLogin, superVerifyCode, platformOverview, companies, companyDetail, auditLogs, setCompanyActive, endSupportSession | /super/* | none | T-SEC, T-E2E |
| REQ-PLT-02 subscription and entitlements | PLT | none | plt_plan, plt_subscription, plt_module_entitlement, plt_usage_meter, plt_invoice | subscription*, entitlements*, updateSubscription* | /admin/subscription*, /super/subscriptions* | none | T-INT, T-E2E |
| REQ-FIL-01 file authorization | FIL | all | StoredFile + owner link | /files/upload, /files/:id, attachFile* | Attachments component | Media uploader | T-SEC, T-INT |
| REQ-ADM-01..03 company, legal entities, branches, departments, users | ADM | WF-11 | Company, org_legal_entity, org_branch, org_department, org_cost_center, User, iam_role_assignment | companySettings*, legalEntities*, branches*, departments*, createInvitation, setUserActive, setCompanyWideAccess | /admin/company*, /admin/legal-entities*, /admin/branches*, /admin/departments*, /admin/users*, /team | none | T-INT, T-SEC, T-RLS, T-ENTITY |
| REQ-ADM-04..05 approvals, currency, tax, sequences | ADM | WF-11 | org_approval_workflow/step/request/action, fin_currency, fin_exchange_rate, plt_tax_rule_pack, plt_tax_code_version, org_tax_profile, org_tax_registration, org_sequence | workflows*, submitForApproval, decideApproval, cancelApproval, currencies*, exchangeRates*, taxProfile*, applicableTaxCodes, publishTaxRulePack*, sequences* | /admin/approvals*, /admin/currencies*, /admin/exchange-rates*, /admin/tax-codes*, /super/tax-rule-packs*, /admin/sequences* | Approval via notifications | T-INT, T-FIN, T-SEC, T-TAX |
| REQ-ADM-06..10 settings, subscription, import/export, legal entities, tax | ADM | none | org_company_settings, org_legal_entity_settings, org_tax_profile, plt_subscription | settings, updateSettings*, exportCompanyData*, importData*, legalEntities*, updateTaxProfile* | /admin/company*, /admin/legal-entities*, /settings* | Settings | T-E2E, T-PERF, T-TAX |
| REQ-CRM-01..03 leads, customers, opportunities | CRM | WF-01 | crm_lead, crm_opportunity, crm_contact, crm_activity, Client | createLead*, updateLead*, convertLead*, createOpportunity*, advanceOpportunity*, winOpportunity*, loseOpportunity* | /crm/leads*, /crm/opportunities* | Lead view (read) | T-E2E, T-UAT-WF01 |
| REQ-CRM-04..07 tenders, quotations, conversion | CRM | WF-01 | crm_tender, crm_tender_submission, crm_quotation, crm_quotation_line, crm_communication | createTender*, submitTender*, recordTenderResult*, createQuotation*, approveQuotation*, sendQuotation*, convertQuotation* | /crm/tenders*, /crm/quotations* | Client quotation view | T-UAT-WF01, T-INT |
| REQ-CON-01..03 contract, lines, variations | CON | WF-01, WF-06 | contract_type, contract_contract, contract_line, contract_milestone, contract_variation, contract_amendment | createContract*, updateContract*, addContractLine*, addVariation*, approveVariation*, amendContract* | /contracts*, /contracts/:id* | Client contract view | T-INT, T-UAT-WF01 |
| REQ-CON-04..06 certificates, claims, expiry | CON | WF-06 | contract_certificate, contract_certificate_line, contract_claim, Document | prepareCertificate*, approveCertificate*, invoiceCertificate*, createClaim*, signDocument, documentVersions | /certificates*, /certificates/:id* | Client sign document | T-FIN, T-UAT-WF06 |
| REQ-PRJ-01..03 projects, sites, WBS | PRJ | WF-02 | Project, project_site, project_milestone, project_wbs_node, cost_code | createProject, updateProject, createProjectSite*, createMilestone*, createWbsNode* | /projects/new, /projects/:id, project overview tab | Project detail | T-INT, T-RLS, T-UAT-WF02 |
| REQ-PRJ-04..07 schedule, team, closure | PRJ | WF-02, WF-10 | project_activity, project_activity_dependency, project_baseline, project_assignment | createActivity*, addDependency*, setBaseline*, assignProjectMember, changeProjectPhase | Schedule tab*, people tab | My projects | T-E2E, T-UAT-WF10 |
| REQ-EST-01..05 BOQ and estimates | EST | WF-02 | boq_boq, boq_section, boq_item, boq_revision, estimate_estimate, estimate_line, estimate_revision | importBoq*, createBoqItem*, approveBoq*, createEstimate*, reviseEstimate* | BOQ tab*, /estimates/:id* | Measurement capture | T-UNIT, T-UAT-WF02 |
| REQ-CST-01..05 budget and cost control | CST | WF-02 | cost_budget, cost_budget_line, cost_budget_revision, cost_commitment, cost_transaction, cost_forecast | createBudget*, submitBudget*, approveBudget*, reviseBudget*, projectCostReport* | Budget tab, cost report* | none | T-FIN, T-UAT-WF02 |
| REQ-PRC-01..03 requisition, RFQ, PO | PRC | WF-03 | proc_requisition, proc_requisition_line, proc_rfq, proc_rfq_supplier, proc_quote, proc_quote_line, proc_purchase_order, proc_po_line | createRequisition*, approveRequisition*, createRfq*, recordQuote*, selectSupplier*, createPurchaseOrder*, approvePurchaseOrder* | /procurement/requisitions*, /rfqs*, /purchase-orders* | Material request | T-SEC, T-UAT-WF03 |
| REQ-PRC-04..06 GRN, invoices, returns, ratings | PRC | WF-03 | proc_grn, proc_grn_line, proc_supplier_invoice, proc_supplier_return, proc_contract, proc_supplier_rating | receiveGoods*, matchSupplierInvoice*, approveSupplierInvoice*, createSupplierReturn*, rateSupplier* | /procurement/goods-received*, /invoices* | Storekeeper receipt | T-STK, T-FIN, T-UAT-WF03 |
| REQ-INV-01..03 warehouses, items, movements | INV | WF-04 | inv_warehouse, inv_item, inv_uom, inv_uom_conversion, inv_material_category, inv_stock_movement | createWarehouse*, createItem*, receiveStock*, issueStock*, transferStock*, adjustStock* | /inventory/warehouses*, /inventory/items*, /inventory/movements* | Stores, Stock document (pending drafts separated) | T-STK, T-UNIT, T-CONC |
| REQ-INV-04..08 ledger, counts, valuation, BOQ usage, online confirmation | INV | WF-04 | inv_stock_balance, inv_stock_count, inv_stock_count_line, inv_reservation, inv_reorder_policy, inv_landed_cost, inv_landed_cost_allocation, boq_item, inv_stock_movement | stockBalances, stockMovements, createStockCount*, postStockCount*, materialReconciliation*, boqMaterialVariance* | /inventory/counts*, stock report*, BOQ variance* | Stock count | T-STK (weighted average scenarios), T-PERF, T-UAT-WF04 |
| REQ-SIT-01..03 daily reports, diaries, instructions | SIT | WF-05 | site_daily_report, site_daily_report_line, site_diary, site_instruction, site_challenge | saveDailyReport*, submitDailyReport*, approveDailyReport*, issueSiteInstruction* | /site/daily-reports*, /site/instructions* | Daily report | T-MOB, T-SYNC, T-UAT-WF05 |
| REQ-SIT-04..05 attendance, completion, client reports | SIT | WF-05 | site_attendance, site_work_completion, site_supervisor_review | recordSiteAttendance*, markWorkComplete*, approveWorkCompletion*, clientProgressReport* | Attendance page* | Attendance | T-MOB, T-SYNC |
| REQ-WKF-01..03 employees, attendance, timesheets | WKF | WF-08 | hr_employee, hr_position, hr_employment_contract, hr_attendance, hr_shift, hr_leave_type, hr_leave_request, hr_timesheet, hr_timesheet_line, hr_labour_allocation | createEmployee*, approveTimesheet*, recordAttendance*, requestLeave*, approveLeave* | /workforce/employees*, /attendance*, /timesheets* | Attendance, Timesheet | T-INT, T-SYNC, T-UAT-WF08 |
| REQ-WKF-04..05 payroll, training, performance | WKF | WF-08 | hr_payroll_run, hr_payslip, hr_allowance, hr_training, hr_certification, hr_performance_review | calculatePayroll*, approvePayroll*, postPayroll*, exportPayroll*, addTraining* | /payroll*, /employees/:id* | Payslip view | T-FIN, T-UAT-WF08 |
| REQ-SUB-01..05 subcontracts | SUB | WF-07 | sub_subcontractor, sub_agreement, sub_work_package, sub_progress, sub_valuation, sub_valuation_line, sub_certificate, sub_claim, sub_evaluation | createSubcontract*, addWorkPackage*, reportProgress*, submitValuation*, approveValuation*, certifyValuation*, evaluateSubcontractor* | /subcontracts*, /subcontracts/:id*, /valuations* | Subcontractor portal | T-FIN, T-UAT-WF07 |
| REQ-EQP-01..04 equipment | EQP | none | eq_equipment, eq_vehicle, eq_allocation, eq_usage_log, eq_fuel_record, eq_maintenance_schedule, eq_maintenance_order, eq_inspection, eq_breakdown, eq_rental_agreement, eq_cost_rate | createEquipment*, allocateEquipment*, logUsage*, logFuel*, scheduleMaintenance*, closeMaintenanceOrder*, createRental* | /equipment*, /equipment/:id*, /maintenance* | Usage log | T-INT, T-UAT-WF05 |
| REQ-FIN-01..02 accounts, periods, journal | FIN | WF-09 | fin_account, fin_fiscal_year, fin_accounting_period, fin_journal_entry, fin_journal_line, fin_journal_source | createAccount*, openPeriod*, postJournalEntry*, reverseJournalEntry*, closePeriod*, lockPeriod* | /finance/accounts*, /finance/journal*, /finance/periods* | none | T-FIN, T-SEC, T-UAT-WF09 |
| REQ-FIN-03..04 AR and AP | FIN | WF-03, WF-06, WF-09 | fin_customer_invoice, fin_customer_invoice_line, fin_receipt, fin_credit_note, fin_supplier_invoice, fin_supplier_invoice_line, fin_supplier_payment, fin_debit_note, fin_exchange_rate | createCustomerInvoice*, postCustomerInvoice*, recordReceipt*, createCreditNote*, createSupplierInvoice*, postSupplierInvoice*, paySupplier* | /finance/invoices*, /finance/bills*, /finance/receipts*, /finance/payments* | none | T-FIN (FX realized), T-UAT-WF06 |
| REQ-FIN-05..07 cash, bank, mobile money, tax, retention/advance | FIN | WF-06, WF-09 | fin_bank_account, fin_bank_statement, fin_bank_statement_line, fin_bank_reconciliation, fin_petty_cash, fin_petty_cash_transaction, fin_cash_transaction, fin_mobile_money_account, fin_mobile_money_transaction, fin_mobile_money_statement_line, fin_tax_code | importBankStatement*, reconcileBank*, createPettyCash*, postPettyCash*, reconcileMobileMoney*, taxReport*, retentionReport* | Reconciliation*, petty cash*, /finance/mobile-money* | none | T-FIN, T-INT |
| REQ-FIN-08..10 statements, profitability, expenses | FIN | WF-09 | fin_journal_entry/line, Expense, rpt_financial_summary | trialBalance, incomeStatement, balanceSheet, cashFlow, projectProfitability, addExpense, approveExpense*, postExpense* | /finance/reports*, expense panel | Expense draft | T-FIN, T-UAT-WF09 |
| REQ-QMS-01..04 quality | QMS | WF-05 | qms_inspection_plan, qms_checklist, qms_checklist_item, qms_inspection_request, qms_inspection_result, qms_inspection_answer, qms_ncr, qms_material_certificate, qms_approval, act_corrective_action | createInspectionPlan*, requestInspection*, recordInspectionResult*, raiseNcr*, assignCorrectiveAction*, closeNcr* | /quality/inspections*, /quality/ncrs* | Inspection | T-E2E, T-MOB |
| REQ-HSE-01..05 HSE | HSE | WF-05 | hse_policy, hse_risk_assessment, hse_hazard, hse_toolbox_talk, hse_toolbox_attendance, hse_inspection, hse_incident, hse_accident_register, hse_ppe_issue, hse_environment_monitoring, act_corrective_action | createRiskAssessment*, recordToolboxTalk*, recordSafetyInspection*, reportIncident*, investigateIncident*, closeIncident* | /safety/incidents*, /safety/risks*, /safety/inspections* | Incident report | T-E2E, T-MOB |
| REQ-LEG-01 tax administration, VAT, WHT | LEG, FIN, ADM | WF-13 | leg_rule, leg_rule_version, leg_evidence, fin_tax_code, fin_customer_invoice, fin_supplier_invoice | applicableTaxCodes, taxReport*, complianceRules, recordComplianceEvidence* | /compliance*, /finance/reports* | none | T-TAX, T-UAT-WF13 |
| REQ-LEG-02 contractor/subcontractor reporting | LEG, SUB, CON, FIN | WF-13 | leg_rule, leg_evidence, sub_agreement, contract_contract, fin_journal_entry | contractorRegister*, subcontractorTaxReport*, recordComplianceEvidence* | /compliance*, /subcontracts* | none | T-TAX, T-INT, T-UAT-WF13 |
| REQ-LEG-03 occupational health and safety | LEG, HSE, WKF | WF-13 | leg_rule, leg_evidence, hse_risk_assessment, hse_incident, hse_ppe_issue, hr_employee | createRiskAssessment*, recordSafetyInspection*, reportIncident*, recordComplianceEvidence* | /safety/*, /compliance* | Incident, Inspection | T-MOB, T-UAT-WF13 |
| REQ-LEG-04 building/construction safety | LEG, PRJ, HSE, DOC | WF-13 | leg_rule, leg_evidence, project_site, hse_inspection, doc_version | permits*, recordComplianceEvidence*, documentVersions | /compliance*, /documents* | Inspection | T-INT, T-UAT-WF13 |
| REQ-LEG-05 employment and labour records | LEG, WKF | WF-13 | leg_rule, leg_evidence, hr_employee, hr_employment_contract, hr_attendance, hr_leave_request, hr_payslip | employees*, attendance*, leaveRequests*, payrollRecords* | /workforce/* | Attendance, Timesheet | T-INT, T-UAT-WF13 |
| REQ-LEG-06 social security, workers compensation | LEG, WKF, FIN | WF-13 | leg_rule, leg_evidence, hr_payslip, fin_journal_entry | payrollReport*, postPayroll*, recordComplianceEvidence* | /payroll*, /compliance* | Payslip view | T-FIN, T-UAT-WF13 |
| REQ-LEG-07 environmental compliance | LEG, HSE | WF-13 | leg_rule, leg_evidence, hse_environment_monitoring | recordEnvironmentalMonitoring*, environmentalReport*, recordComplianceEvidence* | /safety/*, /compliance* | Monitoring form | T-MOB, T-UAT-WF13 |
| REQ-LEG-08 public procurement where applicable | LEG, PRC, CRM | WF-13 | leg_rule, leg_evidence, proc_purchase_order, crm_tender | tenders*, purchaseOrders*, recordComplianceEvidence* | /procurement*, /crm*, /compliance* | none | T-UAT-WF13 |
| REQ-LEG-09 data protection and personal information | LEG, IDN, DOC, COM | WF-13 | leg_rule, leg_evidence, User, doc_version, col_activity_event | privacyExport*, privacyDelete*, consent*, complianceEvidence | /settings/privacy*, /compliance* | Settings | T-SEC, T-UAT-WF13 |
| REQ-LEG-10 electronic records, signatures, retention | LEG, DOC, FIN | WF-13 | leg_rule, leg_evidence, doc_version, doc_signature, doc_retention_policy, fin_journal_entry | signDocument, documentVersions, retentionJob*, recordComplianceEvidence* | /documents* | Document view/sign (online) | T-SEC, T-UAT-WF13 |
| REQ-LEG-11 construction permits and approvals | LEG, PRJ, DOC | WF-13 | leg_rule, leg_evidence, project_site, doc_version | permits*, recordComplianceEvidence*, complianceReport* | /compliance*, /projects/:id* | Permit view | T-UAT-WF13 |
| REQ-LEG-12..13 rule register, jurisdiction packs, evidence and review | LEG, PLT | WF-13 | leg_jurisdiction, leg_rule, leg_rule_version, leg_evidence, leg_review | complianceJurisdictions, complianceRules, complianceReport, createComplianceRule, createComplianceRuleVersion, recordComplianceEvidence, reviewComplianceRule | /compliance | Compliance register (read + evidence files) | T-INT, T-SEC (tenant/jurisdiction scope), T-UAT-WF13 |
| REQ-DOC-01..04 documents | DOC | all | Document, doc_type, doc_version, doc_link, doc_approval, doc_signature, doc_access_rule, doc_retention_policy | uploadDocumentVersion*, approveDocument*, sendDocument*, signDocument*, documentVersions, documents | /documents*, /documents/:id* | Document view/sign | T-SEC, T-E2E |
| REQ-COM-01..05 notifications, comments, activity | COM | all | Notification, DeviceToken, NotificationPreference, col_comment, col_mention, col_activity_event, col_email_message, col_sms_message | notifications, markNotificationRead, markAllNotificationsRead, setNotificationSetting, registerDevice, addComment*, mentionUser* | /notifications*, comments component | Notifications | T-INT, T-E2E |
| REQ-RPT-01..03 dashboards and project reports | RPT | all | source-ledger and stock queries; materialized rpt_* read models remain planned | companyOverview, executiveDashboard, projectProfitability, projectCostReport, stockBalances, payroll and HSE/QMS report queries | /, /finance/reports, /inventory, /payroll, /hse, /quality | executive KPI cards and reconciliation | Existing report coverage is distributed across modules; full portfolio, forecast and high-volume read-model coverage remains incomplete |
| REQ-RPT-04..06 financial reports, exports, scheduled | RPT | all | source-ledger financial query paths; rpt_schedule and rpt_delivery | trialBalance, incomeStatement, balanceSheet, arAging, apAging, cashFlow, executiveDashboard, logReportExport, reportSchedules, scheduleReport, cancelReportSchedule | /finance/reports, /reports/schedules | n/a | Executive CSV export and scheduled delivery implemented; the wider report-template catalog and KPI reconciliation test gate remain open |

## Workflow coverage

| Workflow | Requirements | UAT | Automated |
|----------|--------------|-----|-----------|
| WF-01 Lead to project | CRM, CON, PRJ | T-UAT-WF01 | T-E2E (CRM→contract), T-INT |
| WF-02 Project to execution | PRJ, EST, CST | T-UAT-WF02 | T-FIN, T-INT |
| WF-03 Procurement to payment | PRC, INV, FIN | T-UAT-WF03 | T-STK, T-FIN, T-E2E |
| WF-04 Goods to consumption | INV, SIT, FIN | T-UAT-WF04 | T-STK, T-INT |
| WF-05 Site report to approval | SIT, QMS, HSE | T-UAT-WF05 | T-MOB, T-SYNC |
| WF-06 Certificate to receipt | CON, FIN | T-UAT-WF06 | T-FIN, T-E2E |
| WF-07 Subcontract to payment | SUB, FIN | T-UAT-WF07 | T-FIN, T-INT |
| WF-08 Attendance to payroll | WKF, FIN | T-UAT-WF08 | T-FIN, T-INT |
| WF-09 Expense to reporting | FIN | T-UAT-WF09 | T-FIN, T-E2E |
| WF-10 Completion to closure | PRJ, CON, FIN | T-UAT-WF10 | T-E2E, T-FIN |
| WF-11 Approval engine | ADM | T-UAT-WF11 | T-INT, T-SEC |
| WF-12 Offline sync | mobile | T-UAT-WF12 | T-SYNC, T-MOB |

## Product-owner decision coverage

| POD | Requirement(s) | Where designed | Acceptance criterion |
|-----|----------------|----------------|----------------------|
| POD-01 | REQ-ADM-01..03, NFR-01 | 03 §7, 04 §3.1, ADR-125 | Cross-tenant and cross-legal-entity tests return nothing |
| POD-02 | REQ-ADM-02..04 | 04 §3.1, 05 §5 | Scoped role sees only its branch/department/project |
| POD-03 | REQ-FIN-12, NFR-15 | 04 §8.6, 09 WF-06, ADR-127 | Foreign invoice keeps both amounts; FX gain on settlement |
| POD-04 | REQ-ADM-10 | 04 §3.3, 06 Tax API, ADR-126 | Applicable tax version by date; historical snapshot unchanged |
| POD-05 | REQ-LEG-01..13 | 02 LEG, 04 §9.5, ADR-130 | Mainland and Zanzibar are separate jurisdictions; packs extensible |
| POD-06 | REQ-INV-08 | 08 §7, 09 WF-04/WF-12, ADR-128 | Offline stock draft never changes a balance |
| POD-07 | REQ-INV-06 | 04 valuation policy, ADR-122 | Movement value = balance value after all operations |
| POD-08 | REQ-INV-08 | 04 §6.2 concurrency, 12 invariants | Parallel issues never go negative |
| POD-09 | REQ-INV-01 | 04 §6.2 | Paired transfer movements, value-neutral |
| POD-10 | REQ-INV-07 | 04 §6.2, 10 material variance | Wastage and variance reported against BOQ |
| POD-11 | REQ-FIN-01..10 | 04 §8, ADR-106 | Trial balance balances; statements from ledger |
| POD-12 | REQ-ADM-10, REQ-LEG | 04 §3.3 | Tax profile per legal entity |
| POD-13 | REQ-FIN-01..02 | 04 §8.2 | Posted row cannot be updated/deleted by API role |
| POD-14 | REQ-ADM-04 | 05 §5, ADR-105 | Multi-level chain with limits and SoD |
| POD-15 | REQ-FIN-11 | 04 §8.4, 09 WF-03 | Mobile-money statement reconciles to GL |
| POD-16 | REQ-IDN-04 | 05 §5, ADR-109 | Role × scope × action matrix passes |
| POD-17 | REQ-IDN-03 | 05 §3 | Privileged login without MFA is refused |
| POD-18 | NFR-14 | 05 §4.1, 06 auth, ADR-129 | No token in web storage; CSRF required |
| POD-19 | NFR-06 | 04 §9.4, 05 §10 | Before/after, reason, approval chain present |
| POD-20 | REQ-PLT-01 | 04 §10, 05 §10, ADR-124 | Company token cannot reach super queries |
| POD-21 | All | 11 | Every module has a working end-to-end UAT |
| POD-22 | All | 11 | No module removed from final scope |
| POD-23 | All | 11 | Phase gates in dependency order |
| POD-24 | NFR-08 | 07, 08 | EN/SW switch in web and mobile |
| POD-25 | REQ-ADM-04..06 | 04 §3, 07, ADR-104 | Company configures workflow, sequence, template, roles |
| POD-G1 | All | 11 §0 | Roadmap contains every module |
| POD-G2 | REQ-LEG-01..13 | 02 LEG, 05 §3, ADR-130 | No unverified legal rate/deadline is asserted |

## Acceptance criteria by requirement group

| Requirement group | Acceptance criterion |
|-------------------|----------------------|
| REQ-IDN-01 | Login creates a web cookie session (no token in storage) and a mobile bearer session; refresh rotates; reuse revokes; logout revokes |
| REQ-IDN-02 | Join with a one-time code works once; reset code is single-use and expires |
| REQ-IDN-03 | Privileged role without MFA cannot complete login |
| REQ-IDN-04 | A scoped assignment grants exactly its scope; revocation applies next request |
| REQ-ADM-01..03 | Tenant with two legal entities keeps separate books; a branch-scoped user sees only that branch |
| REQ-ADM-04..05 | Approval runs through every step; sequence is unique under concurrency; tax code by date |
| REQ-ADM-06..10 | Settings persist; export contains the tenant's data; tax profile applies to documents |
| REQ-CRM-01..07 | Lead converts to a won quotation and a contract draft; sent quotation is immutable |
| REQ-CON-01..06 | Certificate net = gross − retention − advance recovery; signed contract gates construction |
| REQ-PRJ-01..07 | Project with sites/WBS/schedule; closure requires final account |
| REQ-EST-01..05 | BOQ totals equal the sum of items; revision keeps history |
| REQ-CST-01..05 | Budget total equals lines; change above project budget rejected |
| REQ-PRC-01..06 | Three-way match; PO cannot exceed approval; GRN creates stock |
| REQ-INV-01..08 | Balance = sum of movements; no negative; transfer neutral; wastage variance correct |
| REQ-SIT-01..05 | Offline report syncs with photos/GPS; approval updates progress |
| REQ-WKF-01..05 | Timesheet totals feed payroll; payroll journal balances |
| REQ-SUB-01..05 | Valuation posts payable + retention + project cost |
| REQ-FIN-01..12 | Every posting example balances; TB balances; period lock; FX gain/loss; mobile-money reconciliation |
| REQ-QMS-01..04 | NCR blocks completion when configured; actions close |
| REQ-HSE-01..05 | Incident notification; cannot close without action |
| REQ-DOC-01..04 | Signed version immutable; ACL by role/owner |
| REQ-COM-01..05 | Notification delivered in-app/push; comment mentions notify |
| REQ-RPT-01..06 | KPIs reconcile to ledger/stock; tenant filter in every view |
| REQ-LEG-01..13 | Every applicable rule is versioned and evidenced per legal entity/project; unverified rules show LEGAL_REVIEW_REQUIRED (never "compliant"); evidence expiry alerts fire; reports filter by jurisdiction; no statutory rate or deadline is hard-coded |
| REQ-PLT-01..02 | Super admin separation; subscription entitlements gate modules |
| REQ-FIL-01 | Download allowed only for the owner subject and role |

## Coverage gaps (honest status)

- All REQ groups marked `*` in the API/screens columns are **planned**, not implemented. Today's implemented subset is the audit's feature matrix (`AUDIT/FEATURE_MATRIX.md`).
- Mobile screens are all planned; the app currently has only setup files.
- T-RLS cannot pass until Phase 1 (RLS runtime role).
- T-FIN/T-STK invariant suites do not exist yet; they are Phase 2/4 deliverables.
- Web E2E does not exist; Phase 0 adds the tooling.
- API tests exist for auth/projects/reports/permissions; they were not executed in the audit, and CI is required before claiming green.
- Each planned row must be updated to a real test link when the feature is built. A row is never marked complete from documentation alone.
