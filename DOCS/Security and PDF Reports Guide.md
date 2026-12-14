# Security and PDF Reports Guide

This guide finishes the backend with two things. Part one adds rate limiting and security headers so the API resists guessing, flooding and common web attacks. Part two adds PDF progress reports that engineers can give to clients and keep for their records. It builds on the earlier guides.

## 1. Part one: what we protect against

- **Password and code guessing**: strict limits on login, join and verification routes.
- **Flooding**: general limits per address and per user, so one device cannot slow the API for everyone.
- **Expensive queries**: limits on GraphQL depth and size, so one request cannot overload the database.
- **Browser attacks**: security headers, a locked-down list of allowed websites, and no technical details in error messages.
- **Leaked internals**: Apollo's explorer and error traces are turned off in production.

## 2. Install the packages

```bash
npm install helmet express-rate-limit graphql-depth-limit
npm install -D @types/graphql-depth-limit
```

- **helmet**: sets safe security headers.
- **express-rate-limit**: counts requests per address and blocks floods.
- **graphql-depth-limit**: refuses deeply nested queries.

## 3. Environment settings

Add to `.env`.

```bash
NODE_ENV="development"
ALLOWED_ORIGINS="http://localhost:3000"
TRUST_PROXY="0"
```

In production, set `NODE_ENV` to `production`, list your real website addresses in `ALLOWED_ORIGINS` separated by commas, and set `TRUST_PROXY` to `1` when the API runs behind one proxy such as Nginx or a hosting platform. Without the right proxy setting, every user looks like the same address and the limits block everyone together.

## 4. Security middleware

Create `src/security/headers.ts`.

```ts
import helmet from 'helmet';
import cors from 'cors';

const origins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const securityHeaders = helmet({
  // The API serves data, not web pages, so a strict policy is safe
  contentSecurityPolicy: {
    directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  },
  crossOriginResourcePolicy: { policy: 'same-site' },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: { maxAge: 31536000, includeSubDomains: true },
});

// Mobile apps send no Origin header, so requests without one are allowed.
// Browsers must come from a listed website.
export const corsPolicy = cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (origins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed'));
  },
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Super-Authorization'],
  maxAge: 600,
});
```

The Apollo explorer in your browser needs a looser policy, so the strict one above applies in production only. The next sections handle this.

## 5. Rate limiters

Create `src/security/limits.ts`. Each limiter has its own budget, and the sensitive ones are very small.

```ts
import rateLimit from 'express-rate-limit';

const tooMany = (message: string) => ({
  errors: [{ message, extensions: { code: 'RATE_LIMITED' } }],
});

const make = (windowMinutes: number, max: number, message: string) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: tooMany(message),
  });

// Everything: a generous ceiling per address
export const generalLimit = make(1, 300, 'Too many requests. Please slow down.');

// Login, join and code checks: very strict, because these can be guessed
export const authLimit = make(15, 10, 'Too many attempts. Try again in 15 minutes.');

// File uploads: protects disk space
export const uploadLimit = make(10, 60, 'Too many uploads. Try again later.');

// Super admin login: the strictest of all
export const superAuthLimit = make(30, 5, 'Too many attempts. Try again later.');
```

The general limiter covers all traffic. The stricter ones cover GraphQL operations by name, which the next section handles, since all GraphQL calls share one web address.

## 6. Limit by GraphQL operation

Because every GraphQL call goes to the same address, the sensitive mutations are limited by a small plugin that reads the operation name. Create `src/security/operationLimit.ts`.

