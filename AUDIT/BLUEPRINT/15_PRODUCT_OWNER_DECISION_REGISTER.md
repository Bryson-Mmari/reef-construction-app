# 15 · Product Owner Decision Register

**Purpose:** one place that separates what the product owner confirmed, what this
blueprint recommends, what is still a business/finance decision, and what needs legal
verification.

**Status vocabulary**

| Status | Meaning |
|--------|---------|
| **Product-owner confirmed** | Business direction explicitly stated by the product owner |
| **Recommended interpretation** | An architectural reading of a confirmed decision; not itself approved |
| **Open decision** | Needs a business, finance or legal owner |
| **LEGAL_REVIEW_REQUIRED** | A rule that needs a qualified Tanzanian legal/tax/compliance professional |

An ADR marked `Accepted` means accepted inside the architecture process; it does **not**
mean the product owner approved the whole ERP blueprint. Only entries in category 1
below carry product-owner authority.

## 1. Product-owner confirmed decisions

The "interpretation" column records how this blueprint applies each decision. Where
it adds a design choice beyond the literal decision (for example the legal-entity
layout, the cookie scheme, or per-warehouse weighted average), that choice is also
listed under recommendations (RI-xx) and is not itself approved.

| ID | Decision | Interpretation in this blueprint | Affected documents |
|----|----------|----------------------------------|--------------------|
| POD-01 | Multi-company SaaS | One tenant per company account with strict isolation; platform super admin above tenants | 01, 03, 04, 05, 06 |
| POD-02 | Branches, departments, projects, sites with separate access controls | Scoped role assignments (company/branch/department/project) and per-site records | 01, 04, 05, 07 |
| POD-03 | Multi-currency | Functional currency per legal entity, transaction currencies, optional project reporting currency | 01, 03, 04, 06, 09, 10 |
| POD-04 | Centralized tax configuration | Platform jurisdiction rule packs + company/legal-entity tax profiles, versioned and effective-dated | 01, 02, 04, 06, 10 |
| POD-05 | Tanzania first, international expansion | Mainland Tanzania and Zanzibar as distinct jurisdictions; jurisdiction packs extensible | 01, 02, 05, 11 |
| POD-06 | Stock operations require online server confirmation | Offline app may capture drafts only; no local official balance change | 03, 04, 08, 09, 12 |
| POD-07 | Weighted-average valuation | Weighted average per item and warehouse as the initial required method | 04, 09, 12, 13 |
| POD-08 | Negative stock prohibited | Server checks availability with row locking; concurrent issues cannot go below zero | 04, 08, 12 |
| POD-09 | Central warehouses and project stores with transfers | Warehouse types CENTRAL/PROJECT/SITE; paired transfer movements | 02, 04, 09 |
| POD-10 | Material usage tracked against BOQ and budgets, including wastage and variance | Consumption lines link BOQ item + cost code; wastage qty/value; variance report | 02, 04, 09, 10 |
| POD-11 | Full double-entry accounting | Immutable balanced journals; all financial statements from the ledger | 02, 04, 09, 10 |
| POD-12 | Tanzania tax configuration | Tax profiles per legal entity; rule packs with legal references | 01, 02, 04, 05, 10 |
| POD-13 | Posted transactions immutable | Posted journals are never edited or deleted; reversal + new entry only | 04, 05, 09 |
| POD-14 | Configurable multi-level approval chains and limits | Approval engine with steps, thresholds, roles, delegation, escalation | 01, 02, 04, 05 |
| POD-15 | Cash, bank and mobile-money operations and reconciliation | Separate GL accounts for each; statement/reconciliation for all three | 02, 04, 09, 10 |
| POD-16 | RBAC + ABAC | Role assignments with scopes and attributes; policy tests | 01, 05 |
| POD-17 | MFA required for privileged users | Enforced for owners, company admins and finance-sensitive roles; extendable by company policy | 01, 05, 07 |
| POD-18 | Web authentication uses HTTP-only cookies | Web refresh/access session in Secure HttpOnly cookies; no tokens in localStorage | 03, 05, 06, 07, 13 |
| POD-19 | Sensitive operations audited in detail | Actor, role, tenant/scope, time, before/after, reason, approval chain, correlation ID | 04, 05 |
| POD-20 | Separate Super Admin identity and audited support sessions | Existing platform model extended; never a tenant role | 04, 05, 06 |
| POD-21 | Complete web ERP and Flutter field application | Final scope includes every approved domain; no module is permanently optional | 00, 01, 11 |
| POD-22 | Phased releases include every approved domain | Phases sequence work; they do not cut final scope | 00, 11 |
| POD-23 | Use the recommended dependency-driven sequence | Phase 0-8 as in `11_IMPLEMENTATION_ROADMAP.md` | 11 |
| POD-24 | English and Swahili | Both locales in web and mobile; company language setting | 01, 07, 08 |
| POD-25 | Configurable workflows, templates, numbering and roles | Approval workflows, document templates, sequences and role catalog per company | 01, 02, 04, 07 |

### General directives

