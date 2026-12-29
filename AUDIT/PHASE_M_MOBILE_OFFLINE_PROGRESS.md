# Phase M · Mobile offline field app progress

Phase M is underway on `implementation/phase-m-mobile-offline`.

## Delivered in this work

- Added a tenant-scoped `sync_change` log for Project, Stage, and Task changes, with a seeded initial snapshot and project deletion tombstones.
- Added `syncPull` with bounded, permission-filtered pages, resumable sequence cursors, and `acknowledgeSync` validation that prevents cursor jumps and rollbacks.
- Added per-user device registration and an owner-only Nuxt monitor at `/admin/mobile-sync`.
- Connected the Flutter cache to delta pulls and scheduled background pull after outbox delivery.
- Made mobile photo upload retries reuse a stable per-outbox/per-photo key, preventing duplicate stored-file records after a lost response.
- Bound local offline data and queued writes to the signed-in user/company. Signing out or changing accounts clears cached records while preserving queued work for the original account; the app only displays and sends that account’s queue after it signs in again.
- Added tenant/user-scoped GraphQL mutation idempotency keyed by the durable outbox UUID. Replays return the stored successful result for seven days.
- Hardened mutation idempotency: cross-mutation key reuse now fails with `BAD_USER_INPUT` even after a result is cached (and never returns another mutation's result); cached JSON replay revives ISO date strings back to `Date` so `.toISOString()`/`isoDate` field resolvers serialize identically to first runs; failures roll back and can be retried with the same key; verified under RLS request transactions.
- Extended `sync_change` tombstones to Stage and Task via `projectId` on `sync_change` (migration `20261228150000_phase_m_sync_tombstones`, backfill + trigger update). `syncPull` returns stage/task tombstones scoped to projects the caller can read.
- Hardened `POST /files` upload idempotency: concurrent same-key uploads no longer leave orphan objects in storage and return the winning upload's response (409 on key reused for a different project/kind).
- Fixed mobile retry classification in the outbox and upload paths: network errors keep entries `PENDING` without burning retry attempts and preserve FIFO order for that run; server errors (`INTERNAL_SERVER_ERROR`, `SERVICE_UNAVAILABLE`, `SERVER_ERROR`, `UNAUTHENTICATED`) retry up to 5 attempts; business/validation errors fail immediately. All upload retries reuse the stable idempotency key, including after a 401 refresh.
- Added cross-isolate refresh-token file locking so foreground and Workmanager background sync cannot rotate the refresh token over each other, and background sync skips work when no account is bound.
- Fixed local task cache collisions between My Tasks and project stage tasks: added `assigneeId` to `cached_tasks` (schema v3, with v1→v3 on-disk backfill), scoped `watchTasks` to staged rows and `watchMyTasks` to the bound account's `assigneeId`, and prevented `replaceMyTasks`/`replaceProject` from clobbering the other view. Legacy unbound outbox rows are never auto-sent to another account and require an explicit user retry tap to bind to the current account.
- Passed the real app version (`package_info_plus`) in `syncPull` and stopped paging when the cursor does not advance or the account changes mid-pull.
- Web dashboard: guarded `/admin/mobile-sync` with owner middleware (`middleware/owner.ts`), replaced non-existent `btn-secondary` class with `btn-ghost`, added `vue-tsc` (`pnpm typecheck`) and fixed all reported type errors — including real bugs where `roles.vue` called a missing `removePerm` handler, `projects/[id].vue` and `team.vue` read non-existent `auth.userId` (self-removal/self-deactivation guards), and `accounting.vue` `seq` lacked `id` in its type. Added `@types/node` and `tailwindcss` devDependencies.
- CI and repo hygiene: CI now runs on all branch pushes and PRs, sets `timeout-minutes` on every job, matches `.env.test` flags, runs a `web` job (`pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm build`), and raises Vitest `testTimeout`/`hookTimeout` to 60s. Added `construction-api/reef-backup.dump` to `.gitignore`.

## Validation so far

- API full suite (`npm test`): **51 test files, 352 tests passed** in ~160s serial execution (includes new `tests/idempotency.test.ts`, `tests/uploadIdempotency.test.ts`, and expanded `tests/sync.test.ts` with RLS tombstone coverage).
  - Correction on earlier notes: the suite was never hanging in Vitest — it runs serially (`fileParallelism: false`) for ~160s and was being cut off by a 120s command timeout. Per-test timeouts and CI job timeouts now accommodate that duration.
- API `tsc --noEmit`, `prisma validate`, and code generation (idempotent across consecutive runs) passed; all migrations applied cleanly to both test and dev databases.
- Flutter `flutter analyze` passed with no issues; `flutter test` passed **18 tests** (cache coexistence, outbox retry/account binding, sync delta/network retry behavior, on-disk v1→v3 migration, and widgets).
- Nuxt `pnpm install --frozen-lockfile`, `pnpm typecheck` (`vue-tsc --noEmit`, 0 errors), and `pnpm build` all passed.
- Android 15 USB smoke test (run before the latest hardening changes above) passed: signed into an isolated test account, pulled a project/stage/task snapshot, queued a daily report with API forwarding removed, then synced it after reconnection. The test database contains one resulting draft and the app outbox is empty.

## Remaining Phase M acceptance work

- Re-run device offline/online, duplicate replay, media interruption, and background scheduling acceptance runs on real Android and iOS devices with the hardened outbox/idempotency code.
- Expand delta coverage and cache application beyond Project, Stage, and Task where the offline UI needs server-side refreshes.
- Add resumable media transfer and verify the report-to-media dependency path on real Android and iOS devices.
- Finish conflict visibility and resolution UX for permanently rejected outbox entries, including stock-specific holds.
- Complete a full-day field trial (including media, attendance, inspections, incidents, and stores) showing the work syncs without duplicate or lost records. The current Android run is a smoke test, not the full-day trial.
- Close the Phase 7 gate, commit Phase M (excluding `reef-backup.dump`), and only then branch into Phase 8.

Phase M is not complete until those field acceptance items are closed. Phase 8 should start on its own branch only after the Phase M work is complete and committed.
