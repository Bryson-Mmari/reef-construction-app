# construction-api

Backend for the Reef construction tracking platform: Express + Apollo Server (GraphQL)
on top of PostgreSQL with PostGIS, accessed through Prisma.

## Requirements

- Node.js 20+
- Docker (for PostgreSQL + PostGIS)

## 1. Environment

```bash
cp .env.example .env
```

`.env` holds `DATABASE_URL`, `JWT_SECRET`, `SUPER_JWT_SECRET` and `PORT`, plus optional
`SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`/`MAIL_FROM` for super admin login codes.
It is git-ignored; never commit it. Give `SUPER_JWT_SECRET` a different random value from
`JWT_SECRET`.

File uploads use `STORAGE_DRIVER` (`local` by default), `LOCAL_UPLOAD_DIR`
(`./uploads`), `MAX_FILE_MB` (25) and `MAX_VIDEO_MB` (150). The upload folder is
git-ignored.

Push notifications use `PUSH_ENABLED` and `FIREBASE_SERVICE_ACCOUNT` (the path to the
Firebase service account JSON, kept in the git-ignored `secrets/` folder). While
developing without Firebase, leave `PUSH_ENABLED` false: notifications are still saved
and the in-app list works, only the push step is skipped.

## 2. Database

```bash
docker compose up -d        # or: docker-compose up -d
```

This builds and starts PostgreSQL 18 with PostGIS 3.7 (`Dockerfile.postgres`):

| Setting  | Value         |
| -------- | ------------- |
| Host     | `localhost`   |
| Port     | `5433`        |
| User     | `postgres`    |
| Password | `postgres`    |
| Database | `construction`|

Port `5433` is used on the host so the container can run beside any existing local
PostgreSQL on `5432`.

Apply the schema and migrations:

```bash
npx prisma migrate dev
npx prisma studio     # optional: browse the tables
```

### Migrations

- `init` — all tables and enums from the database design.
- `postgis_and_rls` — raw SQL that adds:
  - `Project.sitePoint` and `ProgressReport.capturePoint` geography points (SRID 4326)
    with GiST indexes, backfilled from `siteLat`/`siteLng` and `captureLat`/`captureLng`.
  - `app_company_id()` helper plus row-level security policies on every table that has a
    `companyId`, using the `app.company_id` setting.
- `stored_files` / `stored_file_rls` — the upload registry and its tenant-isolation
  policy.
- `reports_location_flags` — task priority/progress, report review fields, `Media.fileKey`
  and the report location flags.

Row-level security is a second lock behind the server-side company filter. The database
user in `.env` is the schema owner/superuser, which bypasses RLS; RLS applies when the API
connects with a non-owner application role (see the SQL migration for the `current_setting`
contract). Server resolvers must always filter by `ctx.user.companyId` regardless.

## 3. Run the API

```bash
npm run dev
```

Open http://localhost:4000/graphql and run:

```graphql
query {
  health
}
```

Expected: `{ "data": { "health": "Construction API is running" } }`.

The plain HTTP health address for hosts and uptime monitors is
`GET /healthz`, which returns `{ "ok": true }` when the database answers, and `503`
otherwise.

`me` returns the logged-in user when a valid `Authorization: Bearer <token>` header is
sent, and `null` otherwise.

## 4. Authentication

Authentication follows the auth guide:

- The first user registers a company with `registerCompany` and becomes its `OWNER`.
- Staff log in with phone and password (`login`) or Google (`loginWithGoogle`).
- Owners and engineers create short invitation codes (`createInvitation`); only the
  SHA-256 hash of the code is stored. New people join with `joinWithCode`, and can
  optionally be scoped to one project.
- Every authenticated request carries a JWT with `userId`, `companyId`, `role` and a
  `companyWide` hint. `src/context.ts` reloads the user from the database and builds the
  CASL ability for each request (see section 5).

### Google sign-in