| ID | Directive | Handling |
|----|-----------|----------|
| POD-G1 | Final product must be complete; phases are not an MVP excuse | Every module in `02_ENTERPRISE_MODULE_ARCHITECTURE.md` stays in final scope; roadmap phases gate, not remove |
| POD-G2 | Use applicable Tanzanian law; verify authoritative sources; mark legal judgment | Compliance register with `LEGAL_REVIEW_REQUIRED`; no invented rates or deadlines (`LEG` rules) |

## 2. Recommended architectural interpretations (not product-owner approved)

| ID | Recommendation | Rationale | Approval needed from |
|----|----------------|-----------|----------------------|
| RI-01 | `Company` = platform tenant; optional `plt_group` above tenants; `org_legal_entity` inside a tenant, initially 1:1 | Keeps one isolation boundary (`companyId`) while allowing groups and multiple legal entities later | Product owner + finance |
| RI-02 | RLS keyed on `companyId`; `legalEntityId` is an additional scope inside the tenant, not a new isolation boundary | A tenant is the SaaS customer; legal entities share the tenant's users but never mix books | Product owner |
| RI-03 | Tax rule packs are platform-owned and published by super admin; companies select a profile and elections | Central control of legal content, company-specific application | Product owner + tax advisor |
| RI-04 | Tax snapshots stored on posted document lines (`taxCodeVersionId`, rate, base, amount) | Historical documents never recalculate silently | Finance |
| RI-05 | FX defaults: manual/imported dated rates, document-date rate, monthly revaluation, currency-specific rounding, consolidation at closing rate | Conventional starting policy; all rates still need approval | Finance |
| RI-06 | Weighted average per item + warehouse; transfers at source average cost; returns at original cost; landed costs allocated by value then quantity | Auditable and simple; avoids inventing policy for rare cases | Finance |
| RI-07 | Web session: HttpOnly `Secure` cookies (`SameSite=Lax`), short access cookie + rotating refresh cookie, CSRF double-submit token and Origin check | Meets POD-18 with standard protections | Product owner/security |
| RI-08 | Mobile keeps bearer tokens (refresh in secure storage, access in memory) and is out of POD-18's cookie rule | The product owner explicitly keeps mobile separate | Product owner |
| RI-09 | Stock drafts are shown as "pending confirmation", never as a balance; the server rejects or holds on insufficient stock | Meets POD-06/POD-08 without a local ledger | Product owner |
| RI-10 | Material consumption records `boqItemId`, `costCodeId`, consumed qty, wastage qty and reason | Enables POD-10 variance reporting | QS/finance |
| RI-11 | Compliance rules are versioned data records with evidence and review status, not hard-coded checks | Law changes; no invented obligations | Legal reviewer |
| RI-12 | Group consolidation is a reporting capability only, gated by explicit rules; no shared ledgers | "Never consolidate or mix separate legal entities' ledgers without explicit rules" | Product owner + finance |

## 3. Open business and finance decisions

Every open item has one accountable owner and a phase by which it must be resolved.
A resolution is recorded here with date, evidence and status (OPEN → RESOLVED). Until
then, the recommended default may guide design and tests but is **never** presented as
approved. "Blocking" means the item must be resolved before that phase's release gate.

