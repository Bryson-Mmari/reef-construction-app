# 13 · Architecture Decisions (Blueprint Register)

Status has three separate dimensions:

- **Product-owner approved** (business direction confirmed, with the POD reference
  from `15_PRODUCT_OWNER_DECISION_REGISTER.md`);
- **Accepted** (accepted inside the architecture process - this does *not* mean the
  product owner approved it);
- **Proposed** (a recommendation still to be approved); **Superseded** (replaced).

An ADR can be `Product-owner approved` for its direction while its implementation
details stay `Proposed`. The audit register (`AUDIT/ARCHITECTURE_DECISIONS.md`,
ADR-001..018) records the current system; this register records the target ERP.

---

### ADR-101 · Modular monolith before services
- **Status:** Proposed
- **Context:** 18 business modules, one small team, shared transactions (certificate → invoice → journal), no proven scaling boundary.
- **Decision:** one API deployable organized in strict modules with service interfaces and domain events; extract a service only when a module has a measured scaling or ownership need.
- **Consequences:** simple transactions and deployment; module discipline must be enforced by lint rules and review. Avoids distributed-transaction complexity early.
- **Alternatives:** microservices now (rejected: cost, no boundaries proven); one unstructured codebase (rejected: unmaintainable).

### ADR-102 · Typed GraphQL contract with codegen
- **Status:** Proposed (improves audit API-06)
- **Context:** the current schema is a string and resolvers use `any`; drift is invisible until runtime.
- **Decision:** module schema fragments composed into one schema; generated TypeScript types for resolvers and clients; a schema snapshot in tests.
- **Consequences:** refactors are compiler-checked; a build step is added; the existing schema is migrated gradually.
- **Alternatives:** code-first builder (Pothos) considered; codegen keeps the SDL as the contract source.

### ADR-103 · Enforce PostgreSQL RLS with a runtime role and request transaction
- **Status:** Proposed (architecture) · Product-owner approved for tenant isolation (POD-01, POD-16)
- **Context:** RLS policies exist but `app.company_id` is never set and the dev role bypasses RLS.
- **Decision:** the API connects as a non-owner role; each request runs in a transaction that sets `app.company_id` (and user/project hints); application filters remain the first layer.
- **Consequences:** defense in depth; one transaction per request; migration and staging dual-run required; super admin uses a separate explicit path.
- **Alternatives:** application filters only (rejected: single point of failure); separate schema per tenant (rejected: operational cost).

### ADR-104 · Shared foundations before advanced modules
- **Status:** Accepted · Product-owner approved for configurable foundations (POD-25)
- **Decision:** branches/departments, scoped roles, approval engine, currencies/rates, tax codes, sequences and fiscal periods are built once in Phase 1 and reused.
- **Consequences:** later modules are cheaper and consistent; Phase 1 is large and must not be skipped.

### ADR-105 · Generic approval engine
- **Status:** Proposed (architecture) · Product-owner approved for configurable approvals (POD-14)
- **Context:** every module has documents needing sign-off with amount limits and history.
- **Decision:** one `org_approval_workflow/step/request/action` model with a document snapshot; documents never set approval status directly.
- **Consequences:** consistent audit and UI; workflow configuration must stay simple (3 templates initially).
- **Alternatives:** per-module approval fields (rejected: duplication and inconsistent audit).

### ADR-106 · Double-entry ledger is the financial source of truth
- **Status:** Proposed (architecture) · Product-owner approved for double-entry (POD-11)
- **Context:** current expenses and budget lines are operational records without accounting.
- **Decision:** immutable `fin_journal_entry/line` with a balance trigger, period locks and reversal-only corrections; AR/AP/documents post through it; reports derive from it.
- **Consequences:** auditable books, more tables and posting rules; requires an accountant's approval of the chart and rules.
- **Alternatives:** extend expense rows (rejected: cannot produce statements or audit).

### ADR-107 · Inventory as an immutable movement ledger
- **Status:** Proposed (architecture) · Product-owner approved for the movement ledger (POD-06, POD-09)
- **Decision:** every stock change is a `inv_stock_movement`; balances are a rebuildable cache; valuation derives from movements.
- **Consequences:** auditable stock and cost; more writes; nightly reconciliation.

### ADR-108 · File ownership and access classes
- **Status:** Proposed (fixes audit SEC-03)
- **Decision:** `StoredFile` records `ownerType/ownerId/accessClass`; download authorization checks the caller's ability on the owner record.
- **Consequences:** correct least privilege; backfill for existing files; the web/mobile open-file helpers pass the file id, not a raw key.

