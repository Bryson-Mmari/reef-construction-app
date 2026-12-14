# Core Features Guide: Clients, Projects, Budgets, Documents

This guide adds the main business features to the API: clients, projects with members, budget lines with change history, expenses, and the document library with the quotation and signing flow. Every resolver checks the company and the permission rules from the CASL guide. It builds on the earlier documents and the change files.

## 1. Before you start

Two small schema changes are needed so the permission rules can filter by project.

```prisma
model Stage {
  // existing fields stay the same
  // projectId already exists
}

model Task {
  // existing fields stay the same
  projectId String
  project   Project @relation(fields: [projectId], references: [id])
  @@index([projectId])
}

model ProgressReport {
  // existing fields stay the same
  projectId String
  @@index([projectId])
}

model Project {
  // existing relations stay the same
  tasks Task[]
}
```

Run the migration.

```bash
npx prisma migrate dev --name project_ids_on_tasks_reports
```

If you already have test data, reset the development database first.

## 2. Shared helpers

Create `src/lib/money.ts`. Prisma returns money as a Decimal, and GraphQL sends it as a string so no precision is lost.

```ts
import { Prisma } from '@prisma/client';

export const toDecimal = (value: string | number) => {
  const d = new Prisma.Decimal(value);
  if (d.isNaN() || d.lt(0)) throw new Error('Invalid amount');
  return d;
};
```

Create `src/lib/projectAccess.ts`. It confirms that the caller can reach a project before any work on it.

```ts
import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { Context } from '../context.js';
import { requireUser } from '../abilities/guard.js';

export const loadProject = async (ctx: Context, projectId: string) => {
  const { ability } = requireUser(ctx);
  const project = await ctx.prisma.project.findFirst({
    where: { AND: [{ id: projectId }, accessibleBy(ability, 'read').Project] },
  });
  if (!project) {
    throw new GraphQLError('Project not found', { extensions: { code: 'NOT_FOUND' } });
  }
  return project;
};
```

Because the lookup uses the same rules as reading, a person outside the company, or outside the project, gets the same not found answer as for a project that does not exist.

## 3. Clients

Add to the GraphQL types.

```ts
enum ClientType { PERSON COMPANY }

type Client {
  id: ID!
  type: ClientType!
  name: String!
  phone: String
  email: String
  address: String
  projectCount: Int!
}

input ClientInput {
  type: ClientType!
  name: String!
  phone: String
  email: String
  address: String
}

extend type Query {
  clients(search: String): [Client!]!
  client(id: ID!): Client
}

extend type Mutation {
  createClient(input: ClientInput!): Client!
  updateClient(id: ID!, input: ClientInput!): Client!
}
```

Create `src/graphql/resolvers/clients.ts`. Only owners and engineers create or edit clients.

```ts
import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';

const clientSchema = z.object({
  type: z.enum(['PERSON', 'COMPANY']),
  name: z.string().min(2),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  address: z.string().optional().nullable(),
});

const canManageClients = (role: string) => ['OWNER', 'ENGINEER'].includes(role);

export const clientResolvers = {
  Query: {
    clients: async (_: unknown, { search }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.client.findMany({
        where: {
          AND: [
            accessibleBy(ability, 'read').Client,
            search ? { name: { contains: search, mode: 'insensitive' } } : {},
          ],
        },
        orderBy: { name: 'asc' },
      });
    },
    client: async (_: unknown, { id }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.client.findFirst({
        where: { AND: [{ id }, accessibleBy(ability, 'read').Client] },
      });
    },
  },

  Mutation: {
    createClient: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!canManageClients(user.role)) throw forbid();
      const data = clientSchema.parse(input);
      return ctx.prisma.client.create({
        data: { ...data, companyId: user.companyId },
      });
    },

    updateClient: async (_: unknown, { id, input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!canManageClients(user.role)) throw forbid();
      const data = clientSchema.parse(input);
      const existing = await ctx.prisma.client.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Client not found');
      return ctx.prisma.client.update({ where: { id }, data });
    },
  },

  Client: {
    projectCount: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.count({ where: { clientId: c.id, companyId: c.companyId } }),
  },
};
```

Remember that a client in the CASL rules is readable by owners and engineers. A client user reads only the client records they are linked to, through the link table from the change file.

## 4. Projects

Add to the GraphQL types.

