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
import { stageResolvers } from './stages.js';
import { reportResolvers, reportQueries } from './reports.js';
import { notificationResolvers } from './notifications.js';
import { superAdminResolvers } from './superAdmin.js';
import { overviewResolvers } from './overview.js';
import { teamResolvers } from './team.js';

export const resolvers = {
  Query: {
    ...healthResolvers.Query,
    ...projectResolvers.Query,
    ...clientResolvers.Query,
    ...budgetResolvers.Query,
    ...expenseResolvers.Query,
    ...documentResolvers.Query,
    ...stageResolvers.Query,
    ...reportQueries.Query,
    ...notificationResolvers.Query,
    ...authResolvers.Query,
    ...superAdminResolvers.Query,
    ...overviewResolvers.Query,
    ...teamResolvers.Query,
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
    ...stageResolvers.Mutation,
    ...reportResolvers.Mutation,
    ...notificationResolvers.Mutation,
    ...superAdminResolvers.Mutation,
    ...teamResolvers.Mutation,
  },
  Project: projectFields.Project,
  Client: clientResolvers.Client,
  Stage: stageResolvers.Stage,
  Task: stageResolvers.Task,
  ProgressReport: reportQueries.ProgressReport,
  Document: documentResolvers.Document,
};
