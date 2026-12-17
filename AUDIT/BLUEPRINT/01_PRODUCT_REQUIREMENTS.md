# 01 · Product Requirements

## 1. Vision and goals

Reef Construction ERP is the operating system of a construction business: from a lead
and tender, through contract, project execution, procurement, stores, workforce,
subcontractors, equipment, quality and safety, to accounting and final handover.

**Goals**

1. Run the whole construction business in one multi-company platform.
2. Give office staff a complete web console and field staff an offline-first mobile app.
3. Keep money and stock auditable to the last movement.
4. Scale from a single-site contractor to a multi-branch enterprise without a rewrite.
5. Stay configurable (approvals, taxes, currencies, numbering) without becoming a
   per-customer fork.

The product owner's confirmed direction is recorded in
`15_PRODUCT_OWNER_DECISION_REGISTER.md` (POD-01..POD-25). Phases sequence the work;
they do not remove approved modules from the final product.

## 2. Personas

| Persona | Needs | Primary client |
|---------|-------|----------------|
| Managing director / executive | Company performance, cash, project profitability | Web |
| Company administrator / owner | Users, roles, branches, settings, approvals, subscription | Web |
| Project manager | Plan, schedule, budget, progress, reports, sign-off | Web + mobile |
| Site engineer | Daily reports, tasks, measurements, inspections | Mobile (offline) + web |
| Quantity surveyor | BOQ, estimates, valuations, payment certificates | Web |
| Supervisor / foreman | Attendance, work progress, materials issued, safety talks | Mobile (offline) |
| Worker / labourer | Own tasks, report submission, attendance | Mobile (offline) |
| Accountant / finance officer | Ledger, invoices, payments, reconciliation, reports | Web |
| Procurement officer | Requisitions, RFQs, purchase orders, suppliers | Web |
| Storekeeper | Goods received, issues, transfers, counts | Mobile + web |
| HR officer | Employees, contracts, attendance, leave, timesheets, payroll | Web |
| Safety officer | Risk assessments, inspections, incidents, corrective actions | Mobile + web |
| Quality officer | Inspection plans, checklists, NCRs, approvals | Mobile + web |
| Equipment manager | Register, allocation, usage, fuel, maintenance | Web + mobile |
| Client (external) | Project progress, documents, certificates, invoices | Web portal (limited tenant guest) |
| Subcontractor (external) | Work packages, valuations, certificates | Web portal (limited tenant guest) |
| Auditor | Read-only access to finance, approvals and audit trails | Web |
| Platform super admin | Companies, support sessions, audit, subscriptions | Web (`/super`) |

**System roles (RBAC).** Existing roles (`OWNER`, `ENGINEER`, `SUPERVISOR`,
`ACCOUNTANT`, `WORKER`, `CLIENT`) are retained for migration and mapped into a richer
role catalog: `OWNER`, `DIRECTOR`, `COMPANY_ADMIN`, `PROJECT_MANAGER`,
`QUANTITY_SURVEYOR`, `ENGINEER`, `SUPERVISOR`, `WORKER`, `ACCOUNTANT`,
`FINANCE_MANAGER`, `PROCUREMENT_OFFICER`, `STOREKEEPER`, `HR_OFFICER`,
`SAFETY_OFFICER`, `QUALITY_OFFICER`, `EQUIPMENT_MANAGER`, `AUDITOR`, `CLIENT`,
`SUBCONTRACTOR`. New roles are assignments, not a replacement enum: see
`05_SECURITY_AND_AUTHORIZATION.md`.

## 3. Functional requirements

Priorities: **M** must (first release of the module), **S** should (next), **C** could
(later). IDs are the anchors used in `14_REQUIREMENTS_TRACEABILITY_MATRIX.md`.