```ts
import { GraphQLError } from 'graphql';

type Rule = { max: number; windowMs: number };

// Sensitive operations and how often one address may call them
const RULES: Record<string, Rule> = {
  login: { max: 10, windowMs: 15 * 60_000 },
  loginWithGoogle: { max: 10, windowMs: 15 * 60_000 },
  registerCompany: { max: 5, windowMs: 60 * 60_000 },
  joinWithCode: { max: 10, windowMs: 15 * 60_000 },
  acceptInvitation: { max: 10, windowMs: 15 * 60_000 },
  refreshSession: { max: 60, windowMs: 15 * 60_000 },
  superLogin: { max: 5, windowMs: 30 * 60_000 },
  superVerifyCode: { max: 10, windowMs: 30 * 60_000 },
};

const hits = new Map<string, number[]>();

// Clean old records every few minutes so memory does not grow
setInterval(() => {
  const now = Date.now();
  for (const [key, times] of hits) {
    const fresh = times.filter((t) => now - t < 60 * 60_000);
    if (fresh.length === 0) hits.delete(key);
    else hits.set(key, fresh);
  }
}, 5 * 60_000).unref();

export const checkOperationLimit = (field: string, ip: string | null) => {
  const rule = RULES[field];
  if (!rule) return;
  const key = `${field}:${ip ?? 'unknown'}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < rule.windowMs);
  if (recent.length >= rule.max) {
    throw new GraphQLError('Too many attempts. Please try again later.', {
      extensions: { code: 'RATE_LIMITED' },
    });
  }
  recent.push(now);
  hits.set(key, recent);
};
```

Call it at the top of each sensitive resolver, which is simple and clear.

```ts
import { checkOperationLimit } from '../../security/operationLimit.js';

login: async (_: unknown, args: any, ctx: Context) => {
  checkOperationLimit('login', ctx.requestInfo.ip);
  // ...existing code
},
```

Do the same in `loginWithGoogle`, `registerCompany`, `joinWithCode`, `acceptInvitation`, `refreshSession`, `superLogin` and `superVerifyCode`, using the matching name.

This in-memory counter works for one copy of the API. When you run several copies, move the counters to Redis, using the package `rate-limit-redis` for the Express limiters, and a Redis counter in `checkOperationLimit`.

Also add a second defence for passwords: count failed logins per phone number, and lock that account for 15 minutes after 10 failures. Add `failedLogins` and `lockedUntil` fields to `User`, increase the count on a wrong password, clear it on success, and refuse login while `lockedUntil` is in the future. This stops an attacker who changes address to avoid the address limit.

```prisma
model User {
  // existing fields stay the same
  failedLogins Int       @default(0)
  lockedUntil  DateTime?
}
```

```bash
npx prisma migrate dev --name login_lockout
```

## 7. Limit query depth and size

A client can ask for a project with its stages, each with tasks, each with reports, each with media, and so on, which can become very expensive. Limit it in `src/index.ts`.

```ts
import depthLimit from 'graphql-depth-limit';

const isProd = process.env.NODE_ENV === 'production';

const server = new ApolloServer<Context>({
  typeDefs,
  resolvers,
  validationRules: [depthLimit(8)],
  introspection: !isProd,            // hides the schema in production
  includeStacktraceInErrorResponses: !isProd,
  formatError: (formatted, error) => {
    // Hide internal details of unexpected errors from outside users
    const code = formatted.extensions?.code;
    if (isProd && (!code || code === 'INTERNAL_SERVER_ERROR')) {
      console.error(error);
      return { message: 'Something went wrong', extensions: { code: 'INTERNAL_SERVER_ERROR' } };
    }
    return formatted;
  },
});
```

Also cap the number of rows any list can return. The earlier resolvers already use `Math.min(take, 100)` for the main lists. Keep that habit in every new list.

The depth limit of 8 is generous for this app. If a real screen needs more, raise it slowly, not by a lot.

## 8. Wire it together

Update `src/index.ts` so the security layers run in the right order.

```ts
import 'dotenv/config';
import express from 'express';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { securityHeaders, corsPolicy } from './security/headers.js';
import { generalLimit, uploadLimit } from './security/limits.js';
import { fileRoutes } from './routes/files.js';

const app = express();
const isProd = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY) || 0);

// In development, skip the strict headers so the Apollo explorer works
if (isProd) app.use(securityHeaders);
app.use(corsPolicy);
app.use(generalLimit);

app.use('/files/upload', uploadLimit);
app.use('/files', fileRoutes);

