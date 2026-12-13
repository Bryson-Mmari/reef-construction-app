# Reef Construction App

A multi-company construction site tracking platform. Companies manage projects from
planning to handover, engineers assign stages and tasks, workers submit location-verified
progress reports, and clients get a read-only view of their projects.

## Repository layout

```
.
├── Construction Site Tracking App Plan.pdf          # product plan
├── Construction App Prisma Database Schema.pdf      # database design
├── Backend Setup Node, Express, TypeScript, Apollo, Prisma.pdf
└── construction-api/                                # backend (Node/Express/Apollo/Prisma)
    ├── docker-compose.yml                           # PostgreSQL 18 + PostGIS
    ├── Dockerfile.postgres                          # PostGIS image built on postgres:18
    ├── prisma/
    │   ├── schema.prisma
    │   └── migrations/                              # includes PostGIS + RLS SQL
    └── src/                                         # Express + Apollo Server (TypeScript)
```

## Stack

| Layer    | Technology                                          |
| -------- | --------------------------------------------------- |
| Backend  | Node.js, Express, Apollo Server, TypeScript         |
| API      | GraphQL                                             |
| Database | PostgreSQL 18 with PostGIS, Prisma ORM              |
| Auth     | JWT + bcrypt                                        |

## Branches

| Branch                             | Work                                            |
| ---------------------------------- | ----------------------------------------------- |
| `main`                             | Integration branch                              |
| `db/postgres-postgis-prisma`       | Docker PostGIS, Prisma schema and migrations    |
| `backend/express-apollo-graphql`   | Express + TypeScript + Apollo Server setup      |

## Quick start

```bash
cd construction-api
cp .env.example .env        # adjust secrets if needed
npm install
docker compose up -d        # PostgreSQL + PostGIS on localhost:5433
npx prisma migrate dev      # apply schema, PostGIS and RLS migrations
npm run dev                 # http://localhost:4000/graphql
```

Then run the first query:

```graphql
query {
  health
}
```

Detailed setup notes live in [`construction-api/README.md`](construction-api/README.md).
