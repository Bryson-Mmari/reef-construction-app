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

`me` returns the token payload (`id`, `companyId`, `role`) when a valid
`Authorization: Bearer <token>` header is sent, and `null` otherwise.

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
