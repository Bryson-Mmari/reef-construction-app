import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput } from '../../lib/validate.js';
import { recordActivity } from '../../lib/activity.js';

const scheduleInput = z.object({
  name: z.string().trim().min(2).max(100),
  template: z.enum(['EXECUTIVE_DASHBOARD', 'TRIAL_BALANCE', 'INCOME_STATEMENT', 'AR_AGING', 'AP_AGING']),
  recipients: z.array(z.string().email().max(200)).min(1).max(20),
  filters: z.string().max(1000).optional().nullable(),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
  language: z.enum(['en', 'sw']).optional().default('en'),
});

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!['OWNER', 'ACCOUNTANT'].includes(user.role)) throw forbid();
  return user;
};

export const reportingResolvers = {
  Query: {
    reportSchedules: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.reportSchedule.findMany({
        where: { companyId: user.companyId },
        include: { deliveries: { orderBy: { deliveredAt: 'desc' }, take: 10 } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    },
  },
  Mutation: {
    scheduleReport: async (_: unknown, { input }: any, ctx: Context) => {
      const user = reader(ctx);
      const data = parseInput(scheduleInput, input);
      let filters: Record<string, unknown> = {};
      if (data.filters) {
        try {
          const parsed = JSON.parse(data.filters);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
          filters = parsed;
        } catch {
          throw new GraphQLError('Filters must be a JSON object');
        }
      }
      const allowedKeys = new Set(['from', 'to']);
      if (Object.keys(filters).some((key) => !allowedKeys.has(key))) {
        throw new GraphQLError('Unsupported report filter');
      }
      for (const key of ['from', 'to']) {
        const value = filters[key];
        if (value !== undefined && (typeof value !== 'string' || Number.isNaN(new Date(value).getTime()))) {
          throw new GraphQLError(`Invalid ${key} date filter`);
        }
      }
      if (filters.from && filters.to && String(filters.from) > String(filters.to)) {
        throw new GraphQLError('The start date is after the end date');
      }
      const row = await ctx.prisma.reportSchedule.create({
        data: {
          companyId: user.companyId,
          ownerId: user.userId,
          name: data.name,
          template: data.template,
          recipients: [...new Set(data.recipients.map((email) => email.toLowerCase()))],
          filters: filters as any,
          frequency: data.frequency,
          language: data.language,
        },
        include: { deliveries: true },
      });
      await recordActivity(ctx, {
        action: 'report.schedule_created',
        entityType: 'ReportSchedule',
        entityId: row.id,
        after: { template: row.template, frequency: row.frequency, recipients: row.recipients },
      });
      return row;
    },
    cancelReportSchedule: async (_: unknown, { id }: any, ctx: Context) => {
      const user = reader(ctx);
      const result = await ctx.prisma.reportSchedule.updateMany({
        where: { id, companyId: user.companyId, active: true },
        data: { active: false },
      });
      if (!result.count) throw new GraphQLError('Report schedule not found or already cancelled');
      await recordActivity(ctx, {
        action: 'report.schedule_cancelled',
        entityType: 'ReportSchedule',
        entityId: id,
      });
      return true;
    },
  },
  ReportSchedule: {
    filters: (row: any) => JSON.stringify(row.filters ?? {}),
    nextRunAt: (row: any) => row.nextRunAt.toISOString(),
    lastRunAt: (row: any) => row.lastRunAt?.toISOString() ?? null,
    createdAt: (row: any) => row.createdAt.toISOString(),
  },
  ReportDelivery: {
    deliveredAt: (row: any) => row.deliveredAt.toISOString(),
  },
};
