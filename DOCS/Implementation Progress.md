# Implementation Progress

A record of what has been built in this repository so far, and what is still open.
Last updated: 16 December 2026.

## Overview

The work follows the guides in `DOCS/`, one guide per branch. The branches stack on
each other in the order below, so they should be merged in that order.

| # | Branch | Guide | Commit(s) |
|---|--------|-------|-----------|
| 1 | `frontend/nuxt-dashboard` | Nuxt Web Dashboard Guide | `574d9ea` |
| 2 | `frontend/dashboard-stage-task-forms` | Dashboard Stage and Task Forms | `eb9b1de` |
| 3 | `frontend/dashboard-review-queue` | Dashboard Report Review Queue | `5df2acc` |
| 4 | `frontend/dashboard-budgets-expenses` | Dashboard Budgets and Expenses | `27f7c42` |
| 5 | `frontend/dashboard-documents-signing` | Dashboard Documents and Signing | `6b9da6e`, `c77c70d` |
| 6 | `frontend/dashboard-team-invitations` | Dashboard Team and Invitations | `7bd706d` |
| 7 | `frontend/dashboard-super-admin` | Dashboard Super Admin Section | `056fede`, `ef00176` |
| 8 | `mobile/flutter-app-setup` | Flutter App Setup, Login and Biometric Unlock (Part A) | `83cf487` |

`ef00176` ("Shallow super admin dashboard with basics") was made on branch 7 and also
contains the IPv4-first DNS fix for outgoing mail.

## 1. Nuxt web dashboard (`frontend/nuxt-dashboard`)

- Created `construction-dashboard/`: Nuxt 3 with `ssr: false`, Tailwind, Pinia, VueUse,
  `graphql-request`, Headless UI, Heroicons, Chart.js and Leaflet.
- Brand theme and app shell, plus a `useApi` composable that refreshes an expired access
  token once and retries the request.
- Auth store (access token in memory, refresh token in `localStorage`, super token in
  `sessionStorage`) and `auth` / `guest` / `super` middleware.
- Pages: login, join, overview, projects list, new project and project detail.
- API: added the `companyOverview` query (`typeDefs.ts`, `resolvers/overview.ts`,
  wired in `resolvers/index.ts`).

## 2. Stage and task forms (`frontend/dashboard-stage-task-forms`)

- Dashboard: reusable `components/FormDialog.vue`, `composables/useWork.ts` and
  `components/StagesPanel.vue`.
- Project page loads assignee ids with stages and mounts the stages panel.

## 3. Report review queue (`frontend/dashboard-review-queue`)

- API: `QueueReport` type and `reviewQueue` query (`typeDefs.ts`,
  `resolvers/reports.ts`).
- Dashboard: `useFlags.ts`, `useProtectedImage.ts`, `ProtectedImage.vue`,
  `pages/reviews/index.vue`, `pages/reviews/[id].vue`, and a pending-review badge in
  the sidebar.

## 4. Budgets and expenses (`frontend/dashboard-budgets-expenses`)

- API: `BudgetChange` type and `budgetChanges(projectId, take)` query, with a resolver
  in `resolvers/budget.ts` behind the same budget read permission as the summary.
- Dashboard: `useBudget.ts`, `useUpload.ts` (multipart upload to `/files/upload`),
  `BudgetChart.vue` (planned vs spent) and `BudgetPanel.vue` (summary cards, budget
  lines, expense recording with receipt upload, change history).
- The Budget tab on the project page renders the panel for roles that may see money.

## 5. Documents and signing (`frontend/dashboard-documents-signing`)

- Database: `Document.signedById` and `Document.signedNote`; migration
  `20261215063546_document_signed_by` (applied locally).
- API:
  - `Document.signedByName` / `signedNote` fields and a `DocumentVersion` type with a
    `documentVersions(projectId, category, title)` query.
  - `changeDocumentStatus` accepts a `note`. Signing records the signer and note;
    staff signing on a client's behalf must give a note; rejection requires a reason
    (`c77c70d`).
- Dashboard: `useDocuments.ts`, `useOpenFile.ts` (protected download opened in a new
  tab) and `DocumentsPanel.vue` (library grouped by category, signed-contract banner,
  upload / new version, send for signing, withdraw, client sign / reject, version
  history). The project page has a Documents tab.

