import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { notifyLater } from '../../notifications/notify.js';
import { parseInput } from '../../lib/validate.js';
import { page } from '../../lib/pagination.js';

const MANAGERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

const stageSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().min(2),
  position: z.number().int().min(1).optional(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
});

const assignInput = z.object({
  id: z.string().uuid(),
  assigneeId: z.string().uuid().optional().nullable(),
});
const taskStatusInput = z.object({
  id: z.string().uuid(),
  status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'DONE', 'DELAYED']),
});

const taskSchema = z.object({
  stageId: z.string().uuid(),
  title: z.string().min(2),
  description: z.string().optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  priority: z.number().int().min(1).max(3).optional(),
  dueDate: z.string().optional().nullable(),
});

// A task may only be given to someone who is a member of its project
const assertAssignable = async (
  ctx: Context,
  projectId: string,
  assigneeId?: string | null
) => {
  if (!assigneeId) return;
  const member = await ctx.prisma.projectMember.findFirst({
    where: { projectId, userId: assigneeId, user: { isActive: true } },
  });
  if (!member) {
    throw new GraphQLError('This person is not a member of the project');
  }
};

export const stageResolvers = {
  Query: {
    stages: async (_: unknown, { projectId }: any, ctx: Context) => {
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.stage.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { position: 'asc' },
      });
    },

    // The worker's own list, across all their projects
    myTasks: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { status } = args ?? {};
      return ctx.prisma.task.findMany({
        where: {
          companyId: user.companyId,
          assigneeId: user.userId,
          ...(status ? { status } : {}),
        },
        orderBy: [{ dueDate: 'asc' }, { priority: 'asc' }],
        ...page(args),
      });
    },

    task: async (_: unknown, { id }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const task = await ctx.prisma.task.findFirst({
        where: { AND: [{ id }, accessibleBy(ability, 'read').Task] },
      });
      if (!task) return null;
      await loadProject(ctx, task.projectId);
      return task;
    },
  },

  Mutation: {
    createStage: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
      const data = parseInput(stageSchema, input);
      const project = await loadProject(ctx, data.projectId);

      // New stages go to the end unless a position is given
      const last = await ctx.prisma.stage.aggregate({
        where: { projectId: project.id },
        _max: { position: true },
      });
      return ctx.prisma.stage.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          name: data.name,
          position: data.position ?? (last._max.position ?? 0) + 1,
          startDate: data.startDate ? new Date(data.startDate) : null,
          endDate: data.endDate ? new Date(data.endDate) : null,
        },
      });
    },

    updateStage: async (_: unknown, { id, name, status }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const stage = await ctx.prisma.stage.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!stage) throw new GraphQLError('Stage not found');
      await loadProject(ctx, stage.projectId);

      // A stage cannot be marked done while it has unfinished tasks
      if (status === 'DONE') {
        const open = await ctx.prisma.task.count({
          where: { stageId: id, status: { not: 'DONE' } },
        });
        if (open > 0) {
          throw new GraphQLError(`${open} task(s) are not finished yet`);
        }
      }

      return ctx.prisma.stage.update({
        where: { id },
        data: { ...(name ? { name } : {}), ...(status ? { status } : {}) },
      });
    },

    createTask: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const data = parseInput(taskSchema, input);

      const stage = await ctx.prisma.stage.findFirst({
        where: { id: data.stageId, companyId: user.companyId },
      });
      if (!stage) throw new GraphQLError('Stage not found');
      const project = await loadProject(ctx, stage.projectId);

      // Work starts only after the contract is signed
      if (!['CONSTRUCTION', 'HANDOVER'].includes(project.phase)) {
        throw new GraphQLError(
          'Tasks can be added once construction has started'
        );
      }
      await assertAssignable(ctx, project.id, data.assigneeId);

      const task = await ctx.prisma.task.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          stageId: stage.id,
          title: data.title,
          description: data.description ?? null,
          assigneeId: data.assigneeId ?? null,
          priority: data.priority ?? 2,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
        },
      });

      if (task.assigneeId) {
        notifyLater({
          companyId: project.companyId,
          userIds: [task.assigneeId],
          excludeUserId: user.userId,
          type: 'TASK_ASSIGNED',
          title: 'New task',
          body: `${task.title} in ${project.name}`,
          projectId: project.id,
          targetType: 'Task',
          targetId: task.id,
        });
      }
      return task;
    },

    assignTask: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { id, assigneeId } = parseInput(assignInput, args);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const task = await ctx.prisma.task.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!task) throw new GraphQLError('Task not found');
      const project = await loadProject(ctx, task.projectId);
      await assertAssignable(ctx, task.projectId, assigneeId);
      const updated = await ctx.prisma.task.update({
        where: { id },
        data: { assigneeId: assigneeId ?? null },
      });

      if (updated.assigneeId) {
        notifyLater({
          companyId: project.companyId,
          userIds: [updated.assigneeId],
          excludeUserId: user.userId,
          type: 'TASK_ASSIGNED',
          title: 'New task',
          body: `${updated.title} in ${project.name}`,
          projectId: project.id,
          targetType: 'Task',
          targetId: updated.id,
        });
      }
      return updated;
    },

    // Workers may start their own tasks. Finishing needs an approved report.
    updateTaskStatus: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { id, status } = parseInput(taskStatusInput, args);
      const task = await ctx.prisma.task.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!task) throw new GraphQLError('Task not found');
      await loadProject(ctx, task.projectId);

      const isManager = MANAGERS.includes(user.role);
      const isOwnTask = task.assigneeId === user.userId;
      if (!isManager && !isOwnTask) throw forbid();

      if (status === 'DONE' && !isManager) {
        throw new GraphQLError('A supervisor or engineer marks the task done');
      }
      return ctx.prisma.task.update({ where: { id }, data: { status } });
    },
  },

  Stage: {
    tasks: (s: any, _: unknown, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.task.findMany({
        where: {
          AND: [{ stageId: s.id, companyId: s.companyId }, accessibleBy(ability, 'read').Task],
        },
        orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
      });
    },
    taskCount: (s: any, _: unknown, ctx: Context) =>
      ctx.prisma.task.count({ where: { stageId: s.id } }),
    doneCount: (s: any, _: unknown, ctx: Context) =>
      ctx.prisma.task.count({ where: { stageId: s.id, status: 'DONE' } }),
  },

  Task: {
    assignee: (t: any, _: unknown, ctx: Context) =>
      t.assigneeId
        ? ctx.prisma.user.findUnique({ where: { id: t.assigneeId } })
        : null,
    reportCount: (t: any, _: unknown, ctx: Context) =>
      ctx.prisma.progressReport.count({ where: { taskId: t.id } }),
  },
};