### A. Enterprise administration (`REQ-ADM`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-ADM-01 | Company/legal-entity profile: legal name, TIN/VRN, address, logo, contact, functional currency, fiscal year start | M |
| REQ-ADM-02 | Branches/offices and departments with hierarchy | M |
| REQ-ADM-03 | Users, invitations, scoped role assignments (company/branch/department/project) | M |
| REQ-ADM-04 | Configurable permission policies and approval workflows | M |
| REQ-ADM-05 | Currencies and exchange rates; tax codes; numbering sequences | M |
| REQ-ADM-06 | Company settings (language, date/number formats, email/SMS sender) | M |
| REQ-ADM-07 | Subscription, plan and module entitlements | S |
| REQ-ADM-08 | Data import/export and company data retention settings | S |
| REQ-ADM-09 | Legal entities under a tenant, optional corporate group, one set of books per legal entity | M |
| REQ-ADM-10 | Platform-managed, versioned tax rule packs; legal-entity tax profiles and registrations | M |

### B. CRM and business development (`REQ-CRM`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-CRM-01 | Leads and prospects with source, owner, stage | M |
| REQ-CRM-02 | Customers and contacts (company or person) | M |
| REQ-CRM-03 | Opportunities with value, probability, expected close | M |
| REQ-CRM-04 | Tenders: notice, deadlines, documents, submissions | M |
| REQ-CRM-05 | Quotations/proposals with lines, versions, approval, send | M |
| REQ-CRM-06 | Follow-up activities and communication history | M |
| REQ-CRM-07 | Convert won opportunity into contract/project | M |

### C. Contract management (`REQ-CON`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-CON-01 | Client contracts with type, value, dates, currency, retention, advance | M |
| REQ-CON-02 | Contract lines, milestones and payment terms | M |
| REQ-CON-03 | Variations and amendments with approval | M |
| REQ-CON-04 | Payment certificates and claims | M |
| REQ-CON-05 | Contract documents with versions and signatures | M |
| REQ-CON-06 | Expiry/retention notifications | S |

### D. Project management (`REQ-PRJ`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-PRJ-01 | Project creation with code, classification, client, contract, branch, sites | M |
| REQ-PRJ-02 | Phases, milestones and status lifecycle | M |
| REQ-PRJ-03 | Work breakdown structure and cost codes | M |
| REQ-PRJ-04 | Scheduling activities with dependencies and baselines | M |
| REQ-PRJ-05 | Gantt view, critical path and progress | S |
| REQ-PRJ-06 | Team assignments and access | M |
| REQ-PRJ-07 | Completion, handover and closure | M |

### E. BOQ and estimation (`REQ-EST`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-EST-01 | BOQ with sections, items, units, quantities and rates | M |
| REQ-EST-02 | Material, labour and equipment requirement build-up | M |
| REQ-EST-03 | Direct/indirect cost, overhead and margin | M |
| REQ-EST-04 | Tender estimate and revised estimate versions | M |
| REQ-EST-05 | BOQ revisions and cost comparison | S |

### F. Budget and cost control (`REQ-CST`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-CST-01 | Project budget by cost code with approval | M |
| REQ-CST-02 | Budget revisions with history | M |
| REQ-CST-03 | Commitments (PO/subcontract) and actual cost from the ledger | M |
| REQ-CST-04 | Forecast, cost-to-complete, variance | M |
| REQ-CST-05 | Department/project cost allocation | S |

### G. Procurement (`REQ-PRC`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-PRC-01 | Purchase requisitions with approval | M |
| REQ-PRC-02 | RFQs, supplier quotations and comparison | M |
| REQ-PRC-03 | Purchase orders with approval limits | M |
| REQ-PRC-04 | Goods received notes | M |
| REQ-PRC-05 | Supplier invoices, returns and payment requests | M |
| REQ-PRC-06 | Procurement tracking, contracts and supplier performance | S |

### H. Inventory and materials (`REQ-INV`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-INV-01 | Warehouses, project stores, units and conversions | M |
| REQ-INV-02 | Material categories and stock items | M |
| REQ-INV-03 | Receipts, issues, transfers, returns, adjustments as movements | M |
| REQ-INV-04 | Immutable stock movement ledger and derived balances | M |
| REQ-INV-05 | Reservations, reorder levels, stock counts | M |
| REQ-INV-06 | Valuation and project material reconciliation | M |
| REQ-INV-07 | Material consumption against BOQ quantities and budgets, with wastage and variance | M |
| REQ-INV-08 | Stock operations are server-confirmed; negative stock is impossible | M |

