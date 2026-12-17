# 00 · Executive Blueprint

**Product:** Reef Construction ERP
**Repository:** `reef-constraction-app`
**Stage:** architectural blueprint (no implementation)
**Date:** 17 December 2026
**Inputs:** the audit set in `AUDIT/`, `DOCS/Implementation Progress.md`, and the product
owner's confirmed decisions recorded in `15_PRODUCT_OWNER_DECISION_REGISTER.md` (POD-01
to POD-25), verified against the source where facts matter.

This is a **complete-product blueprint**: phased delivery sequences the work, it does not
reduce the final scope. Legal content is designed as jurisdiction-aware data and marked
`LEGAL_REVIEW_REQUIRED` until a qualified Tanzanian professional verifies it.

## 1. Purpose

This blueprint defines how the existing Reef Construction tracking application becomes a
complete construction business management ERP covering administration, CRM, contracts,
projects, BOQ and estimating, cost control, procurement, inventory, site operations,
workforce, subcontractors, equipment, finance, quality, HSE, documents, collaboration
and reporting.

It is deliberately implementation-neutral about timing but specific about structure:
modules, entities, workflows, permissions, interfaces and acceptance criteria. Code
changes start only after this blueprint is approved.

## 2. Where the product stands today

| Layer | Current state | Verified in |
|-------|---------------|-------------|
| API | Working GraphQL API: auth, projects, stages/tasks, reports, budgets/expenses, documents, team, super admin, files, notifications | `AUDIT/API_AUDIT.md` |
| Database | 24 Prisma models, 17 migrations, PostGIS, tenant columns, RLS policies (dormant) | `AUDIT/DATABASE_AUDIT.md` |
| Web | Nuxt 3 SPA, 14 pages: overview, projects, review queue, budget, documents, team, super admin | `AUDIT/WEB_AUDIT.md` |
| Mobile | Flutter project with theme/localization only (Part A); no auth or screens | `AUDIT/MOBILE_AUDIT.md` |
| Tests | API Vitest suite (~1,140 lines), 1 Flutter template test, no web tests or CI | `AUDIT/TESTING_AUDIT.md` |

The API foundation is sound: CASL permissions, per-company filtering, rotating
refresh tokens, separate super-admin identity, audit logging and a Decimal money
type. The gaps are depth (enforced RLS, file-level access, workflow integrity) and
breadth (most ERP modules do not exist).

## 3. Target state

```mermaid
flowchart LR
  subgraph Clients
    W[Web dashboard<br/>Nuxt 3]
    M[Field app<br/>Flutter offline-first]
    X[External systems<br/>bank, SMS, e-sign]
  end
  subgraph Platform
    G[GraphQL API<br/>modular monolith]
    J[Worker<br/>jobs, notifications, sync]
    F[File service<br/>local/S3]
    R[(PostgreSQL + PostGIS)]
    Q[(Redis)]
    O[(Object storage)]
  end
  W --> G
  M --> G
  X <--> G
  G --> R
  G --> Q
  G --> F
  F --> O
  J --> R
  J --> Q
```

- Keep the proven stack: Nuxt 3, Flutter, Node/Express/Apollo, GraphQL,
  PostgreSQL/PostGIS, Prisma. No technology is replaced for fashion.
- Grow the API as a **modular monolith**: one deployable, strict domain modules
  (`identity`, `admin`, `crm`, `contracts`, `projects`, `estimating`, `costing`,
  `procurement`, `inventory`, `site`, `workforce`, `subcontracts`, `equipment`,
  `finance`, `quality`, `hse`, `documents`, `collaboration`, `reporting`,
  `platform`), each with its own schema, service, policy, events and tests.
- Separate **platform tenant, corporate group, legal entity, branch, department,
  project, site and warehouse**, with one set of books per legal entity (POD-01/02,
  ADR-125).
- Add **central tax rule packs** at platform level and **tax profiles** per legal
  entity (POD-04/12, ADR-126).
