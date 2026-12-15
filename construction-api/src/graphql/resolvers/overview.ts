import { accessibleBy } from '@casl/prisma';
import { Context } from '../../context.js';
import { requireUser } from '../../abilities/guard.js';

export const overviewResolvers = {
  Query: {
    companyOverview: async (_: unknown, __: unknown, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const projects = accessibleBy(ability, 'read').Project;
      const reports = accessibleBy(ability, 'read').ProgressReport;
      const tasks = accessibleBy(ability, 'read').Task;

      const [activeProjects, pendingReviews, unverifiedReports, overdueTasks, reportsThisWeek] =
        await Promise.all([
          ctx.prisma.project.count({ where: { AND: [projects, { phase: 'CONSTRUCTION' }] } }),
          ctx.prisma.progressReport.count({
            where: { AND: [reports, { status: 'PENDING_REVIEW' }] },
          }),
          ctx.prisma.progressReport.count({
            where: { AND: [reports, { status: 'PENDING_REVIEW', locationVerified: false }] },
          }),
          ctx.prisma.task.count({
            where: {
              AND: [
                tasks,
                { dueDate: { lt: new Date() } },
                { status: { in: ['NOT_STARTED', 'IN_PROGRESS', 'DELAYED'] } },
              ],
            },
          }),
          ctx.prisma.progressReport.count({
            where: { AND: [reports, { capturedAt: { gte: weekAgo } }] },
          }),
        ]);

      return { activeProjects, pendingReviews, unverifiedReports, overdueTasks, reportsThisWeek };
    },
  },
};