app.use(
  '/graphql',
  express.json({ limit: '1mb' }),
  expressMiddleware(server, { context: buildContext })
);

// Last: any error that slipped through, with no details for outsiders
app.use((err: any, _req: any, res: any, _next: any) => {
  console.error(err);
  res.status(err.status || 500).json({ error: 'Request failed' });
});
```

The GraphQL body limit drops to 1 megabyte, because files never travel through GraphQL. Uploads have their own route and their own limits.

## 9. More hardening for the API

- **Passwords**: the 8 character minimum is a floor. Reject the most common passwords, such as `password123`, with a small list in the code, and consider 10 characters.
- **Token secrets**: use long random values for `JWT_SECRET` and `SUPER_JWT_SECRET`, at least 48 random characters, different from each other and from your test values.
- **HTTPS only**: in production, the app and the dashboard talk to the API only over HTTPS. Redirect or refuse plain HTTP at the proxy.
- **Uploaded files**: they are served only through the download route with a login, with `nosniff`, so the browser never runs them as a page.
- **Dependencies**: run `npm audit` before each release and update packages with known problems.
- **Database**: the API's database user should not be a superuser. Give it only the rights it needs, and no right to delete audit log rows.
- **Secrets**: `.env`, the Firebase file and storage keys stay out of Git. In production, set them as environment variables on the server.
- **Logs**: never log passwords, tokens, invitation codes or login codes. The code in the earlier guides logs only errors and identifiers.

## 10. Test the security layer

1. Call `login` with wrong passwords 11 times from one address. The 11th call returns the RATE\_LIMITED error, even with the right password.
2. Call `login` with a wrong password 10 times for one phone number, from different addresses. The account locks for 15 minutes.
3. Send 301 requests in one minute. The last ones return a 429 response.
4. Send a query nested 12 levels deep. It is refused before it runs.
5. With `NODE_ENV` set to production, the schema introspection query is refused, and an unexpected error shows only the short message.
6. Call the API from a browser page on an address not in `ALLOWED_ORIGINS`. The browser blocks it. A call from the Flutter app, which sends no origin, still works.
7. Look at the response headers in production. They include strict transport security, no powered-by header, and the no-sniff setting.
8. Run the earlier test suite. Rate limits can interfere with tests that call login often, so the test server calls `server.executeOperation` directly and skips the Express limiters. The operation limiter does apply, so set `NODE_ENV` to `test` and skip the check in `checkOperationLimit` when it equals `test`, or give tests a different address for each call.

## 11. What comes next

Part two writes the PDF progress reports, and is added to this same document. Deployment follows after that.

## 12. Part two: PDF progress reports

An engineer can produce a PDF progress report for any project he may read. It shows the company logo and name, the project details, overall progress, the stages with their tasks, the approved reports with photos, and, for staff only, the budget summary. A client gets a version without internal details. Reports are generated on the server, so the same file is produced from the app and from the web dashboard.

## 13. Choose the tool

The simplest dependable choice is PDFKit, a Node library that draws the PDF directly. It needs no browser, runs fast, and is easy to host. It is code-driven, so layout is written in code, which is fine for a structured report like this one.

```bash
npm install pdfkit
npm install -D @types/pdfkit
```

For photos, PDFKit supports JPEG and PNG. Phone photos are large, so the report reduces each one first. Install a small image library for that.

```bash
npm install sharp
```

## 14. What goes into a report

- **Header**: company logo and name, the report title, the project name, the date range and the date the report was made.
- **Summary**: client name, project type and phase, site address or coordinates, start and end dates, and overall progress as a percentage with a bar.
- **Stages**: each stage with its status and a small table of tasks, showing assignee, status and progress.
- **Approved reports**: each with the date, the author, the task, the notes, up to four photos, and a verified or unverified marker in the staff version.
- **Budget section, staff only**: total budget, planned, spent, remaining, and the lines with planned against spent.
- **Footer**: page numbers and the company name on every page.

Two versions exist. The staff version includes the budget and the verification details. The client version leaves out the budget lines, coordinates and flags, and shows approved reports only. The server chooses the version from the caller's role, and the caller cannot override it.

## 15. Report data

Create `src/reports/loadReportData.ts`. It gathers everything in one place, through the same permission checks as the rest of the API.

```ts
import { GraphQLError } from 'graphql';
import { prisma } from '../lib/prisma.js';
import { Context } from '../context.js';
import { loadProject } from '../lib/projectAccess.js';

