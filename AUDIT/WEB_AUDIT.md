# Web Application Audit

**Stack:** Nuxt 3.16 (SPA, `ssr: false`), Vue 3.5, Pinia, VueUse, Tailwind, Headless UI,
Heroicons, Chart.js, Leaflet, graphql-request.
**Location:** `construction-dashboard/`
**Surface:** 14 pages, 13 components, 13 composables, 3 layouts, 3 middleware.
**Verification:** no automated tests or typecheck script exist; a browser run was not
performed in this audit.

## 1. Route inventory

| Route | File | Status | Notes |
|-------|------|--------|-------|
| `/login` | `pages/login.vue` | Complete | Phone + password, error message, redirect. |
| `/join` | `pages/join.vue` | Complete | Code prefilled from `?code`, name/phone/password. |
| `/` | `pages/index.vue` | Complete | Overview counts + recent projects. |
| `/projects` | `pages/projects/index.vue` | Complete | Client-side search/filter, budget column for money roles. |
| `/projects/new` | `pages/projects/new.vue` | Complete | Create project + inline client, site map picker. |
| `/projects/[id]` | `pages/projects/[id].vue` | Partial | Tabs: overview, stages, budget, documents, people. The **Reports tab has no content branch**. |
| `/reviews` | `pages/reviews/index.vue` | Complete | Queue up to 100, project/unverified filters. |
| `/reviews/[id]` | `pages/reviews/[id].vue` | Complete | Photos, flags, approve/reject with note. |
| `/team` | `pages/team.vue` | Complete | People/invitations, deactivate, company-wide switch. |
| `/super/login` | `pages/super/login.vue` | Complete | Password then emailed code. |
| `/super` | `pages/super/index.vue` | Complete | Counts + recent activity. |
| `/super/companies` | `pages/super/companies/index.vue` | Complete | Search + paging. |
| `/super/companies/[id]` | `pages/super/companies/[id].vue` | Complete | Reason-gated session, suspend/reactivate. |
| `/super/audit` | `pages/super/audit.vue` | Complete | Filters, routine toggle, details. |

Missing routes that the UI or API implies: `/notifications`, `/tasks`, `/clients`,
`/settings`, `/sessions`, project edit.

## 2. Cross-cutting design

- **Auth:** access token in memory, refresh token in `localStorage`, super token in
  `sessionStorage`; `useApi` refreshes once on `UNAUTHENTICATED` and retries
  (`composables/useApi.ts`).
- **Navigation:** charcoal sidebar with role-aware links (`layouts/default.vue`),
  mobile drawer, separate red-banded super-admin layout (`layouts/super.vue`).
- **Consistency:** shared `btn-*`, `card`, `input`, `label` classes
  (`assets/css/main.css`), `EmptyState`, `StatCard`, `StatusBadge`, `FormDialog`.
- **Error/loading:** every page has an inline error paragraph and a "Loading..." text;
  no skeletons or global error boundary.

## 3. Findings

### WEB-01 · High · The Notifications link leads nowhere
- **Component:** navigation
- **Evidence:** `layouts/default.vue` links to `/notifications`; no `pages/notifications.vue` exists (full page list above).
- **Impact:** every user sees a menu item that opens an empty route; notifications delivered by the API cannot be read on the web at all.
- **Action:** build the notifications page (list, unread badge, mark read/all, settings) or remove the link until it exists.
- **Dependencies:** API already provides `notifications`, `unreadCount`, `notificationSettings`, `markNotificationRead`, `markAllNotificationsRead`, `setNotificationSetting`.
- **Acceptance criteria:** the link opens a working page; unread count matches the API; marking read updates the badge.

### WEB-02 · High · The project Reports tab renders nothing
- **Component:** project detail
- **Evidence:** `pages/projects/[id].vue:49` adds `{ key: 'reports' }`, but the template branches only on overview, stages, budget, documents and people (`:153-214`).
- **Impact:** a visible tab with an empty body looks broken; there is no web report history either.
- **Action:** add a reports panel (list with status, location flag, reviewer, link to the review page) or remove the tab.
- **Dependencies:** none.
- **Acceptance criteria:** the tab shows the project's reports from the API, with empty and error states.

### WEB-03 · Medium · No task list or task detail for workers and supervisors
- **Component:** work
- **Evidence:** only `StagesPanel.vue` on the project page; no page uses `myTasks`, `task(id)` or `tasks`.
- **Impact:** the only web users who can work with tasks are managers inside one project. Workers and supervisors have no web workflow (and the mobile app is not built), so they cannot see or update their tasks anywhere.
- **Action:** add a "My tasks" page and a task detail with status/progress, plus a project task list for managers.
- **Dependencies:** none.
- **Acceptance criteria:** a worker logs in and updates their task status; a supervisor sees all tasks in their projects.

### WEB-04 · Medium · No client management page
- **Component:** clients
- **Evidence:** `clients`, `client`, `createClient`, `updateClient` exist in the API; the only web use is an inline client creation in `pages/projects/new.vue`.
- **Impact:** no way to edit a client, see their projects, or manage client logins/links.
- **Action:** add a Clients section with list, create/edit and linked projects.
- **Dependencies:** none.
- **Acceptance criteria:** CRUD works from the web and respects roles.

