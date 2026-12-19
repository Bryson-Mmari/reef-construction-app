import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput } from '../../lib/validate.js';
import { page } from '../../lib/pagination.js';
import { notifyLater } from '../../notifications/notify.js';

// Entities that may carry comments, and the Prisma delegate that holds them.
const PROJECT_SCOPED: Record<string, string> = {
  Task: 'task',
  ProgressReport: 'progressReport',
  Document: 'document',
  PurchaseOrder: 'purchaseOrder',
  Contract: 'contract',
  QmsNcr: 'qmsNcr',
  HseIncident: 'hseIncident',
  CustomerInvoice: 'customerInvoice',
  SupplierInvoice: 'supplierInvoice',
  SubcontractAgreement: 'subcontractAgreement',
};
const COMPANY_ONLY: Record<string, string> = {
  CreditNote: 'creditNote',
  DebitNote: 'debitNote',
  CrmLead: 'crmLead',
};

const addInput = z.object({
  entityType: z.string().min(2).max(50),
  entityId: z.string().uuid(),
  body: z.string().min(1).max(5000),
  parentId: z.string().uuid().optional().nullable(),
  mentionedUserIds: z.array(z.string().uuid()).max(50).optional(),
});

const editInput = z.object({
  id: z.string().uuid(),
  body: z.string().min(1).max(5000),
});

const idInput = z.object({ id: z.string().uuid() });

// Confirms the record exists in this company and the caller can reach it.
const assertEntity = async (ctx: Context, entityType: string, entityId: string) => {
  const user = ctx.user!;
  if (entityType === 'Project') {
    const project = await loadProject(ctx, entityId);
    return { projectId: project.id as string | null };
  }

  const scoped = PROJECT_SCOPED[entityType];
  if (scoped) {
    const row = await (ctx.prisma as any)[scoped].findFirst({
      where: { id: entityId, companyId: user.companyId },
      select: { projectId: true },
    });
    if (!row) throw new GraphQLError('Not found');
    if (row.projectId) await loadProject(ctx, row.projectId);
    return { projectId: row.projectId as string | null };
  }

  const only = COMPANY_ONLY[entityType];
  if (only) {
    const row = await (ctx.prisma as any)[only].findFirst({
      where: { id: entityId, companyId: user.companyId },
      select: { id: true },
    });
    if (!row) throw new GraphQLError('Not found');
    return { projectId: null };
  }

  throw new GraphQLError('This record cannot carry comments');
};

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export const collaborationResolvers = {
  Query: {
    comments: async (
      _: unknown,
      { entityType, entityId, skip, take }: any,
      ctx: Context
    ) => {
      const user = requireUser(ctx);
      await assertEntity(ctx, entityType, entityId);
      return ctx.prisma.comment.findMany({
        where: {
          companyId: user.user.companyId,
          entityType,
          entityId,
          parentId: null,
          archivedAt: null,
        },
        orderBy: { createdAt: 'desc' },
        ...page({ skip, take }),
      });
    },

    activityFeed: async (
      _: unknown,
      { entityType, entityId, skip, take }: any,
      ctx: Context
    ) => {
      const user = requireUser(ctx);
      return ctx.prisma.activityEvent.findMany({
        where: {
          companyId: user.user.companyId,
          ...(entityType ? { entityType } : {}),
          ...(entityId ? { entityId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page({ skip, take }),
      });
    },
  },

  Mutation: {
    addComment: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = parseInput(addInput, input);
      const { projectId } = await assertEntity(ctx, data.entityType, data.entityId);

      let parent: any = null;
      if (data.parentId) {
        parent = await ctx.prisma.comment.findFirst({
          where: {
            id: data.parentId,
            companyId: user.companyId,
            entityType: data.entityType,
            entityId: data.entityId,
            archivedAt: null,
          },
        });
        if (!parent) throw new GraphQLError('The comment you are replying to is gone');
      }

      const mentioned = data.mentionedUserIds ?? [];
      if (mentioned.length) {
        const people = await ctx.prisma.user.count({
          where: { id: { in: mentioned }, companyId: user.companyId, isActive: true },
        });
        if (people !== new Set(mentioned).size) {
          throw new GraphQLError('A mentioned person was not found');
        }
      }

      const comment = await ctx.prisma.comment.create({
        data: {
          companyId: user.companyId,
          entityType: data.entityType,
          entityId: data.entityId,
          parentId: parent?.id ?? null,
          authorId: user.userId,
          body: data.body,
          mentions: {
            create: mentioned.map((userId) => ({
              companyId: user.companyId,
              userId,
            })),
          },
        },
      });

      const me = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: user.userId },
        select: { firstName: true, lastName: true },
      });
      const authorName = [me.firstName, me.lastName].filter(Boolean).join(' ');

      if (mentioned.length) {
        notifyLater({
          companyId: user.companyId,
          userIds: mentioned,
          excludeUserId: user.userId,
          type: 'COMMENT_MENTION',
          title: `${authorName} mentioned you`,
          body: data.body.slice(0, 140),
          projectId: projectId ?? undefined,
          targetType: 'Project',
          targetId: projectId ?? data.entityId,
        });
      }
      if (parent && parent.authorId !== user.userId) {
        notifyLater({
          companyId: user.companyId,
          userIds: [parent.authorId],
          type: 'COMMENT_MENTION',
          title: `${authorName} replied to you`,
          body: data.body.slice(0, 140),
          projectId: projectId ?? undefined,
          targetType: 'Project',
          targetId: projectId ?? data.entityId,
        });
      }

      return comment;
    },

    editComment: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = parseInput(editInput, input);
      const row = await ctx.prisma.comment.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Comment not found');
      if (row.authorId !== user.userId) throw new GraphQLError('You can only edit your own comment');
      if (row.archivedAt) throw new GraphQLError('This comment was removed');
      return ctx.prisma.comment.update({
        where: { id: row.id },
        data: { body: data.body, editedAt: new Date() },
      });
    },

    archiveComment: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.comment.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) return false;
      if (row.authorId !== user.userId && !['OWNER', 'ENGINEER'].includes(user.role)) {
        throw new GraphQLError('You cannot remove this comment');
      }
      await ctx.prisma.comment.update({
        where: { id: row.id },
        data: { archivedAt: new Date() },
      });
      return true;
    },
  },

  Comment: {
    createdAt: (c: any) => c.createdAt.toISOString(),
    editedAt: (c: any) => iso(c.editedAt),
    archivedAt: (c: any) => iso(c.archivedAt),
    author: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.user.findUniqueOrThrow({ where: { id: c.authorId } }),
    replies: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.comment.findMany({
        where: { parentId: c.id, archivedAt: null },
        orderBy: { createdAt: 'asc' },
      }),
    mentions: async (c: any, _: unknown, ctx: Context) => {
      const rows = await ctx.prisma.mention.findMany({ where: { commentId: c.id } });
      return ctx.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId) } } });
    },
  },

  ActivityEntry: {
    createdAt: (a: any) => a.createdAt.toISOString(),
    actor: (a: any, _: unknown, ctx: Context) =>
      a.actorId ? ctx.prisma.user.findUnique({ where: { id: a.actorId } }) : null,
    before: (a: any) => (a.before ? JSON.stringify(a.before) : null),
    after: (a: any) => (a.after ? JSON.stringify(a.after) : null),
  },
};
