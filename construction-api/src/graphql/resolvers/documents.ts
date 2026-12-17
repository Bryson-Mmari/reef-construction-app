import { GraphQLError } from 'graphql';
import crypto from 'crypto';
import { z } from 'zod';
import { accessibleBy } from '@casl/prisma';
import { subject } from '@casl/ability';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { withTx } from '../../lib/tenant.js';
import { assertFileInProject } from '../../storage/check.js';
import { parseInput, dateString } from '../../lib/validate.js';
import { recordActivity } from '../../lib/activity.js';
import { page } from '../../lib/pagination.js';
import { storage } from '../../storage/index.js';
import { loadReportData } from '../../reports/loadReportData.js';
import { buildPdf } from '../../reports/buildPdf.js';
import { notifyLater } from '../../notifications/notify.js';
import {
  projectClientUsers,
  projectStaff,
  companyOwners,
} from '../../notifications/audience.js';

const documentInput = z.object({
  projectId: z.string().uuid(),
  category: z.enum(['BLUEPRINT', 'MEASUREMENT', 'QUOTATION', 'BUDGET', 'CONTRACT', 'PERMIT', 'OTHER']),
  title: z.string().min(2).max(200),
  fileUrl: z.string().min(5).max(500),
});

const statusInput = z.object({
  id: z.string().uuid(),
  status: z.enum(['DRAFT', 'SENT', 'SIGNED', 'REJECTED']),
  note: z.string().max(2000).optional().nullable(),
});

const reportDocumentInput = z.object({
  projectId: z.string().uuid(),
  from: dateString.optional().nullable(),
  to: dateString.optional().nullable(),
});

// Allowed status moves: who may do them is checked below.
const NEXT: Record<string, string[]> = {
  DRAFT: ['SENT'],
  SENT: ['SIGNED', 'REJECTED', 'DRAFT'],
  REJECTED: ['DRAFT'],
  SIGNED: [],
};