```ts
enum ProjectType { HOUSE ROAD COMMERCIAL OTHER }
enum ProjectPhase { PLANNING SIGNING CONSTRUCTION HANDOVER COMPLETED }

type Project {
  id: ID!
  name: String!
  type: ProjectType!
  phase: ProjectPhase!
  description: String
  client: Client!
  siteLat: Float!
  siteLng: Float!
  siteRadiusM: Int!
  totalBudget: String
  spentTotal: String
  startDate: String
  endDate: String
  signedAt: String
  members: [ProjectMember!]!
  progressPercent: Int!
}

type ProjectMember {
  id: ID!
  role: Role!
  user: User!
}

input ProjectInput {
  clientId: ID!
  name: String!
  type: ProjectType!
  description: String
  siteLat: Float!
  siteLng: Float!
  siteRadiusM: Int
  totalBudget: String!
  startDate: String
  endDate: String
}

extend type Mutation {
  createProject(input: ProjectInput!): Project!
  updateProject(id: ID!, input: ProjectInput!): Project!
  changeProjectPhase(id: ID!, phase: ProjectPhase!): Project!
  addProjectMember(projectId: ID!, userId: ID!): ProjectMember!
  removeProjectMember(projectId: ID!, userId: ID!): Boolean!
}
```

The `projects` and `project` queries from the CASL guide stay as they are.

Create the mutations in `src/graphql/resolvers/projects.ts`, next to the queries.

```ts
import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { toDecimal } from '../../lib/money.js';
import { loadProject } from '../../lib/projectAccess.js';
import { forbid } from '../../abilities/guard.js';

const projectSchema = z.object({
  clientId: z.string().uuid(),
  name: z.string().min(2),
  type: z.enum(['HOUSE', 'ROAD', 'COMMERCIAL', 'OTHER']),
  description: z.string().optional().nullable(),
  siteLat: z.number().min(-90).max(90),
  siteLng: z.number().min(-180).max(180),
  siteRadiusM: z.number().int().min(20).max(5000).optional(),
  totalBudget: z.string(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
});

const PHASE_ORDER = ['PLANNING', 'SIGNING', 'CONSTRUCTION', 'HANDOVER', 'COMPLETED'];

const projectMutations = {
  createProject: async (_: unknown, { input }: any, ctx: Context) => {
    const { user } = requireUser(ctx);
    if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
    const data = projectSchema.parse(input);

    const client = await ctx.prisma.client.findFirst({
      where: { id: data.clientId, companyId: user.companyId },
    });
    if (!client) throw new GraphQLError('Client not found');

    return ctx.prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          companyId: user.companyId,
          clientId: data.clientId,
          name: data.name,
          type: data.type,
          description: data.description ?? null,
          siteLat: data.siteLat,
          siteLng: data.siteLng,
          siteRadiusM: data.siteRadiusM ?? 200,
          totalBudget: toDecimal(data.totalBudget),
          startDate: data.startDate ? new Date(data.startDate) : null,
          endDate: data.endDate ? new Date(data.endDate) : null,
        },
      });
      // The creator becomes a member, so engineers can see their own projects
      await tx.projectMember.create({
        data: { projectId: project.id, userId: user.userId, role: user.role as any },
      });
      return project;
    });
  },

  updateProject: async (_: unknown, { id, input }: any, ctx: Context) => {
    const { user, ability } = requireUser(ctx);
    const project = await loadProject(ctx, id);
    if (!ability.can('update', subject('Project', project as any))) throw forbid();
    const data = projectSchema.parse(input);
    return ctx.prisma.project.update({
      where: { id: project.id },
      data: {
        name: data.name,
        type: data.type,
        description: data.description ?? null,
        siteLat: data.siteLat,
        siteLng: data.siteLng,
        siteRadiusM: data.siteRadiusM ?? project.siteRadiusM,
        totalBudget: toDecimal(data.totalBudget),
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null,
      },
    });
  },

  // Moves a project forward, with the signing rule enforced
  changeProjectPhase: async (_: unknown, { id, phase }: any, ctx: Context) => {
    const { ability } = requireUser(ctx);
    const project = await loadProject(ctx, id);
    if (!ability.can('update', subject('Project', project as any))) throw forbid();

    const from = PHASE_ORDER.indexOf(project.phase);
    const to = PHASE_ORDER.indexOf(phase);
    if (to !== from + 1 && to !== from - 1) {
      throw new GraphQLError('A project moves one phase at a time');
    }

    if (phase === 'CONSTRUCTION') {
      const signed = await ctx.prisma.document.findFirst({
        where: {
          projectId: project.id,
          category: 'CONTRACT',
          status: 'SIGNED',
          isCurrent: true,
        },
      });
      if (!signed) {
        throw new GraphQLError('Construction can start only after a contract is signed');
      }
    }

    return ctx.prisma.project.update({
      where: { id: project.id },
      data: {
        phase,
        signedAt: phase === 'CONSTRUCTION' ? new Date() : project.signedAt,
      },
    });
  },

  addProjectMember: async (_: unknown, { projectId, userId }: any, ctx: Context) => {
    const { user } = requireUser(ctx);
    if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
    const project = await loadProject(ctx, projectId);
    const member = await ctx.prisma.user.findFirst({
      where: { id: userId, companyId: user.companyId, isActive: true },
    });
    if (!member) throw new GraphQLError('User not found');
    return ctx.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: project.id, userId } },
      update: {},
      create: { projectId: project.id, userId, role: member.role },
    });
  },

  removeProjectMember: async (_: unknown, { projectId, userId }: any, ctx: Context) => {
    const { user } = requireUser(ctx);
    if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
    const project = await loadProject(ctx, projectId);
    const result = await ctx.prisma.projectMember.deleteMany({
      where: { projectId: project.id, userId },
    });
    return result.count > 0;
  },
};
```