export type ReportOptions = {
  from?: Date;
  to?: Date;
};

export const STAFF_ROLES = ['OWNER', 'ENGINEER', 'ACCOUNTANT', 'SUPERVISOR'];

export const loadReportData = async (
  ctx: Context,
  projectId: string,
  opts: ReportOptions
) => {
  if (!ctx.user) throw new GraphQLError('Please log in');
  const project = await loadProject(ctx, projectId);

  const role = ctx.user.role;
  const isStaff = STAFF_ROLES.includes(role);
  const canSeeMoney = ['OWNER', 'ENGINEER', 'ACCOUNTANT'].includes(role);

  const [company, client, stages, members] = await Promise.all([
    prisma.company.findUniqueOrThrow({ where: { id: project.companyId } }),
    prisma.client.findUniqueOrThrow({ where: { id: project.clientId } }),
    prisma.stage.findMany({
      where: { projectId: project.id },
      orderBy: { position: 'asc' },
      include: {
        tasks: {
          orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
          include: { assignee: { select: { fullName: true } } },
        },
      },
    }),
    prisma.projectMember.count({ where: { projectId: project.id } }),
  ]);

  // Approved reports only, for clients. Staff see everything in the range.
  const dateFilter = {
    ...(opts.from ? { gte: opts.from } : {}),
    ...(opts.to ? { lte: opts.to } : {}),
  };
  const reports = await prisma.progressReport.findMany({
    where: {
      projectId: project.id,
      ...(isStaff ? {} : { status: 'APPROVED' }),
      ...(isStaff ? { status: { not: 'REJECTED' } } : {}),
      ...(Object.keys(dateFilter).length ? { capturedAt: dateFilter } : {}),
    },
    orderBy: { capturedAt: 'asc' },
    take: 200,
    include: {
      author: { select: { fullName: true } },
      task: { select: { title: true } },
      media: { where: { type: 'PHOTO' }, take: 4, orderBy: { capturedAt: 'asc' } },
    },
  });

  let budget: null | {
    total: string; planned: string; spent: string; remaining: string;
    lines: { category: string; planned: string; spent: string }[];
  } = null;

  if (canSeeMoney) {
    const lines = await prisma.budgetLine.findMany({
      where: { projectId: project.id },
      include: { expenses: { select: { amount: true } } },
    });
    const rows = lines.map((l) => ({
      category: l.category,
      planned: l.plannedAmount,
      spent: l.expenses.reduce((s, e) => s.add(e.amount), l.plannedAmount.sub(l.plannedAmount)),
    }));
    const planned = rows.reduce((s, r) => s.add(r.planned), project.totalBudget.sub(project.totalBudget));
    const spent = rows.reduce((s, r) => s.add(r.spent), project.totalBudget.sub(project.totalBudget));
    budget = {
      total: project.totalBudget.toString(),
      planned: planned.toString(),
      spent: spent.toString(),
      remaining: project.totalBudget.sub(spent).toString(),
      lines: rows.map((r) => ({
        category: r.category,
        planned: r.planned.toString(),
        spent: r.spent.toString(),
      })),
    };
  }

  const taskList = stages.flatMap((s) => s.tasks);
  const progress = taskList.length
    ? Math.round(taskList.reduce((s, t) => s + t.progressPercent, 0) / taskList.length)
    : 0;

  return {
    company, client, project, stages, reports, budget,
    progress, members, isStaff, canSeeMoney,
    range: { from: opts.from ?? null, to: opts.to ?? null },
    madeAt: new Date(),
  };
};
```

The user model above still uses `fullName`. If you applied the first and last name change, select `firstName` and `lastName` instead, and join them when drawing. A small helper `displayName(user)` keeps this tidy.

## 16. Photos for the report

Create `src/reports/photos.ts`. It reads a stored photo, fixes its rotation, shrinks it, and returns a JPEG buffer small enough for a report.

```ts
import sharp from 'sharp';
import { storage } from '../storage/index.js';

