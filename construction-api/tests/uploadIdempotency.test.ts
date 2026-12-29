import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { fileRoutes } from '../src/routes/files.js';
import { makeClient, makeCompany, makeProject, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

let ctx: any;
let server: Server;
let baseUrl = '';
let uploadRoot = '';

beforeAll(async () => {
  const company = await makeCompany('Upload Co');
  const owner = await makeUser(company.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id, { name: 'Upload project' });
  const otherProject = await makeProject(company.id, client.id, { name: 'Other upload project' });
  ctx = { company, owner, project, otherProject };
  uploadRoot = path.resolve(process.env.LOCAL_UPLOAD_DIR || './uploads-test', company.id);

  const app = express();
  app.use('/files', fileRoutes);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (uploadRoot) await fs.promises.rm(uploadRoot, { recursive: true, force: true });
});

const upload = async (
  key: string,
  opts: { projectId?: string; kind?: string } = {}
): Promise<{ status: number; body: any }> => {
  const form = new FormData();
  form.append('projectId', opts.projectId ?? ctx.project.id);
  form.append('kind', opts.kind ?? 'photo');
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'photo.png');
  const res = await fetch(`${baseUrl}/files/upload?kind=${opts.kind ?? 'photo'}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${ctx.owner.token}`,
      'idempotency-key': key,
    },
    body: form,
  });
  return { status: res.status, body: await res.json() };
};

const countFiles = async (dir: string): Promise<number> => {
  if (!fs.existsSync(dir)) return 0;
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  let total = 0;
  for (const entry of entries) {
    total += entry.isDirectory()
      ? await countFiles(path.join(dir, entry.name))
      : 1;
  }
  return total;
};

describe('file upload idempotency', () => {
  it('returns the stored file on sequential retries with the same key', async () => {
    const first = await upload('seq-key-1');
    expect(first.status).toBe(200);
    expect(first.body.fileUrl).toBeTruthy();

    const retry = await upload('seq-key-1');
    expect(retry.status).toBe(200);
    expect(retry.body).toEqual(first.body);
    expect(await prisma.storedFile.count({ where: { companyId: ctx.company.id, idempotencyKey: 'seq-key-1' } })).toBe(1);
    expect(await countFiles(uploadRoot)).toBe(1);
  });

  it('deduplicates 20 concurrent uploads with the same key and leaves no orphan blobs', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => upload('race-key-20')));
    expect(results.every((r) => r.status === 200)).toBe(true);
    const urls = new Set(results.map((r) => r.body.fileUrl));
    expect(urls.size).toBe(1);

    expect(await prisma.storedFile.count({ where: { companyId: ctx.company.id, idempotencyKey: 'race-key-20' } })).toBe(1);
    expect(await countFiles(uploadRoot)).toBe(2);
  });

  it('rejects reusing an upload key for a different project or kind with 409', async () => {
    const first = await upload('conflict-key');
    expect(first.status).toBe(200);

    const otherProject = await upload('conflict-key', { projectId: ctx.otherProject.id });
    expect(otherProject.status).toBe(409);

    const otherKind = await upload('conflict-key', { kind: 'document' });
    expect(otherKind.status).toBe(409);

    const keys = await prisma.storedFile.findMany({ where: { companyId: ctx.company.id }, select: { key: true } });
    for (const { key } of keys) {
      expect(fs.existsSync(path.resolve(process.env.LOCAL_UPLOAD_DIR || './uploads-test', key))).toBe(true);
    }
    expect(await countFiles(uploadRoot)).toBe(keys.length);
  });
});
