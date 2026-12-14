# CASL Permissions Guide

This guide adds role-based permissions to the construction API using CASL. It builds on the backend setup, the Prisma schema and the authentication guide. After it, every request is checked by company, role and project assignment.

## 1. Access rules

- **Owner**: sees and manages everything in their company, including all projects, budgets, users and invitations.
- **Company-wide accountant**: an accountant the owner has given company-wide access. Sees all projects in the company with their budgets and expenses, and can record expenses.
- **Accountant**: sees only the projects they are assigned to, with budgets and expenses, and can record expenses there.
- **Engineer**: manages the projects they are assigned to: documents, stages, tasks, budget lines and reports. Can invite people to those projects.
- **Supervisor**: sees the projects they are assigned to, manages tasks and reviews reports there. Sees no budget amounts.
- **Worker**: sees only tasks assigned to them in their projects, and submits reports on those tasks. Sees no budget amounts.
- **Client**: read-only view of their own projects: stages, progress, approved reports and shared documents. Sees no internal budget lines.

Every rule also requires the same company ID. No role ever reaches across companies.

## 2. Schema change

Add one field to the `User` model. The owner turns it on for an accountant who should see the whole company.

```prisma
model User {
  // existing fields stay the same
  companyWideAccess Boolean @default(false)
}
```

Run the migration.

```bash
npx prisma migrate dev --name user_company_wide_access
```

Owners always have company-wide access, so the flag matters only for other roles. To keep it safe, allow it only on the accountant role in the resolver that sets it.

## 3. Install CASL

```bash
npm install @casl/ability @casl/prisma
```

## 4. Put the permissions into the token

The token already holds user ID, company ID and role. Add the company-wide flag, and load project assignments at request time, because assignments change more often than tokens expire.

In `src/lib/auth.ts`, update the payload type and the sign helper.

```ts
export type TokenPayload = {
  userId: string;
  companyId: string;
  role: string;
  companyWide?: boolean;
};
```

In `src/graphql/resolvers/auth.ts`, change `tokenFor` so it includes the flag.

```ts
const tokenFor = (u: {
  id: string;
  companyId: string;
  role: string;
  companyWideAccess: boolean;
}) =>
  signToken({
    userId: u.id,
    companyId: u.companyId,
    role: u.role,
    companyWide: u.companyWideAccess,
  });
```

If the owner changes someone's flag, the old token keeps the old value until it expires. To avoid this, the context in section 6 reads the current flag from the database on each request instead of trusting the token for it.

## 5. Define the abilities

Create `src/abilities/defineAbility.ts`.

