import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString } from '../../lib/validate.js';
import { withTx } from '../../lib/tenant.js';
import { toDecimal } from '../../lib/money.js';
import { page } from '../../lib/pagination.js';

const ROLES = [
  'OWNER',
  'ENGINEER',
  'SUPERVISOR',
  'ACCOUNTANT',
  'WORKER',
  'CLIENT',
] as const;

const stepSchema = z.object({
  position: z.number().int().min(1),
  role: z.enum(ROLES),
  minAmount: moneyString.optional().nullable(),
  maxAmount: moneyString.optional().nullable(),
  approvalMode: z.enum(['ANY', 'ALL']).optional(),
  dueAfterHours: z.number().int().min(1).max(720).optional().nullable(),
  escalateToRole: z.enum(ROLES).optional().nullable(),
});

const workflowInput = z.object({
  code: z.string().min(2).max(50),
  name: z.string().min(2).max(200),
  entityType: z.string().min(2).max(100),
  steps: z.array(stepSchema).min(1).max(10),
});

const submitInput = z.object({
  workflowCode: z.string().min(2).max(50).optional().nullable(),
  entityType: z.string().min(2).max(100),
  entityId: z.string().uuid(),
  amount: moneyString.optional().nullable(),
  currency: z.string().length(3).optional().nullable(),
  payload: z.string().max(20000).optional().nullable(),
});

const decideInput = z.object({
  requestId: z.string().uuid(),
  approve: z.boolean(),
  note: z.string().max(2000).optional().nullable(),
});

const delegateInput = z.object({
  requestId: z.string().uuid(),
  toUserId: z.string().uuid(),
  note: z.string().max(2000).optional().nullable(),
});

const statusInput = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional().nullable(),
  mine: z.boolean().optional().nullable(),
});

const requestInclude = {
  workflow: { include: { steps: { orderBy: { position: 'asc' as const } } } },
  requestedBy: true,
  actions: {
    orderBy: { createdAt: 'asc' as const },
    include: { actor: true, delegatedFrom: true },
  },
  assignees: {
    orderBy: [{ stepPosition: 'asc' as const }],
    include: { user: true },
  },
};

const MANAGERS = ['OWNER', 'ENGINEER'];

const canSeeRequest = (user: any, r: any) =>
  MANAGERS.includes(user.role) ||
  r.requestedById === user.userId ||
  r.assignees.some((a: any) => a.userId === user.userId);

const shapeWorkflow = (w: any) => ({
  ...w,
  createdAt: w.createdAt.toISOString(),
  steps: (w.steps ?? []).map((s: any) => ({
    ...s,
    minAmount: s.minAmount?.toString() ?? null,
    maxAmount: s.maxAmount?.toString() ?? null,
  })),
});

const shapeRequest = (r: any) => ({
  ...r,
  amount: r.amount.toString(),
  payload: r.payload ? JSON.stringify(r.payload) : null,
  dueAt: r.dueAt?.toISOString() ?? null,
  escalatedAt: r.escalatedAt?.toISOString() ?? null,
  decidedAt: r.decidedAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
  workflow: shapeWorkflow(r.workflow),
  actions: r.actions.map((a: any) => ({
    ...a,
    createdAt: a.createdAt.toISOString(),
  })),
});

// The steps that apply to an amount, in order.
const applicableSteps = (steps: any[], amount: any) =>
  steps
    .filter(
      (s) =>
        (!s.minAmount || amount.gte(s.minAmount)) &&
        (!s.maxAmount || amount.lte(s.maxAmount))
    )
    .sort((a, b) => a.position - b.position);

const nextStep = (workflow: any, amount: any, after: number) =>
  applicableSteps(workflow.steps, amount).find((s) => s.position > after) ?? null;

const currentStepOf = (workflow: any, position: number) =>
  workflow.steps.find((s: any) => s.position === position);