const streamToBuffer = async (stream: NodeJS.ReadableStream) => {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as any));
  return Buffer.concat(chunks);
};

// Returns null if the photo cannot be read, so one bad file never breaks the report
export const loadPhoto = async (key: string, maxWidth = 900): Promise<Buffer | null> => {
  try {
    const { stream } = await storage.read(key);
    const raw = await streamToBuffer(stream);
    return await sharp(raw)
      .rotate() // applies the phone's orientation
      .resize({ width: maxWidth, withoutEnlargement: true })
      .jpeg({ quality: 72 })
      .toBuffer();
  } catch (err) {
    console.error('report photo failed:', key, err);
    return null;
  }
};

export const loadLogo = async (key: string | null): Promise<Buffer | null> => {
  if (!key) return null;
  try {
    const { stream } = await storage.read(key);
    const raw = await streamToBuffer(stream);
    return await sharp(raw).resize({ height: 80, withoutEnlargement: true }).png().toBuffer();
  } catch {
    return null;
  }
};
```

HEIC photos from some iPhones may not read on every server. If one fails, the report shows a grey box with the text photo unavailable, as the drawing code below does.

The company logo field holds a storage key like any other file. Upload the logo with the same upload route, with kind `document`, into any project, or add a small company logo upload later.

## 17. Drawing the PDF

Create `src/reports/buildPdf.ts`. The page is A4 with simple helpers for headings, rows and photos. Colours come from the brand palette in the plan, safety amber and charcoal.

```ts
import PDFDocument from 'pdfkit';
import { loadReportData } from './loadReportData.js';
import { loadPhoto, loadLogo } from './photos.js';

type Data = Awaited<ReturnType<typeof loadReportData>>;

const AMBER = '#FFB400';
const CHARCOAL = '#2B2B2B';
const GREY = '#6B6B6B';
const LIGHT = '#F5F5F2';
const GREEN = '#2E9E4F';
const RED = '#D32F2F';

const MARGIN = 48;

