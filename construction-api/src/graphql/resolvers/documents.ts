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
      if (docs.length === 0) return [];
      const current = docs.find((d) => d.isCurrent) ?? docs[0];

      const versions = await ctx.prisma.docVersion.findMany({
        where: { documentId: { in: docs.map((d) => d.id) } },
        orderBy: { version: 'desc' },
      });

      const people = await ctx.prisma.user.findMany({
        where: { id: { in: [...new Set(versions.map((v) => v.uploadedById))] } },
        select: { id: true, firstName: true, lastName: true },
      });
      const names = new Map(
        people.map((p) => [p.id, [p.firstName, p.lastName].filter(Boolean).join(' ')])
      );

      return versions.map((v) => ({
        id: v.id,
        version: v.version,
        status: v.status,
        fileUrl: v.fileUrl,
        isCurrent: v.version === current.version,
        uploadedByName: names.get(v.uploadedById) ?? 'Unknown',
        signedAt: v.signedAt?.toISOString() ?? null,
        createdAt: v.createdAt.toISOString(),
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
        await tx.docVersion.create({
          data: {
            companyId: user.companyId,
            documentId: d.id,
            version: d.version,
            fileUrl: d.fileUrl,
            uploadedById: user.userId,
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
      // The legacy status field and the governed version stay in step.
      await ctx.prisma.docVersion.updateMany({
        where: { documentId: d.id, version: d.version },
        data: {
          status,
          signedAt: d.signedAt,
          signedById: d.signedById,
          signedNote: d.signedNote,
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

    // A new file for an existing document; signed versions are final.
    uploadDocumentVersion: async (
      _: unknown,
      { documentId, fileUrl }: any,
      ctx: Context
    ) => {
      const { user, ability } = requireUser(ctx);
      const doc = await ctx.prisma.document.findFirst({
        where: { id: documentId, companyId: user.companyId },
      });
      if (!doc) throw new GraphQLError('Document not found');
      const project = await loadProject(ctx, doc.projectId);
      if (
        !ability.can(
          'create',
          subject('Document', { companyId: project.companyId, projectId: project.id } as any)
        )
      ) {
        throw forbid();
      }
      await assertFileInProject(fileUrl, project.companyId, project.id);

      const signed = await ctx.prisma.docVersion.count({
        where: { documentId: doc.id, status: 'SIGNED' },
      });
      if (signed > 0) {
        throw new GraphQLError('A signed document cannot be replaced. Upload it with a new title.');
      }

      return withTx(ctx, async (tx) => {
        const version = doc.version + 1;
        await tx.docVersion.create({
          data: {
            companyId: user.companyId,
            documentId: doc.id,
            version,
            fileUrl,
            uploadedById: user.userId,
          },
        });
        return tx.document.update({
          where: { id: doc.id },
          data: {
            version,
            fileUrl,
            status: 'DRAFT',
            isCurrent: true,
            signedAt: null,
            signedById: null,
            signedNote: null,
          },
        });
      });
    },

    // Approval sends the version to the client (Document status SENT).
    approveDocumentVersion: async (
      _: unknown,
      { versionId, approve, note }: any,
      ctx: Context
    ) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
      const version = await ctx.prisma.docVersion.findFirst({
        where: { id: versionId, companyId: user.companyId },
      });
      if (!version) throw new GraphQLError('Version not found');
      if (version.status !== 'DRAFT') {
        throw new GraphQLError('This version was already decided');
      }
      if (!approve && !note?.trim()) {
        throw new GraphQLError('Write a reason for rejecting');
      }
      const doc = await ctx.prisma.document.findUniqueOrThrow({
        where: { id: version.documentId },
      });
      const project = await loadProject(ctx, doc.projectId);

      const updated = await withTx(ctx, async (tx) => {
        await tx.docApproval.create({
          data: {
            companyId: user.companyId,
            versionId: version.id,
            approverId: user.userId,
            decision: approve ? 'APPROVED' : 'REJECTED',
            note: note?.trim() || null,
          },
        });
        const v = await tx.docVersion.update({
          where: { id: version.id },
          data: { status: approve ? 'SENT' : 'REJECTED' },
        });
        await tx.document.update({
          where: { id: doc.id },
          data: { status: approve ? 'SENT' : 'REJECTED' },
        });
        return v;
      });

      if (approve) {
        notifyLater({
          companyId: project.companyId,
          userIds: await projectClientUsers(project.id),
          type: 'DOCUMENT_SENT',
          title: 'A document needs your signature',
          body: `${doc.title} for ${project.name}`,
          projectId: project.id,
          targetType: 'Document',
          targetId: doc.id,
        });
      }
      return updated;
    },

    // A signature records the file hash and who signed.
    signDocumentVersion: async (
      _: unknown,
      { versionId, note }: any,
      ctx: Context
    ) => {
      const { user } = requireUser(ctx);
      const version = await ctx.prisma.docVersion.findFirst({
        where: { id: versionId, companyId: user.companyId },
      });
      if (!version) throw new GraphQLError('Version not found');
      if (version.status !== 'SENT') {
        throw new GraphQLError('Only a sent version can be signed');
      }
      const doc = await ctx.prisma.document.findUniqueOrThrow({
        where: { id: version.documentId },
      });
      const project = await loadProject(ctx, doc.projectId);

      const isStaff = ['OWNER', 'ENGINEER'].includes(user.role);
      const isClient = user.role === 'CLIENT';
      if (!isStaff && !isClient) throw forbid();
      if (isStaff && !note?.trim()) {
        throw new GraphQLError('Write a note on how the client agreed');
      }

      // Hash the real file so the signature points at exact content.
      const { stream } = await storage.read(version.fileUrl);
      const hash = crypto.createHash('sha256');
      for await (const chunk of stream as any) hash.update(chunk);
      const hex = hash.digest('hex');

      const signed = await withTx(ctx, async (tx) => {
        const signedAt = new Date();
        await tx.docSignature.create({
          data: {
            companyId: user.companyId,
            versionId: version.id,
            signerId: user.userId,
            hashSha256: hex,
            evidence: {
              note: note?.trim() ?? null,
              ip: ctx.requestInfo.ip,
              userAgent: ctx.requestInfo.userAgent,
              documentId: doc.id,
              version: version.version,
            },
            signedAt,
          },
        });
        const v = await tx.docVersion.update({
          where: { id: version.id },
          data: {
            status: 'SIGNED',
            signedAt,
            signedById: user.userId,
            signedNote: note?.trim() || null,
          },
        });
        await tx.document.update({
          where: { id: doc.id },
          data: {
            status: 'SIGNED',
            signedAt,
            signedById: user.userId,
            signedNote: note?.trim() || null,
          },
        });
        return v;
      });

      notifyLater({
        companyId: project.companyId,
        userIds: [
          ...(await projectStaff(project.id, ['ENGINEER'])),
          ...(await companyOwners(project.companyId)),
        ],
        excludeUserId: user.userId,
        type: 'DOCUMENT_SIGNED',
        title: 'Document signed',
        body: `${doc.title} for ${project.name}`,
        projectId: project.id,
        targetType: 'Document',
        targetId: doc.id,
      });

      return signed;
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

  DocumentVersion: {
    approvals: (v: any, _: unknown, ctx: Context) =>
      ctx.prisma.docApproval.findMany({
        where: { versionId: v.id },
        orderBy: { decidedAt: 'desc' },
      }),
    signatures: (v: any, _: unknown, ctx: Context) =>
      ctx.prisma.docSignature.findMany({ where: { versionId: v.id } }),
  },

  DocumentApproval: {
    decidedAt: (a: any) => a.decidedAt.toISOString(),
    approver: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.user.findUnique({ where: { id: a.approverId } }),
  },

  DocumentSignature: {
    signedAt: (a: any) => a.signedAt.toISOString(),
    signer: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.user.findUnique({ where: { id: a.signerId } }),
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