export const approvalResolvers = {
  Query: {
    approvalWorkflows: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const rows = await ctx.prisma.approvalWorkflow.findMany({
        where: { companyId: user.companyId, isActive: true },
        include: { steps: { orderBy: { position: 'asc' } } },
        orderBy: [{ code: 'asc' }],
      });
      return rows.map(shapeWorkflow);
    },

    approvalRequests: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { status, mine } = parseInput(statusInput, args);

      const and: any[] = [];
      if (!MANAGERS.includes(user.role)) {
        and.push({
          OR: [
            { requestedById: user.userId },
            { assignees: { some: { userId: user.userId } } },
          ],
        });
      }
      if (mine) {
        and.push({
          OR: [
            { requestedById: user.userId },
            { assignees: { some: { userId: user.userId } } },
          ],
        });
      }

      const rows = await ctx.prisma.approvalRequest.findMany({
        where: {
          companyId: user.companyId,
          ...(status ? { status } : {}),
          ...(and.length ? { AND: and } : {}),
        },
        include: requestInclude,
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
      return rows.map(shapeRequest);
    },

    approvalRequest: async (_: unknown, { id }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!id) throw new GraphQLError('An id is required');
      const row = await ctx.prisma.approvalRequest.findFirst({
        where: { id, companyId: user.companyId },
        include: requestInclude,
      });
      if (!row) return null;
      if (!canSeeRequest(user, row)) throw forbid();
      return shapeRequest(row);
    },

    // What the person can act on now.
    myApprovalTasks: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      const rows = await ctx.prisma.approvalRequest.findMany({
        where: {
          companyId: user.companyId,
          status: 'PENDING',
          assignees: {
            some: { userId: user.userId, status: 'PENDING' },
          },
        },
        include: requestInclude,
        orderBy: { createdAt: 'asc' },
        take: 100,
      });
      // Only the current step counts.
      return rows
        .filter((r) =>
          r.assignees.some(
            (a) =>
              a.userId === user.userId &&
              a.status === 'PENDING' &&
              a.stepPosition === r.currentStep
          )
        )
        .map(shapeRequest);
    },
  },

  Mutation: {
    createApprovalWorkflow: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (user.role !== 'OWNER') throw forbid();
      const data = parseInput(workflowInput, input);
      validateSteps(data.steps);

      const existing = await ctx.prisma.approvalWorkflow.findFirst({
        where: { companyId: user.companyId, code: data.code },
      });
      if (existing) {
        throw new GraphQLError('This workflow code already exists. Update it instead.', {
          extensions: { code: 'CONFLICT' },
        });
      }

      const w = await ctx.prisma.approvalWorkflow.create({
        data: {
          companyId: user.companyId,
          code: data.code,
          name: data.name,
          entityType: data.entityType,
          steps: { create: stepsData(data.steps, user.companyId) },
        },
        include: { steps: { orderBy: { position: 'asc' } } },
      });
      return shapeWorkflow(w);
    },

    // Editing makes a new version and retires the old one; requests keep the
    // version they were submitted with.
    updateApprovalWorkflow: async (_: unknown, { id, input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (user.role !== 'OWNER') throw forbid();
      const data = parseInput(workflowInput, input);
      validateSteps(data.steps);

      const existing = await ctx.prisma.approvalWorkflow.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Workflow not found');
      if (existing.code !== data.code) {
        throw new GraphQLError('The workflow code cannot change', {
          extensions: { code: 'BAD_REQUEST' },
        });
      }

      const max = await ctx.prisma.approvalWorkflow.aggregate({
        where: { companyId: user.companyId, code: data.code },
        _max: { version: true },
      });

      const w = await withTx(ctx, async (tx) => {
        await tx.approvalWorkflow.updateMany({
          where: { companyId: user.companyId, code: data.code },
          data: { isActive: false },
        });
        return tx.approvalWorkflow.create({
          data: {
            companyId: user.companyId,
            code: data.code,
            name: data.name,
            entityType: data.entityType,
            version: (max._max.version ?? 0) + 1,
            steps: { create: stepsData(data.steps, user.companyId) },
          },
          include: { steps: { orderBy: { position: 'asc' } } },
        });
      });
      return shapeWorkflow(w);
    },

    submitForApproval: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = parseInput(submitInput, input);

      // A document may name its workflow, or the active one for its type.
      const workflow = await ctx.prisma.approvalWorkflow.findFirst({
        where: {
          companyId: user.companyId,
          isActive: true,
          ...(data.workflowCode
            ? { code: data.workflowCode }
            : { entityType: data.entityType }),
        },
        include: { steps: { orderBy: { position: 'asc' } } },
        orderBy: { version: 'desc' },
      });
      if (!workflow) throw new GraphQLError('Approval workflow not found');
      if (workflow.entityType !== data.entityType) {
        throw new GraphQLError('This workflow is for a different document type');
      }

      const amount = toDecimal(data.amount ?? '0');
      const steps = applicableSteps(workflow.steps, amount);
      if (steps.length === 0) {
        throw new GraphQLError('No approval step applies to this amount');
      }

      // Resolve who can approve each step now, never the person asking.
      const people = await ctx.prisma.user.findMany({
        where: {
          companyId: user.companyId,
          isActive: true,
          role: { in: steps.map((s) => s.role) },
          id: { not: user.userId },
        },
        select: { id: true, role: true },
      });
      for (const step of steps) {
        if (!people.some((p) => p.role === step.role)) {
          throw new GraphQLError(
            `No approver with the role ${step.role} is available for step ${step.position}`
          );
        }
      }

      let payload: unknown;
      if (data.payload) {
        try {
          payload = JSON.parse(data.payload);
        } catch {
          throw new GraphQLError('payload must be valid JSON', {
            extensions: { code: 'BAD_REQUEST' },
          });
        }
      }

      const first = steps[0];
      const r = await ctx.prisma.approvalRequest.create({
        data: {
          companyId: user.companyId,
          workflowId: workflow.id,
          workflowVersion: workflow.version,
          entityType: data.entityType,
          entityId: data.entityId,
          amount,
          currency: data.currency ?? 'TZS',
          payload: payload as any,
          requestedById: user.userId,
          currentStep: first.position,
          dueAt: first.dueAfterHours
            ? new Date(Date.now() + first.dueAfterHours * 3600_000)
            : null,
          assignees: {
            create: steps.flatMap((step) =>
              people
                .filter((p) => p.role === step.role)
                .map((p) => ({
                  companyId: user.companyId,
                  stepPosition: step.position,
                  userId: p.id,
                }))
            ),
          },
        },
        include: requestInclude,
      });
      return shapeRequest(r);
    },

    decideApproval: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = parseInput(decideInput, input);

      const request = await ctx.prisma.approvalRequest.findFirst({
        where: { id: data.requestId, companyId: user.companyId },
        include: requestInclude,
      });
      if (!request) throw new GraphQLError('Approval request not found');
      if (request.status !== 'PENDING') {
        throw new GraphQLError('This request was already decided');
      }
      const mine = request.assignees.find(
        (a) =>
          a.userId === user.userId &&
          a.status === 'PENDING' &&
          a.stepPosition === request.currentStep
      );
      if (!mine) throw forbid();

      if (!data.approve && !data.note?.trim()) {
        throw new GraphQLError('Write a reason for rejecting');
      }

      // One person cannot cover two steps of the same request.
      if (
        data.approve &&
        request.actions.some(
          (a) => a.actorId === user.userId && a.decision === 'APPROVE'
        )
      ) {
        throw new GraphQLError('You already approved an earlier step of this request');
      }

      const step = currentStepOf(request.workflow, request.currentStep);
      if (!step) throw new GraphQLError('The approval step no longer exists');

      const r = await withTx(ctx, async (tx) => {
        const claimed = await tx.approvalAssignee.updateMany({
          where: { id: mine.id, status: 'PENDING' },
          data: { status: data.approve ? 'APPROVED' : 'REJECTED' },
        });
        if (claimed.count === 0) {
          throw new GraphQLError('Someone else already acted on this step');
        }

        await tx.approvalAction.create({
          data: {
            companyId: user.companyId,
            requestId: request.id,
            stepPosition: request.currentStep,
            actorId: user.userId,
            decision: data.approve ? 'APPROVE' : 'REJECT',
            note: data.note?.trim() || null,
          },
        });

        if (!data.approve) {
          await tx.approvalAssignee.updateMany({
            where: { requestId: request.id, stepPosition: request.currentStep, status: 'PENDING' },
            data: { status: 'SKIPPED' },
          });
          return tx.approvalRequest.update({
            where: { id: request.id },
            data: { status: 'REJECTED', decidedAt: new Date() },
            include: requestInclude,
          });
        }

        let advance = step.approvalMode === 'ANY';
        if (!advance) {
          const still = await tx.approvalAssignee.count({
            where: {
              requestId: request.id,
              stepPosition: request.currentStep,
              status: 'PENDING',
            },
          });
          advance = still === 0;
        }

        if (!advance) {
          return tx.approvalRequest.findUniqueOrThrow({
            where: { id: request.id },
            include: requestInclude,
          });
        }

        if (step.approvalMode === 'ANY') {
          await tx.approvalAssignee.updateMany({
            where: { requestId: request.id, stepPosition: request.currentStep, status: 'PENDING' },
            data: { status: 'SKIPPED' },
          });
        }

        const next = nextStep(request.workflow, request.amount, request.currentStep);
        if (!next) {
          return tx.approvalRequest.update({
            where: { id: request.id },
            data: { status: 'APPROVED', decidedAt: new Date() },
            include: requestInclude,
          });
        }
        return tx.approvalRequest.update({
          where: { id: request.id },
          data: {
            currentStep: next.position,
            dueAt: next.dueAfterHours
              ? new Date(Date.now() + next.dueAfterHours * 3600_000)
              : null,
            escalatedAt: null,
          },
          include: requestInclude,
        });
      });
      return shapeRequest(r);
    },

    delegateApproval: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = parseInput(delegateInput, input);

      const request = await ctx.prisma.approvalRequest.findFirst({
        where: { id: data.requestId, companyId: user.companyId },
        include: requestInclude,
      });
      if (!request) throw new GraphQLError('Approval request not found');
      if (request.status !== 'PENDING') throw new GraphQLError('This request was already decided');

      const mine = request.assignees.find(
        (a) =>
          a.userId === user.userId &&
          a.status === 'PENDING' &&
          a.stepPosition === request.currentStep
      );
      if (!mine) throw forbid();

      const [target, actor] = await Promise.all([
        ctx.prisma.user.findFirst({
          where: { id: data.toUserId, companyId: user.companyId, isActive: true },
          select: { id: true, firstName: true, lastName: true },
        }),
        ctx.prisma.user.findUniqueOrThrow({
          where: { id: user.userId },
          select: { firstName: true, lastName: true },
        }),
      ]);
      if (!target) throw new GraphQLError('Person not found');
      if (target.id === user.userId) throw new GraphQLError('Choose someone else');
      if (target.id === request.requestedById) {
        throw new GraphQLError('The person who asked cannot approve their own request');
      }

      const r = await withTx(ctx, async (tx) => {
        const claimed = await tx.approvalAssignee.updateMany({
          where: { id: mine.id, status: 'PENDING' },
          data: { status: 'DELEGATED' },
        });
        if (claimed.count === 0) throw new GraphQLError('Someone else already acted on this step');

        await tx.approvalAssignee.upsert({
          where: {
            requestId_stepPosition_userId: {
              requestId: request.id,
              stepPosition: request.currentStep,
              userId: target.id,
            },
          },
          update: { status: 'PENDING' },
          create: {
            companyId: user.companyId,
            requestId: request.id,
            stepPosition: request.currentStep,
            userId: target.id,
          },
        });

        const targetName = [target.firstName, target.lastName].filter(Boolean).join(' ');
        await tx.approvalAction.create({
          data: {
            companyId: user.companyId,
            requestId: request.id,
            stepPosition: request.currentStep,
            actorId: target.id,
            decision: 'DELEGATE',
            note: data.note?.trim()
              ? `Delegated by ${[actor.firstName, actor.lastName].filter(Boolean).join(' ')}: ${data.note.trim()}`
              : `Delegated by ${[actor.firstName, actor.lastName].filter(Boolean).join(' ')} to ${targetName}`,
            delegatedFromId: user.userId,
          },
        });

        return tx.approvalRequest.findUniqueOrThrow({
          where: { id: request.id },
          include: requestInclude,
        });
      });
      return shapeRequest(r);
    },

    cancelApproval: async (_: unknown, { requestId }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!requestId) throw new GraphQLError('An id is required');
      const request = await ctx.prisma.approvalRequest.findFirst({
        where: { id: requestId, companyId: user.companyId },
      });
      if (!request) throw new GraphQLError('Approval request not found');
      if (request.status !== 'PENDING') throw new GraphQLError('This request was already decided');
      if (request.requestedById !== user.userId && user.role !== 'OWNER') throw forbid();

      const r = await withTx(ctx, async (tx) => {
        await tx.approvalAssignee.updateMany({
          where: { requestId, status: 'PENDING' },
          data: { status: 'SKIPPED' },
        });
        return tx.approvalRequest.update({
          where: { id: requestId },
          data: { status: 'CANCELLED', decidedAt: new Date() },
          include: requestInclude,
        });
      });
      return shapeRequest(r);
    },
  },
};

const stepsData = (steps: any[], companyId: string) =>
  steps.map((s) => ({
    companyId,
    position: s.position,
    role: s.role,
    minAmount: s.minAmount ? toDecimal(s.minAmount) : null,
    maxAmount: s.maxAmount ? toDecimal(s.maxAmount) : null,
    approvalMode: s.approvalMode ?? 'ANY',
    dueAfterHours: s.dueAfterHours ?? null,
    escalateToRole: s.escalateToRole ?? null,
  }));

const validateSteps = (steps: any[]) => {
  const seen = new Set<number>();
  for (const s of steps) {
    if (seen.has(s.position)) {
      throw new GraphQLError('Two steps cannot have the same position', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    seen.add(s.position);
    if (s.minAmount && s.maxAmount && toDecimal(s.minAmount).gt(toDecimal(s.maxAmount))) {
      throw new GraphQLError('A step minimum cannot be above its maximum', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
  }
};
