import { GraphQLError } from 'graphql';
import { subject } from '@casl/ability';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { toDecimal } from '../../lib/money.js';
import { assertFileInProject } from '../../storage/check.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { notifyLater } from '../../notifications/notify.js';
import {
  projectStaff,
  companyOwners,
  companyWideAccountants,
} from '../../notifications/audience.js';

const expenseInput = z.object({
  projectId: z.string().uuid(),
  budgetLineId: z.string().uuid().optional().nullable(),
  amount: moneyString,
  description: z.string().min(1).max(500),
  receiptUrl: z.string().min(5).max(500).optional().nullable(),
  spentOn: dateString,
});

export const expenseResolvers = {
  Query: {
    expenses: async (
      _: unknown,
      { projectId, skip = 0, take = 50 }: any,
      ctx: Context
    ) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);
      if (
        !ability.can(
          'read',
          subject('Expense', {
            companyId: project.companyId,
            projectId: project.id,
          } as any)
        )
      ) {
        throw forbid();
      }

      const rows = await ctx.prisma.expense.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { spentOn: 'desc' },
        skip,
        take: Math.min(take, 100),
      });
      return rows.map((e) => ({
        ...e,
        amount: e.amount.toString(),
        spentOn: e.spentOn.toISOString(),
        createdAt: e.createdAt.toISOString(),
      }));
    },
  },

  Mutation: {
    addExpense: async (_: unknown, { input }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      const data = parseInput(expenseInput, input);
      const project = await loadProject(ctx, data.projectId);
      if (
        !ability.can(
          'create',
          subject('Expense', {
            companyId: project.companyId,
            projectId: project.id,
          } as any)
        )
      ) {
        throw forbid();
      }

      if (data.budgetLineId) {
        const line = await ctx.prisma.budgetLine.findFirst({
          where: { id: data.budgetLineId, projectId: project.id },
        });
        if (!line) {
          throw new GraphQLError('Budget line not found in this project');
        }
      }

      if (data.receiptUrl) {
        await assertFileInProject(
          data.receiptUrl,
          project.companyId,
          project.id
        );
      }

      const e = await ctx.prisma.expense.create({
        data: {
          companyId: user.companyId,
          projectId: project.id,
          budgetLineId: data.budgetLineId ?? null,
          amount: toDecimal(data.amount),
          description: data.description,
          receiptUrl: data.receiptUrl ?? null,
          spentOn: new Date(data.spentOn),
          recordedById: user.userId,
        },
      });

      if (data.budgetLineId) {
        const line = await ctx.prisma.budgetLine.findUnique({
          where: { id: data.budgetLineId },
          include: { expenses: { select: { amount: true } } },
        });
        if (line) {
          const spent = line.expenses.reduce(
            (s, x) => s.add(x.amount),
            toDecimal(0)
          );
          const before = spent.sub(e.amount);
          // Notify only at the moment the line crosses its plan, not on every
          // expense after.
          if (spent.gt(line.plannedAmount) && before.lte(line.plannedAmount)) {
            notifyLater({
              companyId: project.companyId,
              userIds: [
                ...(await projectStaff(project.id, ['ENGINEER', 'ACCOUNTANT'])),
                ...(await companyOwners(project.companyId)),
                ...(await companyWideAccountants(project.companyId)),
              ],
              excludeUserId: user.userId,
              type: 'BUDGET_EXCEEDED',
              title: 'Budget line is over its plan',
              body: `${line.category} in ${project.name}`,
              projectId: project.id,
              targetType: 'Budget',
              targetId: line.id,
            });
          }
        }
      }

      return {
        ...e,
        amount: e.amount.toString(),
        spentOn: e.spentOn.toISOString(),
        createdAt: e.createdAt.toISOString(),
      };
    },
  },
};
