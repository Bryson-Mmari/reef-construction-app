# 08 · Flutter Mobile Blueprint

## 1. Goals

The mobile app is the field console: site engineers, supervisors, workers,
storekeepers, project managers and clients. It must work on a real construction
site: weak signal, gloves, dust, sunlight, long days, photos, GPS.

1. **Offline-first:** capture now, sync later, never lose a record.
2. **Fast entry:** large controls, few fields, sensible defaults.
3. **Role-aware:** each person sees only their work.
4. **Traceable:** every record has who/when/where and a photo where required.
5. **Secure:** biometric gate, tokens in the platform keystore, no secrets in SQLite.

## 2. Current state

The project exists with theme, localization (EN/SW) and platform settings (Part A of
the guide). `lib/main.dart` is still the counter demo; there is no router, provider,
API client, storage, auth or screen. This blueprint defines the target; the audit
`AUDIT/MOBILE_AUDIT.md` records the gap.

## 3. Layered architecture

```mermaid
flowchart TB
  UI[Presentation<br/>screens, widgets, GoRouter]
  RP[State<br/>Riverpod providers/notifiers]
  DOM[Domain<br/>entities, use cases, validation]
  REPO[Repositories<br/>per module]
  REMOTE[Remote<br/>GraphQL client, auth interceptor]
  LOCAL[Local<br/>Drift SQLite, secure storage]
  SYNC[Sync engine<br/>outbox, pull, conflicts, media]
  UI --> RP --> DOM --> REPO
  REPO --> REMOTE
  REPO --> LOCAL
  REPO --> SYNC
  SYNC --> REMOTE
  SYNC --> LOCAL
```

Rules:

- Widgets never call the API or the database directly; they read Riverpod
  providers and call notifiers.
- Repositories decide local vs remote: reads come from local cache when offline
  capable, writes go to the outbox first.
- The sync engine is the only writer of remote data into the local database.
- Domain validation exists on both client and server; the server is authoritative.

## 4. Folder structure

```
lib/
  main.dart
  app.dart
  bootstrap.dart
  core/
    config.dart          env (API_URL)
    theme.dart
    router.dart
    providers.dart
    errors.dart
    format.dart
    permissions.dart
  data/
    api/
      graphql_client.dart
      auth_interceptor.dart
      upload_client.dart
    db/
      app_database.dart        (Drift)
      tables/
      daos/
    secure/
      token_store.dart
      biometric_service.dart
    sync/
      sync_service.dart
      outbox.dart
      conflict_queue.dart
      media_uploader.dart
      delta_puller.dart
    repositories/
      auth_repository.dart
      project_repository.dart
      task_repository.dart
      report_repository.dart
      inventory_repository.dart
      attendance_repository.dart
      inspection_repository.dart
      notification_repository.dart
  features/
    auth/  splash/ login/ join/ unlock/ offline/
    home/  profile/ sync_status/ conflicts/
    projects/  tasks/  reports/  site/
    inventory/  inspections/  incidents/  attendance/
    notifications/
  l10n/ app_en.arb app_sw.arb
```

## 5. Packages

Existing (already added): `flutter_riverpod`, `go_router`, `graphql`,
`flutter_secure_storage`, `local_auth`, `device_info_plus`, `uuid`, `intl`,
`flutter_localizations`.

To add when implementing (not added yet): `drift`, `sqlite3_flutter_libs`,
`path_provider`, `path`, `connectivity_plus`, `workmanager` (background sync),
`geolocator`, `camera` or `image_picker`, `flutter_image_compress`, `permission_handler`,
`firebase_messaging`, `firebase_core`, `http` (uploads), `flutter_map` or Google Maps
(open decision), `fl_chart` (dashboards), `sentry_flutter` (error reporting).

Versions are pinned when the part is implemented; the audit warns that package
versions move.

## 6. Roles and navigation

| Role group | Tabs |
|------------|------|
| Worker | My tasks, Reports, Notifications, Me |
| Supervisor / Engineer | Home, Projects, Reports review, Inspections, Me |
| Project manager | Home, Projects, Approvals, Reports, Me |
| Storekeeper | Home, Stores, Receipts, Counts, Me |
| Client | Home, Project progress, Documents, Me (read-only) |
| Subcontractor | Home, Work packages, Valuations, Documents, Me |

GoRouter redirects: unauthenticated → `/login`; authenticated without unlock →
`/unlock` (if biometrics enabled); no company → `/join`; offline with no cached session
→ `/offline`. Each route declares required permissions in its metadata; the shell
hides tabs accordingly.

## 7. Offline capability matrix

