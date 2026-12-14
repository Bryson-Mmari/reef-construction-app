# File Storage Guide: Local Disk Now, Cloud Later

This guide adds file uploads to the API. Files are saved on your own computer or server for now, behind a small storage layer, so moving to cloud storage later means changing one setting and running one script. It covers documents, receipts, photos and videos, and it builds on the earlier guides.

## 1. How it works

- The app uploads a file to one REST endpoint. GraphQL does not carry the file itself.
- The server checks who is uploading, whether they may add files to that project, the file type and the size.
- The file is saved through a storage layer. The server returns a `fileUrl`, a short path stored in the database, and the app sends that value in `uploadDocument`, `addExpense` and later progress reports.
- To open a file, the app calls a download endpoint with its login token. The server checks the permission rules, then streams the file. Files are never public.
- The database stores a storage key such as `companyId/projectId/documents/abc123.pdf`, not a full address. This is what makes the later move to the cloud easy.

## 2. Install packages

```bash
npm install multer file-type
npm install -D @types/multer
```

- **multer**: reads uploaded files from the request.
- **file-type**: checks the real type of a file from its content, so a renamed file cannot pass as a photo.

## 3. Environment settings

Add these to `.env`.

```bash
STORAGE_DRIVER="local"
LOCAL_UPLOAD_DIR="./uploads"
MAX_FILE_MB=25
MAX_VIDEO_MB=150
```

Add the upload folder to `.gitignore`, so files never reach your repository.

```text
uploads
```

## 4. The storage layer

Create `src/storage/types.ts`. Every storage driver follows this shape.

```ts
import { Readable } from 'stream';

export interface StorageDriver {
  save(key: string, data: Buffer, contentType: string): Promise<void>;
  read(key: string): Promise<{ stream: Readable; size: number }>;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}
```

Create `src/storage/local.ts`.

```ts
import fs from 'fs';
import path from 'path';
import { StorageDriver } from './types.js';

const root = path.resolve(process.env.LOCAL_UPLOAD_DIR || './uploads');

// Stops any key from escaping the upload folder
const safePath = (key: string) => {
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error('Invalid file key');
  return full;
};

export const localStorage: StorageDriver = {
  async save(key, data) {
    const full = safePath(key);
    await fs.promises.mkdir(path.dirname(full), { recursive: true });
    await fs.promises.writeFile(full, data);
  },
  async read(key) {
    const full = safePath(key);
    const stat = await fs.promises.stat(full);
    return { stream: fs.createReadStream(full), size: stat.size };
  },
  async exists(key) {
    try {
      await fs.promises.access(safePath(key));
      return true;
    } catch {
      return false;
    }
  },
  async remove(key) {
    await fs.promises.rm(safePath(key), { force: true });
  },
};
```

Create `src/storage/index.ts`. Every other file in the app imports `storage` from here and never knows which driver is behind it.

```ts
import { StorageDriver } from './types.js';
import { localStorage } from './local.js';
import { s3Storage } from './s3.js';

export const storage: StorageDriver =
  process.env.STORAGE_DRIVER === 's3' ? s3Storage : localStorage;
```

The cloud driver, `s3.ts`, is written in section 9. Until then, create it as an empty stub so the import works.

```ts
// src/storage/s3.ts, temporary stub
import { StorageDriver } from './types.js';

const notReady = () => {
  throw new Error('Cloud storage is not configured yet');
};

export const s3Storage: StorageDriver = {
  save: notReady, read: notReady, exists: notReady, remove: notReady,
};
```

## 5. Schema change

Add a small table that remembers every stored file, so the server can check ownership when someone downloads. Each stored file belongs to one company and one project.

```prisma
model StoredFile {
  id          String   @id @default(uuid())
  companyId   String
  projectId   String
  key         String   @unique // for example: companyId/projectId/documents/uuid.pdf
  originalName String
  contentType String
  sizeBytes   Int
  kind        String   // document, receipt, photo, video
  uploadedBy  String
  driver      String   @default("local") // local or s3, used by the migration script
  createdAt   DateTime @default(now())

  @@index([companyId, projectId])
}
```

Run the migration.

```bash
npx prisma migrate dev --name stored_files
```

The `fileUrl` fields in documents, expenses and media then hold the file's `key`. A document row is linked to its file by that key.

## 6. File rules

Create `src/storage/rules.ts`.

