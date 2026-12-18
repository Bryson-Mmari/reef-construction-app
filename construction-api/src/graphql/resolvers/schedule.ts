import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, dateString } from '../../lib/validate.js';

const WRITERS = ['OWNER', 'ENGINEER'];

const milestoneInput = z.object({
  projectId: z.string().uuid(),
  name: z.string().min(2).max(200),
  dueDate: dateString.optional().nullable(),
  weight: z.number().int().min(1).max(100).optional(),
});

const wbsInput = z.object({
  projectId: z.string().uuid(),
  parentId: z.string().uuid().optional().nullable(),
  code: z.string().min(1).max(30),
  name: z.string().min(2).max(200),
});

const wbsUpdate = z.object({
  name: z.string().min(2).max(200).optional(),
  parentId: z.string().uuid().optional().nullable(),
});

const activityInput = z.object({
  projectId: z.string().uuid(),
  wbsNodeId: z.string().uuid().optional().nullable(),
  milestoneId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(200),
  startDate: dateString.optional().nullable(),
  endDate: dateString.optional().nullable(),
  durationDays: z.number().int().min(1).max(3650).optional().nullable(),
  weight: z.number().int().min(1).max(100).optional(),
});

const activityUpdate = z.object({
  name: z.string().min(2).max(200).optional(),
  wbsNodeId: z.string().uuid().optional().nullable(),
  milestoneId: z.string().uuid().optional().nullable(),
  startDate: dateString.optional().nullable(),
  endDate: dateString.optional().nullable(),
  durationDays: z.number().int().min(1).max(3650).optional().nullable(),
  progressPct: z.number().int().min(0).max(100).optional(),
  status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'DONE', 'DELAYED']).optional(),
  weight: z.number().int().min(1).max(100).optional(),
});

const dependencyInput = z.object({
  predecessorId: z.string().uuid(),
  successorId: z.string().uuid(),
  type: z.enum(['FS', 'SS', 'FF', 'SF']).optional(),
  lagDays: z.number().int().min(-365).max(365).optional(),
});

const idInput = z.object({ id: z.string().uuid() });
const doneInput = z.object({ id: z.string().uuid(), done: z.boolean() });

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!WRITERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

