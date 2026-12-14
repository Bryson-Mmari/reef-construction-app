# Change: Super Admin Platform Access with Audit Log

A super admin is the platform owner. He sees a summary of the whole platform on one dashboard, then clicks into one company to see its details and, when needed, make changes. Every action is written to an audit log. This file lists only the changes. Earlier documents are unchanged.

## 1. Design decisions

- Super admins live in their own table, with no company. A normal user can never become a super admin through the normal user table.
- The dashboard shows only totals and recent activity. Details open only after choosing one company.
- Entering a company creates a short-lived support session. All detailed reads and every change are tied to that one company and written to the audit log.
- Super admin tokens are different from normal tokens, so a normal token can never reach super admin queries, and the reverse.
- Normal users never see super admin records or the audit log.

## 2. Schema change

Add three models.

```prisma
model SuperAdmin {
  id           String   @id @default(uuid())
  firstName    String
  lastName     String
  email        String   @unique
  passwordHash String
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())

  auditLogs    AuditLog[]
  sessions     SupportSession[]
}

model SupportSession {
  id           String     @id @default(uuid())
  superAdminId String
  companyId    String
  reason       String?
  startedAt    DateTime   @default(now())
  expiresAt    DateTime
  endedAt      DateTime?

  superAdmin   SuperAdmin @relation(fields: [superAdminId], references: [id])

  @@index([superAdminId])
  @@index([companyId])
}

model AuditLog {
  id           String      @id @default(uuid())
  superAdminId String
  companyId    String?     // empty for platform-level actions
  sessionId    String?
  action       String      // for example: VIEW_COMPANY, UPDATE_USER, DISABLE_COMPANY
  targetType   String?     // for example: Company, User, Project
  targetId     String?
  details      Json?       // what changed: old and new values
  ipAddress    String?
  userAgent    String?
  createdAt    DateTime    @default(now())

  superAdmin   SuperAdmin  @relation(fields: [superAdminId], references: [id])

  @@index([superAdminId, createdAt])
  @@index([companyId, createdAt])
}
```

Also add a status to companies so a super admin can suspend one.

```prisma
model Company {
  // existing fields stay the same
  isActive Boolean @default(true)
}
```

Run the migration.

```bash
npx prisma migrate dev --name super_admin
```

In the normal login and context code, reject users whose company has `isActive` set to false.

## 3. Create the first super admin

There is no public registration for super admins. Create yours with a one-time script, run on your own machine or server. Create `scripts/createSuperAdmin.ts`.

```ts
import 'dotenv/config';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/auth.js';

const [firstName, lastName, email, password] = process.argv.slice(2);

if (!firstName || !lastName || !email || !password) {
  console.log('Usage: tsx scripts/createSuperAdmin.ts First Last email password');
  process.exit(1);
}

const admin = await prisma.superAdmin.create({
  data: { firstName, lastName, email, passwordHash: await hashPassword(password) },
});

console.log('Super admin created:', admin.id);
process.exit(0);
```

Run it once.

```bash
npx tsx scripts/createSuperAdmin.ts Bryson YourLastName you@example.com a-long-strong-password
```

Use a strong password, and add two-factor login for super admins before going live. A stolen super admin login exposes every company.

## 4. Separate token for super admins

In `src/lib/auth.ts`, add a second token type with a short life and its own secret.

```ts
export type SuperTokenPayload = {
  superAdminId: string;
  kind: 'super';
};

const superSecret = process.env.SUPER_JWT_SECRET as string;

export const signSuperToken = (payload: SuperTokenPayload) =>
  jwt.sign(payload, superSecret, { expiresIn: '2h' });

export const verifySuperToken = (token: string): SuperTokenPayload | null => {
  try {
    const p = jwt.verify(token, superSecret) as SuperTokenPayload;
    return p.kind === 'super' ? p : null;
  } catch {
    return null;
  }
};
```

