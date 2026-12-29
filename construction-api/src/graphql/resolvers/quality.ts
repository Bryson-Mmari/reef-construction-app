import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { nextNumber } from '../../lib/sequences.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

const checklistInput = z.object({
  title: z.string().min(2).max(200),
  items: z
    .array(
      z.object({
        question: z.string().min(3).max(500),
        weight: z.number().int().min(1).max(100).optional(),
        requiresPhoto: z.boolean().optional(),
      })
    )
    .min(1)
    .max(100),
});

const inspectionRequest = z.object({
  projectId: z.string().uuid(),
  checklistId: z.string().uuid(),
  scheduledAt: dateString.optional().nullable(),
});

const performInput = z.object({
  id: z.string().uuid(),
  notes: z.string().max(2000).optional().nullable(),
  answers: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        passed: z.boolean(),
        note: z.string().max(500).optional().nullable(),
      })
    )
    .min(1)
    .max(100),
});

const ncrInput = z.object({
  projectId: z.string().uuid(),
  inspectionId: z.string().uuid().optional().nullable(),
  title: z.string().min(3).max(200),
  description: z.string().min(3).max(2000),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assignedToId: z.string().uuid().optional().nullable(),
  dueAt: dateString.optional().nullable(),
});

const closeNcrInput = z.object({
  id: z.string().uuid(),
  note: z.string().min(3).max(1000),
});

const actionInput = z.object({
  sourceType: z.enum(['NCR', 'INSPECTION', 'INCIDENT']),
  sourceId: z.string().uuid(),
  description: z.string().min(3).max(1000),
  ownerId: z.string().uuid().optional().nullable(),
  dueAt: dateString.optional().nullable(),
});

const completeActionInput = z.object({
  id: z.string().uuid(),
  note: z.string().max(500).optional().nullable(),
});