## 6. Team and invitations (`frontend/dashboard-team-invitations`)

- API:
  - `ProjectRef`, `TeamMember`, `InvitationRow` types and `team` / `invitations`
    queries, plus `setUserActive` (`resolvers/team.ts`).
  - `team` returns full details to owners; engineers see active people and contact
    details only for shared projects. Deactivation revokes refresh tokens and device
    tokens; the last active owner cannot be deactivated.
  - `createInvitation` tightened: owners may invite engineer / supervisor /
    accountant / worker / client; engineers only supervisor / worker / client and only
    into their own projects; nobody can invite an owner; days and uses are clamped.
  - `addProjectMember` / `removeProjectMember` enforce the same own-project rule for
    engineers.
  - Permission tests added for the engineer rules.
- Dashboard: `useTeam.ts`, `InviteDialog.vue` (code shown once, copy, WhatsApp share in
  English or Swahili), `AddMemberDialog.vue`, `pages/team.vue` (People / Invitations
  tabs), join page prefills the code from the link, and a People tab on the project
  page.

## 7. Super admin section (`frontend/dashboard-super-admin`)

- API:
  - `User.isActive`, `CompanyDetail.sessionExpiresAt` and a richer `AuditEntry`
    (`companyName`, `superAdminName`, `details`).
  - `auditLogs` filters by company, action and routine views; audit rows are shaped
    with admin and company names.
  - `companies` returns the real last report time; `companyDetail` returns the session
    expiry.
  - `setCompanyActive` requires an open support session for that company plus a
    reason; `endSupportSession` was added.
  - Optional `SUPER_ALLOWED_IPS` allowlist for super tokens.
- Dashboard: `middleware/super.ts`, `layouts/super.vue` (red band and session countdown),
  `useSuper.ts`, `useAuditText.ts` and pages under `pages/super/`: login (password then
  emailed code), overview, companies list, company detail (reason-gated 60 minute
  session, suspend / reactivate, end session) and audit log.
- Mail: Gmail SMTP configured locally in `construction-api/.env` with sender
  `brysonstephano2030@gmail.com`; `mail.ts` prefers IPv4 to avoid SMTP timeouts.

## 8. Flutter app, Part A (`mobile/flutter-app-setup`)

- Created `construction_app/` (`tz.co.reefconstruction.construction_app`) for Android
  and iOS.
- Packages: `flutter_riverpod`, `go_router`, `graphql`, `flutter_secure_storage`,
  `local_auth`, `device_info_plus`, `uuid`, `intl`, `flutter_localizations`.
- Android: `minSdk = 23`, `MainActivity` extends `FlutterFragmentActivity`,
  `INTERNET` and `USE_BIOMETRIC` permissions, label "Construction", debug-only
  cleartext HTTP.
- iOS: Face ID usage text and local-network HTTP allowance.
- `lib/core/config.dart` (API address via `--dart-define=API_URL`), English and
  Swahili ARB files with generated localizations, and the brand theme in
  `lib/core/theme.dart`.

## Appearance and UI/UX

### One brand across web and mobile

The web dashboard (`construction-dashboard/tailwind.config.ts`) and the Flutter app
(`construction_app/lib/core/theme.dart`) use the same colour tokens, so the two feel
like one product:

| Token | Value | Used for |
|-------|-------|----------|
| Amber (`brand`) | `#FFB400` | The main action on a screen |
| Amber dark | `#E09F00` | Hover on the main action |
| Amber light | `#FFF3D1` | Selected navigation indicator |
| Charcoal | `#2B2B2B` | Sidebar, app bar and structure |
| Charcoal soft | `#3A3A3A` | Hover inside the sidebar |
| Canvas | `#F5F5F2` | Page background |
| Surface | `#FFFFFF` | Cards and inputs |
| Ink | `#1F1F1F` | Body text |
| Success / Warning / Danger | `#2E9E4F` / `#F57C00` / `#D32F2F` | Status only |

The rule everywhere: amber marks the one main action, charcoal carries structure, and
green, orange and red are reserved for status. The web uses the Inter typeface; the
Flutter app uses the Material default.

