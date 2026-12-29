import { Router } from 'express';
import multer from 'multer';
import { accessibleBy } from '@casl/prisma';
import { prisma } from '../lib/prisma.js';
import { buildContext } from '../context.js';
import { storage } from '../storage/index.js';
import { maxBytes, FileKind } from '../storage/rules.js';
import {
  KINDS,
  UploadHttpError,
  assertUploadAllowed,
  finalizeUpload,
} from '../lib/fileUpload.js';

export const fileRoutes = Router();

// The kind is sent in the query string, so the size limit applies while the
// file is still arriving instead of after it is all in memory.
const uploaderFor = (kind: FileKind) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes(kind), files: 1 },
  }).single('file');

const uploadByKind = (req: any, res: any, next: any) => {
  const kind = String(req.query.kind || '');
  const limiter = uploaderFor(
    KINDS.includes(kind as FileKind) ? (kind as FileKind) : 'video'
  );
  limiter(req, res, (err: any) => {
    if (!err) return next();
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is too large' });
    }
    console.error(err);
    return res.status(400).json({ error: 'Upload failed' });
  });
};

fileRoutes.post('/upload', uploadByKind, async (req, res) => {
  try {
    const ctx = await buildContext({ req, res });
    if (!ctx.user || !ctx.ability) {
      return res.status(401).json({ error: 'Please log in' });
    }

    const kind = (req.body.kind || req.query.kind) as FileKind;
    const projectId = req.body.projectId as string;
    if (!KINDS.includes(kind) || !projectId || !req.file) {
      return res
        .status(400)
        .json({ error: 'kind, projectId and file are required' });
    }

    // The project must be reachable by this user
    const project = await assertUploadAllowed(ctx, kind, projectId);
    const idempotencyKey = String(req.headers['idempotency-key'] || '').trim() || null;
    const result = await finalizeUpload({
      ctx,
      kind,
      projectId: project.id,
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      idempotencyKey,
    });
    return res.json(result);
  } catch (err) {
    if (err instanceof UploadHttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    return res.status(500).json({ error: 'Upload failed' });
  }
});

// Download: the same permission rules as reading the project
fileRoutes.get('/download', async (req, res) => {
  try {
    const ctx = await buildContext({ req, res });
    if (!ctx.user || !ctx.ability) {
      return res.status(401).json({ error: 'Please log in' });
    }

    const key = String(req.query.key || '');
    const file = await prisma.storedFile.findUnique({ where: { key } });
    if (!file || file.companyId !== ctx.user.companyId) {
      return res.status(404).json({ error: 'File not found' });
    }

    // A file is readable only through the record that owns it: a document,
    // an expense receipt, a progress-report photo or compliance evidence.
    const ability = ctx.ability;

    const [document, expense, media, complianceEvidence] = await Promise.all([
      prisma.document.findFirst({
        where: {
          AND: [
            { companyId: file.companyId, fileUrl: file.key },
            accessibleBy(ability, 'read').Document,
          ],
        },
        select: { id: true },
      }),
      prisma.expense.findFirst({
        where: {
          AND: [
            { companyId: file.companyId, receiptUrl: file.key },
            accessibleBy(ability, 'read').Expense,
          ],
        },
        select: { id: true },
      }),
      prisma.media.findFirst({
        where: { companyId: file.companyId, fileKey: file.key },
        select: { reportId: true },
      }),
      prisma.complianceEvidence.findFirst({
        where: { companyId: file.companyId, fileKey: file.key },
        select: { id: true, projectId: true },
      }),
    ]);

    let canRead = Boolean(document || expense);
    if (complianceEvidence && ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'].includes(ctx.user.role)) {
      canRead = !complianceEvidence.projectId ||
        ctx.user.role === 'OWNER' ||
        ctx.user.companyWide ||
        ctx.user.projectIds.includes(complianceEvidence.projectId);
    }
    if (!canRead && media) {
      const report = await prisma.progressReport.findFirst({
        where: {
          AND: [
            { id: media.reportId, companyId: file.companyId },
            accessibleBy(ability, 'read').ProgressReport,
          ],
        },
        select: { id: true },
      });
      canRead = Boolean(report);
    }
    // Nothing linked yet: only the uploader can open their own file.
    if (!canRead && !document && !expense && !media && !complianceEvidence) {
      canRead = file.uploadedBy === ctx.user.userId;
    }

    if (!canRead) return res.status(404).json({ error: 'File not found' });

    const { stream, size } = await storage.read(key);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Length', size);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    stream.pipe(res);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Download failed' });
  }
});
