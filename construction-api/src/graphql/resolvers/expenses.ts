import { subject } from '@casl/ability';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';

export const expenseResolvers = {
  Mutation: {
    // Single-action check: the ability must allow creating an expense on
    // the project the caller names.
    addExpense: async (_: unknown, { input }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);

      // Never trust a project ID from the client: it must belong to the
      // caller's company, otherwise a foreign project could be stamped with
      // the caller's companyId and slip past the ability check.
      const project = await ctx.prisma.project.findFirst({
        where: { id: input.projectId, companyId: user.companyId },
      });
      if (!project) throw forbid();

      const candidate = subject('Expense', {
        companyId: project.companyId,
        projectId: project.id,
      } as any);
      if (!ability.can('create', candidate)) throw forbid();

      return ctx.prisma.expense.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          budgetLineId: input.budgetLineId ?? null,
          amount: input.amount,
          description: input.description,
          spentOn: new Date(input.spentOn),
          recordedById: user.userId,
        },
      });
    },
  },
};
