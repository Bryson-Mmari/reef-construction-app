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
      if (!row) throw new GraphQLError('Risk assessment not found');
      if (row.status !== 'DRAFT') throw new GraphQLError('Already approved');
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
        if (!emp) throw new GraphQLError('An attendee is not an employee');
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

    investigateIncident: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.hseIncident.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Incident not found');
      if (row.status !== 'OPEN') throw new GraphQLError('This incident is already being handled');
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
      if (!row) throw new GraphQLError('Incident not found');
      if (row.status === 'CLOSED') throw new GraphQLError('Already closed');

      const openActions = await ctx.prisma.correctiveAction.count({
        where: {
          companyId: user.companyId,
          sourceType: 'INCIDENT',
          sourceId: row.id,
          status: 'OPEN',
        },
      });
      if (openActions > 0) {
        throw new GraphQLError(`${openActions} corrective action(s) must be done first`);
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
};