### ADR-109 · Scoped RBAC with ABAC attributes
- **Status:** Proposed (architecture) · Product-owner approved for RBAC+ABAC (POD-16)
- **Context:** the current single `User.role` cannot express "accountant company-wide, supervisor on one project".
- **Decision:** `iam_role_assignment` with scope and limits, combined with CASL attributes; the existing role remains the primary role during migration.
- **Consequences:** flexible enterprise permissions; more complex UI and tests.
- **Alternatives:** many hard-coded roles (rejected: unmaintainable).

### ADR-110 · Outbox + Redis worker for asynchronous work
- **Status:** Proposed (fixes audit API-10/SEC-05)
- **Decision:** domain events written in the same transaction; a separate worker consumes them; Redis (BullMQ) for queues and shared rate limits; cron in the worker only.
- **Consequences:** reliable notifications and jobs, multi-instance safe; extra infrastructure.

### ADR-111 · Offline-first mobile with an outbox and idempotency
- **Status:** Proposed (architecture) · Product-owner approved for offline field capture (POD-06, POD-21) with stock drafts only
- **Decision:** Drift SQLite cache, outbox for field creation, client UUIDs + idempotency keys, delta pull with a sequence cursor, server-wins for balances, conflict queue for the rest; online-only for approvals, payments, postings and signatures.
- **Consequences:** field staff work without signal; conflict UX and sync testing are required.
- **Alternatives:** online-only (rejected: construction sites); broad offline (rejected: unsafe for money).

### ADR-112 · Keep the existing technology stack
- **Status:** Accepted
- **Decision:** Nuxt 3/Vue/Tailwind/Pinia, Flutter/Riverpod/GoRouter, Node/Express/Apollo, GraphQL, PostgreSQL/PostGIS, Prisma.
- **Rationale:** the audit found the stack capable and the team already uses it; no requirement justifies a rewrite. Revisit only with evidence.

### ADR-113 · One PostgreSQL schema with domain-prefixed tables
- **Status:** Proposed
- **Decision:** keep one database/schema; new tables map to `fin_`, `inv_`, `proc_`, `hr_`, `sub_`, `eq_`, `qms_`, `hse_`, `doc_`, `col_`, `org_`, `iam_`, `rpt_`, `plt_`; existing tables keep their names.
- **Consequences:** clear domain boundaries without multi-schema migration pain; naming discipline is required.
- **Alternatives:** one PostgreSQL schema per module (rejected initially: Prisma/migration complexity); separate databases (rejected: cross-domain transactions).

### ADR-114 · Multi-currency with a company base currency
- **Status:** Superseded by ADR-127 (the functional currency is per legal entity)
- **Decision (historical):** every company has a base currency; documents store their currency and rate; the ledger stores base amounts plus transaction amounts; project reports may use the project currency. **Superseded:** ADR-127 puts the functional currency on each legal entity.
- **Consequences:** FX revaluation is a later, explicit policy; all reports must state the currency.
- **Open:** OD-02, OD-03.

### ADR-115 · Client and subcontractor access through limited tenant roles
- **Status:** Proposed
- **Decision:** external people log into the same system with `CLIENT`/`SUBCONTRACTOR` roles restricted by `ClientUser` or work-package assignment; no separate database.
- **Consequences:** one auth system; careful portal UI and permission tests.

### ADR-116 · Business partner unification
- **Status:** Proposed
- **Context:** `Client` currently means customer; suppliers and subcontractors need the same contact/identity fields.
- **Decision:** evolve the partner model with a `partnerType` (CUSTOMER, SUPPLIER, SUBCONTRACTOR, CONSULTANT) while keeping the existing `Client` table name during migration, or rename via expand/contract.
- **Consequences:** one contact book and one AR/AP party model; migration of existing clients.

### ADR-117 · UUID identifiers generated client-side where offline
- **Status:** Accepted
- **Decision:** keep UUID v4; mobile generates IDs for offline rows; no auto-increment business keys are exposed as IDs (sequences are human numbers only).
- **Consequences:** offline creation works without collisions; IDs are not time-sortable (pagination uses createdAt).

### ADR-118 · Read models for reporting
- **Status:** Proposed
- **Decision:** dashboards and heavy reports read materialized/denormalized `rpt_*` views refreshed by the worker; OLTP stays fast.
- **Consequences:** eventual consistency (documented lag), reconciliation jobs.

### ADR-119 · Separate business activity from platform audit
- **Status:** Proposed
- **Decision:** `col_activity_event` for tenant actions, `AuditLog` for super-admin/platform actions, immutable document approvals and journal sources for their own trails.
- **Consequences:** the company sees its own history; the platform audit stays privileged; no double-write confusion.

### ADR-120 · Payroll export first
- **Status:** Proposed (pending OD-06)
- **Decision:** the ERP computes gross, allowances, overtime and allocations; statutory deductions and payslips are either calculated with a configurable rule set or exported to a payroll provider.
- **Consequences:** faster first release; full payroll is a later module.

