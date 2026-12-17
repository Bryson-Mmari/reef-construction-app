# Testing Audit

## 1. Checks executed in this audit

| Check | Command | Result |
|-------|---------|--------|
| API TypeScript compilation | `cd construction-api && npx tsc --noEmit` | **Pass** (exit 0, no output) |
| Flutter static analysis | `cd construction_app && flutter analyze` | **Pass** ("No issues found") |
| Flutter tests | `cd construction_app && flutter test` | **Pass** (1 test: counter smoke test) |
| API integration/unit tests | `npm test` (`dotenv -e .env.test -- vitest run`) | **Not run**, see below |
| Web build/dev/typecheck | `pnpm dev` / `pnpm build` | **Not run**, see below |
| Android build | `flutter build apk --debug` | **Not run** (an earlier attempt was cancelled by a server restart) |

### Why the API tests were not run

`construction-api/tests/setup.ts` truncates every table of the test database before
each run:

```ts
// Refusing to run on a database that is not named *_test
if (!dbName.endsWith('_test')) throw new Error(...)
await prisma.$executeRawUnsafe(`TRUNCATE TABLE ... RESTART IDENTITY CASCADE`);
```

The audit rules forbid executing tests that modify data, so the suite is documented
rather than executed. It is a safe design (it refuses to run on the development
database), but running it still destroys the test database contents.

### Why the web checks were not run

There is no `typecheck` or `test` script in `construction-dashboard/package.json`.
The dev server previously failed locally because pnpm had not approved the
`esbuild`/`vue-demi` build scripts and `@nuxtjs/tailwindcss` could not load. Fixing that
is an environment change outside this audit. `pnpm build` would also write build
artifacts.

## 2. Existing test inventory

| File | Lines | Covers |
|------|-------|--------|
| `tests/health.test.ts` | 15 | health query |
| `tests/isolation.test.ts` | 112 | one company cannot read another company's data |
| `tests/permissions.test.ts` | 298 | role matrix: project visibility, budgets, tasks, assignments, invitations, company-wide access |
| `tests/location.test.ts` | 135 | GPS distance, accuracy, mock location, clock checks |
| `tests/reportPdf.test.ts` | 136 | PDF report generation |
| `tests/flows.test.ts` | 445 | registration, login, invitations/joining, reports, and more |
| **Total** | **~1,141** | |

Helpers: `tests/helpers/factory.ts` (companies, users with `password123`, clients,
projects, stages, tasks) and `tests/helpers/server.ts` (Apollo `executeOperation`
without HTTP).

No coverage configuration exists (no `@vitest/coverage-v8` in `package.json`).

## 3. Findings

### TEST-01 · Medium · No CI pipeline runs any check
- **Component:** engineering process
- **Evidence:** no CI configuration in the repository (no `.github/`, `.gitlab-ci.yml`, etc.); all checks are manual.
- **Impact:** broken TypeScript, failing tests or a broken Flutter build can be merged unnoticed; quality depends on the developer remembering.
- **Action:** add a CI workflow running `tsc --noEmit`, `vitest run` against a disposable Postgres service, `flutter analyze`, `flutter test`, and the web typecheck once it exists.
- **Dependencies:** TEST-03, web typecheck.
- **Acceptance criteria:** every pull request runs the pipeline and cannot merge on failure.

### TEST-02 · Medium · No coverage measurement
- **Component:** API tests
- **Evidence:** no coverage package or threshold in `construction-api/package.json`.
- **Impact:** nobody knows which resolvers and security paths are untested.
- **Action:** enable Vitest coverage with a threshold (e.g. 60% statements to start) and report gaps.
- **Dependencies:** none.
- **Acceptance criteria:** coverage is reported in CI and the threshold is enforced.

### TEST-03 · Medium · The web app has no tests
- **Component:** web
- **Evidence:** no test dependency or script in `construction-dashboard/package.json`.
- **Impact:** the most permission-sensitive UI (role-aware tabs, super admin session gate) is unverified.
- **Action:** add `vue-tsc` typecheck plus Vitest component tests and one Playwright login/review flow.
- **Dependencies:** none.
- **Acceptance criteria:** typecheck and at least the login + review flow run in CI.

### TEST-04 · Medium · The mobile app has only the template test
- **Component:** mobile
- **Evidence:** `construction_app/test/widget_test.dart` tests the counter.
- **Impact:** the auth and unlock logic that will be written next has no safety net.
- **Action:** see MOB-05.
- **Dependencies:** none.
- **Acceptance criteria:** auth controller, token refresh and router redirects are unit-tested.

### TEST-05 · Low · Permission tests miss several sensitive areas
- **Component:** API tests
- **Evidence:** `permissions.test.ts` covers projects, budget visibility, task assignment and invitations; it does not cover file download by role, expense creation limits, document sign/reject transitions, team deactivation, or super-admin support sessions.
- **Impact:** exactly the paths with cross-tenant or financial risk are least covered.
- **Action:** add tests for each finding in SEC-03, API-01, API-08 and the super-admin session rules.
- **Dependencies:** none.
- **Acceptance criteria:** each High/Medium audit finding has a regression test.

### TEST-06 · Low · The API suite's current pass status is unknown
- **Component:** API tests
- **Evidence:** not executed in this audit (rules), and no CI result exists to cite.
- **Impact:** the tests may already be failing; nobody would know.
- **Action:** run them in CI on every change (TEST-01) and locally with `npm run test:db && npm test`.
- **Dependencies:** none.
- **Acceptance criteria:** a green CI run is linked for the current branch.

### TEST-07 · Low · No concurrency or load tests
- **Component:** API
- **Evidence:** no k6/artillery/autocannon setup; no parallel-request tests.
- **Impact:** the invitation race (API-08) and performance regressions (API-04, API-07) are invisible.
- **Action:** add parallel invitation joins and a simple load profile for the project page query.
- **Dependencies:** none.
- **Acceptance criteria:** the race test fails before the fix and passes after; a 100-user load test has documented p95 latency.

### TEST-08 · Info · The test setup is guarded against the dev database
- **Evidence:** `tests/setup.ts` refuses any database whose name does not end in `_test`.
- **Impact:** positive; keep this guard.