const listInput = z.object({
  projectId: z.string().uuid().optional().nullable(),
  status: z.string().optional().nullable(),
  sourceType: z.string().optional().nullable(),
  sourceId: z.string().uuid().optional().nullable(),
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

export const qualityResolvers = {
  Query: {
    qualityChecklists: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.qmsChecklist.findMany({
        where: { companyId: user.companyId },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    qualityInspections: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      if (args?.projectId) await loadProject(ctx, args.projectId);
      return ctx.prisma.qmsInspection.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(args?.status ? { status: args.status } : {}),
          ...(user.role === 'ENGINEER' ? { projectId: { in: user.projectIds } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    qualityNcrs: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      if (args?.projectId) await loadProject(ctx, args.projectId);
      return ctx.prisma.qmsNcr.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(args?.status ? { status: args.status } : {}),
          ...(user.role === 'ENGINEER' ? { projectId: { in: user.projectIds } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    correctiveActions: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { sourceType, sourceId, status } = parseInput(listInput, args ?? {});
      return ctx.prisma.correctiveAction.findMany({
        where: {
          companyId: ctx.user!.companyId,
          ...(sourceType ? { sourceType } : {}),
          ...(sourceId ? { sourceId } : {}),
          ...(status ? { status: status as any } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createQualityChecklist: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(checklistInput, input);
      return ctx.prisma.qmsChecklist.create({
        data: {
          companyId: user.companyId,
          title: data.title,
          items: {
            create: data.items.map((i) => ({
              companyId: user.companyId,
              question: i.question,
              weight: i.weight ?? 1,
              requiresPhoto: i.requiresPhoto ?? false,
            })),
          },
        },
      });
    },

    requestInspection: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(inspectionRequest, input);
      const project = await loadProject(ctx, data.projectId);
      const checklist = await ctx.prisma.qmsChecklist.findFirst({
        where: { id: data.checklistId, companyId: user.companyId, isActive: true },
      });
      if (!checklist) throw new GraphQLError('Checklist not found', { extensions: { code: 'NOT_FOUND' } });

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'INSPECTION',
          new Date().getFullYear(),
          'QI-'
        );
        return tx.qmsInspection.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            checklistId: checklist.id,
            number,
            requestedById: user.userId,
            scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
          },
        });
      });
    },

    performInspection: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(performInput, input);
      const inspection = await ctx.prisma.qmsInspection.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!inspection) throw new GraphQLError('Inspection not found', { extensions: { code: 'NOT_FOUND' } });
      if (inspection.status !== 'REQUESTED') {
        throw new GraphQLError('This inspection was already performed', { extensions: { code: 'CONFLICT' } });
      }
      await loadProject(ctx, inspection.projectId);

      const items = await ctx.prisma.qmsChecklistItem.findMany({
        where: { checklistId: inspection.checklistId },
      });
      const answered = new Set(data.answers.map((a) => a.itemId));
      if (items.some((i) => !answered.has(i.id))) {
        throw new GraphQLError('Answer every checklist item', { extensions: { code: 'BAD_REQUEST' } });
      }

      const totalWeight = items.reduce((s, i) => s + i.weight, 0);
      let passedWeight = 0;
      const snapshot = data.answers.map((a) => {
        const item = items.find((i) => i.id === a.itemId)!;
        if (a.passed) passedWeight += item.weight;
        return {
          itemId: item.id,
          question: item.question,
          weight: item.weight,
          passed: a.passed,
          note: a.note ?? null,
        };
      });
      const score = totalWeight
        ? toDecimal(passedWeight).div(totalWeight).mul(100).toDecimalPlaces(2)
        : toDecimal(0);

      return ctx.prisma.qmsInspection.update({
        where: { id: inspection.id },
        data: {
          status: passedWeight === totalWeight ? 'PASSED' : 'FAILED',
          performedById: user.userId,
          performedAt: new Date(),
          answers: snapshot,
          score,
          notes: data.notes ?? null,
        },
      });
    },

    raiseNcr: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(ncrInput, input);
      const project = await loadProject(ctx, data.projectId);
      if (data.inspectionId) {
        const inspection = await ctx.prisma.qmsInspection.findFirst({
          where: { id: data.inspectionId, companyId: user.companyId, projectId: project.id },
        });
        if (!inspection) throw new GraphQLError('Inspection not found', { extensions: { code: 'NOT_FOUND' } });
      }
      if (data.assignedToId) {
        const person = await ctx.prisma.user.findFirst({
          where: { id: data.assignedToId, companyId: user.companyId, isActive: true },
        });
        if (!person) throw new GraphQLError('Person not found', { extensions: { code: 'NOT_FOUND' } });
      }

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'NCR',
          new Date().getFullYear(),
          'NCR-'
        );
        return tx.qmsNcr.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            inspectionId: data.inspectionId ?? null,
            number,
            title: data.title,
            description: data.description,
            severity: (data.severity as any) ?? 'MEDIUM',
            raisedById: user.userId,
            assignedToId: data.assignedToId ?? null,
            dueAt: data.dueAt ? new Date(data.dueAt) : null,
          },
        });
      });
    },

    closeNcr: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(closeNcrInput, input);
      const ncr = await ctx.prisma.qmsNcr.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!ncr) throw new GraphQLError('NCR not found', { extensions: { code: 'NOT_FOUND' } });
      if (ncr.status === 'CLOSED') throw new GraphQLError('This NCR is already closed', { extensions: { code: 'CONFLICT' } });
      await loadProject(ctx, ncr.projectId);

      const openActions = await ctx.prisma.correctiveAction.count({
        where: { companyId: user.companyId, sourceType: 'NCR', sourceId: ncr.id, status: 'OPEN' },
      });
      if (openActions > 0) {
        throw new GraphQLError(`${openActions} corrective action(s) must be done first`, { extensions: { code: 'BAD_REQUEST' } });
      }

      return ctx.prisma.qmsNcr.update({
        where: { id: ncr.id },
        data: { status: 'CLOSED', closedAt: new Date(), closeNote: data.note },
      });
    },

    addCorrectiveAction: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(actionInput, input);

      if (data.sourceType === 'NCR') {
        const ncr = await ctx.prisma.qmsNcr.findFirst({
          where: { id: data.sourceId, companyId: user.companyId },
        });
        if (!ncr) throw new GraphQLError('NCR not found', { extensions: { code: 'NOT_FOUND' } });
      } else if (data.sourceType === 'INSPECTION') {
        const inspection = await ctx.prisma.qmsInspection.findFirst({
          where: { id: data.sourceId, companyId: user.companyId },
        });
        if (!inspection) throw new GraphQLError('Inspection not found', { extensions: { code: 'NOT_FOUND' } });
      } else {
        const incident = await ctx.prisma.hseIncident.findFirst({
          where: { id: data.sourceId, companyId: user.companyId },
        });
        if (!incident) throw new GraphQLError('Incident not found');
      }
      if (data.ownerId) {
        const person = await ctx.prisma.user.findFirst({
          where: { id: data.ownerId, companyId: user.companyId, isActive: true },
        });
        if (!person) throw new GraphQLError('Person not found', { extensions: { code: 'NOT_FOUND' } });
      }

      return ctx.prisma.correctiveAction.create({
        data: {
          companyId: user.companyId,
          sourceType: data.sourceType,
          sourceId: data.sourceId,
          description: data.description,
          ownerId: data.ownerId ?? null,
          dueAt: data.dueAt ? new Date(data.dueAt) : null,
          ncrId: data.sourceType === 'NCR' ? data.sourceId : null,
        },
      });
    },

    completeCorrectiveAction: async (_: unknown, { input }: any, ctx: Context) => {
      writer(ctx);
      const data = parseInput(completeActionInput, input);
      const action = await ctx.prisma.correctiveAction.findFirst({
        where: { id: data.id, companyId: ctx.user!.companyId },
      });
      if (!action) throw new GraphQLError('Action not found', { extensions: { code: 'NOT_FOUND' } });
      if (action.status === 'DONE') throw new GraphQLError('This action is already done', { extensions: { code: 'CONFLICT' } });
      return ctx.prisma.correctiveAction.update({
        where: { id: action.id },
        data: { status: 'DONE', completedAt: new Date(), completionNote: data.note ?? null },
      });
    },
  },

  QmsChecklist: {
    createdAt: (c: any) => c.createdAt.toISOString(),
    items: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.qmsChecklistItem.findMany({ where: { checklistId: c.id } }),
  },

  QmsInspection: {
    scheduledAt: (i: any) => i.scheduledAt?.toISOString() ?? null,
    performedAt: (i: any) => i.performedAt?.toISOString() ?? null,
    score: (i: any) => i.score?.toString() ?? null,
    answers: (i: any) => (i.answers ? JSON.stringify(i.answers) : null),
    createdAt: (i: any) => i.createdAt.toISOString(),
    project: (i: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.findUniqueOrThrow({ where: { id: i.projectId } }),
    checklist: (i: any, _: unknown, ctx: Context) =>
      ctx.prisma.qmsChecklist.findUniqueOrThrow({ where: { id: i.checklistId } }),
  },

  QmsNcr: {
    dueAt: (n: any) => n.dueAt?.toISOString() ?? null,
    closedAt: (n: any) => n.closedAt?.toISOString() ?? null,
    createdAt: (n: any) => n.createdAt.toISOString(),
    project: (n: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.findUniqueOrThrow({ where: { id: n.projectId } }),
    actions: (n: any, _: unknown, ctx: Context) =>
      ctx.prisma.correctiveAction.findMany({ where: { sourceType: 'NCR', sourceId: n.id } }),
  },

  CorrectiveAction: {
    dueAt: (a: any) => a.dueAt?.toISOString() ?? null,
    completedAt: (a: any) => a.completedAt?.toISOString() ?? null,
    createdAt: (a: any) => a.createdAt.toISOString(),
  },
};