const money = (v: string, currency: string) =>
  `${currency} ${Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

const day = (d: Date | null) =>
  d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

export const buildPdf = async (data: Data): Promise<Buffer> => {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: 60, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: {
      Title: `Progress report: ${data.project.name}`,
      Author: data.company.name,
    },
  });

  const chunks: Buffer[] = [];
  doc.on('data', (c) => chunks.push(c));
  const finished = new Promise<Buffer>((resolve) =>
    doc.on('end', () => resolve(Buffer.concat(chunks)))
  );

  const width = doc.page.width - MARGIN * 2;
  const currency = data.company.currency;

  // Starts a new page when fewer than `need` points remain
  const ensure = (need: number) => {
    if (doc.y + need > doc.page.height - 70) doc.addPage();
  };

  const heading = (text: string) => {
    ensure(60);
    doc.moveDown(0.8);
    doc.fillColor(CHARCOAL).font('Helvetica-Bold').fontSize(14).text(text);
    doc.moveTo(MARGIN, doc.y + 2).lineTo(MARGIN + width, doc.y + 2)
      .strokeColor(AMBER).lineWidth(2).stroke();
    doc.moveDown(0.6);
  };

  const label = (name: string, value: string) => {
    doc.font('Helvetica-Bold').fontSize(10).fillColor(GREY).text(`${name}: `, { continued: true });
    doc.font('Helvetica').fillColor(CHARCOAL).text(value);
  };

  // ---------- Header ----------
  doc.rect(0, 0, doc.page.width, 90).fill(CHARCOAL);
  const logo = await loadLogo(data.company.logoUrl);
  let textX = MARGIN;
  if (logo) {
    doc.image(logo, MARGIN, 18, { fit: [120, 54] });
    textX = MARGIN + 135;
  }
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18)
    .text(data.company.name, textX, 24, { width: width - (textX - MARGIN) });
  doc.fillColor(AMBER).fontSize(11)
    .text('PROGRESS REPORT', textX, 50);
  doc.y = 110;

  doc.fillColor(CHARCOAL).font('Helvetica-Bold').fontSize(20).text(data.project.name, MARGIN, 110);
  doc.font('Helvetica').fontSize(10).fillColor(GREY)
    .text(`Prepared on ${day(data.madeAt)}`);
  doc.moveDown(0.8);

  // ---------- Summary ----------
  heading('Project summary');
  label('Client', data.client.name);
  label('Type', data.project.type.toLowerCase());
  label('Phase', data.project.phase.toLowerCase());
  label('Start', day(data.project.startDate));
  label('Planned end', day(data.project.endDate));
  if (data.range.from || data.range.to) {
    label('Report period', `${day(data.range.from)} to ${day(data.range.to)}`);
  }
  if (data.isStaff) {
    label('Site', `${data.project.siteLat.toFixed(5)}, ${data.project.siteLng.toFixed(5)}`);
  }
  doc.moveDown(0.6);

  // Progress bar
  doc.font('Helvetica-Bold').fontSize(11).fillColor(CHARCOAL)
    .text(`Overall progress: ${data.progress}%`);
  const barY = doc.y + 4;
  doc.roundedRect(MARGIN, barY, width, 12, 6).fill('#E4E4E0');
  if (data.progress > 0) {
    doc.roundedRect(MARGIN, barY, (width * data.progress) / 100, 12, 6).fill(AMBER);
  }
  doc.y = barY + 22;

  // ---------- Stages and tasks ----------
  heading('Stages and tasks');
  if (data.stages.length === 0) {
    doc.font('Helvetica').fontSize(10).fillColor(GREY).text('No stages have been added yet.');
  }
  for (const stage of data.stages) {
    ensure(70);
    doc.font('Helvetica-Bold').fontSize(12).fillColor(CHARCOAL)
      .text(`${stage.position}. ${stage.name}`, { continued: true });
    const done = stage.tasks.filter((t) => t.status === 'DONE').length;
    doc.font('Helvetica').fontSize(10).fillColor(GREY)
      .text(`   ${stage.status.toLowerCase().replace('_', ' ')}, ${done} of ${stage.tasks.length} tasks done`);
    doc.moveDown(0.3);

    for (const t of stage.tasks) {
      ensure(20);
      const y = doc.y;
      doc.font('Helvetica').fontSize(10).fillColor(CHARCOAL)
        .text(t.title, MARGIN + 12, y, { width: 250 });
      doc.fillColor(GREY)
        .text(t.assignee?.fullName ?? 'Unassigned', MARGIN + 270, y, { width: 100 });
      const colour = t.status === 'DONE' ? GREEN : t.status === 'DELAYED' ? RED : GREY;
      doc.fillColor(colour)
        .text(`${t.status.toLowerCase().replace('_', ' ')} ${t.progressPercent}%`, MARGIN + 375, y, { width: 110 });
      doc.y = Math.max(doc.y, y + 14);
    }
    doc.moveDown(0.5);
  }

  // ---------- Budget, staff with money access only ----------
  if (data.budget) {
    heading('Budget');
    label('Total budget', money(data.budget.total, currency));
    label('Planned', money(data.budget.planned, currency));
    label('Spent', money(data.budget.spent, currency));
    label('Remaining', money(data.budget.remaining, currency));
    doc.moveDown(0.5);

    for (const l of data.budget.lines) {
      ensure(18);
      const y = doc.y;
      const over = Number(l.spent) > Number(l.planned);
      doc.font('Helvetica').fontSize(10).fillColor(CHARCOAL).text(l.category, MARGIN + 12, y, { width: 200 });
      doc.fillColor(GREY).text(money(l.planned, currency), MARGIN + 220, y, { width: 120 });
      doc.fillColor(over ? RED : CHARCOAL).text(money(l.spent, currency), MARGIN + 350, y, { width: 120 });
      doc.y = Math.max(doc.y, y + 14);
    }
  }

  // ---------- Approved reports with photos ----------
  heading(data.isStaff ? 'Site reports' : 'Progress updates');
  if (data.reports.length === 0) {
    doc.font('Helvetica').fontSize(10).fillColor(GREY).text('No reports in this period.');
  }

  for (const r of data.reports) {
    ensure(120);
    doc.rect(MARGIN, doc.y, width, 1).fill('#E4E4E0');
    doc.moveDown(0.4);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(CHARCOAL)
      .text(`${day(r.capturedAt)}  ${r.task.title}`);
    doc.font('Helvetica').fontSize(9).fillColor(GREY)
      .text(`By ${r.author.fullName}`, { continued: data.isStaff });
    if (data.isStaff) {
      const verified = r.locationVerified;
      doc.fillColor(verified ? GREEN : RED)
        .text(verified ? '   Location verified' : '   Location NOT verified', { continued: !!r.reviewNote });
      if (r.reviewNote) doc.fillColor(GREY).text(`   Note: ${r.reviewNote}`);
    }
    doc.moveDown(0.3);
    if (r.notes) {
      doc.font('Helvetica').fontSize(10).fillColor(CHARCOAL).text(r.notes, { width });
      doc.moveDown(0.3);
    }

    // Photos in a row of up to two per line
    const photos = await Promise.all(r.media.map((m) => loadPhoto(m.fileKey)));
    const boxW = (width - 10) / 2;
    const boxH = 150;
    for (let i = 0; i < photos.length; i += 2) {
      ensure(boxH + 14);
      const y = doc.y;
      for (let j = 0; j < 2 && i + j < photos.length; j++) {
        const x = MARGIN + j * (boxW + 10);
        const photo = photos[i + j];
        if (photo) {
          doc.image(photo, x, y, { fit: [boxW, boxH], align: 'center', valign: 'center' });
        } else {
          doc.rect(x, y, boxW, boxH).fill(LIGHT);
          doc.fillColor(GREY).fontSize(9).text('Photo unavailable', x, y + boxH / 2, { width: boxW, align: 'center' });
        }
      }
      doc.y = y + boxH + 8;
    }
    doc.moveDown(0.4);
  }

  // ---------- Footer on every page ----------
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.font('Helvetica').fontSize(8).fillColor(GREY)
      .text(
        `${data.company.name}  |  ${data.project.name}  |  Page ${i + 1} of ${range.count}`,
        MARGIN, doc.page.height - 40, { width, align: 'center', lineBreak: false }
      );
  }

  doc.end();
  return finished;
};
```

