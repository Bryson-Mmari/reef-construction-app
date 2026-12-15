# Construction Dashboard (Nuxt)

Web dashboard for the construction platform. It uses the same GraphQL API as the mobile app.

## Requirements

- Node.js 20+
- The API running locally (see `../construction-api`)

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` if your API is not on `http://localhost:4000`:

```bash
NUXT_PUBLIC_API_URL="http://localhost:4000"
```

Make sure the API allows the dashboard origin in `ALLOWED_ORIGINS` (for local dev, `http://localhost:3000`).

## Run

```bash
npm run dev
```

Open `http://localhost:3000/login`.

## What's included (part 1-3 of the guide)

- Brand theme (Tailwind) matching the mobile palette
- GraphQL client with access-token refresh
- Auth store (company session + super-admin session)
- Route guards (`auth`, `guest`, `super`)
- Login and join-with-code pages
- App layout with role-aware sidebar
- Company overview (`companyOverview` query + projects list)
- Projects list, new project form with site map picker, project detail (overview + stages/tasks)

The API also gained a `companyOverview` query used by the dashboard.

## Notes

- The dashboard is client-rendered (`ssr: false`) because it's a logged-in tool.
- The company access token stays in memory; the refresh token is stored in `localStorage` (see the guide for the hardening note).
- Money values are sent/received as strings to avoid precision loss.
