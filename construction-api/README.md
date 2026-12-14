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

`.env` holds `DATABASE_URL`, `JWT_SECRET` and `PORT`. It is git-ignored; never commit it.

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
- Every authenticated request carries a JWT with `userId`, `companyId` and `role`, which
  `src/context.ts` resolves for the resolvers.

### Google sign-in

Set `GOOGLE_CLIENT_ID` in `.env` from the Google Cloud Console (APIs & Services →
Credentials → OAuth client ID). Tests that need a real Google ID token require a valid
client ID; the rest of the auth flow works without it.

### Test the flow

Run these in order in the Apollo explorer (or over HTTP). Keep the returned token for
the authenticated steps.

```graphql
mutation {
  registerCompany(input: {
    companyName: "Bryson Builders"
    firstName: "Test"
    lastName: "Engineer"
    phone: "0712345678"
    password: "password123"
  }) {
    token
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
  }) {
    token
    user { id firstName lastName role companyId }
  }
}
```

The worker's `companyId` must match the owner's. Log in with the worker's phone and
password, and reusing the same code must fail with an invalid/expired message.

## Scripts

| Script            | Purpose                          |
| ----------------- | -------------------------------- |
| `npm run dev`     | Start with hot reload (tsx)      |
| `npm run build`   | Compile TypeScript to `dist/`    |
| `npm start`       | Run the compiled server          |
| `npm run db:migrate` | `prisma migrate dev`          |
| `npm run db:generate`| `prisma generate`             |
| `npm run db:studio`  | Open Prisma Studio            |

## Layout

```
construction-api/
├── docker-compose.yml
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│       ├── ..._init/
│       └── ..._postgis_and_rls/
└── src/
    ├── index.ts                 server entry point
    ├── context.ts               request context (user, company, prisma)
    ├── graphql/
    │   ├── typeDefs.ts          GraphQL schema
    │   └── resolvers/
    │       ├── index.ts         merged resolvers
    │       └── health.ts        first test query
    └── lib/
        ├── prisma.ts            single Prisma client
        └── auth.ts              token and password helpers
```

## Next steps

1. Authentication: phone/password login, Google sign-in, invitation codes.
2. CASL permissions per role, enforced in every resolver.
3. Projects, clients, documents and budgets.
4. Stages, tasks and progress reports with location verification.
5. Flutter mobile app and Nuxt dashboard.
