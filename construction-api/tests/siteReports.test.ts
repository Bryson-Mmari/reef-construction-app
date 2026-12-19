import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
} from './helpers/factory.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Site Co');
  const other = await makeCompany('Other Site Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  for (const u of [engineer, supervisor, worker]) {
    await addMember(project.id, u.user.id, u.user.role);
  }
  ctx = { company, other, owner, engineer, supervisor, worker, otherOwner, project };
});

describe('site daily reports', () => {
  let reportId = '';

  it('creates a report with lines and a labour total', async () => {
    const res = await gql(
      `mutation($input: SiteDailyReportInput!) {
        createSiteDailyReport(input: $input) { id status labourCount }
      }`,
      {
        input: {
          projectId: ctx.project.id,
          date: '2027-02-10',
          weather: 'Sunny',
          lines: [
            { description: 'Block work', labourCount: 5, quantity: '20', uom: 'm2' },
            { description: 'Mixing', labourCount: 3 },
          ],
        },
      },
      ctx.supervisor
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createSiteDailyReport.status).toBe('DRAFT');
    expect(res.data!.createSiteDailyReport.labourCount).toBe(8);
    reportId = res.data!.createSiteDailyReport.id;
  });

  it('refuses a second report for the same date', async () => {
    const res = await gql(
      `mutation($input: SiteDailyReportInput!) { createSiteDailyReport(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, date: '2027-02-10' } },
      ctx.supervisor
    );
    expect(res.errors?.[0].code).toBe('CONFLICT');
  });

  it('a worker cannot create one', async () => {
    const res = await gql(
      `mutation($input: SiteDailyReportInput!) { createSiteDailyReport(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, date: '2027-02-11' } },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('edits a draft and replaces lines', async () => {
    const res = await gql(
      `mutation($id: ID!, $input: SiteDailyReportUpdateInput!) {
        updateSiteDailyReport(id: $id, input: $input) { notes lines { description } }
      }`,
      {
        id: reportId,
        input: { notes: 'Rain in the afternoon', lines: [{ description: 'Only line' }] },
      },
      ctx.supervisor
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.updateSiteDailyReport.notes).toBe('Rain in the afternoon');
    expect(res.data!.updateSiteDailyReport.lines).toHaveLength(1);
  });

  it('submits, refuses edits, then approves', async () => {
    const sub = await gql(
      `mutation($id: ID!) { submitSiteDailyReport(id: $id) { status } }`,
      { id: reportId },
      ctx.supervisor
    );
    expect(sub.data!.submitSiteDailyReport.status).toBe('SUBMITTED');

    const edit = await gql(
      `mutation($id: ID!, $input: SiteDailyReportUpdateInput!) { updateSiteDailyReport(id: $id, input: $input) { id } }`,
      { id: reportId, input: { notes: 'late edit' } },
      ctx.supervisor
    );
    expect(edit.errors).toBeDefined();

    const approved = await gql(
      `mutation($id: ID!) { approveSiteDailyReport(id: $id) { status approvedAt } }`,
      { id: reportId },
      ctx.engineer
    );
    expect(approved.data!.approveSiteDailyReport.status).toBe('APPROVED');
    expect(approved.data!.approveSiteDailyReport.approvedAt).toBeTruthy();
  });

  it('refuses another company project and hides its reports', async () => {
    const otherProject = await makeProject(ctx.other.id, (await makeClient(ctx.other.id)).id);
    const cross = await gql(
      `mutation($input: SiteDailyReportInput!) { createSiteDailyReport(input: $input) { id } }`,
      { input: { projectId: otherProject.id, date: '2027-02-12' } },
      ctx.engineer
    );
    expect(cross.errors?.[0].code).toBe('NOT_FOUND');

    const list = await gql(
      `query($id: ID!) { siteDailyReports(projectId: $id) { id } }`,
      { id: ctx.project.id },
      ctx.otherOwner
    );
    expect(list.errors?.[0].code).toBe('NOT_FOUND');
  });
});