### I. Site operations (`REQ-SIT`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-SIT-01 | Daily site reports and diaries (labour, plant, weather, progress) | M |
| REQ-SIT-02 | Progress reports with photos, GPS, review | M |
| REQ-SIT-03 | Site instructions and challenges | M |
| REQ-SIT-04 | Site attendance | M |
| REQ-SIT-05 | Work completion records and client progress reports | S |

### J. Workforce and HR (`REQ-WKF`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-WKF-01 | Employee records, contracts, positions, departments | M |
| REQ-WKF-02 | Attendance, shifts and leave | M |
| REQ-WKF-03 | Timesheets and labour allocation to projects/cost codes | M |
| REQ-WKF-04 | Payroll run, allowances, overtime, payslips | S |
| REQ-WKF-05 | Training, certifications and performance | C |

### K. Subcontractors (`REQ-SUB`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-SUB-01 | Subcontractor registry and agreements | M |
| REQ-SUB-02 | Work packages and scope allocation | M |
| REQ-SUB-03 | Progress, measurement and valuations | M |
| REQ-SUB-04 | Payment certificates, retention, claims | M |
| REQ-SUB-05 | Performance evaluation | S |

### L. Equipment and fleet (`REQ-EQP`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-EQP-01 | Equipment/vehicle register and allocation | M |
| REQ-EQP-02 | Usage, fuel and operating hours | M |
| REQ-EQP-03 | Maintenance schedules and breakdowns | M |
| REQ-EQP-04 | Costing, inspections and rentals | S |

### M. Finance and accounting (`REQ-FIN`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-FIN-01 | Chart of accounts and fiscal periods | M |
| REQ-FIN-02 | Double-entry journal with immutable posted entries and reversals | M |
| REQ-FIN-03 | Accounts receivable: customer invoices, receipts, credit notes | M |
| REQ-FIN-04 | Accounts payable: supplier invoices, payments, debit notes | M |
| REQ-FIN-05 | Cash and bank accounts, reconciliation, petty cash | M |
| REQ-FIN-06 | Tax handling (VAT, withholding) on documents | M |
| REQ-FIN-07 | Retention and advance payment accounting | M |
| REQ-FIN-08 | Trial balance, income statement, balance sheet, cash flow | M |
| REQ-FIN-09 | Project profitability and financial statements | M |
| REQ-FIN-10 | Expense management with approval and posting | M |
| REQ-FIN-11 | Mobile-money accounts, transactions and reconciliation next to cash/bank | M |
| REQ-FIN-12 | Multi-currency: functional currency per legal entity, transaction currency, FX gain/loss and revaluation | M |

### N. Quality (`REQ-QMS`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-QMS-01 | Inspection plans and checklists | M |
| REQ-QMS-02 | Inspection requests and results | M |
| REQ-QMS-03 | Non-conformance reports and corrective actions | M |
| REQ-QMS-04 | Material quality certificates and approvals | S |

### O. Health, safety and environment (`REQ-HSE`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-HSE-01 | Policies and risk assessments | M |
| REQ-HSE-02 | Toolbox talks and safety inspections | M |
| REQ-HSE-03 | Incident and near-miss reporting with register | M |
| REQ-HSE-04 | Corrective actions and PPE management | M |
| REQ-HSE-05 | Environmental monitoring and compliance reports | S |

### P. Document management (`REQ-DOC`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-DOC-01 | Project/contract/drawing/spec/BOQ documents with types | M |
| REQ-DOC-02 | Real version chain and approvals | M |
| REQ-DOC-03 | Electronic signature evidence | M |
| REQ-DOC-04 | Access permissions and retention | M |

### Q. Communication and collaboration (`REQ-COM`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-COM-01 | In-app notifications with preferences | M |
| REQ-COM-02 | Comments and mentions on records | M |
| REQ-COM-03 | Task assignments and approval notifications | M |
| REQ-COM-04 | Email/SMS/push integration | M |
| REQ-COM-05 | Activity timeline per record | M |