| ID | Decision | Recommended default (recommendation only) | Owner | Resolve by | Blocking |
|----|----------|-------------------------------------------|-------|------------|----------|
| FD-01 | Authoritative exchange-rate source | Recommendation: manual entry plus import now; choose a rate provider later | Finance | Phase 2 | Blocks FX implementation |
| FD-02 | Rate selection for documents | Recommendation: document-date rate for invoices/receipts/payments/journals; period-end rate for revaluation | Finance | Phase 2 | Blocks FX posting |
| FD-03 | Period-end revaluation policy | Recommendation: revalue open foreign balances monthly and auto-reverse the next period | Finance | Phase 2 | Blocks period close with FX (single-currency can ship first) |
| FD-04 | FX rounding and gain/loss accounts | Recommendation: round to currency minor units (half-up); separate realized/unrealized accounts | Finance | Phase 2 | Blocks FX testing |
| FD-05 | Consolidation translation policy | Recommendation: closing rate for assets/liabilities, average for P&L, documented eliminations | Finance / Group | Phase 7 | Non-blocking until group consolidation exists |
| FD-06 | Chart of accounts | Recommendation: Tanzania construction template with control accounts for AR, AP, VAT, retention, advances, inventory, WIP | Finance | Phase 2 | Blocks Phase 2 implementation |
| FD-07 | Opening balances and migration | Recommendation: cut over at a fiscal period start after a signed trial balance | Finance | Phase 2 | Blocks production cutover |
| FD-08 | Tanzania statutory reporting formats | Recommendation: capture report data now and finalize formats with a tax advisor (TRA-aligned) | Finance + Legal | Phase 2 | Blocks statutory reporting release |
| FD-09 | Tax posting mappings | Recommendation: per-tax-code input/output accounts, WHT payable/receivable, retention separate | Finance + tax advisor | Phase 2 | Blocks tax posting |
| FD-10 | Retention accounting | Recommendation: retention receivable at certification, released at final account | Finance | Phase 2 | Blocks certificate features |
| FD-11 | Advances and deposits | Recommendation: advance liability, recovered against certificates | Finance | Phase 2 | Blocks advance features |
| FD-12 | Inventory/GL reconciliation accounts | Recommendation: inventory control, GRNI, material cost, wastage/variance accounts | Finance | Phase 4 | Blocks inventory posting |
| FD-13 | Landed-cost allocation | Recommendation: allocate by line value then quantity; capitalise into unit cost | Finance | Phase 4 | Blocks landed-cost release |
| FD-14 | Revenue recognition | Recommendation: certified amounts first; percentage-of-completion evaluated later | Finance | Phase 3 | Blocks profitability reports (deferrable) |
| FD-15 | Overhead allocation | Recommendation: documented pool and driver (labour cost or hours) | Finance | Phase 7 | Blocks full profitability |
| FD-16 | Payroll build vs export | Recommendation: timesheets in ERP; payroll calculation and export in the first release | HR + Finance | Phase 5 | Blocks payroll release |
| FD-17 | Subscription pricing | Recommendation: per module plus active seats | Product owner | Phase 1 | Non-blocking for the product; blocks billing |
| FD-18 | E-signature legal weight | Recommendation: in-app evidence (file hash, actor, time, consent) first | Legal + Product owner | Phase 6 | Blocks legal signature claims |
| FD-19 | Hosting region and data residency | Recommendation: single region with off-site backups; confirm residency needs | Product owner + Security | Phase 1 | Blocks production deployment |
| FD-20 | Data retention periods | Recommendation: statutory minimum defaults in `04_DATABASE_BLUEPRINT.md`, configurable per document type | Legal + Finance | Phase 1 | Blocks retention jobs (non-core) |
| FD-21 | Stock adjustment and count approval | Recommendation: reason mandatory; a second approver above a value threshold | Finance + Operations | Phase 4 | Blocks stock count/adjustment release |
| FD-22 | Cookie/session lifetimes and CSRF deployment | Recommendation: access 15 min, refresh 30 days, `SameSite=Lax`, double-submit CSRF, exact-origin CORS with credentials | Security + Architecture | Phase 1 | Blocks web authentication release |
| FD-23 | Payroll statutory treatment | Recommendation: jurisdiction rule packs, payslip snapshots, professional review before production | HR + Finance + Legal | Phase 5 | Blocks payroll posting |

## 4. Legal and compliance items requiring verification

All entries are **LEGAL_REVIEW_REQUIRED**. No rate, deadline or penalty is asserted in
this blueprint. A qualified Tanzanian legal, tax or compliance professional must
verify each against current authoritative sources (legislation, TRA/OSHA/NEMC/PDPC and
other regulator publications, Government Gazette) and record the source, provision,
effective date and review date in the `leg_rule` register.

| ID | Area | Likely authority (to verify) | What the system must support |
|----|------|------------------------------|------------------------------|
| LEG-01 | Tax administration, VAT, withholding tax | TRA | Tax profile, invoices, VAT/WHT reports, e-documents if required |
| LEG-02 | Construction contractor/subcontractor reporting | TRA | Contractor and subcontractor registers, certificates, tax deductions |
| LEG-03 | Occupational health and safety | OSHA | Risk assessments, incidents, PPE, inspections, training records |
| LEG-04 | Building/construction safety rules | Relevant construction and local-government authorities | Permits, inspections, site registers |
| LEG-05 | Employment and labour records | Ministry of Labour | Contracts, attendance, leave, payroll records |
| LEG-06 | Social security and workers' compensation | NSSF, WCF (verify) | Payroll deductions and contributions reports |
| LEG-07 | Environmental compliance | NEMC / Vice President's Office | Environmental monitoring, waste, incident records |
| LEG-08 | Public procurement (where applicable) | PPRA | Tender and procurement records for public projects |
| LEG-09 | Data protection and personal information | PDPC | Consent/notice, retention, export/delete, access controls |
| LEG-10 | Electronic records, signatures and retention | To verify | Immutable documents, signature evidence, retention |
| LEG-11 | Construction permits and other approvals | Local government / relevant authorities | Permit register with expiry alerts |

## 5. Decision impact summary

| Area | Product-owner confirmed | Still open |
|------|-------------------------|------------|
| Legal entity model | Each company is initially one legal entity; groups and multiple entities are extensible | Detailed consolidation policy (FD-05) |
| Tax | Central platform packs + company profiles; Mainland and Zanzibar | Rates, forms and posting mappings (FD-08, FD-09) |
| Currency | Multi-currency, functional currency per entity | Rate source, revaluation, consolidation (FD-01..05) |
| Inventory | Online confirmation, weighted average, no negative stock, central + project stores, BOQ usage | Landed-cost allocation and GL accounts (FD-12, FD-13) |
| Finance | Double-entry, immutable, approvals, cash/bank/mobile money | Chart, retention, advances, revenue recognition (FD-06..14) |
| Security | RBAC+ABAC, MFA privileged, web cookies, detailed audit | CSRF details and session durations (RI-07, FD under security) |
| Delivery | Complete final product, phased, EN/SW, configurable | Dates, staffing, subscription pricing |
