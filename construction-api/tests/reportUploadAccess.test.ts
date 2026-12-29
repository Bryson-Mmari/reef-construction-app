import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { fileRoutes } from '../src/routes/files.js';
import {
  addMember,
  makeClient,
  makeCompany,
  makeProject,
  makeStage,
  makeTask,
  makeUser,
  SITE,
} from './helpers/factory.js';
import { gql } from './helpers/server.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

let company: any;
let project: any;
let stage: any;
let server: Server;
let baseUrl = '';
let uploadRoot = '';
let seq = 0;

beforeAll(async () => {
  company = await makeCompany('Report Upload Co');
  const client = await makeClient(company.id);
  project = await makeProject(company.id, client.id, { name: 'Report uploads' });
  stage = await makeStage(company.id, project.id);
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

const uploadPhoto = async (token: string, projectId = project.id) => {
  const form = new FormData();
  form.append('projectId', projectId);
  form.append('kind', 'photo');
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'photo.png');
  const res = await fetch(`${baseUrl}/files/upload?kind=photo`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'idempotency-key': `report-upload-${++seq}`,
    },
    body: form,
  });
  return { status: res.status, body: await res.json() };
};

const submitWithPhoto = async (caller: { user: any; token: string }, taskId: string, fileKey: string) =>
  gql(
    `mutation($input: ReportInput!) { submitReport(input: $input) { id taskId status } }`,
    {
      input: {
        clientReportId: `report-upload-client-${Date.now()}-${++seq}`,
        taskId,
        notes: 'Field photo report',
        capturedAt: new Date().toISOString(),
        lat: SITE.lat,
        lng: SITE.lng,
        accuracyM: 5,
        progressPercent: 30,
        media: [{ type: 'PHOTO', fileKey, capturedAt: new Date().toISOString() }],
      },
    },
    { token: caller.token }
  );

describe('progress report photo upload access matches submitReport roles', () => {
  it('lets a member engineer upload a photo and submit a report with it', async () => {
    const engineer = await makeUser(company.id, 'ENGINEER');
    await addMember(project.id, engineer.user.id, engineer.user.role);
    const task = await makeTask(company.id, project.id, stage.id, engineer.user.id);

    const uploaded = await uploadPhoto(engineer.token);
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.fileUrl).toBeTruthy();

    const report = await submitWithPhoto(engineer, task.id, uploaded.body.fileUrl);
    expect(report.errors).toBeUndefined();
    expect(report.data?.submitReport.taskId).toBe(task.id);
  });

  it('lets a member supervisor upload a photo and report on an unassigned task', async () => {
    const supervisor = await makeUser(company.id, 'SUPERVISOR');
    await addMember(project.id, supervisor.user.id, supervisor.user.role);
    const task = await makeTask(company.id, project.id, stage.id);

    const uploaded = await uploadPhoto(supervisor.token);
    expect(uploaded.status).toBe(200);

    const report = await submitWithPhoto(supervisor, task.id, uploaded.body.fileUrl);
    expect(report.errors).toBeUndefined();
    expect(report.data?.submitReport.taskId).toBe(task.id);
  });

  it('lets an assigned member worker upload a photo and submit a report', async () => {
    const worker = await makeUser(company.id, 'WORKER');
    await addMember(project.id, worker.user.id, worker.user.role);
    const task = await makeTask(company.id, project.id, stage.id, worker.user.id);

    const uploaded = await uploadPhoto(worker.token);
    expect(uploaded.status).toBe(200);

    const report = await submitWithPhoto(worker, task.id, uploaded.body.fileUrl);
    expect(report.errors).toBeUndefined();
    expect(report.data?.submitReport.taskId).toBe(task.id);
  });

  it('still rejects non-project members and client users uploading progress photos', async () => {
    const outsideEngineer = await makeUser(company.id, 'ENGINEER');
    const clientUser = await makeUser(company.id, 'CLIENT');
    await addMember(project.id, clientUser.user.id, 'CLIENT');

    expect((await uploadPhoto(outsideEngineer.token)).status).toBe(403);
    expect((await uploadPhoto(clientUser.token)).status).toBe(403);
  });
});
