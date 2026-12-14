import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { subject } from '@casl/ability';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { toDecimal } from '../../lib/money.js';

const projectSchema = z.object({
  clientId: z.string().uuid(),
  name: z.string().min(2),
  type: z.enum(['HOUSE', 'ROAD', 'COMMERCIAL', 'OTHER']),
  description: z.string().optional().nullable(),
  siteLat: z.number().min(-90).max(90),
  siteLng: z.number().min(-180).max(180),
  siteRadiusM: z.number().int().min(20).max(5000).optional(),
  totalBudget: z.string(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
});

const PHASE_ORDER = [
  'PLANNING',
  'SIGNING',
  'CONSTRUCTION',
  'HANDOVER',
  'COMPLETED',
];

const canSeeAmounts = (ctx: Context) =>
  ['OWNER', 'ENGINEER', 'ACCOUNTANT'].includes(ctx.user?.role ?? '');

export const projectResolvers = {
  Query: {
    // Owners and company-wide accountants get all company projects.
    // Everyone else gets only the projects their rules allow.
    projects: async (_: unknown, __: unknown, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.project.findMany({
        where: accessibleBy(ability, 'read').Project,
        orderBy: { createdAt: 'desc' },
      });
    },

    project: async (_: unknown, { id }: { id: string }, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.project.findFirst({
        where: { AND: [{ id }, accessibleBy(ability, 'read').Project] },
      });
    },

    // Workers see only tasks assigned to them; supervisors see company tasks.
    tasks: async (_: unknown, __: unknown, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.task.findMany({
        where: accessibleBy(ability, 'read').Task,
        orderBy: { createdAt: 'desc' },
      });
    },
  },

  Mutation: {
    createProject: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
      const data = projectSchema.parse(input);

      const client = await ctx.prisma.client.findFirst({
        where: { id: data.clientId, companyId: user.companyId },
      });
      if (!client) throw new GraphQLError('Client not found');

      return ctx.prisma.$transaction(async (tx) => {
        const project = await tx.project.create({
          data: {
            companyId: user.companyId,
            clientId: data.clientId,
            name: data.name,
            type: data.type,
            description: data.description ?? null,
            siteLat: data.siteLat,
            siteLng: data.siteLng,
            siteRadiusM: data.siteRadiusM ?? 200,
            totalBudget: toDecimal(data.totalBudget),
            startDate: data.startDate ? new Date(data.startDate) : null,
            endDate: data.endDate ? new Date(data.endDate) : null,
          },
        });
        // The creator becomes a member, so engineers can see their own projects.
        await tx.projectMember.create({
          data: {
            projectId: project.id,
            userId: user.userId,
            role: user.role as any,
          },
        });
        return project;
      });
    },

    updateProject: async (_: unknown, { id, input }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, id);
      if (!ability.can('update', subject('Project', project as any))) {
        throw forbid();
      }
      const data = projectSchema.parse(input);
      return ctx.prisma.project.update({
        where: { id: project.id },
        data: {
          name: data.name,
          type: data.type,
          description: data.description ?? null,
          siteLat: data.siteLat,
          siteLng: data.siteLng,
          siteRadiusM: data.siteRadiusM ?? project.siteRadiusM,
          totalBudget: toDecimal(data.totalBudget),
          startDate: data.startDate ? new Date(data.startDate) : null,
          endDate: data.endDate ? new Date(data.endDate) : null,
        },
      });
    },

    // Moves a project one phase at a time, with the signing rule enforced.
    changeProjectPhase: async (_: unknown, { id, phase }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, id);
      if (!ability.can('update', subject('Project', project as any))) {
        throw forbid();
      }

      const from = PHASE_ORDER.indexOf(project.phase);
      const to = PHASE_ORDER.indexOf(phase);
      if (to !== from + 1 && to !== from - 1) {
        throw new GraphQLError('A project moves one phase at a time');
      }

      if (phase === 'CONSTRUCTION') {
        const signed = await ctx.prisma.document.findFirst({
          where: {
            projectId: project.id,
            category: 'CONTRACT',
            status: 'SIGNED',
            isCurrent: true,
          },
        });
        if (!signed) {
          throw new GraphQLError(
            'Construction can start only after a contract is signed'
          );
        }
      }

      return ctx.prisma.project.update({
        where: { id: project.id },
        data: {
          phase,
          signedAt: phase === 'CONSTRUCTION' ? new Date() : project.signedAt,
        },
      });
    },

    addProjectMember: async (
      _: unknown,
      { projectId, userId }: any,
      ctx: Context
    ) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
      const project = await loadProject(ctx, projectId);
      const member = await ctx.prisma.user.findFirst({
        where: { id: userId, companyId: user.companyId, isActive: true },
      });
      if (!member) throw new GraphQLError('User not found');
      return ctx.prisma.projectMember.upsert({
        where: { projectId_userId: { projectId: project.id, userId } },
        update: {},
        create: { projectId: project.id, userId, role: member.role },
        include: { user: true },
      });
    },

    removeProjectMember: async (
      _: unknown,
      { projectId, userId }: any,
      ctx: Context
    ) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
      const project = await loadProject(ctx, projectId);
      const result = await ctx.prisma.projectMember.deleteMany({
        where: { projectId: project.id, userId },
      });
      return result.count > 0;
    },
  },

  Project: {
    client: (p: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: p.clientId } }),

    members: (p: any, _: unknown, ctx: Context) =>
      ctx.prisma.projectMember.findMany({
        where: { projectId: p.id },
        include: { user: true },
      }),

    // Only roles that may see amounts get the budget numbers.
    totalBudget: (p: any, _: unknown, ctx: Context) =>
      canSeeAmounts(ctx) ? p.totalBudget.toString() : null,

    spentTotal: async (p: any, _: unknown, ctx: Context) => {
      if (!canSeeAmounts(ctx)) return null;
      const sum = await ctx.prisma.expense.aggregate({
        where: { projectId: p.id, companyId: p.companyId },
        _sum: { amount: true },
      });
      return (sum._sum.amount ?? 0).toString();
    },

    // Share of stages that are done, simple and easy to explain.
    progressPercent: async (p: any, _: unknown, ctx: Context) => {
      const [total, done] = await Promise.all([
        ctx.prisma.stage.count({ where: { projectId: p.id } }),
        ctx.prisma.stage.count({
          where: { projectId: p.id, status: 'DONE' },
        }),
      ]);
      return total === 0 ? 0 : Math.round((done / total) * 100);
    },
  },
};

export const projectMutations = projectResolvers.Mutation;
export const projectFields = { Project: projectResolvers.Project };