Add the new secret to `.env`, with a different value from the normal one.

```bash
SUPER_JWT_SECRET="another-long-random-string"
```

## 5. Context for super admins

In `src/context.ts`, add the super admin to the context. The super admin token travels in a different header, so the two kinds never mix.

```ts
import { verifySuperToken } from './lib/auth.js';

export type Context = {
  prisma: typeof prisma;
  user: /* as before */ any;
  ability: /* as before */ any;
  superAdmin: { id: string } | null;
  requestInfo: { ip: string | null; userAgent: string | null };
};

// inside buildContext, before the normal user logic
const superHeader = req.headers['x-super-authorization'] || '';
const superToken = String(superHeader).replace('Bearer ', '');
const superPayload = superToken ? verifySuperToken(superToken) : null;

let superAdmin: { id: string } | null = null;
if (superPayload) {
  const sa = await prisma.superAdmin.findFirst({
    where: { id: superPayload.superAdminId, isActive: true },
  });
  if (sa) superAdmin = { id: sa.id };
}

const requestInfo = {
  ip: (req.headers['x-forwarded-for'] as string) || req.socket?.remoteAddress || null,
  userAgent: (req.headers['user-agent'] as string) || null,
};
```

Return `superAdmin` and `requestInfo` with the rest of the context.

## 6. Audit helper and guard

Create `src/lib/audit.ts`.

```ts
import { GraphQLError } from 'graphql';
import { Context } from '../context.js';

export const requireSuperAdmin = (ctx: Context) => {
  if (!ctx.superAdmin) {
    throw new GraphQLError('Super admin access required', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
  return ctx.superAdmin;
};

export const writeAudit = (
  ctx: Context,
  entry: {
    action: string;
    companyId?: string | null;
    sessionId?: string | null;
    targetType?: string;
    targetId?: string;
    details?: unknown;
  }
) =>
  ctx.prisma.auditLog.create({
    data: {
      superAdminId: ctx.superAdmin!.id,
      companyId: entry.companyId ?? null,
      sessionId: entry.sessionId ?? null,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      details: (entry.details as any) ?? undefined,
      ipAddress: ctx.requestInfo.ip,
      userAgent: ctx.requestInfo.userAgent,
    },
  });
```

Write the audit entry inside the same code path as the action, and let the request fail if the log cannot be written. An action without a log is not allowed.

## 7. GraphQL additions

Add these to the type definitions.

```ts
type PlatformOverview {
  totalCompanies: Int!
  activeCompanies: Int!
  totalUsers: Int!
  totalProjects: Int!
  activeProjects: Int!
  reportsToday: Int!
  newCompaniesThisMonth: Int!
  recentActivity: [AuditEntry!]!
}

type CompanySummary {
  id: ID!
  name: String!
  isActive: Boolean!
  userCount: Int!
  projectCount: Int!
  lastActivityAt: String
}

type CompanyDetail {
  id: ID!
  name: String!
  isActive: Boolean!
  users: [User!]!
  projects: [Project!]!
  sessionId: ID!
}

type AuditEntry {
  id: ID!
  action: String!
  companyId: ID
  targetType: String
  targetId: String
  createdAt: String!
}

type SuperAuthPayload {
  token: String!
  firstName: String!
  lastName: String!
}

extend type Query {
  platformOverview: PlatformOverview!
  companies(search: String, skip: Int, take: Int): [CompanySummary!]!
  companyDetail(companyId: ID!, reason: String): CompanyDetail!
  auditLogs(companyId: ID, skip: Int, take: Int): [AuditEntry!]!
}

extend type Mutation {
  superLogin(email: String!, password: String!): SuperAuthPayload!
  setCompanyActive(companyId: ID!, active: Boolean!, reason: String!): Company!
}
```

## 8. Super admin resolvers

Create `src/graphql/resolvers/superAdmin.ts`.