export const documentResolvers = {
  Query: {
    documents: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const { ability } = requireUser(ctx);
      const { projectId, category, includeOld } = args;
      const project = await loadProject(ctx, projectId);
      const docs = await ctx.prisma.document.findMany({
        where: {
          AND: [
            { projectId: project.id },
            accessibleBy(ability, 'read').Document,
            category ? { category } : {},
            includeOld ? {} : { isCurrent: true },
          ],
        },
        orderBy: [{ category: 'asc' }, { createdAt: 'desc' }],
        ...page(args),
      });
      return docs.map((d) => ({
        ...d,
        signedAt: d.signedAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      }));
    },

    documentVersions: async (
      _: unknown,
      { projectId, category, title }: any,
      ctx: Context
    ) => {
      const { ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);

      const docs = await ctx.prisma.document.findMany({
        where: {
          AND: [
            { projectId: project.id, category, title },
            accessibleBy(ability, 'read').Document,
          ],
        },
        orderBy: { version: 'desc' },
      });

      const people = await ctx.prisma.user.findMany({
        where: { id: { in: [...new Set(docs.map((d) => d.uploadedBy))] } },
        select: { id: true, firstName: true, lastName: true },
      });
      const names = new Map(
        people.map((p) => [p.id, [p.firstName, p.lastName].filter(Boolean).join(' ')])
      );

      return docs.map((d) => ({
        id: d.id,
        version: d.version,
        status: d.status,
        fileUrl: d.fileUrl,
        isCurrent: d.isCurrent,
        uploadedByName: names.get(d.uploadedBy) ?? 'Unknown',
        signedAt: d.signedAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      }));
    },
  },

  Mutation: {
    uploadDocument: async (_: unknown, { input }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      const data = parseInput(documentInput, input);
      const project = await loadProject(ctx, data.projectId);
      if (
        !ability.can(
          'create',
          subject('Document', {
            companyId: project.companyId,
            projectId: project.id,
          } as any)
        )
      ) {
        throw forbid();
      }

      // The key must belong to this project; otherwise a document could
      // point at a file someone else uploaded elsewhere.
      await assertFileInProject(data.fileUrl, project.companyId, project.id);

      return withTx(ctx, async (tx) => {
        const previous = await tx.document.findFirst({
          where: {
            projectId: project.id,
            category: data.category,
            title: data.title,
            isCurrent: true,
          },
        });
        if (previous?.status === 'SIGNED') {
          throw new GraphQLError(
            'A signed document cannot be replaced. Upload it with a new title instead.'
          );
        }
        if (previous) {
          await tx.document.update({
            where: { id: previous.id },
            data: { isCurrent: false },
          });
        }
        const d = await tx.document.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            category: data.category,
            title: data.title,
            fileUrl: data.fileUrl,
            version: (previous?.version ?? 0) + 1,
            uploadedBy: user.userId,
          },
        });
        return {
          ...d,
          signedAt: null,
          createdAt: d.createdAt.toISOString(),
        };
      });
    },

    changeDocumentStatus: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const { user, ability } = requireUser(ctx);
      const { id, status, note } = parseInput(statusInput, args);
      const doc = await ctx.prisma.document.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!doc) throw new GraphQLError('Document not found');
      const project = await loadProject(ctx, doc.projectId);

      if (!NEXT[doc.status].includes(status)) {
        throw new GraphQLError(
          `A ${doc.status} document cannot become ${status}`
        );
      }

      // Staff send documents. The client, or staff on the client's behalf,
      // signs or rejects them.
      const isStaff = ['OWNER', 'ENGINEER'].includes(user.role);
      const isClient = user.role === 'CLIENT';
      if (['SENT', 'DRAFT'].includes(status) && !isStaff) throw forbid();
      if (['SIGNED', 'REJECTED'].includes(status) && !(isStaff || isClient)) {
        throw forbid();
      }
      if (status === 'SIGNED' && !isClient && !note?.trim()) {
        throw new GraphQLError(
          'Write a note on how the client agreed, for example a signed paper copy'
        );
      }
      if (status === 'REJECTED' && !note?.trim()) {
        throw new GraphQLError('Write a reason for rejecting this document');
      }
      if (
        !ability.can(
          'update',
          subject('Document', {
            companyId: project.companyId,
            projectId: project.id,
            status: doc.status,
          } as any)
        )
      ) {
        throw forbid();
      }

      const d = await ctx.prisma.document.update({
        where: { id },
        data: {
          status,
          signedAt: status === 'SIGNED' ? new Date() : null,
          signedById: status === 'SIGNED' ? user.userId : null,
          signedNote: status === 'SIGNED' ? (note?.trim() || null) : null,
        },
      });
      await recordActivity(ctx, {
        action: 'document.status.changed',
        entityType: 'Document',
        entityId: id,
        projectId: project.id,
        before: { status: doc.status },
        after: { status },
        reason: note?.trim() || undefined,
      });

      if (status === 'SENT') {
        notifyLater({
          companyId: project.companyId,
          userIds: await projectClientUsers(project.id),
          type: 'DOCUMENT_SENT',
          title: 'A document needs your signature',
          body: `${d.title} for ${project.name}`,
          projectId: project.id,
          targetType: 'Document',
          targetId: d.id,
        });
      }

      if (status === 'SIGNED' || status === 'REJECTED') {
        notifyLater({
          companyId: project.companyId,
          userIds: [
            ...(await projectStaff(project.id, ['ENGINEER'])),
            ...(await companyOwners(project.companyId)),
          ],
          excludeUserId: user.userId,
          type: status === 'SIGNED' ? 'DOCUMENT_SIGNED' : 'DOCUMENT_REJECTED',
          title: status === 'SIGNED' ? 'Document signed' : 'Document rejected',
          body: `${d.title} for ${project.name}`,
          projectId: project.id,
          targetType: 'Document',
          targetId: d.id,
        });
      }

      return {
        ...d,
        signedAt: d.signedAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      };
    },

    // Builds the PDF progress report and keeps it in the document library,
    // so it can be sent and signed like any other document.
    saveReportAsDocument: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const { user, ability } = requireUser(ctx);
      const { projectId, from, to } = parseInput(reportDocumentInput, args);
      const project = await loadProject(ctx, projectId);
      if (
        !ability.can(
          'create',
          subject('Document', {
            companyId: project.companyId,
            projectId: project.id,
          } as any)
        )
      ) {
        throw forbid();
      }

      const data = await loadReportData(ctx, projectId, {
        from: from ? new Date(from) : undefined,
        to: to ? new Date(to) : undefined,
      });
      const pdf = await buildPdf(data);

      const key = `${project.companyId}/${project.id}/documents/${crypto.randomUUID()}.pdf`;
      await storage.save(key, pdf, 'application/pdf');
      await ctx.prisma.storedFile.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          key,
          originalName: 'progress-report.pdf',
          contentType: 'application/pdf',
          sizeBytes: pdf.length,
          kind: 'document',
          uploadedBy: user.userId,
          driver: process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local',
        },
      });

      const d = await ctx.prisma.document.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          category: 'OTHER',
          title: `Progress report ${new Date().toISOString().slice(0, 10)}`,
          fileUrl: key,
          uploadedBy: user.userId,
        },
      });
      return {
        ...d,
        signedAt: null,
        createdAt: d.createdAt.toISOString(),
      };
    },
  },

  Document: {
    signedByName: async (d: any, _: unknown, ctx: Context) => {
      if (!d.signedById) return null;
      const u = await ctx.prisma.user.findUnique({
        where: { id: d.signedById },
        select: { firstName: true, lastName: true },
      });
      return u ? [u.firstName, u.lastName].filter(Boolean).join(' ') : null;
    },
  },
};
