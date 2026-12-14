import { Context } from '../../context.js';
import { authResolvers } from './auth.js';
import { healthResolvers } from './health.js';
import { projectResolvers } from './projects.js';
import { expenseResolvers } from './expenses.js';
import { superAdminResolvers } from './superAdmin.js';

export const resolvers = {
  Query: {
    ...healthResolvers.Query,
    ...projectResolvers.Query,
    ...authResolvers.Query,
    ...superAdminResolvers.Query,
    me: async (_: unknown, __: unknown, ctx: Context) => {
      if (!ctx.user) return null;
      return ctx.prisma.user.findFirst({
        where: { id: ctx.user.userId, companyId: ctx.user.companyId },
      });
    },
  },
  Mutation: {
    ...authResolvers.Mutation,
    ...expenseResolvers.Mutation,
    ...superAdminResolvers.Mutation,
  },
  Project: projectResolvers.Project,
};
