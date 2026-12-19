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
  const company = await makeCompany('Quality Co');
  const other = await makeCompany('Other Quality Co');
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

describe('quality', () => {
  let checklistId = '';
  let items: any[] = [];
  let failedInspectionId = '';

  it('creates a weighted checklist', async () => {
    const res = await gql(
      `mutation($input: QualityChecklistInput!) {
        createQualityChecklist(input: $input) { id items { id question weight } }
      }`,
      {
        input: {
          title: 'Concrete pour',
          items: [
            { question: 'Formwork clean', weight: 1 },
            { question: 'Steel spacing correct', weight: 3 },
          ],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    checklistId = res.data!.createQualityChecklist.id;
    items = res.data!.createQualityChecklist.items;
  });

  it('a worker cannot request an inspection', async () => {
    const res = await gql(
      `mutation($input: InspectionRequestInput!) { requestInspection(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, checklistId } },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('performs a passing inspection with a weighted score', async () => {
    const req = await gql(
      `mutation($input: InspectionRequestInput!) { requestInspection(input: $input) { id number status } }`,
      { input: { projectId: ctx.project.id, checklistId } },
      ctx.supervisor
    );
    const id = req.data!.requestInspection.id;
    expect(req.data!.requestInspection.status).toBe('REQUESTED');

    const missing = await gql(
      `mutation($input: PerformInspectionInput!) { performInspection(input: $input) { id } }`,
      { input: { id, answers: [{ itemId: items[0].id, passed: true }] } },
      ctx.supervisor
    );
    expect(missing.errors).toBeDefined();

    const ok = await gql(
      `mutation($input: PerformInspectionInput!) { performInspection(input: $input) { status score } }`,
      {
        input: {
          id,
          answers: items.map((i) => ({ itemId: i.id, passed: true })),
        },
      },
      ctx.supervisor
    );
    expect(ok.data!.performInspection.status).toBe('PASSED');
    expect(ok.data!.performInspection.score).toBe('100');

    const again = await gql(
      `mutation($input: PerformInspectionInput!) { performInspection(input: $input) { id } }`,
      { input: { id, answers: [{ itemId: items[0].id, passed: true }] } },
      ctx.supervisor
    );
    expect(again.errors).toBeDefined();
  });

  it('fails an inspection when one item fails', async () => {
    const req = await gql(
      `mutation($input: InspectionRequestInput!) { requestInspection(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, checklistId } },
      ctx.supervisor
    );
    failedInspectionId = req.data!.requestInspection.id;
    const res = await gql(
      `mutation($input: PerformInspectionInput!) { performInspection(input: $input) { status score } }`,
      {
        input: {
          id: failedInspectionId,
          answers: [
            { itemId: items[0].id, passed: true },
            { itemId: items[1].id, passed: false, note: 'Spacing wrong' },
          ],
        },
      },
      ctx.supervisor
    );
    expect(res.data!.performInspection.status).toBe('FAILED');
    expect(res.data!.performInspection.score).toBe('25');
  });

  it('raises an NCR and blocks closing it until actions are done', async () => {
    const ncr = await gql(
      `mutation($input: NcrInput!) { raiseNcr(input: $input) { id number status } }`,
      {
        input: {
          projectId: ctx.project.id,
          inspectionId: failedInspectionId,
          title: 'Steel spacing',
          description: 'Spacing is 20 cm instead of 15 cm',
          severity: 'HIGH',
        },
      },
      ctx.engineer
    );
    expect(ncr.errors).toBeUndefined();
    const ncrId = ncr.data!.raiseNcr.id;
    expect(ncr.data!.raiseNcr.number).toMatch(/^NCR-\d{4}$/);

    const action = await gql(
      `mutation($input: CorrectiveActionInput!) {
        addCorrectiveAction(input: $input) { id status }
      }`,
      {
        input: {
          sourceType: 'NCR',
          sourceId: ncrId,
          description: 'Re-space the steel',
          dueAt: '2027-03-01',
        },
      },
      ctx.engineer
    );
    const actionId = action.data!.addCorrectiveAction.id;

    const blocked = await gql(
      `mutation($input: CloseNcrInput!) { closeNcr(input: $input) { id } }`,
      { input: { id: ncrId, note: 'Fixed' } },
      ctx.engineer
    );
    expect(blocked.errors?.[0].message).toContain('corrective action');

    await gql(
      `mutation($input: CompleteActionInput!) {
        completeCorrectiveAction(input: $input) { status completionNote }
      }`,
      { input: { id: actionId, note: 'Done and checked' } },
      ctx.engineer
    );

    const closed = await gql(
      `mutation($input: CloseNcrInput!) { closeNcr(input: $input) { status closeNote } }`,
      { input: { id: ncrId, note: 'Fixed and verified' } },
      ctx.engineer
    );
    expect(closed.data!.closeNcr.status).toBe('CLOSED');
    expect(closed.data!.closeNcr.closeNote).toBe('Fixed and verified');
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { qualityNcrs { id } qualityChecklists { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.qualityNcrs).toHaveLength(0);
    expect(res.data!.qualityChecklists).toHaveLength(0);
  });
});
