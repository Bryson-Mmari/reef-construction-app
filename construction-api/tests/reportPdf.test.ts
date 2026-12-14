import { describe, it, expect, beforeAll } from 'vitest';
import { buildContext } from '../src/context.js';
import { prisma } from '../src/lib/prisma.js';
import { loadReportData } from '../src/reports/loadReportData.js';
import { buildPdf } from '../src/reports/buildPdf.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
  makeStage,
  makeTask,
  SITE,
} from './helpers/factory.js';

const ctxFor = (token?: string) =>
  buildContext({
    req: {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      socket: { remoteAddress: '127.0.0.1' },
    },
  });

let d: any;

beforeAll(async () => {
  const company = await makeCompany('Report Co');
  const client = await makeClient(company.id, 'Report Client');
  const project = await makeProject(company.id, client.id);

  const owner = await makeUser(company.id, 'OWNER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const worker = await makeUser(company.id, 'WORKER');
  const clientLogin = await makeUser(company.id, 'CLIENT');
  await prisma.clientUser.create({
    data: {
      companyId: company.id,
      userId: clientLogin.user.id,
      clientId: client.id,
    },
  });
  await addMember(project.id, supervisor.user.id, 'SUPERVISOR');
  await addMember(project.id, worker.user.id, 'WORKER');

  const stage = await makeStage(company.id, project.id);
  const task = await makeTask(company.id, project.id, stage.id, worker.user.id);

  const line = await prisma.budgetLine.create({
    data: {
      companyId: company.id,
      projectId: project.id,
      category: 'materials',
      plannedAmount: 5000,
    },
  });
  await prisma.expense.create({
    data: {
      companyId: company.id,
      projectId: project.id,
      budgetLineId: line.id,
      amount: 3000,
      description: 'Cement',
      spentOn: new Date(),
      recordedById: owner.user.id,
    },
  });

  const report = (status: string, notes: string) =>
    prisma.progressReport.create({
      data: {
        companyId: company.id,
        projectId: project.id,
        taskId: task.id,
        authorId: worker.user.id,
        notes,
        capturedAt: new Date(),
        captureLat: SITE.lat,
        captureLng: SITE.lng,
        accuracyM: 5,
        distanceFromSite: 3,
        locationVerified: true,
        flags: [],
        status: status as any,
        progressPercent: 50,
      },
    });
  await report('APPROVED', 'Approved work');
  await report('PENDING_REVIEW', 'Waiting for review');
  await report('REJECTED', 'Rejected work');

  const otherCompany = await makeCompany('Other Report Co');
  const otherOwner = await makeUser(otherCompany.id, 'OWNER');

  d = { company, client, project, owner, supervisor, clientLogin, otherOwner };
});

describe('report data', () => {
  it('gives a client no budget and only approved reports', async () => {
    const ctx = await ctxFor(d.clientLogin.token);
    const data = await loadReportData(ctx, d.project.id, {});
    expect(data.budget).toBeNull();
    expect(data.isStaff).toBe(false);
    expect(data.reports.length).toBeGreaterThan(0);
    expect(data.reports.every((r) => r.status === 'APPROVED')).toBe(true);
  });

  it('hides rejected reports from staff and includes the budget', async () => {
    const ctx = await ctxFor(d.owner.token);
    const data = await loadReportData(ctx, d.project.id, {});
    expect(data.budget).not.toBeNull();
    expect(data.budget?.spent).toBe('3000');
    expect(data.reports.every((r) => r.status !== 'REJECTED')).toBe(true);
    expect(data.reports.some((r) => r.status === 'PENDING_REVIEW')).toBe(true);
  });

  it('refuses a user from another company', async () => {
    const ctx = await ctxFor(d.otherOwner.token);
    await expect(loadReportData(ctx, d.project.id, {})).rejects.toMatchObject({
      extensions: { code: 'NOT_FOUND' },
    });
  });

  it('builds a PDF for an empty project', async () => {
    const company = await makeCompany('Empty Report Co');
    const client = await makeClient(company.id);
    const project = await makeProject(company.id, client.id);
    const owner = await makeUser(company.id, 'OWNER');

    const ctx = await ctxFor(owner.token);
    const data = await loadReportData(ctx, project.id, {});
    const pdf = await buildPdf(data);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
