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
| `CLIENT` | projects of every linked client; stages, approved reports and signed documents; no budgets |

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
    amount: 125000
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

## 7. Super admin (platform)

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

## Scripts

| Script            | Purpose                          |
| ----------------- | -------------------------------- |
| `npm run dev`     | Start with hot reload (tsx)      |
| `npm run build`   | Compile TypeScript to `dist/`    |
| `npm start`       | Run the compiled server          |
| `npm run super:create` | Create a platform super admin |
| `npm run db:migrate` | `prisma migrate dev`          |
| `npm run db:generate`| `prisma generate`             |
| `npm run db:studio`  | Open Prisma Studio            |

## Layout

```
construction-api/
├── docker-compose.yml
├── scripts/
│   └── createSuperAdmin.ts      one-time platform admin creation
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│       ├── ..._init/
│       ├── ..._postgis_and_rls/
│       └── ...
└── src/
    ├── index.ts                 server entry point
    ├── context.ts               request context (user, ability, super admin)
    ├── abilities/
    │   ├── defineAbility.ts     role rules
    │   └── guard.ts             requireUser / forbid helpers
    ├── graphql/
    │   ├── typeDefs.ts          GraphQL schema
    │   └── resolvers/
    │       ├── index.ts         merged resolvers
    │       ├── auth.ts          auth and invitations
    │       ├── projects.ts      projects, tasks, totalBudget field
    │       ├── expenses.ts      addExpense single-action check
    │       ├── superAdmin.ts    platform dashboard and audit log
    │       └── health.ts        first test query
    └── lib/
        ├── prisma.ts            single Prisma client
        ├── auth.ts              token and password helpers
        ├── session.ts           refresh token rotation per device
        ├── mail.ts              SMTP or console mail during development
        ├── audit.ts             super admin guard and audit writer
        ├── invite.ts            invitation code helpers
        └── google.ts            Google ID token verification
```

## Next steps

1. Clients, documents, budgets and the document library, using the guard and
   `accessibleBy` in every resolver.
2. Upload link flow for photos and files.
3. Stages, tasks and progress reports with location verification.
4. Flutter mobile app and Nuxt dashboard.