export const scheduleResolvers = {
  Query: {
    projectMilestones: async (_: unknown, { projectId }: any, ctx: Context) => {
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.projectMilestone.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { dueDate: 'asc' },
      });
    },

    projectWbs: async (_: unknown, { projectId }: any, ctx: Context) => {
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.projectWbsNode.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { code: 'asc' },
      });
    },

    projectActivities: async (_: unknown, { projectId }: any, ctx: Context) => {
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.projectActivity.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: [{ startDate: 'asc' }, { name: 'asc' }],
      });
    },
  },

  Mutation: {
    createProjectMilestone: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(milestoneInput, input);
      const project = await loadProject(ctx, data.projectId);
      return ctx.prisma.projectMilestone.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          name: data.name,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          weight: data.weight ?? 1,
        },
      });
    },

    completeProjectMilestone: async (_: unknown, args: any, ctx: Context) => {
      writer(ctx);
      const data = parseInput(doneInput, args);
      const row = await ctx.prisma.projectMilestone.findFirst({
        where: { id: data.id, companyId: ctx.user!.companyId },
      });
      if (!row) throw new GraphQLError('Milestone not found');
      return ctx.prisma.projectMilestone.update({
        where: { id: row.id },
        data: { completedAt: data.done ? new Date() : null },
      });
    },

    createWbsNode: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(wbsInput, input);
      const project = await loadProject(ctx, data.projectId);
      if (data.parentId) {
        const parent = await ctx.prisma.projectWbsNode.findFirst({
          where: { id: data.parentId, projectId: project.id },
        });
        if (!parent) throw new GraphQLError('Parent node not found');
      }
      try {
        return await ctx.prisma.projectWbsNode.create({
          data: {
            companyId: project.companyId,
            projectId: project.id,
            parentId: data.parentId ?? null,
            code: data.code,
            name: data.name,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This WBS code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    updateWbsNode: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(wbsUpdate, input);
      const row = await ctx.prisma.projectWbsNode.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('WBS node not found');
      if (data.parentId === id) throw new GraphQLError('A node cannot be its own parent');
      if (data.parentId) {
        const parent = await ctx.prisma.projectWbsNode.findFirst({
          where: { id: data.parentId, companyId: user.companyId, projectId: row.projectId },
        });
        if (!parent) throw new GraphQLError('Parent node not found');
        // Walk up: the new parent must not be below this node.
        let cursor: any = parent;
        while (cursor?.parentId) {
          if (cursor.parentId === id) throw new GraphQLError('That would make a loop');
          cursor = await ctx.prisma.projectWbsNode.findUnique({ where: { id: cursor.parentId } });
        }
      }
      return ctx.prisma.projectWbsNode.update({
        where: { id },
        data: {
          ...(data.name ? { name: data.name } : {}),
          ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
        },
      });
    },

    createProjectActivity: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(activityInput, input);
      const project = await loadProject(ctx, data.projectId);
      if (data.wbsNodeId) {
        const w = await ctx.prisma.projectWbsNode.findFirst({
          where: { id: data.wbsNodeId, projectId: project.id },
        });
        if (!w) throw new GraphQLError('WBS node not found');
      }
      if (data.milestoneId) {
        const m = await ctx.prisma.projectMilestone.findFirst({
          where: { id: data.milestoneId, projectId: project.id },
        });
        if (!m) throw new GraphQLError('Milestone not found');
      }
      if (data.startDate && data.endDate && new Date(data.endDate) < new Date(data.startDate)) {
        throw new GraphQLError('The end date is before the start date');
      }
      return ctx.prisma.projectActivity.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          wbsNodeId: data.wbsNodeId ?? null,
          milestoneId: data.milestoneId ?? null,
          name: data.name,
          startDate: data.startDate ? new Date(data.startDate) : null,
          endDate: data.endDate ? new Date(data.endDate) : null,
          durationDays: data.durationDays ?? null,
          weight: data.weight ?? 1,
        },
      });
    },

    updateProjectActivity: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(activityUpdate, input);
      const row = await ctx.prisma.projectActivity.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Activity not found');
      const start = data.startDate !== undefined ? data.startDate : row.startDate?.toISOString();
      const end = data.endDate !== undefined ? data.endDate : row.endDate?.toISOString();
      if (start && end && new Date(end) < new Date(start)) {
        throw new GraphQLError('The end date is before the start date');
      }
      return ctx.prisma.projectActivity.update({
        where: { id },
        data: {
          ...(data.name ? { name: data.name } : {}),
          ...(data.wbsNodeId !== undefined ? { wbsNodeId: data.wbsNodeId } : {}),
          ...(data.milestoneId !== undefined ? { milestoneId: data.milestoneId } : {}),
          ...(data.startDate !== undefined
            ? { startDate: data.startDate ? new Date(data.startDate) : null }
            : {}),
          ...(data.endDate !== undefined
            ? { endDate: data.endDate ? new Date(data.endDate) : null }
            : {}),
          ...(data.durationDays !== undefined ? { durationDays: data.durationDays } : {}),
          ...(data.progressPct !== undefined ? { progressPct: data.progressPct } : {}),
          ...(data.status ? { status: data.status } : {}),
          ...(data.weight !== undefined ? { weight: data.weight } : {}),
        },
      });
    },

    addActivityDependency: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(dependencyInput, input);
      if (data.predecessorId === data.successorId) {
        throw new GraphQLError('An activity cannot depend on itself');
      }
      const [from, to] = await Promise.all([
        ctx.prisma.projectActivity.findFirst({
          where: { id: data.predecessorId, companyId: user.companyId },
        }),
        ctx.prisma.projectActivity.findFirst({
          where: { id: data.successorId, companyId: user.companyId },
        }),
      ]);
      if (!from || !to) throw new GraphQLError('Activity not found');
      if (from.projectId !== to.projectId) {
        throw new GraphQLError('Both activities must be in the same project');
      }

      // Walk successors from the new successor; if we reach the predecessor
      // the link would make a loop.
      const seen = new Set<string>();
      const stack = [to.id];
      while (stack.length) {
        const current = stack.pop()!;
        if (current === from.id) throw new GraphQLError('That would make a loop');
        if (seen.has(current)) continue;
        seen.add(current);
        const next = await ctx.prisma.projectActivityDependency.findMany({
          where: { predecessorId: current },
          select: { successorId: true },
        });
        stack.push(...next.map((n) => n.successorId));
      }

      try {
        return await ctx.prisma.projectActivityDependency.create({
          data: {
            companyId: user.companyId,
            predecessorId: from.id,
            successorId: to.id,
            type: data.type ?? 'FS',
            lagDays: data.lagDays ?? 0,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This dependency already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    removeActivityDependency: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const res = await ctx.prisma.projectActivityDependency.deleteMany({
        where: { id, companyId: user.companyId },
      });
      return res.count > 0;
    },
  },

  ProjectMilestone: {
    dueDate: (m: any) => isoDate(m.dueDate),
    completedAt: (m: any) => m.completedAt?.toISOString() ?? null,
    createdAt: (m: any) => m.createdAt.toISOString(),
    activityCount: (m: any, _: unknown, ctx: Context) =>
      ctx.prisma.projectActivity.count({ where: { milestoneId: m.id } }),
  },

  ProjectWbsNode: {
    createdAt: (w: any) => w.createdAt.toISOString(),
    parent: (w: any, _: unknown, ctx: Context) =>
      w.parentId ? ctx.prisma.projectWbsNode.findUnique({ where: { id: w.parentId } }) : null,
    children: (w: any, _: unknown, ctx: Context) =>
      ctx.prisma.projectWbsNode.findMany({ where: { parentId: w.id }, orderBy: { code: 'asc' } }),
  },

  ProjectActivity: {
    startDate: (a: any) => isoDate(a.startDate),
    endDate: (a: any) => isoDate(a.endDate),
    createdAt: (a: any) => a.createdAt.toISOString(),
    wbsNode: (a: any, _: unknown, ctx: Context) =>
      a.wbsNodeId ? ctx.prisma.projectWbsNode.findUnique({ where: { id: a.wbsNodeId } }) : null,
    milestone: (a: any, _: unknown, ctx: Context) =>
      a.milestoneId ? ctx.prisma.projectMilestone.findUnique({ where: { id: a.milestoneId } }) : null,
  },

  ProjectActivityDependency: {
    predecessor: (d: any, _: unknown, ctx: Context) =>
      ctx.prisma.projectActivity.findUniqueOrThrow({ where: { id: d.predecessorId } }),
    successor: (d: any, _: unknown, ctx: Context) =>
      ctx.prisma.projectActivity.findUniqueOrThrow({ where: { id: d.successorId } }),
  },
};