- Add **multi-currency accounting** with a functional currency per legal entity
  (POD-03, ADR-127).
- Make **RLS real**: a non-owner runtime DB role and request-scoped
  `SET LOCAL app.company_id`.
- Introduce a **generic approval engine**, **numbering sequences**, **multi-currency**
  and **fiscal periods** as shared foundations before any advanced module.
- Build **double-entry accounting** and a **stock movement ledger** as the sources of
  financial and inventory truth; project cost rolls up from both (POD-11, POD-06/07/09).
- Move **web sessions to HTTP-only cookies with CSRF protection**; mobile keeps
  secure-storage bearer tokens (POD-18, ADR-129).
- Keep **stock operations server-confirmed**: offline mobile holds drafts only, and
  negative stock is never allowed (POD-06/08, ADR-128).
- Design **offline-first mobile** around a local SQLite outbox with idempotent
  mutations and explicit conflict rules.

## 4. Blueprint map

| # | Document | Answers |
|---|----------|---------|
| 01 | Product requirements | Who uses it, what is required, priorities, NFRs, open decisions |
| 02 | Enterprise module architecture | What each of the 18 business modules contains |
| 03 | System architecture | How the 15 architecture layers fit together |
| 04 | Database blueprint | Entities, relations, constraints, ERDs, lifecycle |
| 05 | Security and authorization | Identity, RBAC/ABAC, isolation, approvals, audit |
| 06 | API and integration design | GraphQL conventions, files, events, external systems |
| 07 | Web application blueprint | Personas, navigation, screen inventory, UI system |
| 08 | Flutter mobile blueprint | Offline matrix, sync protocol, screens |
| 09 | Business workflows | 10 end-to-end workflows plus approval and sync |
| 10 | Reporting and analytics | Report catalog, data model, dashboards, exports |
| 11 | Implementation roadmap | Phases, dependencies, risks, acceptance |
| 12 | Testing and acceptance | Strategy, invariants, environments, UAT |
| 13 | Architecture decisions | ADR register |
| 14 | Requirements traceability matrix | Requirement → module → workflow → DB → API → web → mobile → tests |
| 15 | Product owner decision register | Confirmed decisions, recommendations, open finance decisions, legal review items |

## 5. Architectural spine (decisions that everything else depends on)

1. **Modular monolith first** (ADR-101). Extract services only on measured need.
2. **Tenant isolation in depth**: application policy + enforced PostgreSQL RLS
   (ADR-103, answers audit SEC-01/DB-01).
3. **Two immutable ledgers**: `finance_journal_entry/line` and
   `inventory_stock_movement`. Nothing posts money or stock by editing a balance
   (ADR-106, ADR-107).
4. **Generic approval engine** for every document that needs sign-off (ADR-105).
5. **File ownership and access classes** so downloads are authorized per subject,
   not per project (ADR-108, answers SEC-03).
6. **Offline-first field app** with an outbox, idempotency keys and server-wins
   rules for balances (ADR-111). Stock operations stay drafts until the server
   confirms them (ADR-128).
7. **Typed GraphQL contract** (codegen) with Relay-style pagination and explicit
   error codes (ADR-102).
8. **One shared foundation set**: sequences, currencies, fiscal periods,
   branches/departments, audit stamps (ADR-104).

## 6. Scope of the blueprint by module

| Module | Mostly | Effort |
|--------|--------|--------|
| Enterprise administration | New (extends existing company/user) | L |
| CRM and business development | New | M |
| Contract management | New (documents exist) | L |
| Project management | Extend existing | L |
| BOQ and estimation | New | L |
| Budget and cost control | Extend budget lines into cost control | L |
| Procurement | New | XL |
| Inventory | New | XL |
| Site operations | Extend reports | L |
| Workforce and HR | New | XL |
| Subcontractors | New | L |
| Equipment and fleet | New | L |
| Finance and accounting | New (ledger core) | XL |
| Quality | New | M |
| Health, safety, environment | New | M |
| Document management | Extend existing documents | M |
| Communication | Extend notifications | M |
| Reporting and BI | New read models | L |
| Jurisdiction compliance | New rule register and reports | M |