### ADR-121 · Subscription and entitlements at platform level
- **Status:** Proposed
- **Decision:** plans, subscriptions and usage meters live with the super-admin platform (no tenant RLS), and modules check entitlements.
- **Consequences:** clean separation from tenant business data; an entitlement cache in the API.

### ADR-122 · Weighted-average inventory first
- **Status:** Proposed (architecture) · Product-owner approved for weighted average (POD-07)
- **Decision:** weighted average per item/warehouse; the movement ledger supports FIFO later without schema change.
- **Consequences:** simpler first release; FIFO requires valuation layers.

### ADR-123 · Archive instead of delete
- **Status:** Proposed
- **Decision:** operational records get `archivedAt`; financial and stock records are never deleted; a retention job handles statutory expiry.
- **Consequences:** history is preserved; storage grows; retention policies matter.

### ADR-124 · Super-admin support sessions are explicit and audited
- **Status:** Accepted · Product-owner approved for super-admin separation (POD-20)
- **Decision:** opening company data requires a reason and creates a 60-minute session; changes require that session; every action is audited; the new blueprint adds session reuse and cleanup.
- **Consequences:** strong accountability; a small friction for support.

---


### ADR-125 · Multi-company, group and legal-entity boundaries
- **Status:** Product-owner approved direction (POD-01, POD-02) · detailed model Proposed
- **Context:** The product must serve independent companies, optional enterprise groups and several legal entities, each with its own books and tax identity.
- **Decision:** `Company` remains the platform tenant and isolation boundary. An optional `plt_group` may link tenants for group reporting. Inside a tenant, `org_legal_entity` represents a legal entity; initially exactly one is auto-created per company. Branches, departments, projects, sites and warehouses hang below it. All financial and statutory tables carry `legalEntityId`; each legal entity has its own functional currency, tax profile, fiscal calendar and books. Consolidation is a reporting capability with explicit rules only.
- **Consequences:** isolation stays simple (`companyId` RLS) while books are separated per entity; more scope columns and tests. Group consolidation is deferred.
- **Alternatives:** one tenant per legal entity with a group above (also viable); shared books per tenant (rejected: mixes legal entities).
- **Open details:** whether a group consists of multiple tenants or one tenant with multiple legal entities (RI-01); consolidation policy (FD-05).

### ADR-126 · Central tax rule governance
- **Status:** Product-owner approved direction (POD-04, POD-12) · governance model Proposed
- **Context:** Tax content changes by jurisdiction and date; companies differ in registration and elections.
- **Decision:** Platform-owned, versioned jurisdiction rule packs (`plt_tax_rule_pack`, `plt_tax_code_version`) with legal references, effective dates and review status. Companies hold a tax profile per legal entity (`org_tax_profile`) with registrations and elections. Documents resolve the applicable code version at their transaction date and snapshot the rate and version on posted lines. Mainland Tanzania and Zanzibar are separate jurisdiction codes; international packs are additive.
- **Consequences:** legal content is controlled centrally and historically reproducible; companies cannot silently diverge; super admin must maintain packs; posting rules need version awareness.
- **Alternatives:** company-entered tax codes only (rejected: inconsistent legal content); hard-coded rates (rejected: law changes).
- **Open details:** which elections are allowed, tax posting mappings (FD-09), TRA report formats (FD-08, LEG-01).

### ADR-127 · Multi-currency accounting
- **Status:** Product-owner approved direction (POD-03) · policies Proposed/open
- **Context:** Companies may contract in foreign currency while accounting in one functional currency.
- **Decision:** Each legal entity has one functional currency. Documents carry a transaction currency and an exchange rate; journal lines keep both transaction and functional amounts. Dated, versioned exchange rates. Realized gains/losses on settlement, unrealized revaluation at period end (policy pending), and translation for consolidation (policy pending).
- **Consequences:** every report must state its currency; AR/AP and project profitability need both amounts; rounding must be tested.
- **Alternatives:** single currency only (rejected by POD-03); ledger in transaction currencies (rejected: statements impossible).
- **Open details:** FD-01 to FD-05.

### ADR-128 · Online-confirmed inventory posting
- **Status:** Product-owner approved (POD-06, POD-08, POD-09) · implementation Proposed
- **Context:** Construction stores need reliable balances; the mobile app works offline.
- **Decision:** The mobile app may store inventory operations as local drafts only. Official movements are created exclusively by the server after permission, tenant, warehouse, item, availability, valuation and approval checks, with row locking and an idempotency key. The client shows "pending confirmation" distinctly and refreshes balances after the server answer. Negative stock is never allowed. Central and project warehouses are linked by paired transfers.
- **Consequences:** stock is always authoritative; offline storekeepers must wait to confirm; the sync UX must handle rejection/hold.
- **Alternatives:** provisional local balances (rejected by the product owner); fully online UI (rejected: field reality).
- **Open details:** approval requirements for adjustments/counts; how long drafts are held.