Set `GOOGLE_CLIENT_ID` in `.env` from the Google Cloud Console (APIs & Services →
Credentials → OAuth client ID). Tests that need a real Google ID token require a valid
client ID; the rest of the auth flow works without it.

### Test the flow

Run these in order in the Apollo explorer (or over HTTP). Every login method also needs
a device, so the app can rotate tokens and list sessions:

```graphql
mutation {
  registerCompany(input: {
    companyName: "Bryson Builders"
    firstName: "Test"
    lastName: "Engineer"
    phone: "0712345678"
    password: "password123"
  }, device: { deviceId: "phone-uuid", deviceName: "Tecno Spark 10" }) {
    token
    refreshToken
    user { id firstName lastName role companyId }
  }
}
```

Add `Authorization: Bearer <token>`, then:

```graphql
query { me { id firstName lastName role companyId } }
```

Create an invitation as the owner:

```graphql
mutation {
  createInvitation(input: { role: WORKER, daysValid: 3 }) {
    code role expiresAt
  }
}
```

Remove the header and join as a new worker (using the returned code):

```graphql
mutation {
  joinWithCode(input: {
    code: "PASTE-CODE-HERE"
    firstName: "Test"
    lastName: "Worker"
    phone: "0755000111"
    password: "worker12345"
    device: { deviceId: "worker-phone-uuid", deviceName: "Tecno Spark 10" }
  }) {
    token
    refreshToken
    user { id firstName lastName role companyId }
  }
}
```

The worker's `companyId` must match the owner's. Log in with the worker's phone and
password, and reusing the same code must fail with an invalid/expired message.

### Sessions and refresh tokens

Access tokens live for 15 minutes. The app keeps the returned `refreshToken` and uses it
to get a new pair when a request comes back unauthenticated:

```graphql
mutation {
  refreshSession(
    refreshToken: "PASTE-REFRESH-TOKEN"
    device: { deviceId: "phone-uuid", deviceName: "Tecno Spark 10" }
  ) {
    token
    refreshToken
    user { id role }
  }
}
```

Refresh tokens rotate: the old one is retired and any reuse revokes the whole device
session, so a stolen token cannot be replayed. A refresh token only works with the
device that created it. Users can review and remove devices:

```graphql
query { mySessions { id deviceName lastUsedAt createdAt } }

mutation { revokeSession(id: "SESSION-ID") }
mutation { logout(refreshToken: "PASTE-REFRESH-TOKEN") }
mutation { logoutAllDevices }
```

The app stores the refresh token in the OS keystore/keychain and may unlock it with
Face ID or a fingerprint before calling `refreshSession`; the API itself never sees
biometrics.


## 5. Permissions (CASL)

Every request builds a CASL ability from the database, so role changes, deactivation,
project assignments and company-wide access take effect on the next request without
issuing a new token. The JWT still carries `userId`, `companyId`, `role` and a
`companyWide` hint, but `src/context.ts` reloads the user and ignores the hints for
permission decisions.

Rules live in `src/abilities/defineAbility.ts`:

| Role | Access |
| --- | --- |
| `OWNER` | everything in the company |
| `ACCOUNTANT` with company-wide access | all company projects, budgets and expenses |
| `ACCOUNTANT` | assigned projects, budgets and expenses |
| `ENGINEER` | assigned projects: documents, stages, budget lines; can invite into them |
| `SUPERVISOR` | assigned projects: tasks and reports; no budget amounts |
| `WORKER` | own tasks and reports; no budget amounts |
| `CLIENT` | projects of every linked client; stages, approved reports and sent or signed documents; no budgets |

List resolvers filter with `accessibleBy`, and single actions use `ability.can` (see
`src/abilities/guard.ts`, `src/graphql/resolvers/projects.ts` and `expenses.ts`). Every
rule includes the company ID, so no role can read across companies. `Project.totalBudget`
is nullable and returns `null` for supervisors, workers and clients.

