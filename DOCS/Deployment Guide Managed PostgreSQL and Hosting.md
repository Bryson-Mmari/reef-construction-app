# Deployment Guide: Managed PostgreSQL and Hosting

This guide puts the construction API online, with a PostgreSQL database you can reach from anywhere, while you keep developing on your own computer. It covers the environments, the managed database, hosting the API, secrets, HTTPS, backups and monitoring. Part one covers the plan, the database and the first deployment. Part two covers safety, backups, updates and costs.

## 1. The plan in one picture

There are three separate places, each with its own database and secrets.

- **Local**: your computer. A database on your machine, or a free cloud database used only by you. You write code here and run tests here.
- **Staging**: a small online copy for testing with your friend the engineer, using fake or test data. It uses its own database.
- **Production**: the real system with real company data. Only tested code reaches it, and only you can change it.

The code is the same in all three. Only the environment settings differ, which is why secrets live in environment variables and never in the code.

The path of a change is simple. You change code locally, the tests pass, you push to Git, and the host builds and starts the new version, first on staging, then on production.

## 2. Why a managed PostgreSQL

Firebase's databases are a different kind of database from the one this backend uses, so we keep PostgreSQL and rent it as a service. A managed database gives you automatic backups, security updates, a connection address that works from anywhere, and no server for you to look after.

The database must support the PostGIS extension, because the location check depends on it. Good options that support it:

| Provider | Good for | Notes |
| --- | --- | --- |
| Supabase | Starting out | PostGIS is available as an extension, free tier for development |
| Neon | Development and staging | PostgreSQL with branching, PostGIS supported |
| Railway | Simple all-in-one | Database and API hosting together, pay for use |
| Render | Simple hosting | Managed PostgreSQL plus web services |
| Google Cloud SQL | Later, larger scale | Fits well with Firebase, costs more |

Free tiers change often and sometimes pause unused databases, so check each provider's current limits before choosing. A sensible path is a free tier for local and staging, and a paid plan with daily backups for production.

Choose a data centre region close to your users. For Tanzania, the nearest regions are usually in Europe or in the Middle East, or in South Africa where a provider offers it. Closer means faster. Check each provider's region list.

## 3. Environments and settings

Keep one settings file per place, never committed to Git.

```text
.env              local development
.env.test         automated tests
```

Staging and production settings live in the hosting platform's settings page as environment variables, not in files. The full list the API needs is below. Each place gets its own values, and secrets are never reused between places.

```bash
NODE_ENV="production"
PORT=4000
DATABASE_URL="postgresql://user:password@host:5432/dbname?sslmode=require"
JWT_SECRET="long-random-value-1"
SUPER_JWT_SECRET="long-random-value-2"
ALLOWED_ORIGINS="https://app.yourdomain.com,https://admin.yourdomain.com"
TRUST_PROXY="1"
STORAGE_DRIVER="local"
LOCAL_UPLOAD_DIR="/data/uploads"
MAX_FILE_MB=25
MAX_VIDEO_MB=150
PUSH_ENABLED="true"
FIREBASE_SERVICE_ACCOUNT="/secrets/firebase-service-account.json"
GOOGLE_CLIENT_ID="your-google-client-id"
SMTP_HOST="smtp.example.com"
SMTP_PORT=587
SMTP_USER="your-smtp-user"
SMTP_PASS="your-smtp-password"
MAIL_FROM="Construction App <no-reply@yourdomain.com>"
```

Generate each secret with a long random value. This command prints one.

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Use different values for the access token secret and the super admin secret, and different values again for staging and production.

A note on files. While `STORAGE_DRIVER` is `local`, uploaded files live on the API server's disk. Many hosting platforms wipe the disk on every new version unless you attach a persistent volume. So on a platform without a persistent disk, move to cloud storage before you launch, using the migration guide you already have, or attach a volume at the upload path and back it up.

## 4. Work locally against the cloud database

You can point your local project at a cloud database, which is what you described. Do this only for a development or staging database, never for production.