Import `subject` from `@casl/ability` and `requireUser` from the guard. Add `...projectMutations` to the `Mutation` object in `src/graphql/resolvers/index.ts`.

Field resolvers for the computed fields.

```ts
const projectFields = {
  Project: {
    client: (p: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: p.clientId } }),

    members: (p: any, _: unknown, ctx: Context) =>
      ctx.prisma.projectMember.findMany({
        where: { projectId: p.id },
        include: { user: true },
      }),

    // Only roles that may see amounts get the budget numbers
    totalBudget: (p: any, _: unknown, ctx: Context) =>
      canSeeAmounts(ctx) ? p.totalBudget.toString() : null,

    spentTotal: async (p: any, _: unknown, ctx: Context) => {
      if (!canSeeAmounts(ctx)) return null;
      const sum = await ctx.prisma.expense.aggregate({
        where: { projectId: p.id, companyId: p.companyId },
        _sum: { amount: true },
      });
      return (sum._sum.amount ?? 0).toString();
    },

    // Share of stages that are done, simple and easy to explain
    progressPercent: async (p: any, _: unknown, ctx: Context) => {
      const [total, done] = await Promise.all([
        ctx.prisma.stage.count({ where: { projectId: p.id } }),
        ctx.prisma.stage.count({ where: { projectId: p.id, status: 'DONE' } }),
      ]);
      return total === 0 ? 0 : Math.round((done / total) * 100);
    },
  },
};

const canSeeAmounts = (ctx: Context) =>
  ['OWNER', 'ENGINEER', 'ACCOUNTANT'].includes(ctx.user?.role ?? '');
```

To avoid many small database calls when listing projects, add a DataLoader later. The code above is correct and simple, and can be optimised when the app has real volume.

## 5. Budget lines and changes

Add to the GraphQL types.

```ts
type BudgetLine {
  id: ID!
  category: String!
  description: String
  plannedAmount: String!
  spentAmount: String!
  remaining: String!
  stageId: ID
}

type BudgetSummary {
  totalBudget: String!
  totalPlanned: String!
  totalSpent: String!
  unallocated: String!
  lines: [BudgetLine!]!
}

input BudgetLineInput {
  projectId: ID!
  stageId: ID
  category: String!
  description: String
  plannedAmount: String!
}

extend type Query {
  budgetSummary(projectId: ID!): BudgetSummary!
}

extend type Mutation {
  createBudgetLine(input: BudgetLineInput!): BudgetLine!
  changeBudgetLine(id: ID!, newAmount: String!, reason: String!): BudgetLine!
}
```

Create `src/graphql/resolvers/budget.ts`.