```graphql
query {
  projects { id name totalBudget }
  tasks { id title status projectId }
}
```

Owners can let an accountant see the whole company, and accountants can record expenses:

```graphql
mutation {
  setCompanyWideAccess(userId: "ACCOUNTANT-USER-ID", enabled: true) {
    id companyWideAccess
  }
}

mutation {
  addExpense(input: {
    projectId: "PROJECT-ID"
    amount: "125000"
    description: "Cement"
    spentOn: "2026-12-14"
  }) { id projectId amount }
}
```

Engineers can only invite into projects they are assigned to, and only owners can
cancel invitations under the current rules.

## 6. Clients and client logins

A client login is linked to one or more client records through `ClientUser`, so one
person can represent several clients (for example an office and a private home) with a
single account. `User.clientId` no longer exists; the migration copied existing values
into `ClientUser` before dropping the column. Links are read on every request, so
deactivating one takes effect immediately.

Client invitations must name the client record:

```graphql
mutation {
  createInvitation(input: { role: CLIENT, clientId: "CLIENT-ID" }) {
    id code
  }
}
```

A new person joins with the code through `joinWithCode` and is linked automatically. An
existing person logs in and accepts further client codes with `acceptInvitation`:

```graphql
mutation { acceptInvitation(code: "CODE") { id firstName lastName } }
```

Owners and engineers remove only one link, keeping the person's other clients, and the
row is deactivated instead of deleted:

```graphql
mutation {
  unlinkClientUser(userId: "USER-ID", clientId: "CLIENT-ID")
}
```

`projects` returns the projects of every active link, which the app groups by client
name.

## 7. Clients, projects, budgets and documents

Money is stored as `Decimal` and sent as a string, so values are exact: `totalBudget`,
`plannedAmount`, `spentAmount` and `remaining` are all strings. `Project.totalBudget`
and `spentTotal` are `null` for supervisors, workers and clients.

### Clients

Owners and engineers create and edit clients. Owners, engineers, company-wide
accountants and linked client logins can read them.

```graphql
query { clients(search: "acme") { id type name phone projectCount } }

mutation {
  createClient(input: {
    type: COMPANY
    name: "Acme Holdings"
    phone: "+255700000001"
    email: "office@acme.example"
    address: "Dar es Salaam"
  }) { id name }
}
```

### Projects and members

Creating a project adds the creator as a member, so an engineer can see their own
projects immediately. The project client must belong to the same company.

```graphql
mutation {
  createProject(input: {
    clientId: "CLIENT-ID"
    name: "Acme House"
    type: HOUSE
    siteLat: -6.7924
    siteLng: 39.2083
    siteRadiusM: 250
    totalBudget: "10000000.00"
    startDate: "2026-12-15"
    endDate: "2027-06-30"
  }) {
    id phase totalBudget spentTotal progressPercent
    client { id name }
    members { role user { id firstName lastName } }
  }
}
```

`changeProjectPhase` moves one phase at a time. Moving to `CONSTRUCTION` requires a
current signed `CONTRACT` document. Owners and engineers add or remove members:

```graphql
mutation { addProjectMember(projectId: "PROJECT-ID", userId: "USER-ID") { id role user { id } } }
mutation { removeProjectMember(projectId: "PROJECT-ID", userId: "USER-ID") }
```

### Budget lines, changes and expenses

Planned lines may not add up to more than the project's total budget. Every change
keeps the old amount and a required reason.

```graphql
mutation {
  createBudgetLine(input: {
    projectId: "PROJECT-ID"
    category: "materials"
    description: "Cement and sand"
    plannedAmount: "3000000"
  }) { id plannedAmount spentAmount remaining }
}

query {
  budgetSummary(projectId: "PROJECT-ID") {
    totalBudget totalPlanned totalSpent unallocated
    lines { id category plannedAmount spentAmount remaining }
  }
}

mutation {
  changeBudgetLine(id: "LINE-ID", newAmount: "3500000", reason: "Extra cement") {
    id plannedAmount
  }
}
```