```ts
import { GraphQLError } from 'graphql';
import { Context } from '../../context.js';
import { checkPassword, signSuperToken } from '../../lib/auth.js';
import { requireSuperAdmin, writeAudit } from '../../lib/audit.js';

const SESSION_MINUTES = 60;

export const superAdminResolvers = {
  Query: {
    // Dashboard: totals only, no company details
    platformOverview: async (_: unknown, __: unknown, ctx: Context) => {
      requireSuperAdmin(ctx);
      const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
      const startOfMonth = new Date(); startOfMonth.setDate(1); startOfMonth.setHours(0, 0, 0, 0);

      const [totalCompanies, activeCompanies, totalUsers, totalProjects,
        activeProjects, reportsToday, newCompaniesThisMonth, recent] =
        await Promise.all([
          ctx.prisma.company.count(),
          ctx.prisma.company.count({ where: { isActive: true } }),
          ctx.prisma.user.count(),
          ctx.prisma.project.count(),
          ctx.prisma.project.count({ where: { phase: 'CONSTRUCTION' } }),
          ctx.prisma.progressReport.count({ where: { receivedAt: { gte: startOfDay } } }),
          ctx.prisma.company.count({ where: { createdAt: { gte: startOfMonth } } }),
          ctx.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10 }),
        ]);

      await writeAudit(ctx, { action: 'VIEW_OVERVIEW' });

      return {
        totalCompanies, activeCompanies, totalUsers, totalProjects,
        activeProjects, reportsToday, newCompaniesThisMonth,
        recentActivity: recent.map((r) => ({
          ...r, createdAt: r.createdAt.toISOString(),
        })),
      };
    },

    // Company list: small summary per company
    companies: async (_: unknown, { search, skip = 0, take = 20 }: any, ctx: Context) => {
      requireSuperAdmin(ctx);
      const list = await ctx.prisma.company.findMany({
        where: search ? { name: { contains: search, mode: 'insensitive' } } : undefined,
        orderBy: { createdAt: 'desc' },
        skip,
        take: Math.min(take, 50),
        include: { _count: { select: { users: true, projects: true } } },
      });
      await writeAudit(ctx, { action: 'LIST_COMPANIES', details: { search } });
      return list.map((c) => ({
        id: c.id, name: c.name, isActive: c.isActive,
        userCount: c._count.users, projectCount: c._count.projects,
        lastActivityAt: null,
      }));
    },

    // Drill-down: opens a support session for one company
    companyDetail: async (_: unknown, { companyId, reason }: any, ctx: Context) => {
      const sa = requireSuperAdmin(ctx);
      const company = await ctx.prisma.company.findUnique({ where: { id: companyId } });
      if (!company) throw new GraphQLError('Company not found');

      const session = await ctx.prisma.supportSession.create({
        data: {
          superAdminId: sa.id,
          companyId,
          reason: reason ?? null,
          expiresAt: new Date(Date.now() + SESSION_MINUTES * 60 * 1000),
        },
      });

      await writeAudit(ctx, {
        action: 'VIEW_COMPANY', companyId, sessionId: session.id,
        targetType: 'Company', targetId: companyId, details: { reason },
      });

      const [users, projects] = await Promise.all([
        ctx.prisma.user.findMany({ where: { companyId } }),
        ctx.prisma.project.findMany({ where: { companyId }, orderBy: { createdAt: 'desc' } }),
      ]);

      return { id: company.id, name: company.name, isActive: company.isActive, users, projects, sessionId: session.id };
    },

    auditLogs: async (_: unknown, { companyId, skip = 0, take = 50 }: any, ctx: Context) => {
      requireSuperAdmin(ctx);
      const logs = await ctx.prisma.auditLog.findMany({
        where: companyId ? { companyId } : undefined,
        orderBy: { createdAt: 'desc' },
        skip,
        take: Math.min(take, 100),
      });
      return logs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }));
    },
  },

  Mutation: {
    superLogin: async (_: unknown, { email, password }: any, ctx: Context) => {
      const sa = await ctx.prisma.superAdmin.findUnique({ where: { email } });
      const ok = sa && sa.isActive && (await checkPassword(password, sa.passwordHash));
      if (!sa || !ok) {
        throw new GraphQLError('Wrong email or password', { extensions: { code: 'UNAUTHENTICATED' } });
      }
      await ctx.prisma.auditLog.create({
        data: {
          superAdminId: sa.id, action: 'SUPER_LOGIN',
          ipAddress: ctx.requestInfo.ip, userAgent: ctx.requestInfo.userAgent,
        },
      });
      return {
        token: signSuperToken({ superAdminId: sa.id, kind: 'super' }),
        firstName: sa.firstName, lastName: sa.lastName,
      };
    },

    // Example change action: suspend or reactivate a company
    setCompanyActive: async (_: unknown, { companyId, active, reason }: any, ctx: Context) => {
      requireSuperAdmin(ctx);
      if (!reason?.trim()) throw new GraphQLError('A reason is required');
      const before = await ctx.prisma.company.findUniqueOrThrow({ where: { id: companyId } });
      const after = await ctx.prisma.company.update({
        where: { id: companyId }, data: { isActive: active },
      });
      await writeAudit(ctx, {
        action: active ? 'ENABLE_COMPANY' : 'DISABLE_COMPANY',
        companyId, targetType: 'Company', targetId: companyId,
        details: { reason, before: before.isActive, after: after.isActive },
      });
      return after;
    },
  },
};
```

