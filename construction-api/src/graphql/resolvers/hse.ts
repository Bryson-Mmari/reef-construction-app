import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, dateString } from '../../lib/validate.js';
import { withTx } from '../../lib/tenant.js';
import { nextNumber } from '../../lib/sequences.js';
import { page } from '../../lib/pagination.js';
import { notifyLater } from '../../notifications/notify.js';
import { companyOwners, projectStaff } from '../../notifications/audience.js';

const READERS = ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

const hazardInput = z.object({
  description: z.string().min(3).max(500),
  likelihood: z.number().int().min(1).max(5),
  severity: z.number().int().min(1).max(5),
  controls: z.string().max(1000).optional().nullable(),
});

const riskInput = z.object({
  projectId: z.string().uuid().optional().nullable(),
  title: z.string().min(3).max(200),
  activity: z.string().max(200).optional().nullable(),
  hazards: z.array(hazardInput).min(1).max(50),
});

const talkInput = z.object({
  projectId: z.string().uuid(),
  date: dateString,
  topic: z.string().min(3).max(300),
  notes: z.string().max(1000).optional().nullable(),
  attendees: z
    .array(
      z.object({
        employeeId: z.string().uuid().optional().nullable(),
        name: z.string().max(200).optional().nullable(),
      })
    )
    .min(1)
    .max(200),
});

const incidentInput = z.object({
  projectId: z.string().uuid(),
  type: z.enum(['NEAR_MISS', 'INJURY', 'PROPERTY', 'ENVIRONMENT']),
  severity: z.enum(['MINOR', 'MODERATE', 'SERIOUS', 'FATAL']),
  occurredAt: dateString,
  description: z.string().min(5).max(5000),
  regulatoryNotified: z.boolean().optional(),
});

const safetyInspectionInput = z.object({
  projectId: z.string().uuid(),
  title: z.string().min(3).max(200),
  inspectedAt: dateString.optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  answers: z.array(z.object({
    question: z.string().min(2).max(300),
    passed: z.boolean(),
    note: z.string().max(1000).optional().nullable(),
  })).min(1).max(100),
});