An expense linked to a line counts towards its spending. Overspending is allowed,
because real sites overspend; the summary simply shows a negative remaining amount.

```graphql
mutation {
  addExpense(input: {
    projectId: "PROJECT-ID"
    budgetLineId: "LINE-ID"
    amount: "1250.50"
    description: "Cement delivery"
    receiptUrl: "COMPANY-ID/PROJECT-ID/receipts/UUID.pdf"
    spentOn: "2026-12-16T09:00:00.000Z"
  }) { id amount description }
}

query { expenses(projectId: "PROJECT-ID", skip: 0, take: 50) { id amount spentOn } }
```

### Documents and signing

Uploading the same title and category again creates the next version and retires the
old one. A signed document cannot be replaced.

```graphql
mutation {
  uploadDocument(input: {
    projectId: "PROJECT-ID"
    category: CONTRACT
    title: "Main contract"
    fileUrl: "COMPANY-ID/PROJECT-ID/documents/UUID.pdf"
  }) { id version status isCurrent }
}

query {
  documents(projectId: "PROJECT-ID", category: CONTRACT, includeOld: false) {
    id title version status isCurrent signedAt
  }
}

mutation { changeDocumentStatus(id: "DOCUMENT-ID", status: SENT) { id status } }
mutation { changeDocumentStatus(id: "DOCUMENT-ID", status: SIGNED) { id status signedAt } }
```

Staff move a document from `DRAFT` to `SENT`. A linked client can see sent and signed
documents, then sign or reject the sent one; clients never see drafts. The `fileUrl`
value is the storage key returned by the upload endpoint, described in the next
section.

## 8. File storage

Files go to `POST /files/upload` as multipart form data, separate from GraphQL. The
server checks the login, the project permission, the real file content and the size,
then stores the file through a driver and returns a storage key.

| Field       | Value                                              |
| ----------- | -------------------------------------------------- |
| `file`      | the file itself                                    |
| `kind`      | `document`, `receipt`, `photo` or `video`          |
| `projectId` | the project the file belongs to                    |

```bash
curl -X POST http://localhost:4000/files/upload \
  -H "Authorization: Bearer TOKEN" \
  -F "kind=document" \
  -F "projectId=PROJECT-ID" \
  -F "file=@contract.pdf"
```

The response holds the key:

```json
{ "fileUrl": "COMPANY-ID/PROJECT-ID/documents/UUID.pdf", "contentType": "application/pdf", "sizeBytes": 41234 }
```

Send that key as `fileUrl` in `uploadDocument` or as `receiptUrl` in `addExpense`.
The API rejects a key that belongs to another project or company:

```graphql
mutation {
  uploadDocument(input: {
    projectId: "PROJECT-ID"
    category: CONTRACT
    title: "Main contract"
    fileUrl: "COMPANY-ID/PROJECT-ID/documents/UUID.pdf"
  }) { id fileUrl status }
}
```

Open a file through the download endpoint with the same login token. Files are never
public:

```bash
curl "http://localhost:4000/files/download?key=COMPANY-ID/PROJECT-ID/documents/UUID.pdf" \
  -H "Authorization: Bearer TOKEN" \
  --output contract.pdf
```

Downloads use the project read rules, so a client can open files of their projects, a
worker only files of projects they belong to, and another company always gets `404`.
The stored key contains random UUIDs, and the local driver refuses keys that escape the
upload folder. File types are detected from content: a renamed text file is refused.

The database keeps one `StoredFile` row per upload with its company, project, key, kind
and driver. Because the row stores a key rather than a full address, moving to cloud
storage later needs no document, expense or report changes. The S3 driver and migration
script are described in `DOCS/File Storage Guide Local Now, Cloud Later.md`; while the
API is local, back up the `uploads` folder with the database.

