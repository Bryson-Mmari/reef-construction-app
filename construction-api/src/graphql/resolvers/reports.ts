import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { withTx } from '../../lib/tenant.js';
import { checkLocation } from '../../lib/locationCheck.js';
import { assertFileInProject } from '../../storage/check.js';
import { notifyLater } from '../../notifications/notify.js';
import { parseInput } from '../../lib/validate.js';
import { recordActivity } from '../../lib/activity.js';
import {
  projectStaff,
  companyOwners,
} from '../../notifications/audience.js';

const reportSchema = z.object({
  clientReportId: z.string().min(8).max(100),
  taskId: z.string().uuid(),
  notes: z.string().max(5000).optional().nullable(),
  capturedAt: z.string(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  accuracyM: z.number().min(0).optional().nullable(),
  mockLocation: z.boolean().optional().nullable(),
  progressPercent: z.number().int().min(0).max(100).optional().nullable(),
  media: z
    .array(
      z.object({
        type: z.enum(['PHOTO', 'VIDEO', 'FILE']),
        fileKey: z.string().min(5),
        capturedAt: z.string(),
        lat: z.number().optional().nullable(),
        lng: z.number().optional().nullable(),
      })
    )
    .min(1)
    .max(20),
});

const MANAGERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

export const reportResolvers = {
  Mutation: {
    submitReport: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = parseInput(reportSchema, input);

      // Retrying the same report returns the one already saved
      const duplicate = await ctx.prisma.progressReport.findUnique({
        where: {
          authorId_clientReportId: {
            authorId: user.userId,
            clientReportId: data.clientReportId,
          },
        },
      });
      if (duplicate) return duplicate;

      const task = await ctx.prisma.task.findFirst({
        where: { id: data.taskId, companyId: user.companyId },
      });
      if (!task) throw new GraphQLError('Task not found', { extensions: { code: 'NOT_FOUND' } });
      const project = await loadProject(ctx, task.projectId);

      // Workers report on their own tasks. Managers may report on any task.
      if (task.assigneeId !== user.userId && !MANAGERS.includes(user.role)) {
        throw forbid();
      }
      if (!['CONSTRUCTION', 'HANDOVER'].includes(project.phase)) {
        throw new GraphQLError('This project is not in construction', { extensions: { code: 'BAD_REQUEST' } });
      }

      const capturedAt = new Date(data.capturedAt);
      if (Number.isNaN(capturedAt.getTime())) {
        throw new GraphQLError('Invalid capture time', { extensions: { code: 'BAD_REQUEST' } });
      }
      const receivedAt = new Date();

      // Every file must belong to this project and be a photo or video upload
      for (const m of data.media) {
        const file = await assertFileInProject(
          m.fileKey,
          project.companyId,
          project.id
        );
        if (m.type === 'PHOTO' && file.kind !== 'photo') {
          throw new GraphQLError('Wrong file kind', { extensions: { code: 'BAD_REQUEST' } });
        }
        if (m.type === 'VIDEO' && file.kind !== 'video') {
          throw new GraphQLError('Wrong file kind', { extensions: { code: 'BAD_REQUEST' } });
        }
      }

      const check = await checkLocation({
        siteLat: project.siteLat,
        siteLng: project.siteLng,
        siteRadiusM: project.siteRadiusM,
        lat: data.lat,
        lng: data.lng,
        accuracyM: data.accuracyM,
        mockLocation: data.mockLocation,
        capturedAt,
        receivedAt,
      });

      const report = await withTx(ctx, async (tx) => {
        const report = await tx.progressReport.create({
          data: {
            companyId: project.companyId,
            projectId: project.id,
            taskId: task.id,
            authorId: user.userId,
            notes: data.notes ?? null,
            capturedAt,
            receivedAt,
            captureLat: data.lat ?? null,
            captureLng: data.lng ?? null,
            accuracyM: data.accuracyM ?? null,
            distanceFromSite: check.distanceFromSite,
            locationVerified: check.verified,
            flags: check.flags,
            mockLocation: !!data.mockLocation,
            clientReportId: data.clientReportId,
            progressPercent: data.progressPercent ?? null,
            media: {
              create: data.media.map((m) => ({
                companyId: project.companyId,
                type: m.type,
                fileKey: m.fileKey,
                capturedAt: new Date(m.capturedAt),
                lat: m.lat ?? null,
                lng: m.lng ?? null,
              })),
            },
          },
        });

        // The first report moves the task to in progress
        if (task.status === 'NOT_STARTED') {
          await tx.task.update({
            where: { id: task.id },
            data: { status: 'IN_PROGRESS' },
          });
        }
        return report;
      });

      const reviewers = [
        ...(await projectStaff(project.id, ['SUPERVISOR', 'ENGINEER'])),
        ...(await companyOwners(project.companyId)),
      ];
      const warn = !report.locationVerified;
      notifyLater({
        companyId: project.companyId,
        userIds: reviewers,
        excludeUserId: user.userId,
        type: warn ? 'REPORT_UNVERIFIED' : 'REPORT_SUBMITTED',
        title: warn ? 'Report needs a closer look' : 'New progress report',
        body: warn
          ? `${task.title} in ${project.name}: location could not be verified`
          : `${task.title} in ${project.name}`,
        projectId: project.id,
        targetType: 'Report',
        targetId: report.id,
      });

      return report;
    },

    // Supervisors and engineers decide on each report
    reviewReport: async (_: unknown, { id, approve, note }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();

      const report = await ctx.prisma.progressReport.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!report) throw new GraphQLError('Report not found', { extensions: { code: 'NOT_FOUND' } });
      await loadProject(ctx, report.projectId);

      if (report.status !== 'PENDING_REVIEW') {
        throw new GraphQLError('This report was already reviewed', { extensions: { code: 'CONFLICT' } });
      }
      // A rejection needs a reason, and so does approving an unverified report
      if ((!approve || !report.locationVerified) && !note?.trim()) {
        throw new GraphQLError('A note is required for this decision', { extensions: { code: 'BAD_REQUEST' } });
      }

      const updated = await withTx(ctx, async (tx) => {
        const updated = await tx.progressReport.update({
          where: { id },
          data: {
            status: approve ? 'APPROVED' : 'REJECTED',
            reviewedById: user.userId,
            reviewedAt: new Date(),
            reviewNote: note ?? null,
          },
        });
        // An approved report moves the task's progress forward
        if (approve && report.progressPercent != null) {
          await tx.task.update({
            where: { id: report.taskId },
            data: { progressPercent: report.progressPercent },
          });
        }
        return updated;
      });

      await recordActivity(ctx, {
        action: 'report.reviewed',
        entityType: 'ProgressReport',
        entityId: id,
        projectId: report.projectId,
        before: { status: report.status },
        after: { status: approve ? 'APPROVED' : 'REJECTED' },
        reason: note?.trim() || undefined,
      });

      notifyLater({
        companyId: report.companyId,
        userIds: [report.authorId],
        excludeUserId: user.userId,
        type: 'REPORT_REVIEWED',
        title: approve ? 'Report approved' : 'Report rejected',
        body: note?.trim()
          ? note.trim().slice(0, 140)
          : 'Open the report to see details',
        projectId: report.projectId,
        targetType: 'Report',
        targetId: report.id,
      });

      return updated;
    },
  },
};