### R. Reporting and BI (`REQ-RPT`)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-RPT-01 | Role dashboards (executive, project, finance, procurement, stores, HR, HSE, quality) | M |
| REQ-RPT-02 | Report catalog with filters and exports (CSV/XLSX/PDF) | M |
| REQ-RPT-03 | Project profitability and budget utilization | M |
| REQ-RPT-04 | Financial statements from the ledger | M |
| REQ-RPT-05 | Scheduled reports and management summaries | S |
| REQ-RPT-06 | Cross-module analytics and forecasts | C |

### Jurisdiction compliance (`REQ-LEG`)

Each requirement maps to the legal register entry LEG-01..LEG-11 in
`15_PRODUCT_OWNER_DECISION_REGISTER.md`. Legal content is verified by a qualified
professional; until then every rule stays `LEGAL_REVIEW_REQUIRED` and the system
provides the control/record, not a claim of legal compliance.

| ID | Requirement (jurisdiction-aware controls and records) | Pri |
|----|--------------------------------------------------------|-----|
| REQ-LEG-01 | Tax administration, VAT and withholding tax: tax profile, tax documents, VAT/WHT reporting data | M |
| REQ-LEG-02 | Construction contractor/subcontractor reporting: contractor and subcontractor registers, certificates and tax-deduction data | M |
| REQ-LEG-03 | Occupational health and safety: risk assessments, inspections, incidents, PPE, training records | M |
| REQ-LEG-04 | Building and construction safety: permits, site registers, inspections and approval evidence | M |
| REQ-LEG-05 | Employment and labour records: contracts, attendance, leave, working hours, payroll records | M |
| REQ-LEG-06 | Social security and workers' compensation: contribution/deduction data and reports | M |
| REQ-LEG-07 | Environmental compliance: monitoring, waste, incidents and environmental reports | M |
| REQ-LEG-08 | Public procurement where applicable: tender and procurement records for public projects | S |
| REQ-LEG-09 | Data protection and personal information: notice/consent, access control, export, retention and deletion | M |
| REQ-LEG-10 | Electronic records, signatures and retention: immutable documents, signature evidence, retention policy | M |
| REQ-LEG-11 | Construction permits and other approvals: permit register with expiry alerts | M |
| REQ-LEG-12 | Compliance rule register: jurisdiction, authority, legal source, effective dates, applicability, responsible role and review status; Mainland Tanzania, Zanzibar and international packs | M |
| REQ-LEG-13 | Evidence and review workflow: evidence per rule with expiry alerts; professional review marks a rule VERIFIED or `LEGAL_REVIEW_REQUIRED` | M |

### Platform and identity (foundation)

| ID | Requirement | Pri |
|----|-------------|-----|
| REQ-IDN-01 | Login, refresh rotation, device sessions, revoke | M |
| REQ-IDN-02 | Invitation join, password recovery, email verification | M |
| REQ-IDN-03 | MFA (TOTP) for privileged roles | M |
| REQ-IDN-04 | Scoped role assignments and permission policies | M |
| REQ-PLT-01 | Super admin login with emailed code, companies, support sessions, audit | M |
| REQ-PLT-02 | Subscription and module entitlements | S |
| REQ-FIL-01 | File upload/download with owner-based authorization | M |

## 4. Non-functional requirements

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-01 | Tenant isolation | Enforced by app policy + RLS; zero cross-tenant leaks in tests |
| NFR-02 | Performance | p95 < 500 ms for list/detail API calls at 100k projects; < 2 s for dashboards |
| NFR-03 | Availability | 99.5% for a single-region deployment in year one |
| NFR-04 | Offline | Field app works without network for at least 3 days of records, sync resumes without loss |
| NFR-05 | Security | OWASP ASVS level 2 for the web/API; secrets never in the repo |
| NFR-06 | Auditability | Every financial posting and approval traceable to actor, time and source |
| NFR-07 | Scalability | 1,000 companies, 100k users, 1M reports without schema change |
| NFR-08 | Localization | English and Swahili; per-company formats and currency |
| NFR-09 | Accessibility | WCAG 2.1 AA for the main web screens |
| NFR-10 | Backup/DR | Daily full + point-in-time recovery; RPO 15 min, RTO 4 h |
| NFR-11 | Data retention | Financial records per statutory retention; archival of media/documents |
| NFR-12 | Mobile support | Android 8+ first, iOS when a Mac/CI runner exists |
| NFR-13 | API compatibility | Additive changes; deprecation policy for breaking changes |
| NFR-14 | Web session security | HTTP-only, Secure, SameSite cookies; CSRF protection; no tokens in web localStorage |
| NFR-15 | Financial integrity | Posted entries immutable and balanced; stock never negative; every movement and posting traceable |