## 9. Stages, tasks and progress reports

A project's work is split into stages (foundation, walls, roofing and finishing), and
each stage has tasks. Owners and engineers create stages; owners, engineers and
supervisors create tasks and assign them to project members. Tasks can only be added
once the project is in `CONSTRUCTION` or `HANDOVER`.

```graphql
mutation {
  createStage(input: { projectId: "PROJECT-ID", name: "Foundation" }) {
    id position status taskCount doneCount
  }
}

mutation {
  createTask(input: {
    stageId: "STAGE-ID"
    title: "Pour the foundation"
    assigneeId: "WORKER-ID"
    priority: 1
    dueDate: "2026-12-20"
  }) { id priority progressPercent assignee { id firstName } reportCount }
}
```

`priority` is `1` high, `2` normal and `3` low. `assignTask` changes the assignee and
`updateTaskStatus` moves the status; only a manager can mark a task `DONE`. A stage
cannot be marked `DONE` while it still has open tasks.

### Submitting a report

Workers upload photos or videos first, then send a report with the returned keys. The
phone supplies the capture time, position, accuracy and mock-location flag. Every report
needs an app-generated `clientReportId`, so retries do not create duplicates.

```graphql
mutation {
  submitReport(input: {
    clientReportId: "phone-generated-random-id"
    taskId: "TASK-ID"
    notes: "Foundation poured"
    capturedAt: "2026-12-14T09:00:00.000Z"
    lat: -6.7924
    lng: 39.2083
    accuracyM: 5
    progressPercent: 30
    media: [{
      type: PHOTO
      fileKey: "COMPANY-ID/PROJECT-ID/photos/UUID.jpg"
      capturedAt: "2026-12-14T09:00:00.000Z"
      lat: -6.7924
      lng: 39.2083
    }]
  }) {
    id locationVerified flags distanceFromSite status
    media { type fileKey capturedAt }
  }
}
```

The server compares the position with the project site using PostGIS. A report is
verified only when it has no flags. Flags never reject a report; they warn the reviewer:

| Flag               | Meaning                                                |
| ------------------ | ------------------------------------------------------ |
| `OUTSIDE_RADIUS`   | capture point is beyond the project radius             |
| `MOCK_LOCATION`    | the phone reported a mocked position                   |
| `POOR_ACCURACY`    | GPS accuracy is worse than 100 metres                  |
| `OLD_CAPTURE`      | capture time is more than 48 hours before upload       |
| `CLOCK_MISMATCH`   | capture time is more than 10 minutes in the future     |
| `NO_LOCATION`      | the report has no coordinates                          |

### Reviewing and reading reports

```graphql
query {
  reports(projectId: "PROJECT-ID", onlyUnverified: true) {
    id flags distanceFromSite locationVerified status
    author { firstName lastName }
    media { type fileKey }
  }
}

mutation {
  reviewReport(id: "REPORT-ID", approve: true, note: "Visited the site") {
    id status reviewNote reviewedAt
  }
}
```

Rejections always need a note, and so does approving an unverified report. An approved
report with `progressPercent` updates the task's progress. Project `progressPercent` is
the average task progress.

Supervisors and engineers see reports for their projects; workers see only their own.
Clients see approved reports only, with coordinates, distance and flags hidden. Another
company never sees them.

## 10. Notifications

Each important event saves one `Notification` row per person, so the in-app list and
unread count work even when push fails, and then sends a Firebase push to each of the
person's registered phones. The event triggers are: a task assigned, a report submitted
(or submitted unverified), a report reviewed, a document sent/signed/rejected, a project
phase changed, an invitation accepted, a budget line crossing its plan, and an overdue
task. The overdue job runs at minute 5 of every hour and marks the task `DELAYED`; a
daily job removes read notifications after 90 days and any after 180 days.