### WEB-05 · Medium · No project edit screen
- **Component:** projects
- **Evidence:** `updateProject` exists (`projects.ts:126-155`); no page calls it.
- **Impact:** a wrong budget, site position or end date cannot be corrected from the product.
- **Action:** add an edit form (reuse the new-project page) with the API-12 schema fix.
- **Dependencies:** none.
- **Acceptance criteria:** an owner can edit a project and the detail page reflects it.

### WEB-06 · Medium · No account, session or notification settings
- **Component:** account
- **Evidence:** `mySessions`, `revokeSession`, `logoutAllDevices`, `notificationSettings` are in the API and unused in the web app.
- **Impact:** a user cannot see or revoke a lost phone from the web, or mute notifications.
- **Action:** add a Settings area (profile, devices, notification preferences, language).
- **Dependencies:** none.
- **Acceptance criteria:** a session can be revoked and a preference changed from the web.

### WEB-07 · Medium · No report submission on the web
- **Component:** reports
- **Evidence:** `submitReport` is only callable through the API; there is no form or upload flow in `construction-dashboard`.
- **Impact:** with no mobile app, nobody can submit a progress report in any product today.
- **Action:** add a report form (task, notes, photos via `/files/upload`, progress) or prioritize the mobile app.
- **Dependencies:** none.
- **Acceptance criteria:** a worker submits a report with at least one photo from the web.

### WEB-08 · Low · No automated tests or typecheck for the web app
- **Component:** quality
- **Evidence:** `construction-dashboard/package.json` has no `typecheck` or `test` script, no vitest/playwright dependency, no `vue-tsc`.
- **Impact:** type errors in `.vue` files are only found at runtime; regressions in the permission-sensitive UI are unchecked.
- **Action:** add `vue-tsc --noEmit` (or Nuxt typecheck) and a few component/e2e tests for login, role-aware nav and the review flow.
- **Dependencies:** none.
- **Acceptance criteria:** `pnpm typecheck` passes in CI; at least login + one permission test run.

### WEB-09 · Low · Dead code: `useAuth` and `ConfirmDialog`
- **Component:** code hygiene
- **Evidence:** `composables/useAuth.ts` is never imported; `components/ConfirmDialog.vue` is never used, while three screens call the browser `confirm()` (`projects/[id].vue`, `team.vue`, `DocumentsPanel`/`BudgetPanel` style checks).
- **Impact:** duplicate patterns and an inconsistent confirmation UX.
- **Action:** use `ConfirmDialog` everywhere or delete both files.
- **Dependencies:** none.
- **Acceptance criteria:** no unused composable/component; destructive actions use one confirmation pattern.

### WEB-10 · Low · Accessibility gaps in forms and tables
- **Component:** UI
- **Evidence:** `login.vue` correctly pairs `label for`/input `id`, but most dialogs and panels use bare `<label class="label">` next to inputs without `for`/`id` (e.g. `BudgetPanel.vue`, `DocumentsPanel.vue`, `StagesPanel.vue`); icon-only buttons (mobile menu) have `aria-label`, tables have no captions/scope on some headers.
- **Impact:** screen readers cannot associate labels; keyboard users get weaker context. Enterprise and public-sector clients often require WCAG basics.
- **Action:** add `for`/`id` or wrap inputs in labels, `scope="col"` on table headers, focus trapping in dialogs (Headless UI already does it), and an automated axe check.
- **Dependencies:** none.
- **Acceptance criteria:** an axe scan of the main pages reports no serious violations.

### WEB-11 · Low · Lists load everything and filter in the browser
- **Component:** performance
- **Evidence:** `projects/index.vue` loads all projects and filters client-side; `reviews/index.vue` requests `take: 100` with no paging.
- **Impact:** slow first paint and memory use for large companies; loses data beyond 100 reviews.
- **Action:** use the API pagination added in API-04.
- **Dependencies:** none.
- **Acceptance criteria:** each list page fetches at most one page and offers next/previous.

### WEB-12 · Low · English only
- **Component:** UX
- **Evidence:** all strings are hard-coded in templates; the mobile app already has English/Swahili ARB files.
- **Impact:** Swahili-speaking site staff and clients cannot use the web in their language, while mobile will.
- **Action:** add `@nuxtjs/i18n` with the same ARB message keys.
- **Dependencies:** none.
- **Acceptance criteria:** language switch works and persists; no hard-coded user-facing strings remain on the main screens.

## 4. What is good

- Role-aware navigation and tab hiding is applied consistently, and the API still enforces access.
- Super admin area is clearly separated (layout, red band, session countdown, reason gate).
- Every page handles loading and API errors visibly; destructive actions ask for confirmation.
- Protected files are opened through an authenticated fetch, not public URLs (`useOpenFile`, `useProtectedImage`).
- Invitation code is shown once with copy/WhatsApp sharing and the join page prefills it.
