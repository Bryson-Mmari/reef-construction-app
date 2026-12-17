# 07 · Web Application Blueprint

## 1. Goals and principles

The web app is the office console for the whole ERP: executives, administrators,
project and finance staff, procurement, stores, HR, safety and quality. It must be
dense enough for daily professional work and simple enough for a small contractor.

1. **Role-aware, not role-cluttered:** each person sees the modules they can use.
2. **One consistent pattern** for lists, forms, approvals and detail pages.
3. **Money and status are always visible and unambiguous.**
4. **Every action has feedback:** loading, empty, error, success.
5. **Nothing destructive without confirmation and, where relevant, a reason.**
6. **Responsive from tablet up**; the mobile app covers the field.
7. **Accessible** (WCAG 2.1 AA target for the main screens).

## 2. Personas and home dashboards

| Persona | Home dashboard shows |
|---------|----------------------|
| Executive / Director | Company KPIs: active projects, revenue vs cost, cash position, AR/AP aging, upcoming certificates, top risks |
| Company admin | Users, roles, pending invitations, branches/departments, approval workflows, subscription |
| Project manager | My projects, milestones due, budget vs actual, open reports, procurement awaiting approval, HSE open actions |
| Engineer / supervisor | My projects, tasks, pending reviews, site reports today, inspections due |
| Quantity surveyor | BOQs, measurements, certificates to prepare, variations, valuations |
| Accountant / finance | Cash, unposted documents, AR/AP due, reconciliation status, period status |
| Procurement officer | Requisitions to process, RFQs due, POs pending approval/receipt |
| Storekeeper | Stock alerts, pending receipts/issues, counts due |
| HR officer | Attendance today, leave requests, timesheets to approve, contracts expiring |
| Safety / quality officer | Open incidents/NCRs, inspections due, actions overdue |
| Equipment manager | Equipment status, maintenance due, fuel anomalies |
| Client (portal) | Project progress, documents to sign, certificates and invoices |
| Subcontractor (portal) | Work packages, valuations, payment status, documents |
| Platform super admin | Companies, activity, support sessions, audit (`/super`) |

## 3. Information architecture

```mermaid
flowchart TB
  HOME[Home / dashboards]
  HOME --> COM[Commercial: CRM, Tenders, Quotations, Contracts]
  HOME --> PRJ[Projects: portfolio, WBS, schedule, documents]
  HOME --> OPS[Operations: site reports, tasks, inspections, safety, equipment]
  HOME --> SUP[Supply chain: requisitions, RFQs, POs, receipts, stores]
  HOME --> WKF[Workforce: employees, attendance, timesheets, payroll, subcontracts]
  HOME --> FIN[Finance: AR, AP, cash, ledger, reports, periods]
  HOME --> ADM[Administration: company, branches, users, roles, approvals, currencies]
  HOME --> ME[Me / notifications / settings]
  SUPER[Platform /super] -.only platform admins.-> HOME
```

The sidebar groups modules; the top bar has global search, notifications, language,
and the user menu. Project context is a persistent selector on project-scoped pages
(`/projects/:projectId/...`).

## 4. Route structure

```
/login  /join  /portal/login
/                       dashboard by role
/projects               portfolio
/projects/new
/projects/:id           overview (tabs: overview, schedule, BOQ, budget, procurement,
                        inventory, reports, documents, people, quality, safety)
/crm/leads /crm/leads/:id
/crm/opportunities /crm/opportunities/:id
/crm/tenders /crm/tenders/:id
/crm/quotations /crm/quotations/:id
/contracts /contracts/:id
/certificates /certificates/:id
/estimates/:id
/procurement/requisitions /requisitions/:id
/procurement/rfqs /rfqs/:id
/procurement/purchase-orders /purchase-orders/:id
/procurement/goods-received
/inventory/warehouses /inventory/items /inventory/movements /inventory/counts
/site/daily-reports /site/reports /site/instructions
/workforce/employees /attendance /timesheets /payroll /leave
/subcontracts /subcontracts/:id /valuations
/equipment /equipment/:id /maintenance
/finance/invoices /finance/bills /finance/receipts /finance/payments
/finance/journal /finance/accounts /finance/periods /finance/reconciliations
/finance/mobile-money /finance/reports
/quality/inspections /quality/ncrs
/safety/incidents /safety/risks /safety/inspections
/documents /documents/:id
/notifications /settings
/admin/company /admin/legal-entities /admin/branches /admin/departments
/admin/users /admin/roles /admin/approvals /admin/currencies
/admin/exchange-rates /admin/tax-codes /admin/sequences
/compliance /compliance/:id
/super/login /super /super/companies /super/companies/:id /super/audit
/super/tax-rule-packs
```

Existing routes (overview, projects, reviews, team, super admin) are kept and extended;
`/reviews` becomes a saved view of the report queue, and a `/notifications` page is added
to fix the dead link in the current sidebar.

## 5. Screen inventory (first enterprise slice per module)