```graphql
query {
  notifications(unreadOnly: true, take: 20) {
    items { id type title body projectId targetType targetId readAt createdAt }
    unreadCount
  }
  notificationSettings { type push }
}

mutation {
  registerDevice(deviceId: "phone-id", token: "firebase-token", platform: "android")
  markNotificationRead(id: "NOTIFICATION-ID")
  setNotificationSetting(type: REPORT_SUBMITTED, push: false)
}
```

Muting a type only stops the push; the item still appears in the list. Logging out
removes that device's token, and `logoutAllDevices` removes all of the user's tokens.
A notification problem never makes the main action fail: `notify` catches its own
errors and `notifyLater` does not delay the response.

## 11. Super admin (platform)

Super admins live in their own table with no company, so a normal user can never become
one through the normal user table. They sign in with `superLogin` against
`SUPER_JWT_SECRET`, which must be different from `JWT_SECRET`, and send the returned
token in the `x-super-authorization` header. Normal requests never accept it, and super
admin queries never accept a normal token.

Create the first super admin once, with the one-time script:

```bash
npm run super:create -- Bryson YourLastName you@example.com a-long-strong-password
```

Signing in takes two steps. The password step emails a six-digit code instead of
returning a token:

```graphql
mutation {
  superLogin(email: "you@example.com", password: "a-long-strong-password") {
    loginId
    message
  }
}

mutation {
  superVerifyCode(loginId: "LOGIN-ID", code: "123456") {
    token
    firstName
    lastName
  }
}
```

The code is hashed in the database, expires in 10 minutes, can be used once, and is
locked after five wrong attempts. Both steps are audited. During local development,
leave `SMTP_HOST` empty and the code is printed to the server console with nodemailer's
JSON transport; set the SMTP variables to send real mail.

The platform API:

```graphql
query {
  platformOverview {
    totalCompanies activeCompanies totalUsers totalProjects activeProjects
    reportsToday newCompaniesThisMonth
    recentActivity { id action createdAt }
  }
  companies(search: "acme") { id name isActive userCount projectCount }
  companyDetail(companyId: "COMPANY-ID", reason: "Customer support") {
    id name isActive sessionId
    users { id firstName lastName role }
    projects { id name }
  }
  auditLogs(companyId: "COMPANY-ID") { id action companyId targetId ipAddress createdAt }
}
```

`companyDetail` opens a one-hour support session; all detailed reads and every change
are tied to that company and written to the audit log. Changes require a reason and log
the old and new values:

```graphql
mutation {
  setCompanyActive(companyId: "COMPANY-ID", active: false, reason: "Unpaid invoice") {
    id name isActive
  }
}
```

Suspending a company blocks its users from logging in, and existing tokens stop working
on the next request because the context reloads the company status. The audit log has no
edit or delete mutation; keep it append-only and use a database user without DELETE
rights in production.

## 12. Security

`NODE_ENV` switches the strict mode on: in production the API sends helmet
security headers, hides schema introspection and Apollo stack traces, and masks
unexpected errors as `Something went wrong`. Browsers may call the API only from
the comma-separated `ALLOWED_ORIGINS`; mobile apps send no `Origin` header and are
allowed. `TRUST_PROXY` must be `1` behind one proxy (or the real number), or every
user shares one address and one rate limit.

Limits are layered: 300 requests a minute per address, 60 uploads per 10 minutes,
and very small budgets for guessable operations (`login`, `registerCompany`,
`joinWithCode`, `refreshSession`, `superLogin`, `superVerifyCode` and the rest in
`src/security/operationLimit.ts`). Queries deeper than 8 levels are refused.
After 10 wrong passwords one account locks for 15 minutes, even from another
address, and the most common passwords are refused at registration.

In test mode (`NODE_ENV=test`) the limiters are skipped so the suites can run.

## 13. PDF progress reports