| Operation | Offline? | Rule |
|-----------|----------|------|
| Login / join / refresh | No | Needs the server |
| Biometric unlock of an existing session | Yes | Local gate over the stored refresh token |
| Read projects, tasks, BOQ, documents metadata | Yes | Cached in Drift; stale badge |
| Read financial amounts | Yes (cached) | Mark "as of last sync" |
| Open a document file | No (unless cached) | Files cached only when explicitly downloaded |
| Create progress report + photos + GPS | Yes | Outbox; photos queued for upload |
| Daily site report / diary | Yes | Draft/submit queued |
| Attendance check-in | Yes | Queued; server resolves duplicates by employee/date |
| Task status update (start) | Yes | Queued |
| Task finish / approval | No | Needs the server |
| Stock issue/receipt/transfer/count | **Draft only** | Saved as a pending draft; **no local balance change**. On reconnect the server checks permission, warehouse, item, availability, valuation and approval, then accepts or rejects. The UI shows "pending confirmation" separately from confirmed movements |
| Purchase requisition (create) | Yes | Queued |
| PO approval, payment, certificate, payroll, journal posting | No | Online only |
| Inspection checklist / incident report | Yes | Queued (incident notification after sync) |
| Notifications | Push when online; list cached | Mark read queued |
| Signature on document | No | Online only, with evidence |

**Rule of thumb:** field data *creation* may be offline; anything that moves money,
approves, posts, signs or changes official stock balances is online-only (POD-06). An
offline stock draft is visible as a draft, never as an updated balance.

## 8. Local database (Drift)

| Table | Purpose |
|-------|---------|
| `outbox` | `id`, `operation`, `variablesJson`, `idempotencyKey`, `clientMutationId`, `createdAt`, `attempts`, `lastError`, `status`, `dependsOn` (for ordered media) |
| `sync_state` | `lastSequence`, `lastPulledAt`, `deviceId`, `userId`, `companyId` |
| `conflict` | `entityType`, `entityId`, `localJson`, `serverJson`, `reason`, `resolvedAt` |
| `attachment_queue` | `localPath`, `mime`, `size`, `fileKind`, `projectId`, `ownerLocalId`, `uploadedFileId`, `status`, `progress` |
| `cached_project`, `cached_task`, `cached_report`, `cached_document`, `cached_item`, `cached_warehouse`, `cached_stock_balance`, `cached_employee`, `cached_inspection`, `cached_incident`, `cached_notification` | Pulled read models with `updatedAt`, `archivedAt` |
| `draft_report`, `draft_daily_report`, `draft_incident`, `draft_inspection`, `draft_attendance` | Local drafts with validation state |
| `meta` | schema version, last cleanup, app install id |

Tokens are **not** in SQLite: refresh token in `flutter_secure_storage`, access token in
memory, biometric flag in secure storage.

## 9. Sync protocol

### 9.1 Push (outbox)