```ts
import { AbilityBuilder, PureAbility } from '@casl/ability';
import { createPrismaAbility, PrismaQuery, Subjects } from '@casl/prisma';
import {
  Project, Document, Stage, Task, ProgressReport, Media,
  BudgetLine, Expense, Invitation, User, Client,
} from '@prisma/client';

export type Actions = 'manage' | 'create' | 'read' | 'update' | 'delete';

export type AppSubjects =
  | 'all'
  | Subjects<{
      Project: Project;
      Document: Document;
      Stage: Stage;
      Task: Task;
      ProgressReport: ProgressReport;
      Media: Media;
      BudgetLine: BudgetLine;
      Expense: Expense;
      Invitation: Invitation;
      User: User;
      Client: Client;
    }>;

export type AppAbility = PureAbility<[Actions, AppSubjects], PrismaQuery>;

export type AbilityUser = {
  userId: string;
  companyId: string;
  role: string;
  companyWide: boolean;
  projectIds: string[]; // projects the user is assigned to
  clientId: string | null; // for client logins
};

export function defineAbilityFor(u: AbilityUser): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createPrismaAbility);
  const company = { companyId: u.companyId };
  const inMyProjects = { companyId: u.companyId, projectId: { in: u.projectIds } };

  // Owner: everything in the company
  if (u.role === 'OWNER') {
    can('manage', 'all', company);
    return build();
  }

  // Company-wide accountant: all projects with amounts
  if (u.role === 'ACCOUNTANT' && u.companyWide) {
    can('read', 'Project', company);
    can('read', 'Client', company);
    can('read', 'Document', company);
    can('read', 'Stage', company);
    can('read', 'BudgetLine', company);
    can(['read', 'create', 'update'], 'Expense', company);
    return build();
  }

  // Accountant: assigned projects only
  if (u.role === 'ACCOUNTANT') {
    can('read', 'Project', { companyId: u.companyId, id: { in: u.projectIds } });
    can('read', 'Document', inMyProjects);
    can('read', 'Stage', inMyProjects);
    can('read', 'BudgetLine', inMyProjects);
    can(['read', 'create', 'update'], 'Expense', inMyProjects);
    return build();
  }

  // Engineer: manages assigned projects
  if (u.role === 'ENGINEER') {
    can(['read', 'update'], 'Project', { companyId: u.companyId, id: { in: u.projectIds } });
    can('manage', 'Document', inMyProjects);
    can('manage', 'Stage', inMyProjects);
    can('manage', 'BudgetLine', inMyProjects);
    can('read', 'Expense', inMyProjects);
    can('create', 'Invitation', company);
    can('read', 'Client', company);
    return build();
  }

  // Supervisor: assigned projects, no budget amounts
  if (u.role === 'SUPERVISOR') {
    can('read', 'Project', { companyId: u.companyId, id: { in: u.projectIds } });
    can('read', 'Document', inMyProjects);
    can('read', 'Stage', inMyProjects);
    can('manage', 'Task', { companyId: u.companyId });
    can(['read', 'update'], 'ProgressReport', { companyId: u.companyId });
    return build();
  }

  // Worker: own tasks and own reports
  if (u.role === 'WORKER') {
    can('read', 'Project', { companyId: u.companyId, id: { in: u.projectIds } });
    can('read', 'Task', { companyId: u.companyId, assigneeId: u.userId });
    can('update', 'Task', { companyId: u.companyId, assigneeId: u.userId });
    can(['read', 'create'], 'ProgressReport', { companyId: u.companyId, authorId: u.userId });
    return build();
  }

  // Client: read-only on their own projects
  if (u.role === 'CLIENT' && u.clientId) {
    can('read', 'Project', { companyId: u.companyId, clientId: u.clientId });
    can('read', 'Stage', inMyProjects);
    can('read', 'Document', { ...inMyProjects, status: 'SIGNED' });
    can('read', 'ProgressReport', { companyId: u.companyId, status: 'APPROVED' });
    return build();
  }

  return build(); // no permissions
}
```

The task, report and stage models in the Prisma schema do not all carry a project ID directly. For rules that use `projectId`, either add a `projectId` column to those tables, or filter through the relation in the resolver. Adding the column is simpler and faster, and it is the recommended route.

## 6. Build the ability on every request

Replace `src/context.ts`. It loads the user's current state from the database, so role changes, deactivation and assignment changes take effect immediately.

```ts
import { prisma } from './lib/prisma.js';
import { verifyToken } from './lib/auth.js';
import { defineAbilityFor, AppAbility } from './abilities/defineAbility.js';

export type Context = {
  prisma: typeof prisma;
  user: {
    userId: string;
    companyId: string;
    role: string;
    companyWide: boolean;
    projectIds: string[];
  } | null;
  ability: AppAbility | null;
};

export const buildContext = async ({ req }: { req: any }): Promise<Context> => {
  const header = req.headers.authorization || '';
  const token = header.replace('Bearer ', '');
  const payload = token ? verifyToken(token) : null;
  if (!payload) return { prisma, user: null, ability: null };

  const dbUser = await prisma.user.findFirst({
    where: { id: payload.userId, companyId: payload.companyId, isActive: true },
    include: { projectMembers: { select: { projectId: true } } },
  });
  if (!dbUser) return { prisma, user: null, ability: null };

  const user = {
    userId: dbUser.id,
    companyId: dbUser.companyId,
    role: dbUser.role,
    companyWide: dbUser.companyWideAccess,
    projectIds: dbUser.projectMembers.map((m) => m.projectId),
  };

  const ability = defineAbilityFor({ ...user, clientId: dbUser.clientId });
  return { prisma, user, ability };
};
```

Because the database is the source of truth, the role and company-wide flag in the token are only a hint. The context never trusts them for permission decisions.

## 7. Use abilities in resolvers

There are two patterns. For lists, filter with `accessibleBy`, so users only receive rows they may read. For single actions, check with `ability.can` or throw.

Create `src/abilities/guard.ts`.

```ts
import { GraphQLError } from 'graphql';
import { Context } from '../context.js';

export const requireUser = (ctx: Context) => {
  if (!ctx.user || !ctx.ability) {
    throw new GraphQLError('Please log in', { extensions: { code: 'UNAUTHENTICATED' } });
  }
  return { user: ctx.user, ability: ctx.ability };
};

export const forbid = () =>
  new GraphQLError('You do not have permission', { extensions: { code: 'FORBIDDEN' } });
```