An engineer downloads a progress report as a PDF, with the company header,
project summary, stages and tasks, approved reports with photos, and the budget
for the roles that may see money. Clients get a version without budget,
coordinates or verification flags.

```bash
curl -H "Authorization: Bearer TOKEN" \
  "http://localhost:4000/reports/project/PROJECT_ID/pdf?from=2026-12-01&to=2026-12-31" \
  -o report.pdf
```

The optional `from`/`to` dates filter reports by capture date. A caller who
cannot read the project gets the usual not found answer. The PDF is also
available inside the API:

```graphql
mutation {
  saveReportAsDocument(projectId: "PROJECT-ID") { id title fileUrl status }
}
```

That stores the PDF through the storage layer and adds it to the document
library as an `OTHER` document in `DRAFT`, so it can be sent and signed like any
other document.

## Deployment

The full checklist, backups, release routine and cost notes are in
`DOCS/Deployment Guide Managed PostgreSQL and Hosting.md`. The short version:

- Three places: local, staging and production. Each has its own database, secrets and
  Firebase settings; only the environment values differ.
- Use a managed PostgreSQL that supports PostGIS. Put `sslmode=require` on a cloud
  `DATABASE_URL`, and keep `prisma migrate dev` for local work only.
- Generate secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- The API ships as a container:

```bash
docker build -t construction-api .
docker run --env-file .env -p 4000:4000 construction-api
```

`npm run build` now runs `prisma generate` first, `npm start` runs the compiled server,
and `npm run migrate:deploy` applies saved migrations. The image runs the migrations
and then the API. Set the host's health check to `/healthz`.
- With `STORAGE_DRIVER=local`, uploaded files must live on a persistent volume (or move
  to cloud storage first), and they need their own backup.
- Keep `NODE_ENV=production`, `ALLOWED_ORIGINS` and `TRUST_PROXY` right on the host.
- Back up the database daily, practise one restore, and watch uptime, errors and logs.
  Error reporting to Sentry is described in the deployment guide and can be added when
  you have an account.

## Testing

The tests call the real GraphQL server in memory against a separate PostgreSQL test
database, so they never touch development data. They cover company isolation, role
permissions, the location check and the main flows.

```bash
# once: create the test database with PostGIS
docker exec reef-construction-postgres psql -U postgres -c "CREATE DATABASE construction_test"
docker exec reef-construction-postgres psql -U postgres -d construction_test -c "CREATE EXTENSION IF NOT EXISTS postgis"

# once: create .env.test with its own DATABASE_URL (construction_test),
# JWT secrets, STORAGE_DRIVER, LOCAL_UPLOAD_DIR and PUSH_ENABLED=false
cp .env.example .env.test

npm run test:db   # apply migrations to the test database
npm test
```

`.env.test` points `DATABASE_URL` at a database whose name ends in `_test`. The setup
file refuses to run on anything else, and truncates every table before each test file.
Use `npm run test:watch` while developing, or `npm test -- tests/location.test.ts` for
one file.

## Scripts

| Script            | Purpose                          |
| ----------------- | -------------------------------- |
| `npm run dev`     | Start with hot reload (tsx)      |
| `npm run build`   | Compile TypeScript to `dist/`    |
| `npm start`       | Run the compiled server          |
| `npm test`        | Run the automated tests          |
| `npm run test:watch` | Rerun the tests on save      |
| `npm run test:db` | Apply migrations to the test database |
| `npm run super:create` | Create a platform super admin |
| `npm run job:overdue` | Run the overdue-task job once by hand |
| `npm run db:migrate` | `prisma migrate dev`          |
| `npm run db:generate`| `prisma generate`             |
| `npm run db:studio`  | Open Prisma Studio            |

## Layout