| Module | Screen | Main content | Key actions |
|--------|--------|--------------|-------------|
| Admin | Company settings | Tenant profile, logo, formats | Edit (owner/admin) |
| Admin | Legal entities | Legal name, TIN/VRN, functional currency, fiscal calendar, tax profile | Create (extensible), edit |
| Admin | Tax profile | Jurisdiction, registrations, elections, applicable rule pack | Edit (owner/admin), view versions |
| Admin | Branches & departments | Tree, addresses, managers | Create/edit/archive |
| Admin | Users & roles | People, scoped assignments, status | Invite, assign role, deactivate |
| Admin | Approval workflows | Templates, steps, amount bands | Create version, activate |
| Admin | Currencies & rates | Currency list, dated exchange rates | Add rate (no edit of used rates) |
| Admin | Tax rule packs (super) | Published jurisdiction packs, versions, legal references, review status | Publish version, retire |
| Admin | Sequences | Prefixes per document type/year | Edit |
| CRM | Leads | Pipeline board + table | Create, qualify, convert |
| CRM | Opportunity | Stage, value, probability, activities | Advance, win/lose |
| CRM | Tender | Deadlines, documents, submission | Upload, submit, result |
| CRM | Quotation | Lines, totals, versions, approval | Send, approve, convert |
| Contracts | Contract detail | Value, variations, milestones, certificates | Add variation, certify |
| Certificates | Certificate detail | Lines, retention, advance, net | Submit, approve, invoice |
| Projects | Portfolio | Cards/table, filters, health | Create, open |
| Projects | Project overview | Summary, progress, next actions | Advance phase, edit |
| Projects | Schedule | Activity list + Gantt | Add activity, dependency, baseline |
| Projects | BOQ | Sections/items, measured vs certified | Import, revise, approve |
| Projects | Budget | Budget lines, revisions, variance | Submit, approve, revise |
| Projects | Reports | Report list, status, flags | Review, open detail |
| Procurement | Requisition | Lines, project/cost code | Submit, approve |
| Procurement | RFQ | Suppliers, quotes, comparison | Send, select |
| Procurement | PO | Lines, approval, receipts | Approve, receive |
| Inventory | Stores | Warehouse stock, low-stock | Transfer, count |
| Inventory | Movements | Ledger filtered by item/warehouse | Open source document |
| Site | Daily report | Labour, plant, weather, activities | Save draft, submit |
| Workforce | Attendance | Grid by date/project | Enter, adjust |
| Workforce | Timesheets | Lines by project/cost code | Submit, approve |
| Workforce | Payroll | Run, payslips | Calculate, approve, post |
| Subcontracts | Agreement detail | Packages, valuations, certificates | Value, certify |
| Equipment | Register | Equipment list/status | Allocate, log usage |
| Finance | Invoices (AR) | List, aging, status | Create, approve, post, receipt |
| Finance | Bills (AP) | List, due dates | Match GRN, approve, pay |
| Finance | Journal | Entry composer, lines, balance check | Post, reverse |
| Finance | Chart of accounts | Tree | Create/edit (locked if used) |
| Finance | Periods | Open/closed/locked | Close, lock |
| Finance | Mobile money | Accounts, statement lines, unmatched items | Reconcile, match |
| Compliance | Rule register | Rules by jurisdiction, evidence, expiry, review status | Record evidence, request review |
| Finance | Reports | TB, P&L, BS, cash flow, project profitability | Filter, export |
| Quality | Inspections | Requests, checklists, results | Perform, pass/fail |
| Quality | NCRs | Register, actions | Assign, close |
| Safety | Incidents | Register, severity, investigation | Report, investigate, close |
| Documents | Library | Types, versions, links, signatures | Upload, approve, send, sign |
| Collaboration | Notifications | Unread/all, settings | Mark read |
| Super admin | Platform screens | Existing section extended with subscriptions | Manage |

Each screen must implement: loading, empty, error, permission-denied, and success
states; a responsive table or card list; filters persisted in the URL; and keyboard
access.

## 6. Layouts

| Layout | Use |
|--------|-----|
| `default` | Main app: sidebar + top bar |
| `project` | Project context: project header, tabs, breadcrumbs |
| `super` | Platform: red band, own navigation (exists) |
| `portal` | Client/subcontractor: simplified, read-only-leaning |
| `plain` | Login/join (exists) |

## 7. Shared UI system

| Component | Purpose |
|-----------|---------|
| `AppSidebar`, `AppTopbar`, `Breadcrumbs` | Navigation |
| `DataTable` | Server pagination, sorting, column chooser, empty/error states |
| `FilterBar` | Typed filters persisted in the query string |
| `MoneyInput`, `MoneyDisplay`, `QuantityInput` | Decimal-safe entry and display |
| `DateRange`, `PeriodPicker` | Business dates |
| `StatusBadge`, `ApprovalBadge` | Consistent status colours |
| `FormDialog`, `ConfirmDialog` | Existing pattern, used consistently |
| `ApprovalPanel` | Current step, actions, history, decision note |
| `DocumentViewer` | PDF/image preview, versions, signature status |
| `Attachments` | Upload, list, protected open |
| `ActivityTimeline` | Business events on a record |
| `CommentThread` | Comments and mentions |
| `EmptyState`, `ErrorBanner`, `Skeleton` | States |
| `StatCard`, `KpiGrid`, `ChartCard` | Dashboards |
| `PermissionGate` | Hide UI by permission (never a security layer) |
| `ProjectPicker` | Project context selector |
| `CurrencySelect`, `TaxSelect`, `AccountPicker` | Finance inputs |

