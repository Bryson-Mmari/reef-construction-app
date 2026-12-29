import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { withTx } from '../../lib/tenant.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

const lineInput = z.object({
  activityId: z.string().uuid().optional().nullable(),
  description: z.string().min(2).max(500),
  quantity: moneyString.optional().nullable(),
  uom: z.string().max(20).optional().nullable(),
  labourCount: z.number().int().min(0).max(10000).optional(),
  equipmentHours: moneyString.optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

const reportInput = z.object({
  projectId: z.string().uuid(),
  date: dateString,
  weather: z.string().max(100).optional().nullable(),
  labourCount: z.number().int().min(0).max(10000).optional(),
  plantCount: z.number().int().min(0).max(10000).optional(),
  notes: z.string().max(2000).optional().nullable(),
  lines: z.array(lineInput).max(100).optional(),
});

const updateInput = z.object({
  weather: z.string().max(100).optional().nullable(),
  labourCount: z.number().int().min(0).max(10000).optional(),
  plantCount: z.number().int().min(0).max(10000).optional(),
  notes: z.string().max(2000).optional().nullable(),
  lines: z.array(lineInput).max(100).optional(),
});

const listInput = z.object({
  projectId: z.string().uuid(),
  from: dateString.optional().nullable(),
  to: dateString.optional().nullable(),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED']).optional().nullable(),
});

const idInput = z.object({ id: z.string().uuid() });

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!WRITERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

const checkLines = async (ctx: Context, projectId: string, lines: any[] = []) => {
  for (const l of lines) {
    if (!l.activityId) continue;
    const activity = await ctx.prisma.projectActivity.findFirst({
      where: { id: l.activityId, projectId },
    });
    if (!activity) throw new GraphQLError('An activity is not in this project', { extensions: { code: 'NOT_FOUND' } });
  }
};

export const siteReportResolvers = {
  Query: {
    siteDailyReports: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { projectId, from, to, status } = parseInput(listInput, args);
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.siteDailyReport.findMany({
        where: {
          projectId: project.id,
          companyId: project.companyId,
          ...(status ? { status } : {}),
          ...(from || to
            ? {
                date: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(to) } : {}),
                },
              }
            : {}),
        },
        orderBy: { date: 'desc' },
        ...page(args),
      });
    },

    siteDailyReport: async (_: unknown, { id }: any, ctx: Context) => {
      reader(ctx);
      const row = await ctx.prisma.siteDailyReport.findFirst({
        where: { id, companyId: ctx.user!.companyId },
      });
      if (!row) return null;
      await loadProject(ctx, row.projectId);
      return row;
    },
  },

  Mutation: {
    createSiteDailyReport: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(reportInput, input);
      const project = await loadProject(ctx, data.projectId);
      const lines = data.lines ?? [];
      await checkLines(ctx, project.id, lines);

      const labour =
        data.labourCount ?? lines.reduce((sum, l) => sum + (l.labourCount ?? 0), 0);

      try {
        return await ctx.prisma.siteDailyReport.create({
          data: {
            companyId: project.companyId,
            projectId: project.id,
            date: new Date(data.date),
            weather: data.weather ?? null,
            labourCount: labour,
            plantCount: data.plantCount ?? 0,
            notes: data.notes ?? null,
            createdById: user.userId,
            lines: {
              create: lines.map((l) => ({
                companyId: project.companyId,
                activityId: l.activityId ?? null,
                description: l.description,
                quantity: l.quantity ? toDecimal(l.quantity) : null,
                uom: l.uom ?? null,
                labourCount: l.labourCount ?? 0,
                equipmentHours: l.equipmentHours ? toDecimal(l.equipmentHours) : null,
                note: l.note ?? null,
              })),
            },
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('A daily report already exists for that date', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    updateSiteDailyReport: async (_: unknown, { id, input }: any, ctx: Context) => {
      writer(ctx);
      const data = parseInput(updateInput, input);
      const row = await ctx.prisma.siteDailyReport.findFirst({
        where: { id, companyId: ctx.user!.companyId },
      });
      if (!row) throw new GraphQLError('Daily report not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'DRAFT') throw new GraphQLError('Only a draft can be edited', { extensions: { code: 'CONFLICT' } });
      await loadProject(ctx, row.projectId);
      if (data.lines) await checkLines(ctx, row.projectId, data.lines);

      return withTx(ctx, async (tx) => {
        if (data.lines) {
          await tx.siteDailyReportLine.deleteMany({ where: { reportId: row.id } });
          await tx.siteDailyReportLine.createMany({
            data: data.lines.map((l) => ({
              companyId: row.companyId,
              reportId: row.id,
              activityId: l.activityId ?? null,
              description: l.description,
              quantity: l.quantity ? toDecimal(l.quantity) : null,
              uom: l.uom ?? null,
              labourCount: l.labourCount ?? 0,
              equipmentHours: l.equipmentHours ? toDecimal(l.equipmentHours) : null,
              note: l.note ?? null,
            })),
          });
        }
        return tx.siteDailyReport.update({
          where: { id: row.id },
          data: {
            ...(data.weather !== undefined ? { weather: data.weather } : {}),
            ...(data.labourCount !== undefined ? { labourCount: data.labourCount } : {}),
            ...(data.plantCount !== undefined ? { plantCount: data.plantCount } : {}),
            ...(data.notes !== undefined ? { notes: data.notes } : {}),
          },
        });
      });
    },

    submitSiteDailyReport: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.siteDailyReport.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Daily report not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'DRAFT') throw new GraphQLError('This report is not a draft', { extensions: { code: 'CONFLICT' } });
      return ctx.prisma.siteDailyReport.update({
        where: { id },
        data: { status: 'SUBMITTED', submittedById: user.userId },
      });
    },

    approveSiteDailyReport: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.siteDailyReport.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Daily report not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'SUBMITTED') {
        throw new GraphQLError('Only a submitted report can be approved', { extensions: { code: 'CONFLICT' } });
      }
      return ctx.prisma.siteDailyReport.update({
        where: { id },
        data: { status: 'APPROVED', approvedById: user.userId, approvedAt: new Date() },
      });
    },
  },

  SiteDailyReport: {
    date: (r: any) => isoDate(r.date),
    approvedAt: (r: any) => r.approvedAt?.toISOString() ?? null,
    createdAt: (r: any) => r.createdAt.toISOString(),
    project: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.findUniqueOrThrow({ where: { id: r.projectId } }),
    lines: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.siteDailyReportLine.findMany({ where: { reportId: r.id } }),
  },

  SiteDailyReportLine: {
    quantity: (l: any) => l.quantity?.toString() ?? null,
    equipmentHours: (l: any) => l.equipmentHours?.toString() ?? null,
    activity: (l: any, _: unknown, ctx: Context) =>
      l.activityId ? ctx.prisma.projectActivity.findUnique({ where: { id: l.activityId } }) : null,
  },
};