```ts
import { GraphQLError } from 'graphql';
import { subject } from '@casl/ability';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { toDecimal } from '../../lib/money.js';

export const budgetResolvers = {
  Query: {
    budgetSummary: async (_: unknown, { projectId }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);
      if (!ability.can('read', subject('BudgetLine', {
        companyId: project.companyId, projectId: project.id,
      } as any))) throw forbid();

      const lines = await ctx.prisma.budgetLine.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        include: { expenses: { select: { amount: true } } },
        orderBy: { createdAt: 'asc' },
      });

      const mapped = lines.map((l) => {
        const spent = l.expenses.reduce((s, e) => s.add(e.amount), toDecimal(0));
        return {
          id: l.id, category: l.category, description: l.description,
          stageId: l.stageId,
          plannedAmount: l.plannedAmount.toString(),
          spentAmount: spent.toString(),
          remaining: l.plannedAmount.sub(spent).toString(),
        };
      });

      const planned = lines.reduce((s, l) => s.add(l.plannedAmount), toDecimal(0));
      const spent = mapped.reduce((s, l) => s.add(l.spentAmount), toDecimal(0));

      return {
        totalBudget: project.totalBudget.toString(),
        totalPlanned: planned.toString(),
        totalSpent: spent.toString(),
        unallocated: project.totalBudget.sub(planned).toString(),
        lines: mapped,
      };
    },
  },

  Mutation: {
    createBudgetLine: async (_: unknown, { input }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      const project = await loadProject(ctx, input.projectId);
      if (!ability.can('create', subject('BudgetLine', {
        companyId: project.companyId, projectId: project.id,
      } as any))) throw forbid();

      const amount = toDecimal(input.plannedAmount);

      // Planned lines may not exceed the project's total budget
      const existing = await ctx.prisma.budgetLine.aggregate({
        where: { projectId: project.id },
        _sum: { plannedAmount: true },
      });
      const planned = (existing._sum.plannedAmount ?? toDecimal(0)).add(amount);
      if (planned.gt(project.totalBudget)) {
        throw new GraphQLError('Budget lines are more than the project budget');
      }

      const line = await ctx.prisma.budgetLine.create({
        data: {
          companyId: user.companyId,
          projectId: project.id,
          stageId: input.stageId ?? null,
          category: input.category,
          description: input.description ?? null,
          plannedAmount: amount,
        },
      });
      return { ...line, plannedAmount: line.plannedAmount.toString(),
        spentAmount: '0', remaining: line.plannedAmount.toString() };
    },

    // Every change keeps the old value and the reason
    changeBudgetLine: async (_: unknown, { id, newAmount, reason }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      if (!reason?.trim()) throw new GraphQLError('A reason is required');

      const line = await ctx.prisma.budgetLine.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!line) throw new GraphQLError('Budget line not found');
      const project = await loadProject(ctx, line.projectId);
      if (!ability.can('update', subject('BudgetLine', {
        companyId: project.companyId, projectId: project.id,
      } as any))) throw forbid();

      const amount = toDecimal(newAmount);

      return ctx.prisma.$transaction(async (tx) => {
        await tx.budgetChange.create({
          data: {
            companyId: user.companyId,
            budgetLineId: line.id,
            oldAmount: line.plannedAmount,
            newAmount: amount,
            reason,
            changedBy: user.userId,
          },
        });
        const updated = await tx.budgetLine.update({
          where: { id: line.id }, data: { plannedAmount: amount },
        });
        return { ...updated, plannedAmount: updated.plannedAmount.toString(),
          spentAmount: '0', remaining: '0' };
      });
    },
  },
};
```

The returned values after a change are recalculated the next time the summary is read, so the app should refresh the summary after any change.

## 6. Expenses

Add to the GraphQL types.

```ts
type Expense {
  id: ID!
  amount: String!
  description: String!
  receiptUrl: String
  spentOn: String!
  budgetLineId: ID
}

input ExpenseInput {
  projectId: ID!
  budgetLineId: ID
  amount: String!
  description: String!
  receiptUrl: String
  spentOn: String!
}

extend type Query {
  expenses(projectId: ID!, skip: Int, take: Int): [Expense!]!
}

extend type Mutation {
  addExpense(input: ExpenseInput!): Expense!
}
```

Create `src/graphql/resolvers/expenses.ts`. The `addExpense` function shown in the CASL guide becomes this complete version.

