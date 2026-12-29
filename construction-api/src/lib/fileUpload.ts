import crypto from 'crypto';
import { subject } from '@casl/ability';
import type { Context } from '../context.js';
import { storage } from '../storage/index.js';
import { detectType, maxBytes, FileKind } from '../storage/rules.js';

export const KINDS: FileKind[] = ['document', 'receipt', 'photo', 'video'];

const permissionFor = (kind: FileKind) =>
  ({
    document: ['create', 'Document'],
    receipt: ['create', 'Expense'],
    photo: ['create', 'ProgressReport'],
    video: ['create', 'ProgressReport'],
  } as const)[kind];

export class UploadHttpError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'UploadHttpError';
    this.status = status;
    this.code = code;
  }
}

export const assertUploadAllowed = async (
  ctx: Context,
  kind: FileKind,
  projectId: string
) => {
  const { user, ability } = ctx;
  if (!user || !ability) throw new UploadHttpError(401, 'Please log in');

  const project = await ctx.prisma.project.findFirst({
    where: { id: projectId, companyId: user.companyId },
  });
  if (!project) throw new UploadHttpError(404, 'Project not found');

  const [action, subjectName] = permissionFor(kind);
  const allowed = ability.can(
    action,
    subject(subjectName, {
      companyId: project.companyId,
      projectId: project.id,
      authorId: user.userId,
      id: project.id,
      clientId: project.clientId,
    } as any)
  );
  const isMember = user.projectIds.includes(project.id);
  if (!allowed || (user.role !== 'OWNER' && !isMember && !user.companyWide)) {
    throw new UploadHttpError(403, 'You cannot add files to this project');
  }
  return project;
};

type FinalizeUploadOptions = {
  ctx: Context;
  kind: FileKind;
  projectId: string;
  buffer: Buffer;
  originalName: string;
  idempotencyKey: string | null;
  sizeStatus?: number;
  invalidTypeStatus?: number;
};

export type StoredUpload = {
  fileUrl: string;
  contentType: string;
  sizeBytes: number;
};

export const finalizeUpload = async ({
  ctx,
  kind,
  projectId,
  buffer,
  originalName,
  idempotencyKey,
  sizeStatus = 413,
  invalidTypeStatus = 415,
}: FinalizeUploadOptions): Promise<StoredUpload> => {
  const { user } = ctx;
  if (!user) throw new UploadHttpError(401, 'Please log in');
  const db = ctx.prisma;
  const companyId = user.companyId;
  const uniqueWhere = (key: string) => ({
    companyId_uploadedBy_idempotencyKey: {
      companyId,
      uploadedBy: user.userId,
      idempotencyKey: key,
    },
  });

  if (idempotencyKey) {
    if (idempotencyKey.length > 200) {
      throw new UploadHttpError(400, 'Idempotency-Key is too long');
    }
    const existing = await db.storedFile.findUnique({
      where: uniqueWhere(idempotencyKey),
    });
    if (existing) {
      if (existing.projectId !== projectId || existing.kind !== kind) {
        throw new UploadHttpError(
          409,
          'Idempotency-Key was used for another upload'
        );
      }
      return {
        fileUrl: existing.key,
        contentType: existing.contentType,
        sizeBytes: existing.sizeBytes,
      };
    }
  }

  const sizeBytes = buffer.length;
  if (sizeBytes > maxBytes(kind)) {
    throw new UploadHttpError(sizeStatus, 'File is too large');
  }

  const type = await detectType(buffer, kind);
  if (!type) {
    throw new UploadHttpError(invalidTypeStatus, 'This file type is not allowed');
  }

  const key = `${companyId}/${projectId}/${kind}s/${crypto.randomUUID()}.${type.ext}`;
  await storage.save(key, buffer, type.mime);

  try {
    await db.storedFile.create({
      data: {
        companyId,
        projectId,
        key,
        originalName: originalName.slice(0, 200),
        contentType: type.mime,
        sizeBytes,
        kind,
        uploadedBy: user.userId,
        idempotencyKey,
        driver: process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local',
      },
    });
  } catch (err: any) {
    await storage.remove(key).catch(() => {});
    if (idempotencyKey && err?.code === 'P2002') {
      const existing = await db.storedFile.findUnique({
        where: uniqueWhere(idempotencyKey),
      });
      if (existing) {
        if (existing.projectId !== projectId || existing.kind !== kind) {
          throw new UploadHttpError(
            409,
            'Idempotency-Key was used for another upload'
          );
        }
        return {
          fileUrl: existing.key,
          contentType: existing.contentType,
          sizeBytes: existing.sizeBytes,
        };
      }
    }
    throw err;
  }

  return { fileUrl: key, contentType: type.mime, sizeBytes };
};
