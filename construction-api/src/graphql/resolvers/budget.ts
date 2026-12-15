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
      const project = await loadProject(ctx, input.projectId);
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

      const amount = toDecimal(input.plannedAmount);

      // Planned lines may not exceed the project's total budget.
      const existing = await ctx.prisma.budgetLine.aggregate({
        where: { projectId: project.id },
        _sum: { plannedAmount: true },
      });
      const planned = (existing._sum.plannedAmount ?? toDecimal(0)).add(
        amount
      );
      if (planned.gt(project.totalBudget)) {
        throw new GraphQLError(
          'Budget lines are more than the project budget'
        );
      }

      if (input.stageId) {
        const stage = await ctx.prisma.stage.findFirst({
          where: { id: input.stageId, projectId: project.id },
        });
        if (!stage) throw new GraphQLError('Stage not found in this project');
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
      return {
        ...line,
        plannedAmount: line.plannedAmount.toString(),
        spentAmount: '0',
        remaining: line.plannedAmount.toString(),
      };
    },

    // Every change keeps the old value and the reason.
    changeBudgetLine: async (
      _: unknown,
      { id, newAmount, reason }: any,
      ctx: Context
    ) => {
      const { user, ability } = requireUser(ctx);
      if (!reason?.trim()) throw new GraphQLError('A reason is required');

      const line = await ctx.prisma.budgetLine.findFirst({
        where: { id, companyId: user.companyId },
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
          where: { id: line.id },
          data: { plannedAmount: amount },
        });
        return {
          ...updated,
          plannedAmount: updated.plannedAmount.toString(),
          spentAmount: '0',
          remaining: '0',
        };
      });
    },
  },
};
