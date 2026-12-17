import { Context } from '../context.js';

export type ActivityInput = {
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  projectId?: string;
  legalEntityId?: string;
  branchId?: string;
  departmentId?: string;
  approvalRequestId?: string;
  correlationId?: string;
};

// The business timeline. It is separate from the platform AuditLog (super
// admin actions) and is visible to the company.
export const recordActivity = async (ctx: Context, input: ActivityInput) => {
  const user = ctx.user;
  if (!user) return;
  await ctx.prisma.activityEvent.create({
    data: {
      companyId: user.companyId,
      actorId: user.userId,
      actingRole: user.role,
      projectId: input.projectId ?? null,
      legalEntityId: input.legalEntityId ?? null,
      branchId: input.branchId ?? null,
      departmentId: input.departmentId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      before: input.before === undefined ? undefined : (input.before as any),
      after: input.after === undefined ? undefined : (input.after as any),
      reason: input.reason?.slice(0, 1000) ?? null,
      approvalRequestId: input.approvalRequestId ?? null,
      correlationId: input.correlationId ?? null,
    },
  });
};
