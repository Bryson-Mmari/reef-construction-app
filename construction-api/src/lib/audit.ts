import { GraphQLError } from 'graphql';
import { Context } from '../context.js';

export const requireSuperAdmin = (ctx: Context) => {
  if (!ctx.superAdmin) {
    throw new GraphQLError('Super admin access required', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
  return ctx.superAdmin;
};

// Write the audit entry inside the same code path as the action, and let the
// request fail if the log cannot be written. An action without a log is not
// allowed.
export const writeAudit = (
  ctx: Context,
  entry: {
    action: string;
    companyId?: string | null;
    sessionId?: string | null;
    targetType?: string;
    targetId?: string;
    details?: unknown;
  }
) =>
  ctx.prisma.auditLog.create({
    data: {
      superAdminId: ctx.superAdmin!.id,
      companyId: entry.companyId ?? null,
      sessionId: entry.sessionId ?? null,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      details: (entry.details as any) ?? undefined,
      ipAddress: ctx.requestInfo.ip,
      userAgent: ctx.requestInfo.userAgent,
    },
  });