```
construction-api/
├── docker-compose.yml
├── Dockerfile                   API image for hosting
├── .dockerignore
├── vitest.config.ts             test runner configuration
├── tests/
│   ├── setup.ts                 test database guard and table clearing
│   ├── helpers/
│   │   ├── server.ts            in-memory GraphQL caller
│   │   └── factory.ts           test data factories
│   ├── health.test.ts
│   ├── isolation.test.ts        company isolation
│   ├── permissions.test.ts      role permissions
│   ├── location.test.ts         distance and location flags
│   └── flows.test.ts            signing, reports, review, invitations
├── scripts/
│   ├── createSuperAdmin.ts      one-time platform admin creation
│   └── runOverdueJob.ts         run the overdue job once by hand
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│       ├── ..._init/
│       ├── ..._postgis_and_rls/
│       └── ...
└── src/
    ├── index.ts                 server entry point
    ├── context.ts               request context (user, ability, super admin)
    ├── routes/
    │   ├── files.ts             upload and download REST endpoints
    │   └── reports.ts           PDF progress report download
    ├── reports/
    │   ├── loadReportData.ts    gathers a project's report data
    │   ├── photos.ts            resize report photos and the logo
    │   └── buildPdf.ts          draws the PDF
    ├── security/
    │   ├── headers.ts           helmet headers and the CORS allow list
    │   ├── limits.ts            express rate limiters
    │   └── operationLimit.ts    per-operation limits for sensitive calls
    ├── notifications/
    │   ├── notify.ts            saves notifications and sends push
    │   ├── push.ts              Firebase sender and dead-token cleanup
    │   └── audience.ts          who to tell for a project event
    ├── jobs/
    │   └── overdue.ts           hourly overdue reminders and daily cleanup
    ├── storage/
    │   ├── index.ts             picks the driver from STORAGE_DRIVER
    │   ├── types.ts             StorageDriver interface
    │   ├── local.ts             local disk driver
    │   ├── s3.ts                cloud driver (stub until the move)
    │   ├── rules.ts             kind, size and content checks
    │   └── check.ts             key belongs to this project
    ├── abilities/
    │   ├── defineAbility.ts     role rules
    │   └── guard.ts             requireUser / forbid helpers
    ├── graphql/
    │   ├── typeDefs.ts          GraphQL schema
    │   └── resolvers/
    │       ├── index.ts         merged resolvers
    │       ├── auth.ts          auth and invitations
    │       ├── clients.ts       client records and project counts
    │       ├── projects.ts      projects, members, phases and fields
    │       ├── budget.ts        budget lines, changes and summary
    │       ├── expenses.ts      expenses per project
    │       ├── documents.ts     document versions, signing and saved reports
    │       ├── stages.ts        stages, tasks and assignments
    │       ├── reports.ts       report submission, review and reads
    │       ├── notifications.ts in-app list, devices and settings
    │       ├── superAdmin.ts    platform dashboard and audit log
    │       └── health.ts        first test query
    └── lib/
        ├── prisma.ts            single Prisma client
        ├── auth.ts              token and password helpers
        ├── session.ts           refresh token rotation per device
        ├── mail.ts              SMTP or console mail during development
        ├── money.ts             Decimal parsing and amount checks
        ├── projectAccess.ts     project visibility check for actions
        ├── geo.ts               PostGIS distance helper
        ├── locationCheck.ts     report verification flags
        ├── audit.ts             super admin guard and audit writer
        ├── invite.ts            invitation code helpers
        ├── names.ts             first and last name display helper
        └── google.ts            Google ID token verification
```

## Next steps

1. Flutter mobile app screens for login, projects, tasks, the camera, the review
   queue, notifications (`firebase_messaging`, the bell icon and the settings
   switches), and the PDF report download.
2. Nuxt dashboard, including the super admin section.
3. Cloud storage move with the S3 driver and `scripts/migrateFilesToCloud.ts` from the
   file storage guide.
4. Deployment: server, managed PostgreSQL with PostGIS, HTTPS, backups and logging
   (`DOCS/Deployment Guide Managed PostgreSQL and Hosting.md`).
