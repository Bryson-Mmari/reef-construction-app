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

    // Workers see only tasks assigned to them; supervisors see company tasks.
    tasks: async (_: unknown, __: unknown, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.task.findMany({
        where: accessibleBy(ability, 'read').Task,
        orderBy: { createdAt: 'desc' },
      });
    },
  },

  Project: {
    // Budget amounts are on the project row, so hide them for roles that
    // should not see them. The GraphQL field is nullable for this.
    totalBudget: (project: any, _: unknown, ctx: Context) => {
      const role = ctx.user?.role;
      const canSeeAmounts =
        role === 'OWNER' || role === 'ENGINEER' || role === 'ACCOUNTANT';
      return canSeeAmounts ? project.totalBudget : null;
    },
  },
};
