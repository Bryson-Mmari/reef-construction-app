import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { withTx } from '../../lib/tenant.js';
import { ensureRoles } from '../../lib/iam.js';
import { recordActivity } from '../../lib/activity.js';
import { page } from '../../lib/pagination.js';

const roleInput = z.object({
  code: z.string().regex(/^[A-Za-z0-9_]{2,30}$/, 'letters, numbers and _ only'),
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional().nullable(),
});

const assignInput = z.object({
  userId: z.string().uuid(),
  roleId: z.string().uuid(),
  scopeType: z.enum(['COMPANY', 'BRANCH', 'DEPARTMENT', 'PROJECT']),
  scopeId: z.string().uuid(),
  maxApprovalAmount: moneyString.optional().nullable(),
  currency: z.string().length(3).optional().nullable(),
  startsAt: dateString.optional().nullable(),
  endsAt: dateString.optional().nullable(),
});

const listInput = z.object({
  userId: z.string().uuid().optional().nullable(),
});

const SUBJECTS = [
  'Project',
  'Document',
  'Stage',
  'Task',
  'ProgressReport',
  'Media',
  'BudgetLine',
  'Expense',
  'Invitation',
  'User',
  'Client',
] as const;
const ACTIONS = ['manage', 'create', 'read', 'update', 'delete'] as const;

const permissionInput = z.object({
  roleId: z.string().uuid(),
  permissions: z
    .array(
      z.object({
        action: z.enum(ACTIONS),
        subject: z.enum(SUBJECTS),
      })
    )
    .max(100),
});

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
  return user;
};

const owner = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (user.role !== 'OWNER') throw forbid();
  return user;
};

export const iamResolvers = {
  Query: {
    iamRoles: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      await ensureRoles(ctx.prisma, user.companyId);
      return ctx.prisma.iamRole.findMany({
        where: { companyId: user.companyId },
        include: { permissions: { orderBy: [{ subject: 'asc' }, { action: 'asc' }] } },
        orderBy: [{ isSystem: 'desc' }, { code: 'asc' }],
        ...page(args),
      });
    },

    roleAssignments: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const { userId } = parseInput(listInput, args ?? {});
      return ctx.prisma.iamRoleAssignment.findMany({
        where: {
          companyId: user.companyId,
          ...(userId ? { userId } : {}),
        },
        include: { role: true, user: true },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createIamRole: async (_: unknown, { input }: any, ctx: Context) => {
      const user = owner(ctx);
      const data = parseInput(roleInput, input);
      try {
        return await ctx.prisma.iamRole.create({
          data: {
            companyId: user.companyId,
            code: data.code.toUpperCase(),
            name: data.name,
            description: data.description ?? null,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('A role with this code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    assignRole: async (_: unknown, { input }: any, ctx: Context) => {
      const user = owner(ctx);
      const data = parseInput(assignInput, input);

      const [target, role] = await Promise.all([
        ctx.prisma.user.findFirst({
          where: { id: data.userId, companyId: user.companyId, isActive: true },
        }),
        ctx.prisma.iamRole.findFirst({
          where: { id: data.roleId, companyId: user.companyId },
        }),
      ]);
      if (!target) throw new GraphQLError('Person not found');
      if (!role) throw new GraphQLError('Role not found');

      // An owner assignment is always company-wide.
      if (role.code === 'OWNER' && data.scopeType !== 'COMPANY') {
        throw new GraphQLError('An owner role must be company-wide', {
          extensions: { code: 'BAD_REQUEST' },
        });
      }

      // The scope must exist in this company.
      if (data.scopeType === 'COMPANY' && data.scopeId !== user.companyId) {
        throw new GraphQLError('Invalid company scope');
      }
      if (data.scopeType === 'BRANCH') {
        const b = await ctx.prisma.branch.findFirst({
          where: { id: data.scopeId, companyId: user.companyId },
        });
        if (!b) throw new GraphQLError('Branch not found');
      }
      if (data.scopeType === 'DEPARTMENT') {
        const d = await ctx.prisma.department.findFirst({
          where: { id: data.scopeId, companyId: user.companyId },
        });
        if (!d) throw new GraphQLError('Department not found');
      }
      if (data.scopeType === 'PROJECT') {
        const p = await ctx.prisma.project.findFirst({
          where: { id: data.scopeId, companyId: user.companyId },
        });
        if (!p) throw new GraphQLError('Project not found');
      }

      try {
        const created = await ctx.prisma.iamRoleAssignment.create({
          data: {
            companyId: user.companyId,
            userId: data.userId,
            roleId: data.roleId,
            scopeType: data.scopeType,
            scopeId: data.scopeId,
            maxApprovalAmount: data.maxApprovalAmount
              ? data.maxApprovalAmount
              : null,
            currency: data.currency ?? null,
            startsAt: data.startsAt ? new Date(data.startsAt) : null,
            endsAt: data.endsAt ? new Date(data.endsAt) : null,
          },
          include: { role: true, user: true },
        });
        await recordActivity(ctx, {
          action: 'iam.role.assigned',
          entityType: 'IamRoleAssignment',
          entityId: created.id,
          after: {
            userId: data.userId,
            role: role.code,
            scopeType: data.scopeType,
            scopeId: data.scopeId,
          },
        });
        return created;
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This person already has that role in this scope', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    // Replace what a custom role may do. Built-in roles are fixed by code.
    setRolePermissions: async (_: unknown, { input }: any, ctx: Context) => {
      const user = owner(ctx);
      const data = parseInput(permissionInput, input);
      const role = await ctx.prisma.iamRole.findFirst({
        where: { id: data.roleId, companyId: user.companyId },
      });
      if (!role) throw new GraphQLError('Role not found');
      if (role.isSystem) {
        throw new GraphQLError('Built-in roles are defined by the system', {
          extensions: { code: 'BAD_REQUEST' },
        });
      }

      return withTx(ctx, async (tx) => {
        await tx.iamPermission.deleteMany({ where: { roleId: role.id } });
        if (data.permissions.length > 0) {
          await tx.iamPermission.createMany({
            data: data.permissions.map((p) => ({
              companyId: user.companyId,
              roleId: role.id,
              action: p.action,
              subject: p.subject,
            })),
          });
        }
        return tx.iamRole.findUniqueOrThrow({
          where: { id: role.id },
          include: { permissions: true },
        });
      });
    },

    revokeRole: async (_: unknown, { id }: any, ctx: Context) => {
      const user = owner(ctx);
      if (!id) throw new GraphQLError('An id is required');
      const existing = await ctx.prisma.iamRoleAssignment.findFirst({
        where: { id, companyId: user.companyId },
        include: { role: true },
      });
      if (!existing) return false;
      await ctx.prisma.iamRoleAssignment.delete({ where: { id } });
      await recordActivity(ctx, {
        action: 'iam.role.revoked',
        entityType: 'IamRoleAssignment',
        entityId: id,
        before: {
          userId: existing.userId,
          role: existing.role.code,
          scopeType: existing.scopeType,
          scopeId: existing.scopeId,
        },
      });
      return true;
    },
  },

  IamRole: {
    permissions: (r: any) => r.permissions ?? [],
  },

  IamRoleAssignment: {
    createdAt: (a: any) => a.createdAt.toISOString(),
    startsAt: (a: any) => a.startsAt?.toISOString() ?? null,
    endsAt: (a: any) => a.endsAt?.toISOString() ?? null,
    maxApprovalAmount: (a: any) => a.maxApprovalAmount?.toString() ?? null,
  },
};
