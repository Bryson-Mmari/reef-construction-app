# Feature Matrix

Status legend: **Yes** = implemented and reachable by a user, **Partial** = API exists
but UI or workflow is incomplete, **No** = does not exist.

| Capability | API | Web | Mobile | Notes |
|------------|-----|-----|--------|-------|
| Company registration (`registerCompany`) | Yes | No | No | Web only has invitation join; no "create company" screen. |
| Phone + password login | Yes | Yes | No | `construction-api/src/graphql/resolvers/auth.ts`; `construction-dashboard/pages/login.vue`; mobile Part B not built. |
| Google login | Yes | No | No | `loginWithGoogle` in the API only. |
| Invitation join (`joinWithCode`) | Yes | Yes | No | `construction-dashboard/pages/join.vue` (code prefilled from link). |
| Accept a second client invitation | Yes | No | No | `acceptInvitation` API only. |
| Refresh session / logout / revoke device | Yes | Partial | No | Web refreshes and logs out; `mySessions` and `logoutAllDevices` have no screen. |
| Biometric unlock | n/a (device feature) | No | No | `local_auth` added, no code yet. |
| Clients create/update/list | Yes | Partial | No | API `clients.ts`; web only creates a client inline on the new-project page. |
| Projects list/detail/create | Yes | Yes | No | `construction-dashboard/pages/projects/*`. |
| Project edit / delete / archive | Yes (update) | No | No | `updateProject` has no screen; no delete in the API. |
| Project members add/remove | Yes | Yes | No | People tab in `pages/projects/[id].vue`. |
| Project phase advance + signing gate | Yes | Yes | No | `changeProjectPhase`; button on the project page. |
| Stages create/update | Yes | Yes | No | `StagesPanel.vue`; `stages.ts`. |
| Tasks create/assign/status | Yes | Partial | No | Panel can create; no task list/detail page, no worker task screen. |
| Report submission | Yes | No | No | `submitReport` exists; no client can submit (web has no form, mobile has no code). |
| Report review queue | Yes | Yes | No | `reviewQueue`; `pages/reviews/index.vue` and `[id].vue`. |
| Budget summary/lines/change | Yes | Yes | No | `budget.ts`; `BudgetPanel.vue`. |
| Expense record/list | Yes | Yes | No | `expenses.ts`; expense dialog in `BudgetPanel.vue`. |
| Expense edit/delete/approve | No | No | No | Not in the API either. |
| Document upload/versions | Yes | Yes | No | `documents.ts`; `DocumentsPanel.vue`. |
| Document send/sign/reject | Yes | Yes | No | In-app acknowledgement only; no cryptographic e-signature. |
| Team list / invitations / deactivate | Yes | Yes | No | `team.ts`; `pages/team.vue`. |
| Accountant company-wide switch | Yes | Yes | No | Team page, owner only. |
| Super admin login + email code | Yes | Yes | No | `pages/super/login.vue`; code printed to console without SMTP. |
| Super admin overview / companies / audit | Yes | Yes | No | `pages/super/*`. |
| Company suspend/reactivate with session | Yes | Yes | No | Reason and 60-minute session required. |
| Notifications (in-app + push) | Yes | No | No | API, device tokens, FCM push; web sidebar links to a missing page; mobile has no FCM client. |
| File upload/download | Yes | Yes | No | REST `/files`, protected download; web upload helpers only. |
| PDF progress report | Yes | Yes | No | REST `/reports/project/:id/pdf`; button on the project page. |
| Site map | n/a | Yes | No | Leaflet `SiteMap.vue`. |
| English / Swahili UI | No | No | Partial | Mobile ARB files only; web is English only. |
| Offline queue / sync | No | n/a | No | Not designed yet. |
| Analytics / dashboards beyond counts | Partial | Partial | No | Phase 7 adds an owner/accountant executive scorecard with posted-ledger KPIs, stock-to-GL and trial-balance reconciliation, audited CSV export, and recurring emailed CSV schedules. Existing finance, cost, inventory, payroll, HSE and quality reports remain available in their module pages; the full blueprint report catalog and materialized read-model refresh pipeline are still incomplete. |
| Audit log | Yes | Yes (super admin) | No | Company-level audit UI does not exist. |
| Procurement / inventory / payroll / HSE | No | No | No | No models, resolvers or screens. |

## Module ownership (authoritative implementation)

There is a single implementation of each module, not duplicates:

| Module | Authoritative files |
|--------|---------------------|
| Context and auth | `construction-api/src/context.ts`, `lib/auth.ts`, `lib/session.ts` |
| Permissions | `src/abilities/defineAbility.ts`, `src/abilities/guard.ts` |
| Projects/clients | `src/graphql/resolvers/projects.ts`, `clients.ts` |
| Work | `stages.ts`, `reports.ts` |
| Money | `budget.ts`, `expenses.ts` |
| Documents/files | `documents.ts`, `routes/files.ts`, `storage/*` |
| Team | `team.ts`, `auth.ts` (invitations) |
| Platform | `superAdmin.ts`, `lib/audit.ts` |
| Web | `construction-dashboard/` |
| Mobile | `construction_app/` |

No obsolete duplicate implementations were found. Old feature branches are unmerged
history, not parallel codebases.
