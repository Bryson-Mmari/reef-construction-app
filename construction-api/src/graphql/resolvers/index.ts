import { Context } from '../../context.js';
import { authResolvers } from './auth.js';
import { healthResolvers } from './health.js';
import {
  projectResolvers,
  projectMutations,
  projectFields,
} from './projects.js';
import { clientResolvers } from './clients.js';
import { budgetResolvers } from './budget.js';
import { expenseResolvers } from './expenses.js';
import { documentResolvers } from './documents.js';
import { superAdminResolvers } from './superAdmin.js';

export const resolvers = {
  Query: {
    ...healthResolvers.Query,
    ...projectResolvers.Query,
    ...clientResolvers.Query,
    ...budgetResolvers.Query,
    ...expenseResolvers.Query,
    ...documentResolvers.Query,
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
    ...projectMutations,
    ...clientResolvers.Mutation,
    ...budgetResolvers.Mutation,
    ...expenseResolvers.Mutation,
    ...documentResolvers.Mutation,
    ...superAdminResolvers.Mutation,
  },
  Project: projectFields.Project,
  Client: clientResolvers.Client,
};
