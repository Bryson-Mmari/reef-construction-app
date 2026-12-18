import { GraphQLError } from 'graphql';
import { subject } from '@casl/ability';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { withTx } from '../../lib/tenant.js';
import { recordActivity } from '../../lib/activity.js';
import { toDecimal } from '../../lib/money.js';
import { parseInput, moneyString } from '../../lib/validate.js';

const budgetLineInput = z.object({
  projectId: z.string().uuid(),
  stageId: z.string().uuid().optional().nullable(),
  costCodeId: z.string().uuid().optional().nullable(),
  category: z.string().min(2).max(100),
  description: z.string().max(500).optional().nullable(),
  plannedAmount: moneyString,
});

const changeBudgetInput = z.object({
  id: z.string().uuid(),
  newAmount: moneyString,
  reason: z.string().min(3).max(500),
});

export const budgetResolvers = {
  Query: {
    budgetSummary: async (_: unknown, { projectId }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);
      if (
        !ability.can(
          'read',
          subject('BudgetLine', {
            companyId: project.companyId,
            projectId: project.id,
          } as any)
        )
      ) {
        throw forbid();
      }

      const lines = await ctx.prisma.budgetLine.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        include: { expenses: { select: { amount: true } } },
        orderBy: { createdAt: 'asc' },
      });

      const mapped = lines.map((l) => {
        const spent = l.expenses.reduce(
          (s, e) => s.add(e.amount),
          toDecimal(0)
        );
        return {
          id: l.id,
          category: l.category,
          description: l.description,
          stageId: l.stageId,
          costCodeId: l.costCodeId,
          plannedAmount: l.plannedAmount.toString(),
          spentAmount: spent.toString(),
          remaining: l.plannedAmount.sub(spent).toString(),
        };
      });

      const planned = lines.reduce(
        (s, l) => s.add(l.plannedAmount),
        toDecimal(0)
      );
      const spent = mapped.reduce(
        (s, l) => s.add(l.spentAmount),
        toDecimal(0)
      );

      return {
        totalBudget: project.totalBudget.toString(),
        totalPlanned: planned.toString(),
        totalSpent: spent.toString(),
        unallocated: project.totalBudget.sub(planned).toString(),
        lines: mapped,
      };
    },

    budgetChanges: async (_: unknown, { projectId, take = 50 }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);
      if (
        !ability.can(
          'read',
          subject('BudgetLine', {
            companyId: project.companyId,
            projectId: project.id,
          } as any)
        )
      ) {
        throw forbid();
      }

      const rows = await ctx.prisma.budgetChange.findMany({
        where: { companyId: project.companyId, budgetLine: { projectId: project.id } },
        orderBy: { createdAt: 'desc' },
        take: Math.min(take, 100),
        include: { budgetLine: { select: { category: true } } },
      });

      const people = await ctx.prisma.user.findMany({
        where: { id: { in: [...new Set(rows.map((r) => r.changedBy))] } },
        select: { id: true, firstName: true, lastName: true },
      });
      const names = new Map(
        people.map((p) => [p.id, [p.firstName, p.lastName].filter(Boolean).join(' ')])
      );

      return rows.map((r) => ({
        id: r.id,
        budgetLineId: r.budgetLineId,
        category: r.budgetLine.category,
        oldAmount: r.oldAmount.toString(),
        newAmount: r.newAmount.toString(),
        reason: r.reason,
        changedByName: names.get(r.changedBy) ?? 'Unknown',
        createdAt: r.createdAt.toISOString(),
      }));
    },
  },

  Mutation: {
    createBudgetLine: async (_: unknown, { input }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      const data = parseInput(budgetLineInput, input);
      const project = await loadProject(ctx, data.projectId);
      if (
        !ability.can(
          'create',
          subject('BudgetLine', {
            companyId: project.companyId,
            projectId: project.id,
          } as any)
        )
      ) {
        throw forbid();
      }

      const amount = toDecimal(data.plannedAmount);

      if (data.stageId) {
        const stage = await ctx.prisma.stage.findFirst({
          where: { id: data.stageId, projectId: project.id },
        });
        if (!stage) throw new GraphQLError('Stage not found in this project');
      }
      if (data.costCodeId) {
        const costCode = await ctx.prisma.costCode.findFirst({
          where: { id: data.costCodeId, companyId: project.companyId },
        });
        if (!costCode) throw new GraphQLError('Cost code not found');
      }

      // Lock the project row so two lines cannot pass the budget check together.
      return withTx(ctx, async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Project" WHERE id = ${project.id} FOR UPDATE`;

        // Planned lines may not exceed the project's total budget.
        const existing = await tx.budgetLine.aggregate({
          where: { projectId: project.id },
          _sum: { plannedAmount: true },
        });
        const planned = (existing._sum.plannedAmount ?? toDecimal(0)).add(amount);
        if (planned.gt(project.totalBudget)) {
          throw new GraphQLError('Budget lines are more than the project budget');
        }

        const line = await tx.budgetLine.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            stageId: data.stageId ?? null,
            costCodeId: data.costCodeId ?? null,
            category: data.category,
            description: data.description ?? null,
            plannedAmount: amount,
          },
        });
        return {
          ...line,
          plannedAmount: line.plannedAmount.toString(),
          spentAmount: '0',
          remaining: line.plannedAmount.toString(),
        };
      });
    },

    // Every change keeps the old value and the reason.
    changeBudgetLine: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const { user, ability } = requireUser(ctx);
      const data = parseInput(changeBudgetInput, args);

      const line = await ctx.prisma.budgetLine.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!line) throw new GraphQLError('Budget line not found');
      const project = await loadProject(ctx, line.projectId);
      if (
        !ability.can(
          'update',
          subject('BudgetLine', {
            companyId: project.companyId,
            projectId: project.id,
          } as any)
        )
      ) {
        throw forbid();
      }

      const amount = toDecimal(data.newAmount);

      return withTx(ctx, async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Project" WHERE id = ${project.id} FOR UPDATE`;

        // The same cap as creation: all other lines plus the new amount.
        const others = await tx.budgetLine.aggregate({
          where: { projectId: project.id, id: { not: line.id } },
          _sum: { plannedAmount: true },
        });
        const planned = (others._sum.plannedAmount ?? toDecimal(0)).add(amount);
        if (planned.gt(project.totalBudget)) {
          throw new GraphQLError('Budget lines are more than the project budget');
        }

        await tx.budgetChange.create({
          data: {
            companyId: user.companyId,
            budgetLineId: line.id,
            oldAmount: line.plannedAmount,
            newAmount: amount,
            reason: data.reason,
            changedBy: user.userId,
          },
        });
        const updated = await tx.budgetLine.update({
          where: { id: line.id },
          data: { plannedAmount: amount },
        });
        await recordActivity(ctx, {
          action: 'budget.line.changed',
          entityType: 'BudgetLine',
          entityId: line.id,
          projectId: project.id,
          before: { plannedAmount: line.plannedAmount.toString() },
          after: { plannedAmount: amount.toString() },
          reason: data.reason,
        });
        const spentAgg = await tx.expense.aggregate({
          where: { budgetLineId: line.id },
          _sum: { amount: true },
        });
        const spent = spentAgg._sum.amount ?? toDecimal(0);
        return {
          ...updated,
          plannedAmount: updated.plannedAmount.toString(),
          spentAmount: spent.toString(),
          remaining: updated.plannedAmount.sub(spent).toString(),
        };
      });
    },
  },
};