1. Drain the outbox in creation order, one mutation at a time, respecting
   `dependsOn` (a report waits for its photos' upload IDs).
2. Every mutation sends `clientMutationId` and `idempotencyKey`.
3. On success, store the server result and remove the entry.
4. On a validation/business error: move it to `conflict` (or show a fix form if the
   error is field-level and the user can correct it) and continue. Stock drafts
   rejected for insufficient stock are **held**, not posted, and ask for an
   authorized resolution (reduce quantity, change warehouse, or request approval).
5. On network/5xx: exponential backoff (5 s → 1 min → 15 min → 1 h) and retry later.
6. On `UNAUTHENTICATED`: try one refresh; if it fails, lock the app and require login.

### 9.2 Pull (delta)

1. `syncPull(since: lastSequence, deviceId)` returns changed entities, tombstones and
   the next sequence, server-side filtered by company and the user's permissions.
2. Apply in a single Drift transaction; update `lastSequence` only when the whole
   batch is applied.
3. Deletions are tombstones; never infer deletion from absence.
4. Initial sync is paginated and resumable; a progress screen is shown.
5. Delta payloads are capped (e.g. 500 rows); the client loops until caught up.

### 9.3 Conflict rules

| Entity | Rule |
|--------|------|
| Stock balances, journal, payments, approvals | Server wins; the local queued action may be rejected with a reason. Stock drafts never alter the cached official balance |
| Report / daily report / inspection drafts | Field merge for editable drafts; otherwise server wins with a copy in conflicts |
| Attendance | Unique by employee/date; a duplicate is merged, not duplicated |
| Task status | Last server state wins; the queued transition is rejected if invalid |
| Any rejected outbox item | Kept in the conflict queue with the server message; the user can retry, edit or discard |

A conflict badge on the home screen shows the count; the resolution screen shows local
vs server values side by side.

### 9.4 Media

- Photos compressed (max ~2 MB long edge 1600 px) before queueing.
- Upload in background with progress and resume; file ID stored on success.
- The parent record syncs after its media, or is created first and media attached later
  (preferred: create report with local media placeholders is not possible; order is
  media first, then the report referencing file IDs).
- Failures stay in the attachment queue and are visible.

### 9.5 Background sync

- Trigger on app start, login, pull-to-refresh, connectivity regained, and periodic
  background work (`workmanager`) where the OS allows.
- A "Sync status" screen shows last sync, pending items, conflicts and errors.

## 10. Screens

| Screen | Roles | Notes |
|--------|-------|-------|
| Splash | all | Restore session, decide login/unlock/offline |
| Login | all | Phone/email + password, language, link to join |
| Join | invited | Code prefilled from deep link, name, phone, password |
| Unlock | returning | Biometric prompt with PIN/password fallback |
| Offline | all | Explains no cached session or no connection |
| Home | all | Role cards, today's work, sync badge |
| Projects | staff | Cached list with status and progress |
| Project detail | staff | Summary, tabs by permission |
| My tasks | worker/supervisor | Status filters, offline badge |
| Task detail | worker/supervisor | Start, notes, report button |
| Submit report | worker/engineer | Task, notes, progress, camera, GPS, media queue |
| Review reports | supervisor/engineer | Pending queue, photos, approve/reject with note |
| Daily site report | supervisor/engineer | Labour, plant, weather, activities |
| Attendance | supervisor/worker | Check-in/out, project, hours |
| Stores | storekeeper | Stock by warehouse, issue/receive/transfer; pending drafts are a separate list with status |
| Stock document | storekeeper | Item, quantity, source, signature; after submit: accepted / held / rejected with the server message |
| Inspection | quality/supervisor | Checklist, pass/fail, photos, NCR |
| Incident report | all staff | Severity, description, photos, location |
| Timesheet | worker/HR | Hours by project/cost code |
| Documents | all | Metadata list, download when online |
| Notifications | all | List, mark read |
| Sync status | all | Pending, conflicts, retry |
| Conflict resolver | all | Local vs server, keep/retry/discard |
| Profile / settings | all | Language, biometric toggle, device info, logout |

## 11. Camera, GPS and evidence

- Camera capture in-app; no gallery selection for progress photos (configurable).
- GPS captured with the photo; accuracy, timestamp, mock-location flag sent.
- Server computes distance to the site and sets flags (`OUTSIDE_RADIUS`,
  `MOCK_LOCATION`, `POOR_ACCURACY`, `OLD_CAPTURE`, `CLOCK_MISMATCH`, `NO_LOCATION`).
- Images compressed and stripped of unnecessary metadata after capture.
- Offline capture keeps coordinates and time locally until sync.

## 12. Security on the device

- Refresh token in Keychain/Keystore; access token memory only.
- Biometric/device-credential gate; configurable timeout (e.g. re-lock after 5 minutes).
- Optional screenshot protection on sensitive screens (Android FLAG_SECURE).
- No secrets in the SQLite database; cached data encrypted at rest by the OS
  (SQLCipher optional open decision).
- The web HTTP-only cookie decision (POD-18) does not apply here: the mobile app keeps
  the product-owner-approved separate model (refresh token in secure storage, access in
  memory, biometric gate).
- Remote revocation: server deactivation/revocation invalidates the refresh token; the
  app clears local data on `UNAUTHENTICATED` after refresh failure.
- Logout wipes the local DB cache and tokens.
- Certificate pinning optional in production.

## 13. Notifications

- FCM token registered after login (`registerDevice` exists in the API).
- Foreground: in-app banner; background: system notification with deep link.
- Types map to screens (report reviewed → report detail).
- Preferences respected (`NotificationPreference`).
- Offline: notifications arrive when connectivity returns; the cached list shows them.

## 14. Error handling and UX

- Offline banner; per-screen error with retry.
- Form validation inline, localized.
- Never block the whole app for one failed background item.
- Sync errors are actionable: retry, edit, discard (with reason).
- Crash reporting (Sentry) with release and device info; no PII in logs.

## 15. Testing

- Unit: repositories, outbox ordering, conflict rules, validation, token refresh.
- Drift DAO tests on an in-memory database.
- Widget tests for login, unlock, report form, sync status.
- Integration tests with a fake GraphQL server (graphql link) and a real emulator for camera/GPS where possible.
- Sync simulation: offline for N operations → reconnect → verify server state and no duplicates; conflict injection.
- Golden tests for key screens.
- Manual field test on an Android phone: full day offline.

## 16. Build and release

- Flavors `dev` and `prod` with `API_URL` dart-defines.
- Signed release builds (keystore outside the repo).
- CI: `flutter analyze`, `flutter test`, debug APK artifact; iOS when a macOS runner exists.
- Versioning semantic; minimum supported version enforced by the API.
- Crash reporting and analytics opt-in.

## 17. Implementation order

1. Core: providers, router, token store, API client, auth repository, login/join/unlock.
2. Local DB + pull sync + project/task read screens.
3. Outbox + push sync + report submission with media.
4. Daily report, attendance, inspections, incidents.
5. Stores (issue/receipt/transfer/count) with conflict handling.
6. Notifications, background sync, conflict resolution UI.
7. Offline matrix test, field trial, release.

## 18. Open mobile decisions

| ID | Decision | Default |
|----|----------|---------|
| OMD-01 | Map provider (flutter_map/OSM vs Google Maps) | flutter_map (no key) |
| OMD-02 | Encrypt the local DB (SQLCipher) | OS-level encryption first |
| OMD-03 | Background sync library (`workmanager` vs custom) | workmanager |
| OMD-04 | Where to store cached documents | app-private directory with size cap |
| OMD-05 | iOS priority | after Android pilot |
| OMD-06 | App package id | confirm domain before store upload |
| OMD-07 | Pending stock draft lifetime and approval path | keep until resolved; rejected drafts require a reason to discard |