1. Create the database at your provider, for example a project called construction-dev.
2. Enable PostGIS. At Supabase and Neon, run this in the SQL editor.

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
```

3. Copy the connection address from the provider. Choose the direct connection for migrations. Providers also offer a pooled address for the running app, which handles many connections better.
4. Put it in your local `.env` as `DATABASE_URL`, adding `sslmode=require` at the end if it is not there.
5. Create the tables.

```bash
npx prisma migrate deploy
```

6. Start the API with `npm run dev`. It now reads and writes the cloud database, and you can open the same data from any computer that has the connection address.

Two safe habits apply here. Use `prisma migrate dev` only against your own development database, because it can reset data when it detects a mismatch. Use `prisma migrate deploy` for staging and production, because it only applies saved migrations and never resets anything.

## 5. Prepare the API for hosting

The API runs on Node and needs to be built and started the same way everywhere. Three small changes make that smooth.

First, the build and start scripts. In `package.json`.

```json
{
  "scripts": {
    "build": "prisma generate && tsc",
    "start": "node dist/index.js",
    "migrate:deploy": "prisma migrate deploy"
  },
  "engines": { "node": ">=20" }
}
```

Second, a health check address, so the host knows the API is alive. Add this to `src/index.ts` before the GraphQL route.

```ts
app.get('/healthz', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});
```

Third, a clean shutdown, so a new version replaces the old one without cutting requests in half.

```ts
const server = app.listen(port, () => console.log(`API ready on ${port}`));

const stop = async () => {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
```

Also confirm that `tsconfig.json` copies nothing odd. The compiled code goes to the `dist` folder, and the Prisma client is generated during the build, which the build script above does.

## 6. A container file

A container packages the API so it runs the same on any host. Create a file named `Dockerfile` in the project root.

```dockerfile
FROM node:20-slim AS build
WORKDIR /app
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
USER node
EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
```

The last line applies any new database migrations and then starts the API. This is convenient for a single copy of the API. If you later run several copies, run the migration as a separate step before the new version starts, so two copies never migrate at the same moment.

Create `.dockerignore` so secrets and junk never go into the image.

```text
node_modules
dist
.env
.env.test
uploads
uploads-test
secrets
.git
tests
```

The `prisma` command must be available in the final image. Since it is a development package, move `prisma` from the development packages to the normal packages in `package.json`, or run migrations from your build step instead.

```bash
npm install prisma
```

This moves it into the normal dependencies.

## 7. Host the API

The same container runs on many platforms. Railway and Render are the easiest to start with, and both deploy directly from a Git repository. The steps are nearly the same.

1. Put the project in a private Git repository, for example on GitHub. Confirm that `.env`, `secrets` and `uploads` are in `.gitignore`.
2. In the hosting platform, create a new web service from that repository. It finds the Dockerfile and builds it.
3. Open the service settings and add every environment variable from section 3, with the production values.
4. Set the health check path to `/healthz`.
5. Deploy. The first build takes a few minutes. The logs show the migration, then the line that says the API is ready.
6. Open the public address the platform gives you, followed by `/graphql`, and run the health query. In production the explorer is off, so test with a tool such as Postman or a simple request from your computer.

Create staging the same way: a second service from the same repository, using a different branch such as `staging`, a different database and different secrets. Changes go to staging first. When your friend confirms they work, merge the branch into the main one, and production updates.

For the Firebase push key, which is a file, platforms handle files in different ways. The simplest route is to store the whole JSON as one environment variable, and change the push code to read it from there when the file path is not set.

```ts
const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
const credentials = raw
  ? JSON.parse(raw)
  : JSON.parse(fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT as string, 'utf8'));
