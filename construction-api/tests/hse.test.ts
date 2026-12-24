import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { prisma } from '../src/lib/prisma.js';
import { drainOutboxOnce } from '../src/workers/outbox.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
} from './helpers/factory.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('HSE Co');
  const other = await makeCompany('Other HSE Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  for (const u of [engineer, worker]) await addMember(project.id, u.user.id, u.user.role);
  ctx = { company, other, owner, engineer, worker, otherOwner, project };
});

describe('HSE', () => {
  let riskId = '';
  let incidentId = '';

  it('creates a risk assessment with residual scores', async () => {
    const res = await gql(
      `mutation($input: HseRiskInput!) {
        createRiskAssessment(input: $input) {
          id status hazards { description likelihood severity residualScore }
        }
      }`,
      {
        input: {
          projectId: ctx.project.id,
          title: 'Working at height',
          activity: 'Scaffold erection',
          hazards: [
            { description: 'Fall', likelihood: 4, severity: 5, controls: 'Harness and guard rails' },
            { description: 'Dropped tools', likelihood: 2, severity: 3 },
          ],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createRiskAssessment.status).toBe('DRAFT');
    expect(res.data!.createRiskAssessment.hazards.map((h: any) => h.residualScore)).toEqual([20, 6]);
    riskId = res.data!.createRiskAssessment.id;
  });

  it('approves once', async () => {
    const ok = await gql(
      `mutation($id: ID!) { approveRiskAssessment(id: $id) { status approvedAt } }`,
      { id: riskId },
      ctx.owner
    );
    expect(ok.data!.approveRiskAssessment.status).toBe('APPROVED');
    expect(ok.data!.approveRiskAssessment.approvedAt).toBeTruthy();

    const again = await gql(
      `mutation($id: ID!) { approveRiskAssessment(id: $id) { id } }`,
      { id: riskId },
      ctx.owner
    );
    expect(again.errors).toBeDefined();
  });

  it('records a toolbox talk with attendance', async () => {
    const res = await gql(
      `mutation($input: HseToolboxInput!) {
        recordToolboxTalk(input: $input) { id topic attendance { name } }
      }`,
      {
        input: {
          projectId: ctx.project.id,
          date: '2027-02-10',
          topic: 'Working at height',
          attendees: [{ name: 'Juma' }, { name: 'Asha' }],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.recordToolboxTalk.attendance).toHaveLength(2);
  });

  it('reports and investigates an incident', async () => {
    const res = await gql(
      `mutation($input: HseIncidentInput!) {
        reportIncident(input: $input) { id number status severity }
      }`,
      {
        input: {
          projectId: ctx.project.id,
          type: 'INJURY',
          severity: 'SERIOUS',
          occurredAt: '2027-02-11',
          description: 'Worker cut his hand on a sheet of metal',
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.reportIncident.number).toMatch(/^HSE-\d{4}$/);
    expect(res.data!.reportIncident.status).toBe('OPEN');
    incidentId = res.data!.reportIncident.id;

    await drainOutboxOnce();
    const notice = await prisma.notification.findFirst({
      where: { companyId: ctx.company.id, userId: ctx.owner.user.id, targetId: incidentId },
    });
    expect(notice?.type).toBe('HSE_INCIDENT_REPORTED');
    expect(notice?.title).toContain(res.data!.reportIncident.number);

    const inv = await gql(
      `mutation($id: ID!) { investigateIncident(id: $id) { status } }`,
      { id: incidentId },
      ctx.owner
    );
    expect(inv.data!.investigateIncident.status).toBe('INVESTIGATING');
  });

  it('cannot close with an open action, can after it is done', async () => {
    const action = await gql(
      `mutation($input: CorrectiveActionInput!) {
        addCorrectiveAction(input: $input) { id }
      }`,
      {
        input: {
          sourceType: 'INCIDENT',
          sourceId: incidentId,
          description: 'First-aid training and gloves',
        },
      },
      ctx.owner
    );
    const actionId = action.data!.addCorrectiveAction.id;

    const blocked = await gql(
      `mutation($input: CloseIncidentInput!) { closeIncident(input: $input) { id } }`,
      { input: { id: incidentId, note: 'Done' } },
      ctx.owner
    );
    expect(blocked.errors?.[0].message).toContain('corrective action');

    await gql(
      `mutation($input: CompleteActionInput!) {
        completeCorrectiveAction(input: $input) { id }
      }`,
      { input: { id: actionId, note: 'Training held' } },
      ctx.owner
    );

    const closed = await gql(
      `mutation($input: CloseIncidentInput!) { closeIncident(input: $input) { status closeNote } }`,
      { input: { id: incidentId, note: 'Investigated and fixed' } },
      ctx.owner
    );
    expect(closed.data!.closeIncident.status).toBe('CLOSED');
    expect(closed.data!.closeIncident.closeNote).toBe('Investigated and fixed');
  });

  it('refuses a worker and hides other companies', async () => {
    const denied = await gql(
      `mutation($input: HseIncidentInput!) { reportIncident(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, type: 'NEAR_MISS', severity: 'MINOR', occurredAt: '2027-02-12', description: 'No' } },
      ctx.worker
    );
    expect(denied.errors?.[0].code).toBe('FORBIDDEN');

    const hidden = await gql(`query { hseIncidents { id } }`, {}, ctx.otherOwner);
    expect(hidden.data!.hseIncidents).toHaveLength(0);
  });
});