The drawing code uses simple positions and a page break check before every block. It is long, but each part is easy to change, for example a different header colour or more photos per report.

## 18. The download route

The PDF is built when requested and sent straight to the caller. Create `src/routes/reports.ts`.

```ts
import { Router } from 'express';
import { buildContext } from '../context.js';
import { loadReportData } from '../reports/loadReportData.js';
import { buildPdf } from '../reports/buildPdf.js';
import { rateLimit } from 'express-rate-limit';

export const reportRoutes = Router();

// Building a PDF is heavy, so each address gets only a few per minute
reportRoutes.use(rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: 'draft-7', legacyHeaders: false }));

reportRoutes.get('/project/:id/pdf', async (req, res) => {
  try {
    const ctx = await buildContext({ req });
    if (!ctx.user) return res.status(401).json({ error: 'Please log in' });

    const parse = (v: unknown) => {
      if (!v) return undefined;
      const d = new Date(String(v));
      return Number.isNaN(d.getTime()) ? undefined : d;
    };
    const from = parse(req.query.from);
    const to = parse(req.query.to);
    if (from && to && from > to) {
      return res.status(400).json({ error: 'The start date is after the end date' });
    }

    const data = await loadReportData(ctx, req.params.id, { from, to });
    const pdf = await buildPdf(data);

    const safeName = data.project.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 50);
    const stamp = data.madeAt.toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', pdf.length);
    res.setHeader('Content-Disposition', `attachment; filename="progress-${safeName}-${stamp}.pdf"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(pdf);
  } catch (err: any) {
    if (err?.extensions?.code === 'NOT_FOUND') {
      return res.status(404).json({ error: 'Project not found' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Could not create the report' });
  }
});
```

Register it in `src/index.ts`, next to the file routes.

```ts
import { reportRoutes } from './routes/reports.js';

app.use('/reports', reportRoutes);
```

The app downloads it with `GET /reports/project/PROJECT_ID/pdf`, and the optional `from` and `to` dates, with its login header. A person who cannot read the project gets a not found answer, the same as everywhere else.

The heavy part is loading photos. A report with 200 reports and 4 photos each is too much for one request, so the data loader limits to 200 reports and 4 photos each. For long projects, ask for a date range, for example one month at a time. If you see slow requests later, move generation to a background job that saves the PDF and sends a notification when it is ready.

## 19. Optional: keep a copy as a document

Engineers often want the report saved with the project's documents, for example to send to the client. Add a mutation that builds the PDF, stores it through the storage layer, and creates a `Document` of category OTHER with status DRAFT, so it appears in the document library and follows the same sending and signing flow.

```ts
saveReportAsDocument(projectId: ID!, from: String, to: String): Document!
```

```ts
saveReportAsDocument: async (_: unknown, { projectId, from, to }: any, ctx: Context) => {
  const { user, ability } = requireUser(ctx);
  const project = await loadProject(ctx, projectId);
  if (!ability.can('create', subject('Document', {
    companyId: project.companyId, projectId: project.id,
  } as any))) throw forbid();

  const data = await loadReportData(ctx, projectId, {
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to) : undefined,
  });
  const pdf = await buildPdf(data);

  const key = `${project.companyId}/${project.id}/documents/${crypto.randomUUID()}.pdf`;
  await storage.save(key, pdf, 'application/pdf');
  await prisma.storedFile.create({
    data: {
      companyId: project.companyId, projectId: project.id, key,
      originalName: 'progress-report.pdf', contentType: 'application/pdf',
      sizeBytes: pdf.length, kind: 'document', uploadedBy: user.userId,
      driver: process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local',
    },
  });

  const d = await prisma.document.create({
    data: {
      companyId: project.companyId, projectId: project.id,
      category: 'OTHER', title: `Progress report ${new Date().toISOString().slice(0, 10)}`,
      fileUrl: key, uploadedBy: user.userId,
    },
  });
  return { ...d, signedAt: null, createdAt: d.createdAt.toISOString() };
},
```

Because this is generated by the requesting user, a client-role user cannot call it, since clients have no permission to create documents.

## 20. Test the PDF reports

1. As an engineer, open the PDF address for a project in construction. A PDF downloads with the header, summary, stages, budget and reports.
2. Open it as a supervisor. The budget section is missing.
3. Open it as a client. Budget, coordinates and verification markers are missing, and only approved reports appear.
4. Open it as a user from another company. The answer is not found, and no PDF is made.
5. Add a date range for one week. Only reports in that week appear.
6. Test with a project that has no stages and no reports. The PDF still builds, with the empty messages.
7. Test with a missing photo file. The report shows the grey photo unavailable box, and the rest is intact.
8. Request the PDF seven times in a minute. The last request is rate limited.
9. In the automated tests, add one test that calls `loadReportData` as a client and checks that `budget` is null and that only approved reports are returned. Add one more for another company's user, which must throw not found.

## 21. What is left on the backend

1. Deployment: a server, a managed PostgreSQL with PostGIS, HTTPS, backups and logging.
2. Moving files to cloud storage when you are ready, with the migration script from the storage guide.
3. Then the Flutter app and the Nuxt dashboard, both using this API.
