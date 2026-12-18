import { GraphQLError } from 'graphql';
import { Context } from '../context.js';

export const activeWorkflowFor = async (
  ctx: Context,
  entityType: string,
  companyId?: string
) =>
  ctx.prisma.approvalWorkflow.findFirst({
    where: {
      companyId: companyId ?? ctx.user!.companyId,
      entityType,
      isActive: true,
    },
    orderBy: { version: 'desc' },
  });

// A document is gated only when a workflow for its type exists. Then it may
// not post without an approved request, so a company can adopt approvals
// module by module.
export const assertApprovedIfGated = async (
  ctx: Context,
  entityType: string,
  entityId: string
) => {
  const workflow = await activeWorkflowFor(ctx, entityType);
  if (!workflow) return;

  const approved = await ctx.prisma.approvalRequest.findFirst({
    where: {
      companyId: ctx.user!.companyId,
      entityType,
      entityId,
      status: 'APPROVED',
    },
  });
  if (!approved) {
    throw new GraphQLError(
      'This document needs an approved approval request before it can be posted',
      { extensions: { code: 'APPROVAL_REQUIRED' } }
    );
  }
};