```ts
import { fileTypeFromBuffer } from 'file-type';

export type FileKind = 'document' | 'receipt' | 'photo' | 'video';

const ALLOWED: Record<FileKind, string[]> = {
  document: ['application/pdf', 'image/jpeg', 'image/png',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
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
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

export const maxBytes = (kind: FileKind) =>
  (kind === 'video'
    ? Number(process.env.MAX_VIDEO_MB) || 150
    : Number(process.env.MAX_FILE_MB) || 25) * 1024 * 1024;

// Checks the real content of the file, not the name the sender gave it
export const detectType = async (buffer: Buffer, kind: FileKind) => {
  const found = await fileTypeFromBuffer(buffer);
  if (!found || !ALLOWED[kind].includes(found.mime)) return null;
  return { mime: found.mime, ext: EXT[found.mime] ?? found.ext };
};
```

## 7. Upload and download endpoints

Create `src/routes/files.ts`. The upload endpoint uses the same login token as GraphQL, builds the same permission rules, and refuses anyone who may not add files to that project.

```ts
import { Router } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import { subject } from '@casl/ability';
import { prisma } from '../lib/prisma.js';
import { buildContext } from '../context.js';
import { storage } from '../storage/index.js';
import { detectType, maxBytes, FileKind } from '../storage/rules.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 150 * 1024 * 1024, files: 1 },
});

export const fileRoutes = Router();

const KINDS: FileKind[] = ['document', 'receipt', 'photo', 'video'];

// Which permission the upload needs, by kind
const permissionFor = (kind: FileKind) =>
  ({
    document: ['create', 'Document'],
    receipt: ['create', 'Expense'],
    photo: ['create', 'ProgressReport'],
    video: ['create', 'ProgressReport'],
  } as const)[kind];

fileRoutes.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const ctx = await buildContext({ req });
    if (!ctx.user || !ctx.ability) return res.status(401).json({ error: 'Please log in' });

    const kind = req.body.kind as FileKind;
    const projectId = req.body.projectId as string;
    if (!KINDS.includes(kind) || !projectId || !req.file) {
      return res.status(400).json({ error: 'kind, projectId and file are required' });
    }

    // The project must be reachable by this user
    const project = await prisma.project.findFirst({
      where: { id: projectId, companyId: ctx.user.companyId },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const [action, subjectName] = permissionFor(kind);
    const allowed = ctx.ability.can(
      action,
      subject(subjectName, { companyId: project.companyId, projectId: project.id } as any)
    );
    const isMember = ctx.user.projectIds.includes(project.id);
    if (!allowed || (ctx.user.role !== 'OWNER' && !isMember && !ctx.user.companyWide)) {
      return res.status(403).json({ error: 'You cannot add files to this project' });
    }

    if (req.file.size > maxBytes(kind)) {
      return res.status(413).json({ error: 'File is too large' });
    }

    const type = await detectType(req.file.buffer, kind);
    if (!type) return res.status(415).json({ error: 'This file type is not allowed' });

    const key = `${project.companyId}/${project.id}/${kind}s/${crypto.randomUUID()}.${type.ext}`;
    await storage.save(key, req.file.buffer, type.mime);

    await prisma.storedFile.create({
      data: {
        companyId: project.companyId,
        projectId: project.id,
        key,
        originalName: req.file.originalname.slice(0, 200),
        contentType: type.mime,
        sizeBytes: req.file.size,
        kind,
        uploadedBy: ctx.user.userId,
        driver: process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local',
      },
    });

    return res.json({ fileUrl: key, contentType: type.mime, sizeBytes: req.file.size });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Upload failed' });
  }
});

// Download: the same permission rules as reading the project
fileRoutes.get('/download', async (req, res) => {
  try {
    const ctx = await buildContext({ req });
    if (!ctx.user || !ctx.ability) return res.status(401).json({ error: 'Please log in' });

    const key = String(req.query.key || '');
    const file = await prisma.storedFile.findUnique({ where: { key } });
    if (!file || file.companyId !== ctx.user.companyId) {
      return res.status(404).json({ error: 'File not found' });
    }

    const canRead = ctx.ability.can(
      'read',
      subject('Project', { companyId: file.companyId, id: file.projectId } as any)
    );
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
```

The download rule uses the project check. A client can open only the files of projects they can read, a worker only the files of their projects, and nobody from another company ever. Later, tighten this by kind, for example hiding receipts and budget documents from workers.

