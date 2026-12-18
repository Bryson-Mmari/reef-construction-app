import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, moneyString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER'];

const costCodeInput = z.object({
  code: z.string().min(1).max(30),
  name: z.string().min(2).max(200),
  parentId: z.string().uuid().optional().nullable(),
});

const costCodeUpdate = z.object({
  name: z.string().min(2).max(200).optional(),
  parentId: z.string().uuid().optional().nullable(),
  isActive: z.boolean().optional(),
});

const commitmentInput = z.object({
  projectId: z.string().uuid(),
  costCodeId: z.string().uuid().optional().nullable(),
  description: z.string().min(2).max(500),
  amount: moneyString,
  currency: z.string().length(3).optional().nullable(),
  sourceType: z.string().max(30).optional().nullable(),
  sourceId: z.string().max(100).optional().nullable(),
});

const forecastInput = z.object({
  projectId: z.string().uuid(),
  costToComplete: moneyString,
  note: z.string().max(500).optional().nullable(),
});

const idInput = z.object({ id: z.string().uuid() });
const projectInput = z.object({ projectId: z.string().uuid() });

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!WRITERS.includes(user.role)) throw forbid();
  return user;
};

export const costControlResolvers = {
  Query: {
    costCodes: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.costCode.findMany({
        where: { companyId: user.companyId },
        orderBy: { code: 'asc' },
      });
    },

    costCommitments: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { projectId } = parseInput(projectInput, args);
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.costCommitment.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { createdAt: 'desc' },
      });
    },

    costForecasts: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { projectId } = parseInput(projectInput, args);
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.costForecast.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      });
    },

    projectCostReport: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { projectId } = parseInput(projectInput, args);
      const project = await loadProject(ctx, projectId);
      const where = { projectId: project.id, companyId: project.companyId };

      const [budgetAgg, commitAgg, ledgerAgg, expenseAgg, forecast, budgetByCode, commitByCode] =
        await Promise.all([
          ctx.prisma.budgetLine.aggregate({ where, _sum: { plannedAmount: true } }),
          ctx.prisma.costCommitment.aggregate({
            where: { ...where, status: 'OPEN' },
            _sum: { amount: true },
          }),
          ctx.prisma.journalLine.aggregate({
            where: {
              ...where,
              entry: { companyId: project.companyId, status: { in: ['POSTED', 'REVERSED'] } },
              account: { type: 'EXPENSE' },
            },
            _sum: { debit: true, credit: true },
          }),
          ctx.prisma.expense.aggregate({ where, _sum: { amount: true } }),
          ctx.prisma.costForecast.findFirst({
            where,
            orderBy: { createdAt: 'desc' },
          }),
          ctx.prisma.budgetLine.groupBy({
            by: ['costCodeId'],
            where,
            _sum: { plannedAmount: true },
          }),
          ctx.prisma.costCommitment.groupBy({
            by: ['costCodeId'],
            where: { ...where, status: 'OPEN' },
            _sum: { amount: true },
          }),
        ]);

      const budget = budgetAgg._sum.plannedAmount ?? toDecimal(0);
      const committed = commitAgg._sum.amount ?? toDecimal(0);
      const ledgerActual = (ledgerAgg._sum.debit ?? toDecimal(0)).sub(
        ledgerAgg._sum.credit ?? toDecimal(0)
      );
      const expenseActual = expenseAgg._sum.amount ?? toDecimal(0);
      const actual = ledgerActual.add(expenseActual);
      const ctc = forecast?.costToComplete ?? toDecimal(0);
      const eac = actual.add(committed).add(ctc);
      const variance = budget.sub(eac);
      const utilization = budget.eq(0)
        ? toDecimal(0)
        : actual.add(committed).div(budget).mul(100);

      const codeIds = [
        ...new Set([
          ...budgetByCode.map((b) => b.costCodeId),
          ...commitByCode.map((c) => c.costCodeId),
        ]),
      ].filter(Boolean) as string[];
      const codes = await ctx.prisma.costCode.findMany({
        where: { companyId: project.companyId, id: { in: codeIds } },
      });

      const rows = codeIds.map((id) => {
        const code = codes.find((c) => c.id === id) ?? null;
        const b = budgetByCode.find((x) => x.costCodeId === id)?._sum.plannedAmount ?? toDecimal(0);
        const c = commitByCode.find((x) => x.costCodeId === id)?._sum.amount ?? toDecimal(0);
        return {
          costCode: code,
          budget: b.toString(),
          committed: c.toString(),
        };
      });

      return {
        budget: budget.toString(),
        committed: committed.toString(),
        actual: actual.toString(),
        ledgerActual: ledgerActual.toString(),
        expenseActual: expenseActual.toString(),
        forecast: ctc.toString(),
        eac: eac.toString(),
        variance: variance.toString(),
        utilizationPct: utilization.toFixed(2),
        rows,
      };
    },
  },

  Mutation: {
    createCostCode: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(costCodeInput, input);
      if (data.parentId) {
        const parent = await ctx.prisma.costCode.findFirst({
          where: { id: data.parentId, companyId: user.companyId },
        });
        if (!parent) throw new GraphQLError('Parent cost code not found');
      }
      try {
        return await ctx.prisma.costCode.create({
          data: {
            companyId: user.companyId,
            code: data.code,
            name: data.name,
            parentId: data.parentId ?? null,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This cost code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    updateCostCode: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(costCodeUpdate, input);
      const row = await ctx.prisma.costCode.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Cost code not found');
      if (data.parentId === id) throw new GraphQLError('A cost code cannot be its own parent');
      if (data.parentId) {
        const parent = await ctx.prisma.costCode.findFirst({
          where: { id: data.parentId, companyId: user.companyId },
        });
        if (!parent) throw new GraphQLError('Parent cost code not found');
        let cursor: any = parent;
        while (cursor?.parentId) {
          if (cursor.parentId === id) throw new GraphQLError('That would make a loop');
          cursor = await ctx.prisma.costCode.findUnique({ where: { id: cursor.parentId } });
        }
      }
      return ctx.prisma.costCode.update({
        where: { id },
        data: {
          ...(data.name ? { name: data.name } : {}),
          ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
      });
    },

    addCostCommitment: async (_: unknown, { input }: any, ctx: Context) => {
      writer(ctx);
      const data = parseInput(commitmentInput, input);
      const project = await loadProject(ctx, data.projectId);
      if (data.costCodeId) {
        const code = await ctx.prisma.costCode.findFirst({
          where: { id: data.costCodeId, companyId: project.companyId },
        });
        if (!code) throw new GraphQLError('Cost code not found');
      }
      return ctx.prisma.costCommitment.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          costCodeId: data.costCodeId ?? null,
          description: data.description,
          amount: toDecimal(data.amount),
          currency: data.currency ?? 'TZS',
          sourceType: data.sourceType ?? 'MANUAL',
          sourceId: data.sourceId ?? null,
        },
      });
    },

    closeCostCommitment: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.costCommitment.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Commitment not found');
      return ctx.prisma.costCommitment.update({
        where: { id },
        data: { status: 'CLOSED' },
      });
    },

    setCostForecast: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(forecastInput, input);
      const project = await loadProject(ctx, data.projectId);
      return ctx.prisma.costForecast.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          costToComplete: toDecimal(data.costToComplete),
          note: data.note ?? null,
          updatedById: user.userId,
        },
      });
    },
  },

  CostCode: {
    parent: (c: any, _: unknown, ctx: Context) =>
      c.parentId ? ctx.prisma.costCode.findUnique({ where: { id: c.parentId } }) : null,
  },

  CostCommitment: {
    amount: (c: any) => c.amount.toString(),
    createdAt: (c: any) => c.createdAt.toISOString(),
    costCode: (c: any, _: unknown, ctx: Context) =>
      c.costCodeId ? ctx.prisma.costCode.findUnique({ where: { id: c.costCodeId } }) : null,
  },

  CostForecast: {
    costToComplete: (f: any) => f.costToComplete.toString(),
    createdAt: (f: any) => f.createdAt.toISOString(),
    updatedBy: (f: any, _: unknown, ctx: Context) =>
      ctx.prisma.user.findUnique({ where: { id: f.updatedById } }),
  },
};