```ts
import { GraphQLError } from 'graphql';
import { subject } from '@casl/ability';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { toDecimal } from '../../lib/money.js';

export const expenseResolvers = {
  Query: {
    expenses: async (_: unknown, { projectId, skip = 0, take = 50 }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);
      if (!ability.can('read', subject('Expense', {
        companyId: project.companyId, projectId: project.id,
      } as any))) throw forbid();

      const rows = await ctx.prisma.expense.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { spentOn: 'desc' },
        skip,
        take: Math.min(take, 100),
      });
      return rows.map((e) => ({
        ...e, amount: e.amount.toString(), spentOn: e.spentOn.toISOString(),
      }));
    },
  },

  Mutation: {
    addExpense: async (_: unknown, { input }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      const project = await loadProject(ctx, input.projectId);
      if (!ability.can('create', subject('Expense', {
        companyId: project.companyId, projectId: project.id,
      } as any))) throw forbid();

      if (input.budgetLineId) {
        const line = await ctx.prisma.budgetLine.findFirst({
          where: { id: input.budgetLineId, projectId: project.id },
        });
        if (!line) throw new GraphQLError('Budget line not found in this project');
      }

      const e = await ctx.prisma.expense.create({
        data: {
          companyId: user.companyId,
          projectId: project.id,
          budgetLineId: input.budgetLineId ?? null,
          amount: toDecimal(input.amount),
          description: input.description,
          receiptUrl: input.receiptUrl ?? null,
          spentOn: new Date(input.spentOn),
          recordedById: user.userId,
        },
      });
      return { ...e, amount: e.amount.toString(), spentOn: e.spentOn.toISOString() };
    },
  },
};
```

An expense that pushes a budget line over its planned amount is still saved, because real sites overspend. The summary shows a negative remaining amount, and a later version can notify the engineer.

## 7. Document library

Add to the GraphQL types.

```ts
enum DocumentCategory { BLUEPRINT MEASUREMENT QUOTATION BUDGET CONTRACT PERMIT OTHER }
enum DocumentStatus { DRAFT SENT SIGNED REJECTED }

type Document {
  id: ID!
  category: DocumentCategory!
  title: String!
  version: Int!
  fileUrl: String!
  status: DocumentStatus!
  isCurrent: Boolean!
  signedAt: String
  createdAt: String!
}

input DocumentInput {
  projectId: ID!
  category: DocumentCategory!
  title: String!
  fileUrl: String!
}

extend type Query {
  documents(projectId: ID!, category: DocumentCategory, includeOld: Boolean): [Document!]!
}

extend type Mutation {
  uploadDocument(input: DocumentInput!): Document!
  changeDocumentStatus(id: ID!, status: DocumentStatus!): Document!
}
```

Create `src/graphql/resolvers/documents.ts`. Uploading a document with the same title and category creates the next version, and the older version stops being current.

```ts
import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { subject } from '@casl/ability';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';

// Allowed status moves: who may do them is checked below
const NEXT: Record<string, string[]> = {
  DRAFT: ['SENT'],
  SENT: ['SIGNED', 'REJECTED', 'DRAFT'],
  REJECTED: ['DRAFT'],
  SIGNED: [],
};

export const documentResolvers = {
  Query: {
    documents: async (_: unknown, { projectId, category, includeOld }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);
      const docs = await ctx.prisma.document.findMany({
        where: {
          AND: [
            { projectId: project.id },
            accessibleBy(ability, 'read').Document,
            category ? { category } : {},
            includeOld ? {} : { isCurrent: true },
          ],
        },
        orderBy: [{ category: 'asc' }, { createdAt: 'desc' }],
      });
      return docs.map((d) => ({
        ...d,
        signedAt: d.signedAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      }));
    },
  },

  Mutation: {
    uploadDocument: async (_: unknown, { input }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      const project = await loadProject(ctx, input.projectId);
      if (!ability.can('create', subject('Document', {
        companyId: project.companyId, projectId: project.id,
      } as any))) throw forbid();

      return ctx.prisma.$transaction(async (tx) => {
        const previous = await tx.document.findFirst({
          where: {
            projectId: project.id, category: input.category,
            title: input.title, isCurrent: true,
          },
        });
        if (previous?.status === 'SIGNED') {
          throw new GraphQLError(
            'A signed document cannot be replaced. Upload it with a new title instead.'
          );
        }
        if (previous) {
          await tx.document.update({
            where: { id: previous.id }, data: { isCurrent: false },
          });
        }
        const d = await tx.document.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            category: input.category,
            title: input.title,
            fileUrl: input.fileUrl,
            version: (previous?.version ?? 0) + 1,
            uploadedBy: user.userId,
          },
        });
        return { ...d, signedAt: null, createdAt: d.createdAt.toISOString() };
      });
    },

    changeDocumentStatus: async (_: unknown, { id, status }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      const doc = await ctx.prisma.document.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!doc) throw new GraphQLError('Document not found');
      const project = await loadProject(ctx, doc.projectId);

      if (!NEXT[doc.status].includes(status)) {
        throw new GraphQLError(`A ${doc.status} document cannot become ${status}`);
      }

      // Staff send documents. The client, or staff on the client's behalf, signs.
      const isStaff = ['OWNER', 'ENGINEER'].includes(user.role);
      const isClient = user.role === 'CLIENT';
      if (['SENT', 'DRAFT'].includes(status) && !isStaff) throw forbid();
      if (['SIGNED', 'REJECTED'].includes(status) && !(isStaff || isClient)) throw forbid();
      if (isStaff && !ability.can('update', subject('Document', {
        companyId: project.companyId, projectId: project.id,
      } as any))) throw forbid();

      const d = await ctx.prisma.document.update({
        where: { id },
        data: { status, signedAt: status === 'SIGNED' ? new Date() : null },
      });
      return { ...d, signedAt: d.signedAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString() };
    },
  },
};
```