const ppeInput = z.object({
  projectId: z.string().uuid(),
  item: z.string().min(2).max(200),
  quantity: z.number().int().min(1).max(10000),
  recipientName: z.string().min(2).max(200),
  issuedAt: dateString.optional().nullable(),
  expectedReturnAt: dateString.optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

const ppeReturnInput = z.object({
  id: z.string().uuid(),
  returnedAt: dateString.optional().nullable(),
  returnCondition: z.string().min(2).max(500),
});

const environmentInput = z.object({
  projectId: z.string().uuid(),
  category: z.enum(['AIR', 'WATER', 'NOISE', 'WASTE', 'OTHER']),
  metric: z.string().min(2).max(200),
  value: z.string().min(1).max(100),
  unit: z.string().max(40).optional().nullable(),
  measuredAt: dateString.optional().nullable(),
  location: z.string().max(200).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

const closeInput = z.object({ id: z.string().uuid(), note: z.string().min(3).max(1000) });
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

export const hseResolvers = {
  Query: {
    hseRisks: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      if (args?.projectId) await loadProject(ctx, args.projectId);
      return ctx.prisma.hseRiskAssessment.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(user.role === 'ENGINEER' ? { projectId: { in: user.projectIds } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    hseToolboxTalks: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      if (args?.projectId) await loadProject(ctx, args.projectId);
      return ctx.prisma.hseToolboxTalk.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
        },
        orderBy: { date: 'desc' },
        ...page(args),
      });
    },

    hseIncidents: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      if (args?.projectId) await loadProject(ctx, args.projectId);
      return ctx.prisma.hseIncident.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(args?.status ? { status: args.status } : {}),
          ...(user.role === 'ENGINEER' ? { projectId: { in: user.projectIds } } : {}),
        },
        orderBy: { occurredAt: 'desc' },
        ...page(args),
      });
    },

    hseSafetyInspections: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      if (args?.projectId) await loadProject(ctx, args.projectId);
      return ctx.prisma.hseSafetyInspection.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(user.role === 'ENGINEER' ? { projectId: { in: user.projectIds } } : {}),
        },
        include: { project: true, inspector: true },
        orderBy: { inspectedAt: 'desc' },
        ...page(args),
      });
    },

    hsePpeIssues: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      if (args?.projectId) await loadProject(ctx, args.projectId);
      return ctx.prisma.hsePpeIssue.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(args?.status ? { status: args.status } : {}),
          ...(user.role === 'ENGINEER' ? { projectId: { in: user.projectIds } } : {}),
        },
        include: { project: true, issuedBy: true },
        orderBy: { issuedAt: 'desc' },
        ...page(args),
      });
    },

    hseEnvironmentReadings: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      if (args?.projectId) await loadProject(ctx, args.projectId);
      return ctx.prisma.hseEnvironmentReading.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(args?.category ? { category: args.category } : {}),
          ...(user.role === 'ENGINEER' ? { projectId: { in: user.projectIds } } : {}),
        },
        include: { project: true, recordedBy: true },
        orderBy: { measuredAt: 'desc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createRiskAssessment: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(riskInput, input);
      if (data.projectId) await loadProject(ctx, data.projectId);

      return ctx.prisma.hseRiskAssessment.create({
        data: {
          companyId: user.companyId,
          projectId: data.projectId ?? null,
          title: data.title,
          activity: data.activity ?? null,
          preparedById: user.userId,
          hazards: {
            create: data.hazards.map((h) => ({
              companyId: user.companyId,
              description: h.description,
              likelihood: h.likelihood,
              severity: h.severity,
              controls: h.controls ?? null,
              residualScore: h.likelihood * h.severity,
            })),
          },
        },
      });
    },

    approveRiskAssessment: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.hseRiskAssessment.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Risk assessment not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'DRAFT') throw new GraphQLError('Already approved', { extensions: { code: 'CONFLICT' } });
      return ctx.prisma.hseRiskAssessment.update({
        where: { id },
        data: { status: 'APPROVED', approvedById: user.userId, approvedAt: new Date() },
      });
    },

    recordToolboxTalk: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(talkInput, input);
      const project = await loadProject(ctx, data.projectId);

      for (const a of data.attendees) {
        if (!a.employeeId) continue;
        const emp = await ctx.prisma.employee.findFirst({
          where: { id: a.employeeId, companyId: user.companyId },
        });
        if (!emp) throw new GraphQLError('An attendee is not an employee', { extensions: { code: 'NOT_FOUND' } });
      }

      return withTx(ctx, async (tx) =>
        tx.hseToolboxTalk.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            date: new Date(data.date),
            topic: data.topic,
            presenterId: user.userId,
            notes: data.notes ?? null,
            attendance: {
              create: data.attendees.map((a) => ({
                companyId: user.companyId,
                employeeId: a.employeeId ?? null,
                name: a.employeeId ? null : a.name ?? 'Unnamed',
              })),
            },
          },
        })
      );
    },

    reportIncident: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(incidentInput, input);
      const project = await loadProject(ctx, data.projectId);

      const incident = await withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'HSE_INCIDENT',
          new Date(data.occurredAt).getFullYear(),
          'HSE-'
        );
        return tx.hseIncident.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            number,
            type: data.type,
            severity: data.severity,
            occurredAt: new Date(data.occurredAt),
            reportedById: user.userId,
            description: data.description,
            regulatoryNotified: data.regulatoryNotified ?? false,
          },
        });
      });
      const recipients = new Set([
        ...await companyOwners(user.companyId),
        ...await projectStaff(project.id, ['ENGINEER', 'SUPERVISOR']),
      ]);
      notifyLater({
        companyId: user.companyId,
        userIds: [...recipients],
        excludeUserId: user.userId,
        type: 'HSE_INCIDENT_REPORTED',
        title: `HSE incident reported: ${incident.number}`,
        body: `${incident.severity} ${incident.type.toLowerCase().replace('_', ' ')} at ${project.name}`,
        projectId: project.id,
        targetType: 'HseIncident',
        targetId: incident.id,
      });
      return incident;
    },

    recordHseSafetyInspection: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(safetyInspectionInput, input);
      const project = await loadProject(ctx, data.projectId);
      return withTx(ctx, async (tx) => {
        const number = await nextNumber(tx, user.companyId, 'HSE_SAFETY_INSPECTION', new Date().getFullYear(), 'HSI-');
        return tx.hseSafetyInspection.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            number,
            title: data.title,
            inspectedAt: new Date(data.inspectedAt ?? new Date().toISOString().slice(0, 10)),
            status: data.answers.every((answer) => answer.passed) ? 'PASSED' : 'ACTION_REQUIRED',
            notes: data.notes ?? null,
            answers: data.answers,
            inspectorId: user.userId,
          },
          include: { project: true, inspector: true },
        });
      });
    },

    issuePpe: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(ppeInput, input);
      const project = await loadProject(ctx, data.projectId);
      return ctx.prisma.hsePpeIssue.create({
        data: {
          companyId: user.companyId,
          projectId: project.id,
          item: data.item,
          quantity: data.quantity,
          recipientName: data.recipientName,
          issuedAt: new Date(data.issuedAt ?? new Date().toISOString().slice(0, 10)),
          expectedReturnAt: data.expectedReturnAt ? new Date(data.expectedReturnAt) : null,
          notes: data.notes ?? null,
          issuedById: user.userId,
        },
        include: { project: true, issuedBy: true },
      });
    },

    returnPpe: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(ppeReturnInput, input);
      const row = await ctx.prisma.hsePpeIssue.findFirst({ where: { id: data.id, companyId: user.companyId } });
      if (!row) throw new GraphQLError('PPE issue not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'ISSUED') throw new GraphQLError('This PPE issue was already returned', { extensions: { code: 'CONFLICT' } });
      return ctx.prisma.hsePpeIssue.update({
        where: { id: row.id },
        data: { status: 'RETURNED', returnedAt: new Date(data.returnedAt ?? new Date().toISOString().slice(0, 10)), returnCondition: data.returnCondition },
        include: { project: true, issuedBy: true },
      });
    },

    recordEnvironmentalMonitoring: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(environmentInput, input);
      const project = await loadProject(ctx, data.projectId);
      return ctx.prisma.hseEnvironmentReading.create({
        data: {
          companyId: user.companyId,
          projectId: project.id,
          category: data.category,
          metric: data.metric,
          value: data.value,
          unit: data.unit ?? null,
          measuredAt: new Date(data.measuredAt ?? new Date().toISOString().slice(0, 10)),
          location: data.location ?? null,
          notes: data.notes ?? null,
          recordedById: user.userId,
        },
        include: { project: true, recordedBy: true },
      });
    },

    investigateIncident: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.hseIncident.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Incident not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'OPEN') throw new GraphQLError('This incident is already being handled', { extensions: { code: 'CONFLICT' } });
      return ctx.prisma.hseIncident.update({
        where: { id },
        data: { status: 'INVESTIGATING', investigatedById: user.userId },
      });
    },

    closeIncident: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(closeInput, input);
      const row = await ctx.prisma.hseIncident.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Incident not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status === 'CLOSED') throw new GraphQLError('Already closed', { extensions: { code: 'CONFLICT' } });

      const openActions = await ctx.prisma.correctiveAction.count({
        where: {
          companyId: user.companyId,
          sourceType: 'INCIDENT',
          sourceId: row.id,
          status: 'OPEN',
        },
      });
      if (openActions > 0) {
        throw new GraphQLError(`${openActions} corrective action(s) must be done first`, { extensions: { code: 'BAD_REQUEST' } });
      }

      return ctx.prisma.hseIncident.update({
        where: { id: row.id },
        data: { status: 'CLOSED', closedAt: new Date(), closeNote: data.note },
      });
    },
  },

  HseRiskAssessment: {
    createdAt: (r: any) => r.createdAt.toISOString(),
    approvedAt: (r: any) => r.approvedAt?.toISOString() ?? null,
    project: (r: any, _: unknown, ctx: Context) =>
      r.projectId ? ctx.prisma.project.findUnique({ where: { id: r.projectId } }) : null,
    hazards: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.hseHazard.findMany({ where: { assessmentId: r.id } }),
  },

  HseToolboxTalk: {
    date: (t: any) => t.date.toISOString().slice(0, 10),
    createdAt: (t: any) => t.createdAt.toISOString(),
    project: (t: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.findUniqueOrThrow({ where: { id: t.projectId } }),
    attendance: (t: any, _: unknown, ctx: Context) =>
      ctx.prisma.hseToolboxAttendance.findMany({ where: { talkId: t.id } }),
  },

  HseToolboxAttendance: {
    signedAt: (a: any) => a.signedAt.toISOString(),
    employee: (a: any, _: unknown, ctx: Context) =>
      a.employeeId ? ctx.prisma.employee.findUnique({ where: { id: a.employeeId } }) : null,
  },

  HseIncident: {
    occurredAt: (i: any) => i.occurredAt.toISOString(),
    closedAt: (i: any) => i.closedAt?.toISOString() ?? null,
    createdAt: (i: any) => i.createdAt.toISOString(),
    project: (i: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.findUniqueOrThrow({ where: { id: i.projectId } }),
    actions: (i: any, _: unknown, ctx: Context) =>
      ctx.prisma.correctiveAction.findMany({
        where: { sourceType: 'INCIDENT', sourceId: i.id },
      }),
  },

  HseSafetyInspection: {
    inspectedAt: (inspection: any) => inspection.inspectedAt.toISOString(),
    createdAt: (inspection: any) => inspection.createdAt.toISOString(),
    project: (inspection: any, _: unknown, ctx: Context) => inspection.project ?? ctx.prisma.project.findUniqueOrThrow({ where: { id: inspection.projectId } }),
    inspectorName: (inspection: any) => inspection.inspector ? [inspection.inspector.firstName, inspection.inspector.lastName].filter(Boolean).join(' ') : 'Unknown',
  },

  HsePpeIssue: {
    issuedAt: (issue: any) => issue.issuedAt.toISOString(),
    expectedReturnAt: (issue: any) => issue.expectedReturnAt?.toISOString() ?? null,
    returnedAt: (issue: any) => issue.returnedAt?.toISOString() ?? null,
    project: (issue: any, _: unknown, ctx: Context) => issue.project ?? ctx.prisma.project.findUniqueOrThrow({ where: { id: issue.projectId } }),
    issuedByName: (issue: any) => issue.issuedBy ? [issue.issuedBy.firstName, issue.issuedBy.lastName].filter(Boolean).join(' ') : 'Unknown',
  },

  HseEnvironmentReading: {
    measuredAt: (reading: any) => reading.measuredAt.toISOString(),
    project: (reading: any, _: unknown, ctx: Context) => reading.project ?? ctx.prisma.project.findUniqueOrThrow({ where: { id: reading.projectId } }),
    recordedByName: (reading: any) => reading.recordedBy ? [reading.recordedBy.firstName, reading.recordedBy.lastName].filter(Boolean).join(' ') : 'Unknown',
  },
};