```

## 8. Your own address and HTTPS

The platform gives a free address like your-api.up.railway.app, with HTTPS already on. For a professional address, buy a domain, then add a record in its settings that points a name such as api.yourdomain.com to the platform. The platform's settings page shows the exact record to add, and issues the HTTPS certificate on its own.

Only HTTPS addresses go into the Flutter app and the web dashboard. Never ship a plain HTTP address, because passwords and tokens would travel in the clear.

## 9. What comes next

Part two covers the first production checklist, backups and restoring, running updates safely, watching the system, keeping costs low, and what to do when something breaks. It is added to this same document.

## 10. Part two: before real data arrives

Work through this checklist before the first real company uses the system. Every item protects customer data or prevents a night of panic.

- [ ] Production has its own database, its own secrets and its own Firebase settings, none shared with staging or local.
- [ ] `NODE_ENV` is `production`, so the explorer is off and errors show no details.
- [ ] `ALLOWED_ORIGINS` lists only your real website addresses.
- [ ] `TRUST_PROXY` is set correctly, and a test shows that two different phones are counted as different addresses by the limiter.
- [ ] The API answers only on HTTPS.
- [ ] PostGIS is enabled, and a test report near the site verifies while a far one is flagged.
- [ ] Automated backups are on, and a restore has been practised once, as described below.
- [ ] Files are on a persistent volume or in cloud storage, and one uploaded file survives a new deployment.
- [ ] Your super admin account is created with a long unique password, and the email code arrives.
- [ ] A real push message reaches a real phone.
- [ ] The full automated test suite passes on the exact version being deployed.
- [ ] The API database user is not a superuser, and cannot delete audit log rows.
- [ ] `npm audit` shows no serious known problems.
- [ ] You have written down where every secret is stored and who can reach it.

## 11. Backups and restoring

A backup you have never restored is only a hope. Plan both halves.

### 11.1 Database backups

Paid managed PostgreSQL plans include automatic daily backups, and often point-in-time recovery, which lets you go back to a chosen minute. Check these three things at your provider.

- How often backups run, and how many days they are kept. Aim for at least 7 days.
- Whether point-in-time recovery is included, and for how long.
- Where backups are stored, and whether you can download one.

Free tiers often have no real backups. Never keep production data on a plan without them.

Add your own copy as well, because a provider problem or a mistaken deletion should never leave you with nothing. A weekly dump to a place you control is enough to start. Run this on your computer or a small scheduled job.

```bash
pg_dump "$DATABASE_URL" --format=custom --file=backup-$(date +%F).dump
```

The dump file contains customer data. Store it encrypted, for example in a password-protected archive on an external drive, or in a private bucket, and never in Git or in a chat.

### 11.2 Practise a restore

Once, before launch, and again every few months, prove that a backup works.

1. Create an empty test database with PostGIS enabled.
2. Restore the latest dump into it.

```bash
pg_restore --no-owner --dbname="$TEST_DATABASE_URL" backup-2026-12-14.dump
```

3. Point a local copy of the API at the restored database and open a few projects, reports and documents.
4. Note how long it took. That is your real recovery time, and you can tell customers an honest number.

### 11.3 File backups

Files are not inside the database dump. With cloud storage, turn on versioning in the bucket, so a deleted or overwritten file can be recovered, and consider copying the bucket to a second one. With files on a volume, copy the folder daily, as written in the storage guide. A database restored without its files shows documents that cannot open, so back up both together and keep them from the same day.

## 12. Changing the database safely

The schema changes over time. These rules prevent most disasters.

- Every change is a saved migration file in Git, created locally with `prisma migrate dev`. Never edit the production database by hand.
- Test each migration on staging first, using a copy of real-looking data.
- Take a fresh backup right before a migration reaches production.
- Prefer changes that keep the old version working. Adding a column is safe. Renaming or deleting one is dangerous, because for a moment the old code and the new schema meet.
- To rename safely, add the new column, copy the data, switch the code, and only later remove the old column, in separate releases.
- Adding a required column to a table with rows needs a default value, or a migration step that fills it, or the migration fails.
- Large tables, such as reports and notifications, can lock for a while during some changes. Do heavy changes at a quiet hour, for example early in the morning in Tanzania.

## 13. Releasing updates

A simple, safe routine for each release.

1. Work on a branch locally and run `npm test` until everything passes.
2. Merge into the `staging` branch. The staging service builds and starts. Check the main screens with test data.
3. When your friend or you confirm it works, merge into the main branch. Production builds and starts.
4. Watch the logs for ten minutes. Check the health address and one real action, such as logging in.
5. If something is wrong, roll back. Platforms keep the previous build, and a button redeploys it. Rolling back code is easy. Rolling back a migration is not, which is why section 12 matters.

Tag each production release in Git with a version name, such as v1.0.3, so you always know what is running.

The mobile app has a different rhythm, because old versions stay on phones for months. Never remove or change an API field that an older app still uses. Add new fields instead, and keep the old ones until the old app versions are gone. A small version check can later tell very old apps to update.

## 14. Watching the system

You cannot fix what you cannot see. Set up three simple layers.

### 14.1 Uptime

A free uptime monitor, such as UptimeRobot or Better Stack, calls the health address every few minutes and emails or messages you if it fails. Do this first, because it takes ten minutes.

### 14.2 Error reports

A service such as Sentry catches errors in the API and in the Flutter app, with the exact line and the request that caused them, and tells you when a new kind appears. It has a free tier. Install it in the API like this.

```bash
npm install @sentry/node
```

```ts
import * as Sentry from '@sentry/node';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  // Never send private data
  sendDefaultPii: false,
});
```

In Apollo's `formatError`, call `Sentry.captureException(error)` for unexpected errors. Strip tokens and passwords from anything you send. The default settings above already leave out personal data.

### 14.3 Logs

The hosting platform keeps recent logs. Use them to answer what happened when a user reports a problem. Make each important log line say what happened and which IDs were involved, never passwords, tokens or codes. For longer storage and search, a log service such as Better Stack or Grafana Cloud has free tiers.

Watch these numbers weekly in the first months.

- Response time of the main queries.
- Database size, and the size of the files folder or bucket.
- Failed logins and rate limit hits, which can show an attack.
- Reports flagged as unverified, which also tells you whether the distance limit is too strict.
- Push messages that failed.

## 15. Keeping costs low

Start small and grow with real use. A typical early setup is one small web service for the API, one small managed PostgreSQL with backups, one small bucket for files, and a domain name. Firebase push messages are free. Email through a normal SMTP service is cheap or free at low volume.

Things that quietly cost more than expected.

- Videos fill storage quickly. Keep the video limit, and consider shorter clips.
- Photos are shrunk only in PDF reports. If storage grows too fast, shrink photos on the phone before upload, to about 1600 pixels wide, which is plenty for site records.
- Reading the database from far away is slow and can cost more in transfer. Keep the API and database in the same region.
- Free tiers that pause or limit connections are fine for staging, not for production.

Check the provider's current prices before deciding, because plans and free limits change often. Set a monthly spending alert on every platform, so a mistake never becomes a big bill.

## 16. When something breaks

Keep this short routine, so you stay calm.

1. **Is it down for everyone?** Open the health address. If it fails, check the platform's status page and the latest deployment.
2. **Did something just change?** If a release went out in the last hour, roll back first and investigate afterwards.
3. **Read the logs and the error report** around the time the problem began.
4. **Is the database reachable?** Look at the provider's dashboard for connection limits, disk full and maintenance notices.
5. **Is it one company or all?** One company usually points to its data or its permissions. All of them points to the system.
6. **Tell your users early and honestly.** A short message that you know and are fixing it keeps trust.
7. **Afterwards, write down what happened** and add a test or a check so it cannot happen the same way again.

Common problems and quick answers.

| Problem | Likely cause | First thing to check |
| --- | --- | --- |
| Everyone gets rate limited | Proxy setting missing, all users look like one address | `TRUST_PROXY` value |
| Reports are never verified | Latitude and longitude swapped, or PostGIS missing | The distance test, the extension |
| Old documents will not open after a deploy | Files were on a disk that was wiped | Storage driver and volume |
| Push messages do not arrive | Firebase file missing, or tokens not registered | `PUSH_ENABLED`, the Firebase key, the device list |
| Login works locally but not online | Wrong secrets, or the database address lacks SSL | Environment variables, `sslmode` |
| The API starts then stops | Migration failed, or a setting is missing | The first lines of the logs |
| Slow lists | Missing index, or a query loading too much | The slow query in the logs, indexes on `companyId` and `projectId` |
| Super admin emails not arriving | SMTP settings wrong | The mail settings and the provider's sending log |

## 17. Privacy and responsibility

You will hold company contracts, budgets, photos with locations, and personal phone numbers. Treat that seriously from the first day.

- Tanzania has a Personal Data Protection Act, and the rules on collecting, storing and moving personal data apply to you. Read the current requirements and, before you sell to many companies, get advice from a local lawyer on registration, consent and where data may be stored. This guide is not legal advice.
- Write a short privacy policy that says what you collect, why, who can see it, how long it is kept, and how someone can ask for deletion. Link it from the app and the store listing.
- Keep the line about platform staff access that was suggested for super admins, together with the audit log that records every such access.
- Decide how long data stays after a company leaves. A clear rule, such as export on request and deletion after a set period, protects everyone.
- Share the minimum. Give each person only the access their role needs, which the permission rules already enforce.

## 18. Launch plan

A calm order for going live.

1. Deploy staging and test the full journey with your friend the engineer: company registration, invitations, a project, a signed contract, tasks, reports with photos on a real site, review, PDF report.
2. Fix what the real site shows. The location distance, photo sizes and the connection quality on site are the usual surprises.
3. Deploy production and run the checklist from section 10.
4. Start with one real company, with you close by to help.
5. Watch the numbers for two weeks. Then add the next company.

## 19. What is left

The backend is now complete from the first line of code to a running service. What remains is the work people see.

1. The Flutter app: login with invitation code, biometric login, projects, tasks, the camera with location stamping, offline queue, notifications.
2. The Nuxt web dashboard: the engineer's overview and review queue, documents and budgets, PDF reports, and the separate super admin section.
3. Cloud storage and a custom domain, when you are ready.
