# Mobile Application Audit (Flutter)

**Location:** `construction_app/`
**Flutter SDK:** 3.50.2 stable, Dart 3.14.2
**Targets created:** Android, iOS
**Verification run:** `flutter analyze` → no issues; `flutter test` → 1 test passed
(the default counter test).

## 1. What exists

| Area | Status | Evidence |
|------|--------|----------|
| Project scaffold | Done | `construction_app/` created with `--org tz.co.reefconstruction` |
| Dependencies | Added | `pubspec.yaml`: flutter_riverpod, go_router, graphql, flutter_secure_storage, local_auth, device_info_plus, uuid, intl, flutter_localizations |
| Theme | Done | `lib/core/theme.dart` (brand colours, Material 3, 54 px buttons) |
| API address config | Done | `lib/core/config.dart` (`API_URL` dart-define, default `10.0.2.2:4000`) |
| Localization | Done (messages only) | `lib/l10n/app_en.arb`, `app_sw.arb`, generated `app_localizations*.dart`, `l10n.yaml` |
| Android platform settings | Mostly done | `MainActivity` extends `FlutterFragmentActivity`; INTERNET + USE_BIOMETRIC permissions; label "Construction"; debug cleartext manifest |
| iOS platform settings | Done | `NSFaceIDUsageDescription`, `NSAllowsLocalNetworking` in `ios/Runner/Info.plist` |
| App shell | Missing | no `app.dart`, `main.dart` is still the counter demo |
| Riverpod providers | Missing | no `providers.dart`, no `ProviderScope` |
| GoRouter | Missing | no `router.dart`, no route guards |
| GraphQL client | Missing | package installed, no code |
| Secure token storage | Missing | package installed, no `token_store.dart` |
| Biometric unlock | Missing | package installed, no `biometric_service.dart` |
| Auth screens | Missing | login, join, unlock, offline, splash all absent |
| Home shell / profile | Missing | absent |
| Local persistence / offline queue | Missing | no plan or code |
| Push notifications | Missing | no FCM client |
| Camera / location capture | Missing | later part |
| Tests | Template only | `test/widget_test.dart` |

`lib/` currently contains 8 files: `main.dart`, `core/config.dart`,
`core/theme.dart`, 2 ARB files and 3 generated localization files.

## 2. Findings

### MOB-01 · High · The app cannot authenticate or show a real screen
- **Component:** mobile app
- **Evidence:** `construction_app/lib/main.dart` is the Flutter counter demo; no router, provider scope, API client or auth code exists (full file list above).
- **Impact:** the mobile product does not exist for users yet. Workers and clients, who are the main mobile audience, have no client for report submission (and the web has no report form either; WEB-07). The ERP is effectively web-admin-only.
- **Action:** implement Part B and C of the guide: token store, API client with refresh, auth controller, GoRouter with guards, splash/login/join/unlock/offline/home screens. The API mutations already exist (`login`, `joinWithCode`, `refreshSession`, `mySessions`).
- **Dependencies:** the remaining guide text is not in the repository (only Part A is). Needs a product decision on biometric fallback and on the device ID store.
- **Acceptance criteria:** a user logs in against the real API, the session survives an app restart via the refresh token in secure storage, an expired access token refreshes transparently once, biometric unlock opens the app, and role-based tabs render.

### MOB-02 · Medium · Unused dependencies and template code
- **Component:** mobile codebase
- **Evidence:** `pubspec.yaml` adds Riverpod, GoRouter, graphql, secure storage, local_auth, device_info_plus and uuid, but only Material/intl/localizations are used; `main.dart` and `widget_test.dart` are template code.
- **Impact:** no functional harm, but the project looks implemented while nothing is wired; `flutter analyze` passes only because the packages are not imported.
- **Action:** as MOB-01; remove anything not used after the implementation.
- **Dependencies:** none.
- **Acceptance criteria:** every dependency is used, or removed; the demo counter is gone.

### MOB-03 · Low · Android minSdk is not pinned
- **Component:** Android build
- **Evidence:** `construction_app/android/app/build.gradle.kts:22` has `minSdk = flutter.minSdkVersion`; the setup guide asks for `minSdk = 23` (Android 6) for secure storage.
- **Impact:** the app inherits the SDK default (currently at or above 23, so it works today), but a future Flutter upgrade could change it silently.
- **Action:** set the explicit value the team supports.
- **Dependencies:** none.
- **Acceptance criteria:** `minSdk` is an explicit number in `build.gradle.kts` and documented.

### MOB-04 · Low · The Android application ID is a placeholder
- **Component:** identity
- **Evidence:** `applicationId = "tz.co.reefconstruction.construction_app"` and iOS bundle `tz.co.reefconstruction.constructionApp`.
- **Impact:** the Google Play package name cannot change after the first publish; choosing wrong now is permanent.
- **Action:** confirm the company's real domain before any store upload; change the org and regenerate if needed.
- **Dependencies:** none.
- **Acceptance criteria:** the final application ID is signed off and documented.

### MOB-05 · Low · No mobile tests beyond the template
- **Component:** quality
- **Evidence:** one widget test that checks the counter.
- **Impact:** no regression safety for the auth/unlock logic that is about to be written.
- **Action:** unit-test token refresh, biometric gating and router redirects; widget-test login and unlock.
- **Dependencies:** none.
- **Acceptance criteria:** `flutter test` covers at least the five states of the auth controller.

### MOB-06 · Low · No environment flavors or CI
- **Component:** delivery
- **Evidence:** only `API_URL` dart-define; no `android/app/src/{dev,prod}` flavors; no CI workflow.
- **Impact:** dev/staging/production builds rely on remembering the right define; no automated build.
- **Action:** add at least two flavors (dev, prod) and a CI job running analyze + test + a debug APK build.
- **Dependencies:** none.
- **Acceptance criteria:** `flutter build apk --flavor dev` and `prod` both work; CI is green.

### MOB-07 · Info · iOS cannot be built on this machine
- **Component:** delivery
- **Evidence:** the audit host is Linux; the guide itself says a Mac with Xcode is required.
- **Impact:** iOS remains unverified until a Mac is available.
- **Action:** plan a Mac or a cloud macOS CI runner before promising iOS.
- **Dependencies:** none.
- **Acceptance criteria:** an iOS build runs on a Mac or CI.

### MOB-08 · Info · Brand design is consistent with the web
- **Component:** UI
- **Evidence:** `lib/core/theme.dart` uses the same amber/charcoal/canvas/status colours as `construction-dashboard/tailwind.config.ts`, with large touch targets for site use.
- **Impact:** positive; keep it when building screens.
- **Action:** none.
- **Dependencies:** none.