### ADR-129 · HTTP-only cookie web sessions with CSRF
- **Status:** Product-owner approved (POD-18) · cookie/CSRF details Proposed
- **Context:** Web refresh tokens in localStorage are exposed to XSS.
- **Decision:** The web API sets `HttpOnly`, `Secure` (production), `SameSite=Lax` cookies for the access and refresh session. No token is stored in localStorage or sessionStorage for the web. State-changing requests require a CSRF token (double-submit cookie/header) and an allowed Origin/Referer. The refresh cookie is rotated and reuse-detected; logout clears cookies and revokes the session. Mobile keeps its separate bearer model (refresh in secure storage, access in memory).
- **Consequences:** XSS can no longer read tokens; CSRF defenses and CORS/origin checks become mandatory; cookie domain/path/expiry must be documented per deployment.
- **Alternatives:** localStorage refresh (current, rejected by POD-18); access token in memory + refresh cookie only (also viable; RI-07).
- **Open details:** exact cookie names, lifetimes and whether the access token is also a cookie (RI-07, FD-22).

### ADR-130 · Tanzania compliance rule governance
- **Status:** Product-owner approved direction (POD-05, POD-G2) · register model Proposed
- **Context:** Legal obligations vary by jurisdiction, entity and project and must not be invented.
- **Decision:** Compliance knowledge is data: `leg_rule` versions with jurisdiction, authority, legal source/provision, effective dates, applicability, responsible role, evidence, workflow, review status and last verification. The system implements the controls (registers, alerts, evidence, reports) without asserting unverified rates or deadlines. Items are `LEGAL_REVIEW_REQUIRED` until a qualified professional records the source and review date.
- **Consequences:** the product can support Mainland Tanzania, Zanzibar and other jurisdictions without code changes; a legal maintainer is required; no automated claim of legal compliance.
- **Alternatives:** hard-coded rules (rejected: wrong when law changes); ignoring compliance (rejected by the product owner).
- **Open details:** LEG-01 to LEG-11 in `15_PRODUCT_OWNER_DECISION_REGISTER.md`.

### ADR-131 · Phased complete-product delivery
- **Status:** Product-owner approved (POD-21, POD-22, POD-23, POD-G1)
- **Context:** The final product spans 18 business modules; building everything at once is not feasible.
- **Decision:** Deliver in dependency-driven phases (0-8 plus mobile in parallel), each with a release gate, but never remove an approved module from final scope. A module is complete only when its end-to-end workflow, security, tests and documentation pass - screens or tables alone do not count.
- **Consequences:** long program with explicit gates; the backlog must show the full final scope; roadmap reviews must not silently drop modules.
- **Alternatives:** big-bang release (rejected); permanent MVP (rejected by POD-21).

## Decision summary

| ADR | Status | Area |
|-----|--------|------|
| ADR-101 | Proposed | Backend shape |
| ADR-102 | Proposed | API typing |
| ADR-103 | Proposed | Isolation |
| ADR-104 | Accepted | Foundations |
| ADR-105 | Proposed | Approvals |
| ADR-106 | Proposed | Finance |
| ADR-107 | Proposed | Inventory |
| ADR-108 | Proposed | Files |
| ADR-109 | Proposed | Authorization |
| ADR-110 | Proposed | Async |
| ADR-111 | Proposed | Mobile |
| ADR-112 | Accepted | Stack |
| ADR-113 | Proposed | Database naming |
| ADR-114 | Proposed | Multi-currency |
| ADR-115 | Proposed | Portal access |
| ADR-116 | Proposed | Business partners |
| ADR-117 | Accepted | IDs |
| ADR-118 | Proposed | Reporting |
| ADR-119 | Proposed | Audit split |
| ADR-120 | Proposed | Payroll |
| ADR-121 | Proposed | Subscription |
| ADR-122 | Proposed | Valuation |
| ADR-123 | Proposed | Lifecycle |
| ADR-124 | Accepted · PO approved | Super admin |
| ADR-125 | PO direction · details Proposed | Legal entity boundaries |
| ADR-126 | PO direction · model Proposed | Tax governance |
| ADR-127 | PO direction · policies open | Multi-currency |
| ADR-128 | PO approved · details Proposed | Online inventory posting |
| ADR-129 | PO approved · details Proposed | Cookie sessions + CSRF |
| ADR-130 | PO direction · model Proposed | Compliance governance |
| ADR-131 | PO approved | Phased complete delivery |