Design tokens stay in `tailwind.config.ts` (amber, charcoal, canvas, ink, status
colours). Components use the existing `btn-*`, `card`, `input`, `label` classes or
their Tailwind equivalents.

## 8. UX patterns

### Lists
- URL-driven filters, page size 25, total count, sticky header, row actions menu.
- Bulk actions only where safe (approve is never bulk by default).
- Export current filter (permission checked).

### Detail pages
- Header: title, status, key amounts, primary actions.
- Tabs for sub-domains (schedule, BOQ, budget, documents...).
- Right rail: metadata (created by, approvals, links).
- Activity timeline at the bottom.

### Forms
- Sectioned, labelled, inline validation, decimal inputs with the company currency.
- Unsaved-changes guard.
- Approval documents: "Save draft", "Submit for approval", never a direct status dropdown.

### Approvals
- Approval inbox (`/approvals`) with filters, document preview, approve/reject with note.
- Detail panel shows the full snapshot at submission, the steps, and who did what.

### Money and status
- Amounts right-aligned, tabular figures, thousands separators, currency always shown.
- Negative/overdue in red with an icon, not colour alone (accessibility).
- Status badges use text plus colour.

## 9. Dashboards by module

- **Executive:** revenue, cost, gross margin, cash, AR/AP aging, project health, safety/quality scorecards.
- **Project:** budget vs actual vs committed, progress, schedule variance, open reports, material usage, manpower, incidents.
- **Finance:** cash position, unpaid invoices/bills, reconciliation status, period status, trial balance snapshot.
- **Procurement:** open requisitions, PO commitments, deliveries due, supplier performance.
- **Inventory:** value by warehouse, low stock, slow-moving, pending counts.
- **Workforce:** headcount, attendance, hours by project, payroll cost.
- **HSE/Quality:** open incidents/NCRs, overdue actions, inspections due, trend charts.

Charts are Chart.js on the web; every chart has a table fallback and a date/period filter.

## 10. State and data fetching

- Pinia for session (user profile only) and company settings; `useApi` for GraphQL.
  **Web tokens live in HttpOnly cookies** (POD-18): no refresh/access token is stored in
  localStorage or sessionStorage. Mutations send the CSRF header; a 401 triggers one
  cookie-based refresh and retry.
- Per-module composables (`useProcurement`, `useFinance`) wrapping queries and caching.
- URL is the source of truth for list filters/pagination.
- Optimistic updates only for low-risk actions (mark read, reorder); financial/stock actions
  wait for the server.
- Global error mapper from GraphQL codes to messages.

## 11. Responsive and accessibility

- Breakpoints: mobile drawer (exists), tablet 2-column, desktop full.
- Tables scroll horizontally on small screens; critical columns pinned.
- Labels associated (`for`/`id`), table headers `scope`, focus visible, dialog focus
  trap, colour not the only status signal, keyboard shortcuts documented.
- Target WCAG 2.1 AA on the main screens; axe checks in tests.

## 12. Performance

- Route-level code splitting; module pages lazy-loaded.
- Lists paginate; no loading the whole company.
- Charts and maps loaded only on the pages that use them.
- Skeleton loaders for slow queries; request deduplication.
- Materialized read models for dashboards (see `10_REPORTING_AND_ANALYTICS.md`).

## 13. Migration of the current web app

| Existing | Plan |
|----------|------|
| Login/join/overview/projects/reviews/team/super admin | Keep and restyle into the module shell; replace localStorage auth with cookies |
| `pages/super/*` | Extend with tax rule packs and subscriptions |
| Budget/documents panels | Move under the project tabs; add approvals |
| Missing `/notifications` | Build (fixes WEB-01) |
| Empty Reports tab | Implement (fixes WEB-02) |
| No task/client/settings pages | Add in Phase 3 |
| No web tests or typecheck | Add before further UI work |
| Dead `useAuth`/`ConfirmDialog` | Use or remove |

## 14. Web testing

- `vue-tsc` typecheck in CI.
- Component tests (Vitest + Vue Test Utils) for `DataTable`, `ApprovalPanel`, `MoneyInput`.
- Playwright end-to-end: login → role-aware navigation; create project → BOQ → budget approval; procurement flow; invoice → journal; report review.
- Accessibility checks (axe) on the main screens.
- Visual consistency checked manually against the design tokens.

## 15. Open web decisions

| ID | Decision | Default |
|----|----------|---------|
| OWD-01 | Stay SPA or enable SSR for the portal/marketing pages | SPA for app, separate static portal |
| OWD-02 | Component library vs custom Tailwind | custom on existing tokens |
| OWD-03 | Chart library for Gantt | dedicated Gantt component later |
| OWD-04 | Language switch scope | whole app, EN/SW |