There is one gap to close in the CASL guide. Clients can read signed documents only, but to sign a contract they must see it while it is in the sent status. Change the client rule in `defineAbility.ts` so that clients read documents with status SENT or SIGNED, and add an update rule that lets them change only documents in their own projects.

```ts
can('read', 'Document', { ...inMyProjects, status: { in: ['SENT', 'SIGNED'] } });
can('update', 'Document', { ...inMyProjects, status: 'SENT' });
```

The `changeDocumentStatus` function above already limits clients to signing or rejecting, never sending or editing.

## 8. Merge the resolvers

In `src/graphql/resolvers/index.ts`, bring everything together.

```ts
import { authResolvers } from './auth.js';
import { projectResolvers, projectMutations, projectFields } from './projects.js';
import { clientResolvers } from './clients.js';
import { budgetResolvers } from './budget.js';
import { expenseResolvers } from './expenses.js';
import { documentResolvers } from './documents.js';

export const resolvers = {
  Query: {
    health: () => 'Construction API is running',
    me: /* as before */,
    ...projectResolvers.Query,
    ...clientResolvers.Query,
    ...budgetResolvers.Query,
    ...expenseResolvers.Query,
    ...documentResolvers.Query,
  },
  Mutation: {
    ...authResolvers.Mutation,
    ...projectMutations,
    ...clientResolvers.Mutation,
    ...budgetResolvers.Mutation,
    ...expenseResolvers.Mutation,
    ...documentResolvers.Mutation,
  },
  Project: projectFields.Project,
  Client: clientResolvers.Client,
};
```

Export `projectMutations` and `projectFields` from `projects.ts`.

## 9. File upload links

Documents, receipts and later photos are uploaded straight to cloud storage. The API gives the app a short-lived upload link, the app uploads the file, then sends the final file link in `uploadDocument` or `addExpense`. This is built as its own step, using Cloudflare R2 or Amazon S3, and is the next guide.

Until then, you can test the document flow by sending any web address as `fileUrl`.

## 10. Test it

Use an owner token for the first steps.

1. Create a client with `createClient`, then a project with `createProject`. The owner appears as a member.
2. Create two budget lines with `createBudgetLine`. A line that pushes the total over the project budget must fail.
3. Call `budgetSummary`. Planned, spent, remaining and unallocated amounts add up.
4. Add an expense with `addExpense` linked to a line. The summary shows the spent amount.
5. Call `changeBudgetLine` without a reason, which must fail, then with a reason. A change record is saved.
6. Upload a contract with `uploadDocument`, then the same title again. Version 2 becomes current.
7. Call `changeProjectPhase` to CONSTRUCTION before any contract is signed. It must fail.
8. Move the contract from DRAFT to SENT. Log in as the client linked to this project, and sign it with `changeDocumentStatus`.
9. Move the project through SIGNING to CONSTRUCTION. It now works.
10. Log in as a worker in the same company who is not a member of the project. `projects` returns nothing, and `budgetSummary` returns not found.
11. Log in as a user from another company. Every query on these projects returns nothing.

## 11. Next steps

1. File upload links with cloud storage.
2. Stages, tasks and progress reports with the location check.
3. Flutter app screens for login, projects, documents and reports.
4. Nuxt web dashboard, including the super admin section.