A list resolver for projects. Create `src/graphql/resolvers/projects.ts`.

```ts
import { accessibleBy } from '@casl/prisma';
import { Context } from '../../context.js';
import { requireUser } from '../../abilities/guard.js';

export const projectResolvers = {
  Query: {
    // Owners and company-wide accountants get all company projects.
    // Everyone else gets only the projects their rules allow.
    projects: async (_: unknown, __: unknown, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.project.findMany({
        where: accessibleBy(ability, 'read').Project,
        orderBy: { createdAt: 'desc' },
      });
    },

    project: async (_: unknown, { id }: { id: string }, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.project.findFirst({
        where: { AND: [{ id }, accessibleBy(ability, 'read').Project] },
      });
    },
  },
};
```

A single-action check, for example recording an expense. The ability must allow creating an expense on that project.

```ts
import { subject } from '@casl/ability';
import { requireUser, forbid } from '../../abilities/guard.js';

const addExpense = async (_: unknown, { input }: any, ctx: Context) => {
  const { user, ability } = requireUser(ctx);

  const candidate = subject('Expense', {
    companyId: user.companyId,
    projectId: input.projectId,
  } as any);
  if (!ability.can('create', candidate)) throw forbid();

  return ctx.prisma.expense.create({
    data: {
      companyId: user.companyId,
      projectId: input.projectId,
      budgetLineId: input.budgetLineId ?? null,
      amount: input.amount,
      description: input.description,
      spentOn: new Date(input.spentOn),
      recordedById: user.userId,
    },
  });
};
```

Add the new resolvers to `src/graphql/resolvers/index.ts`.

```ts
import { projectResolvers } from './projects.js';

// inside the resolvers object
Query: {
  ...baseQueries,
  ...projectResolvers.Query,
},
```

## 8. Replace the simple checks in authentication

In `createInvitation` and `cancelInvitation`, replace the `ADMIN_ROLES` check with an ability check.

```ts
const { user, ability } = requireUser(ctx);
if (!ability.can('create', subject('Invitation', { companyId: user.companyId } as any))) {
  throw forbid();
}
```

Only owners and engineers can create invitations under the rules above. Engineers should be allowed to invite only into projects they are assigned to, so also check that `input.projectId` is in `user.projectIds` when the caller is an engineer.

## 9. Let the owner give company-wide access

Add a mutation in the GraphQL schema.

```ts
setCompanyWideAccess(userId: ID!, enabled: Boolean!): User!
```

And its resolver. Only the owner may call it, and only for accountants in the same company.

```ts
setCompanyWideAccess: async (_: unknown, { userId, enabled }: any, ctx: Context) => {
  const { user } = requireUser(ctx);
  if (user.role !== 'OWNER') throw forbid();

  const target = await ctx.prisma.user.findFirst({
    where: { id: userId, companyId: user.companyId, role: 'ACCOUNTANT' },
  });
  if (!target) throw new GraphQLError('Accountant not found');

  return ctx.prisma.user.update({
    where: { id: userId },
    data: { companyWideAccess: enabled },
  });
},
```

## 10. Hide budget amounts from roles that should not see them

The rules above give supervisors, workers and clients no access to budget lines or expenses, so those queries return nothing for them. The `totalBudget` field on a project is different: it sits on the project row they can read. Hide it in the GraphQL type with a field resolver.

```ts
Project: {
  totalBudget: (project: any, _: unknown, ctx: Context) => {
    const role = ctx.user?.role;
    const canSeeAmounts =
      role === 'OWNER' ||
      role === 'ENGINEER' ||
      role === 'ACCOUNTANT';
    return canSeeAmounts ? project.totalBudget : null;
  },
},
```

Make `totalBudget` nullable in the GraphQL type so this works.

## 11. Test the rules

Create users in one company with different roles, and these checks should all hold.

1. The owner's `projects` query returns every project in the company.
2. A normal accountant with no assignments gets an empty list, and after being added to a project through `ProjectMember` gets that one project.
3. After the owner calls `setCompanyWideAccess` for that accountant, the same query returns all company projects with budget amounts.
4. A worker sees only their own tasks, and `totalBudget` comes back null.
5. A client sees only projects linked to their client record.
6. A user from a second company never sees any data from the first, whatever role they have.

## 12. Next steps

1. Add `projectId` to tasks, reports and stages if you have not, and run the migration.
2. Build clients, projects, budget lines and the document library, using the guard and `accessibleBy` in every resolver.
3. Add the upload link flow for photos and files.
4. Build stages, tasks and progress reports with the location check.
5. Start the Flutter app.