### Web dashboard

- **Layout.** A fixed charcoal sidebar on desktop with the active link in amber, a
  slide-over drawer with a dimmed backdrop on small screens, and a top bar with the
  person's name, role and sign-out.
- **Role-aware navigation.** Links and tabs are hidden when a role cannot use them:
  Review queue for owner, engineer and supervisor; Team for managers; Budget only for
  roles that may see money; People only for managers. This is a convenience, not
  protection. The API enforces every rule.
- **Building blocks.** Reusable cards (`rounded-xl border bg-white p-5 shadow-sm`),
  stat cards, status badges, empty states, form dialogs (Headless UI), a confirm dialog
  for destructive actions, and inline error banners.
- **Buttons.** One vocabulary across pages: `btn-primary` (amber), `btn-dark`
  (charcoal), `btn-ghost` (outline) and `btn-danger` (red). Inputs share an amber focus
  ring.
- **Forms.** Amounts are validated as numbers, budget changes and document rejections
  require a written reason, uploads check the 25 MB limit, and receipts/documents open
  through an authenticated download instead of a public URL.
- **Data views.** Tables for budget lines, expenses, people and the audit log; Chart.js
  bars for planned vs spent (spent turns red when over plan); Leaflet for the site map.

### Flutter app

- Material 3 with the brand scheme above: charcoal app bar with white text, canvas
  background and white cards.
- **Large touch targets.** Buttons are 54 px high with bold labels, designed for dusty
  or gloved hands on site. Inputs have a 12 px radius and an amber focus border.
- A bottom `NavigationBar` with the amber-light indicator, planned to show role-based
  tabs (Projects, My tasks, Alerts, Me).
- English and Swahili from the first screen, following the phone's language with
  English as the fallback.

### UX principles applied

- Show the least privilege: hide what a role cannot use, but always enforce it in the API.
- Ask for confirmation and a written reason before destructive or irreversible actions
  (changing a budget line, rejecting a document, suspending a company).
- Treat secrets as one-time: invitation codes are shown once, with copy and WhatsApp
  sharing, because only their hash is stored.
- Time-box and log privileged access: opening a company needs a reason, lasts 60
  minutes and is written to the audit log.
- Open sensitive files only on demand, with the person's own token.

### Known UX gaps

- The web dashboard has not been checked visually in a browser yet.
- There is no dark mode.
- The Swahili texts are a first draft and need a native speaker's review.
- The Flutter login, join, unlock and home screens are not built yet (Part B/C).

## Local testing

The local database contains development accounts (not a repo seed script). Existing
test users share the password `password123`, for example:

| Role | Name | Phone |
|------|------|-------|
| OWNER | Report Owner | `07203532918` |
| SUPERVISOR | SUPERVISOR Member | `07216411624` |
| WORKER | WORKER Member | `07214736908` |
| CLIENT | CLIENT Member | `07215183333` |

These belong to "Reports Co mxmmj94l", which has a construction project and a
planning project.

A super admin account was created with the script:
`npm run super:create -- Bryson Mmari bryson.s.mmari@gmail.com <password>`.
Its password is not written here on purpose. Use the one chosen when running the
script. Super admin login is at `/super/login` and needs the emailed six-digit code.

Run the stack:

```bash
# API (PostgreSQL must be running, see construction-api/docker-compose.yml)
cd construction-api && npm run dev

# Web dashboard
cd construction-dashboard && pnpm dev
```

## Verification

- `npx tsc --noEmit` passes in `construction-api` after every API change.
- `flutter analyze` passes with no issues in `construction_app`.
- The web dashboard has not been typechecked (no `vue-tsc` installed) and its dev
  server dependency setup was flaky (`@nuxtjs/tailwindcss` failed to load until
  pnpm builds were approved).

## Open items

- Flutter guide Part B/C (token storage, API client, auth, router, screens) is not in
  the document yet; only Part A was provided and implemented.
- The debug APK build was started but cancelled by a server restart, so the Android
  build has not been confirmed end to end.
- The super admin emailed login code has not been tested end to end since SMTP was
  configured.
- None of the branches have been pushed or merged. Untracked `DOCS/*` and
  `construction-dashboard/pnpm-*` files were intentionally left alone.