An image shown in the app needs the login header too. In Flutter, use a network image with the `Authorization` header, which the standard image widgets support.

Register the route in `src/index.ts`, before the GraphQL route.

```ts
import { fileRoutes } from './routes/files.js';

app.use('/files', cors(), fileRoutes);
```

The app now uploads with `POST /files/upload` and the fields `file`, `kind` and `projectId`, and downloads with `GET /files/download?key=...`.

## 8. Use the key in GraphQL

The `fileUrl` argument in `uploadDocument`, `addExpense` and later reports now receives the key returned by the upload. Add one check in each of those resolvers so a person cannot attach a file from another project or company.

Create `src/storage/check.ts`.

```ts
import { GraphQLError } from 'graphql';
import { prisma } from '../lib/prisma.js';

export const assertFileInProject = async (
  key: string,
  companyId: string,
  projectId: string
) => {
  const file = await prisma.storedFile.findFirst({
    where: { key, companyId, projectId },
  });
  if (!file) throw new GraphQLError('File not found in this project');
  return file;
};
```

In `uploadDocument`, call it before saving the document.

```ts
await assertFileInProject(input.fileUrl, project.companyId, project.id);
```

Do the same in `addExpense` when `receiptUrl` is present.

The documents and expenses return the key. The app turns it into an address with the download endpoint, for example the API address plus `/files/download?key=` and the key, using the Authorization header.

## 9. Moving to cloud storage later

When you have an account with Cloudflare R2, Amazon S3 or any S3-compatible service, do these steps in order.

### 9.1 Create the bucket

Create a private bucket. Do not enable public access. Create an access key that can read and write that bucket only.

### 9.2 Install the S3 client

```bash
npm install @aws-sdk/client-s3
```

Add the settings to `.env`. For R2 the endpoint looks like `https://ACCOUNT_ID.r2.cloudflarestorage.com` and the region is `auto`. For S3 you can leave the endpoint empty.

```bash
S3_BUCKET="construction-files"
S3_REGION="auto"
S3_ENDPOINT="https://ACCOUNT_ID.r2.cloudflarestorage.com"
S3_ACCESS_KEY_ID="your-access-key"
S3_SECRET_ACCESS_KEY="your-secret-key"
```

### 9.3 Write the cloud driver

Replace the stub in `src/storage/s3.ts`.

```ts
import {
  S3Client, PutObjectCommand, GetObjectCommand,
  HeadObjectCommand, DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { Readable } from 'stream';
import { StorageDriver } from './types.js';

const client = new S3Client({
  region: process.env.S3_REGION || 'auto',
  endpoint: process.env.S3_ENDPOINT || undefined,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID as string,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY as string,
  },
});

const Bucket = process.env.S3_BUCKET as string;

export const s3Storage: StorageDriver = {
  async save(key, data, contentType) {
    await client.send(
      new PutObjectCommand({ Bucket, Key: key, Body: data, ContentType: contentType })
    );
  },
  async read(key) {
    const out = await client.send(new GetObjectCommand({ Bucket, Key: key }));
    return { stream: out.Body as Readable, size: Number(out.ContentLength ?? 0) };
  },
  async exists(key) {
    try {
      await client.send(new HeadObjectCommand({ Bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  },
  async remove(key) {
    await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
  },
};
```

### 9.4 Run the migration script

Create `scripts/migrateFilesToCloud.ts`. It copies every local file to the cloud, checks that it arrived, marks it as moved in the database, and only removes the local copy if you ask it to. It is safe to run again, because it skips files that are already moved.