export const reportQueries = {
  Query: {
    reviewQueue: async (
      _: unknown,
      { projectId, onlyUnverified, skip = 0, take = 30 }: any,
      ctx: Context
    ) => {
      const { user, ability } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();

      const rows = await ctx.prisma.progressReport.findMany({
        where: {
          AND: [
            accessibleBy(ability, 'read').ProgressReport,
            { status: 'PENDING_REVIEW' },
            projectId ? { projectId } : {},
            onlyUnverified ? { locationVerified: false } : {},
          ],
        },
        orderBy: { receivedAt: 'asc' }, // oldest waiting first
        skip,
        take: Math.min(take, 100),
        include: {
          author: { select: { firstName: true, lastName: true } },
          task: { select: { title: true } },
          _count: { select: { media: true } },
        },
      });

      const projects = await ctx.prisma.project.findMany({
        where: { id: { in: [...new Set(rows.map((r) => r.projectId))] } },
        select: { id: true, name: true },
      });
      const names = new Map(projects.map((p) => [p.id, p.name]));

      return rows.map((r) => ({
        id: r.id,
        projectId: r.projectId,
        projectName: names.get(r.projectId) ?? '',
        taskTitle: r.task.title,
        authorName: [r.author.firstName, r.author.lastName].filter(Boolean).join(' '),
        capturedAt: r.capturedAt.toISOString(),
        receivedAt: r.receivedAt.toISOString(),
        locationVerified: r.locationVerified,
        flags: r.flags,
        distanceFromSite: r.distanceFromSite,
        photoCount: r._count.media,
        status: r.status,
      }));
    },

    reports: async (
      _: unknown,
      { projectId, status, onlyUnverified, skip = 0, take = 30 }: any,
      ctx: Context
    ) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.progressReport.findMany({
        where: {
          AND: [
            { projectId: project.id },
            accessibleBy(ability, 'read').ProgressReport,
            status ? { status } : {},
            onlyUnverified ? { locationVerified: false } : {},
          ],
        },
        orderBy: { capturedAt: 'desc' },
        skip,
        take: Math.min(take, 100),
      });
    },

    report: async (_: unknown, { id }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.progressReport.findFirst({
        where: { AND: [{ id }, accessibleBy(ability, 'read').ProgressReport] },
      });
    },
  },

  ProgressReport: {
    author: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.user.findUniqueOrThrow({ where: { id: r.authorId } }),
    media: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.media.findMany({ where: { reportId: r.id } }),

    // Clients see approved progress only; coordinates and flags are internal.
    captureLat: (r: any, _: unknown, ctx: Context) =>
      ctx.user?.role === 'CLIENT' ? null : r.captureLat,
    captureLng: (r: any, _: unknown, ctx: Context) =>
      ctx.user?.role === 'CLIENT' ? null : r.captureLng,
    flags: (r: any, _: unknown, ctx: Context) =>
      ctx.user?.role === 'CLIENT' ? [] : r.flags,
    distanceFromSite: (r: any, _: unknown, ctx: Context) =>
      ctx.user?.role === 'CLIENT' ? null : r.distanceFromSite,
  },
};