Effort bands: S ≤ 2 weeks, M ≤ 2 months, L ≤ 4 months, XL > 4 months for a small
team of 2-4 developers. They are planning bands, not promises.

A **vertical slice** is a delivery increment, not the final scope. All
product-owner-approved requirements stay in the final ERP; no module is permanently
excluded because it is not in an early release; every module must eventually meet its
full approved requirements and acceptance criteria (POD-21/22/G1).

## 7. Recommended sequence

```mermaid
flowchart LR
  P0[Phase 0<br/>foundation fixes] --> P1[Phase 1<br/>admin, identity, approvals]
  P1 --> P2[Phase 2<br/>finance core]
  P2 --> P3[Phase 3<br/>projects, contracts, BOQ, budgets]
  P3 --> P4[Phase 4<br/>procurement and inventory]
  P4 --> P5[Phase 5<br/>site, workforce, subcontracts, equipment]
  P5 --> P6[Phase 6<br/>quality, HSE, documents, collaboration]
  P6 --> P7[Phase 7<br/>reporting and BI]
  P1 --> PM[Phase M<br/>mobile offline]
  PM --> P8[Phase 8<br/>integrations and scale-out]
```

Full detail in `11_IMPLEMENTATION_ROADMAP.md`.

## 8. Decisions that need human approval

| ID | Question | Default proposed |
|----|----------|------------------|
| OD-01 | Legal entity structure | Multi-company is **confirmed** (POD-01/02); the tenant/group/legal-entity layout is a **recommendation** (RI-01, ADR-125), not yet approved |
| OD-02 | Project currency | Multi-currency is **confirmed** (POD-03); the project reporting-currency option is a **recommendation** (ADR-127) |
| OD-03 | Exchange-rate source and revaluation policy | **Open** (FD-01 to FD-05): defaults proposed in ADR-127 |
| OD-04 | Tax jurisdiction and VAT treatment | Central tax configuration is **confirmed** (POD-04/12); the two-level pack/profile design is a **recommendation** (RI-03, ADR-126). Mappings open (FD-08/09) |
| OD-05 | Inventory valuation | **Product-owner confirmed** (POD-07): weighted average per item/warehouse |
| OD-06 | Payroll: calculate in ERP or integrate? | **Open** (FD-16): timesheets in ERP, export first |
| OD-07 | Subscription model | **Open** (FD-17) |
| OD-08 | Separation of duties | Configurable approvals are **confirmed** (POD-14); the exact SoD rules are **open policy** |
| OD-09 | Electronic signature legal weight | **Open** (FD-18) |
| OD-10 | Offline scope | Stock operations online-confirmed is **confirmed** (POD-06); the detailed offline matrix is a **recommendation** (RI-09), not yet approved |

Full list in `01_PRODUCT_REQUIREMENTS.md`.

## 9. Major risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Accounting model redesigned after data exists | Very high (unreconcilable books) | Approve chart of accounts and posting rules before building Phase 2 |
| Scope explosion across 18 modules | High (nothing ships) | Strict phase gates, first releasable vertical slices per module, backlog discipline |
| Offline sync conflicts corrupt site data | High | Idempotency, server-wins for balances, conflict queue with review |
| Tenant leak during the RLS transition | High | Staged switch with dual-run isolation tests |
| Approval rules become unusable complexity | Medium | Start with 3 workflow templates, configure later |
| Mobile app remains unbuilt | High | Mobile is its own phase with acceptance criteria, not an afterthought |
| Migration of existing production data without loss | High | Dry-run migrations, backups, reconciliation reports |

## 10. What this blueprint does not do

- It does not change code, schema, migrations, configuration or Git history.
- It does not install dependencies or run destructive commands.
- It does not promise dates; effort bands are relative.
- Anything that could not be verified in the repository is marked as an
  **assumption** or **open decision** in the relevant document.