Merge these into `src/graphql/resolvers/index.ts` with the other resolvers.

## 9. Making changes inside a company

For edits to a company's data, such as correcting a user's phone number or role, follow the same pattern as `setCompanyActive`: require a super admin, require a reason, read the old values, make the change, and write an audit entry with the old and new values. Add one mutation per kind of change, for example `superUpdateUser` and `superResetUserPassword`, and never give the super admin a generic way to run any change.

For a password reset, never show the old password. Create a one-time reset code or link for the user, and log that it was created.

## 10. What the super admin dashboard shows

- **Overview screen**: cards for total companies, active companies, total users, active projects, reports submitted today and new companies this month, plus a list of the latest audit entries.
- **Companies screen**: a searchable list with name, status, user count and project count. Tapping a company opens its details and starts a support session.
- **Company screen**: its users, its projects, a Suspend or Reactivate button that asks for a reason, and the audit history for that company.
- **Audit log screen**: all actions, filtered by company, with who, what, when and from which IP address.

Build this as a separate section of the Nuxt web dashboard, on its own login page, so the normal app never contains super admin screens.

## 11. Safety notes

- Add two-factor authentication for super admins before going live.
- Keep the audit log append-only. Do not add any mutation that edits or deletes audit entries, and use a database user for the app that has no permission to delete them.
- Rate limit `superLogin` strictly, and lock the account after repeated failures.
- Allow the super admin routes only from trusted IP addresses, if you work from fixed locations.
- Keep super admin queries on a path that normal users cannot reach even if they guess the names. The guard in every resolver does this.
- Decide a privacy policy line for your customers saying that platform staff may access company data for support, and that every access is logged.

## 12. Test it

1. Run the script to create your super admin, then call `superLogin`. Send the token in the `x-super-authorization` header.
2. Call `platformOverview`. It returns totals and writes a `VIEW_OVERVIEW` log.
3. Call `companies`, then `companyDetail` for one company. A support session and a `VIEW_COMPANY` log appear.
4. Call `setCompanyActive` without a reason. It must fail. With a reason, the company is suspended, its users can no longer log in, and the log holds old and new values.
5. Using a normal user token, call `platformOverview`. It must fail with a forbidden error.
6. Using the super admin token in the normal `Authorization` header must not work for normal queries.