```ts
import 'dotenv/config';
import { prisma } from '../src/lib/prisma.js';
import { localStorage } from '../src/storage/local.js';
import { s3Storage } from '../src/storage/s3.js';

const removeLocal = process.argv.includes('--remove-local');
const dryRun = process.argv.includes('--dry-run');
const BATCH = 50;

const streamToBuffer = async (stream: NodeJS.ReadableStream) => {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as any));
  return Buffer.concat(chunks);
};

let moved = 0, skipped = 0, failed = 0;

while (true) {
  const files = await prisma.storedFile.findMany({
    where: { driver: 'local' },
    take: BATCH,
    orderBy: { createdAt: 'asc' },
  });
  if (files.length === 0) break;

  let progress = 0;

  for (const f of files) {
    try {
      if (!(await localStorage.exists(f.key))) {
        console.log('MISSING locally, skipped:', f.key);
        skipped++;
        // Mark as failed-to-find so the loop does not repeat it forever
        if (!dryRun) {
          await prisma.storedFile.update({
            where: { id: f.id }, data: { driver: 'missing' },
          });
        }
        progress++;
        continue;
      }

      if (dryRun) {
        console.log('Would move:', f.key, `${f.sizeBytes} bytes`);
        skipped++;
        continue;
      }

      const { stream } = await localStorage.read(f.key);
      const data = await streamToBuffer(stream);

      await s3Storage.save(f.key, data, f.contentType);

      // Verify it really arrived before touching the database
      if (!(await s3Storage.exists(f.key))) throw new Error('Not found after upload');

      await prisma.storedFile.update({
        where: { id: f.id }, data: { driver: 's3' },
      });

      if (removeLocal) await localStorage.remove(f.key);

      moved++;
      progress++;
      console.log('Moved:', f.key);
    } catch (err) {
      failed++;
      console.error('FAILED:', f.key, err);
    }
  }

  // Stop if a full batch made no progress, so failures are not retried in a loop
  if (dryRun || progress === 0) break;
}

console.log(`Done. Moved: ${moved}, skipped: ${skipped}, failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
```

Because the database stores keys and not full addresses, no document, expense or report row needs to change. Only the `driver` field on `StoredFile` changes.

### 9.5 Switch over

Follow this order so nothing breaks.

1. Stop the API, or put the app in maintenance mode for a few minutes, so no new local files arrive during the move.
2. Take a backup of the `uploads` folder and of the database.
3. Run a dry run and read the output.

```bash
npx tsx scripts/migrateFilesToCloud.ts --dry-run
```

4. Run the real copy. Keep the local files for now.

```bash
npx tsx scripts/migrateFilesToCloud.ts
```

5. Change `STORAGE_DRIVER` to `s3` in `.env` and start the API.
6. Open a few old documents and photos in the app, and upload a new one. All should work.
7. After a week with no problems, run the script again with `--remove-local` to clear the local copies, or delete the old `uploads` folder yourself.

If anything goes wrong, set `STORAGE_DRIVER` back to `local`. Files that were already copied are still on disk, because the first run did not delete them.

While both drivers exist, there is a short period where some files are local and some are cloud. If you cannot stop the API during the move, change the download endpoint to read from the driver named in each file's `driver` column. That one small change allows a live move.

```ts
import { localStorage } from '../storage/local.js';
import { s3Storage } from '../storage/s3.js';

const driverFor = (name: string) => (name === 's3' ? s3Storage : localStorage);

// in the download route, replace storage.read(key) with:
const { stream, size } = await driverFor(file.driver).read(key);
```

## 10. Backups while files are local

While files live on your computer, they live in one place only. Until the cloud move is done, copy the `uploads` folder to an external drive or a second computer every day, and back up the database too. A simple scheduled copy is enough.

## 11. Safety notes

- Files are private. The only way to open one is the download endpoint with a valid login.
- File types are checked from their content, never from the name or the type the sender claims.
- Names are random UUIDs, so original file names never become part of the stored path.
- The key is checked to stay inside the upload folder, which blocks path tricks.
- Add a rate limit on `/files/upload` so one account cannot fill the disk.
- Scan for disk space. Videos grow fast, and this is the main reason to move to cloud soon.
- Photo reports have extra rules, since location is checked. They are added in the guide for stages, tasks and progress reports.

## 12. Test it

1. Log in as an owner and upload a small PDF with the upload endpoint, with kind `document` and a project ID. The response holds a key, and the file appears under `uploads`.
2. Send that key in `uploadDocument`. The document is saved.
3. Open the file with the download endpoint and the login token. The PDF opens.
4. Try the download without a token. It must answer 401.
5. Log in as a user from another company and try the same key. It must answer 404.
6. Rename a text file to `.pdf` and upload it. It must be refused as an unsupported type.
7. Upload a file larger than the limit. It must be refused as too large.
8. Try attaching a key from project A in `uploadDocument` for project B. It must fail.
9. When ready for the cloud, run the dry run, then the real migration, and compare the number of files moved with the number in the `StoredFile` table.

## 13. Next steps

1. Stages, tasks and progress reports with the location check, using this upload route for photos and videos.
2. Flutter app screens for login, projects, documents and reports.
3. Nuxt web dashboard, including the super admin section.