## 5. Constraints

- Existing stack is preserved (Nuxt 3, Flutter, Node/Express/Apollo, GraphQL,
  PostgreSQL/PostGIS, Prisma) unless an ADR supersedes it.
- Existing data and deployments must migrate without loss.
- One API process may not be assumed forever, but microservices are not the starting point.
- Tanzanian statutory requirements are the default assumption; other jurisdictions are configuration.

## 6. Assumptions

| ID | Assumption |
|----|------------|
| AS-01 | **Refined by RI-01:** a tenant initially has one legal entity (multi-company is confirmed by POD-01/02), but the model supports multiple legal entities and an optional group. Branches belong to a legal entity. |
| AS-02 | Each legal entity has one functional currency (TZS by default in Tanzania); transaction currencies are supported, and projects may have a reporting currency. |
| AS-03 | SMTP/SMS/push providers are chosen per deployment. |
| AS-04 | Clients and subcontractors interact through a limited web portal rather than a separate tenant. |
| AS-05 | Payroll calculation may be exported to a payroll provider in the first release. |
| AS-06 | Mobile main audience is Android; iOS is built when macOS CI is available. |

## 7. Open decisions (need human approval)

| ID | Decision | Options | Default in this blueprint |
|----|----------|---------|--------------------------|
| OD-01 | Legal entities per tenant | Multi-company **confirmed** (POD-01/02); tenant/group/legal-entity layout **recommended** (RI-01), not yet approved |
| OD-02 | Project currency | Multi-currency **confirmed** (POD-03); project reporting currency **recommended** (ADR-127) |
| OD-03 | FX revaluation | **Open** (FD-01..05): dated rates, period-end revaluation proposed |
| OD-04 | Tax engine scope | Central tax configuration **confirmed** (POD-04/12); pack/profile model **recommended** (RI-03). Mappings open (FD-08/09) |
| OD-05 | Inventory valuation | **Confirmed** (POD-07): weighted average per item/warehouse |
| OD-06 | Payroll | **Open** (FD-16): timesheets in ERP, export first proposed |
| OD-07 | Subscription pricing | **Open** (FD-17) |
| OD-08 | Separation of duties | Configurable approvals **confirmed** (POD-14); exact SoD rules open |
| OD-09 | E-signature legal weight | **Open** (FD-18) |
| OD-10 | Offline scope | Online-confirmed stock **confirmed** (POD-06); detailed offline matrix **recommended** (RI-09) |
| OD-11 | Client/subcontractor portal | **Recommended** same app, limited role (RI-05/ADR-115) |
| OD-12 | Data hosting region | **Open** (FD-19) |
| OD-13 | Chart of accounts and opening balances | **Open** (FD-06, FD-07) |
| OD-14 | Retention and advance accounting | **Open** (FD-10, FD-11) |
| OD-15 | Revenue recognition | **Open** (FD-14) |

## 8. Out of scope for the first enterprise release

- Full manufacturing/MRP, BIM model federation, GIS-grade mapping, AI quantity take-off.
- Payroll tax filing in every jurisdiction.
- Qualified electronic signatures (requires a certification authority).
- A public marketplace or mobile app store billing.

## 9. Success measures

- A contractor can run one full project cycle (tender → contract → BOQ → budget →
  procurement → stores → site → certificates → accounting → handover) without a
  spreadsheet.
- Month-end closes with a trial balance that balances and project profit that matches
  the ledger.
- Stock balances reconcile 100% with movements.
- Every sensitive action is attributable to a person and a reason.
- Field staff can work a full day offline and sync without data loss.
