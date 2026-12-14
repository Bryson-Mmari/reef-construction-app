import { fileTypeFromBuffer } from 'file-type';

export type FileKind = 'document' | 'receipt' | 'photo' | 'video';

const ALLOWED: Record<FileKind, string[]> = {
  document: [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  receipt: ['application/pdf', 'image/jpeg', 'image/png'],
  photo: ['image/jpeg', 'image/png', 'image/heic'],
  video: ['video/mp4', 'video/quicktime'],
};

const EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

export const maxBytes = (kind: FileKind) =>
  (kind === 'video'
    ? Number(process.env.MAX_VIDEO_MB) || 150
    : Number(process.env.MAX_FILE_MB) || 25) *
  1024 *
  1024;

// Checks the real content of the file, not the name the sender gave it
export const detectType = async (buffer: Buffer, kind: FileKind) => {
  const found = await fileTypeFromBuffer(buffer);
  if (!found || !ALLOWED[kind].includes(found.mime)) return null;
  return { mime: found.mime, ext: EXT[found.mime] ?? found.ext };
};
