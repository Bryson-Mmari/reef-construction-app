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
  const company = await makeCompany('Schedule Co');
  const other = await makeCompany('Other Schedule Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');
  await addMember(project.id, worker.user.id, 'WORKER');
  ctx = { company, other, owner, engineer, worker, otherOwner, project };
});

describe('project schedule', () => {
  let wbsRoot = '';
  let wbsChild = '';
  let actA = '';
  let actB = '';

  it('adds a milestone, a WBS tree and activities', async () => {
    const milestone = await gql(
      `mutation($input: MilestoneInput!) { createProjectMilestone(input: $input) { id name } }`,
      { input: { projectId: ctx.project.id, name: 'Foundation done', dueDate: '2027-03-01' } },
      ctx.engineer
    );
    expect(milestone.errors).toBeUndefined();

    const root = await gql(
      `mutation($input: WbsNodeInput!) { createWbsNode(input: $input) { id code } }`,
      { input: { projectId: ctx.project.id, code: '1', name: 'Substructure' } },
      ctx.engineer
    );
    wbsRoot = root.data!.createWbsNode.id;

    const child = await gql(
      `mutation($input: WbsNodeInput!) { createWbsNode(input: $input) { id parent { code } } }`,
      { input: { projectId: ctx.project.id, code: '1.1', name: 'Excavation', parentId: wbsRoot } },
      ctx.engineer
    );
    expect(child.data!.createWbsNode.parent.code).toBe('1');
    wbsChild = child.data!.createWbsNode.id;

    const a = await gql(
      `mutation($input: ProjectActivityInput!) {
        createProjectActivity(input: $input) { id name }
      }`,
      { input: { projectId: ctx.project.id, name: 'Excavate', startDate: '2027-01-01', endDate: '2027-01-10', wbsNodeId: wbsChild } },
      ctx.engineer
    );
    actA = a.data!.createProjectActivity.id;

    const b = await gql(
      `mutation($input: ProjectActivityInput!) { createProjectActivity(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, name: 'Blind', startDate: '2027-01-11', endDate: '2027-01-15' } },
      ctx.engineer
    );
    actB = b.data!.createProjectActivity.id;
  });

  it('a worker reads but cannot write; another company sees nothing', async () => {
    const read = await gql(
      `query($id: ID!) { projectActivities(projectId: $id) { id } }`,
      { id: ctx.project.id },
      ctx.worker
    );
    expect(read.errors).toBeUndefined();
    expect(read.data!.projectActivities.length).toBeGreaterThan(0);

    const write = await gql(
      `mutation($input: MilestoneInput!) { createProjectMilestone(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, name: 'No' } },
      ctx.worker
    );
    expect(write.errors?.[0].code).toBe('FORBIDDEN');

    const outsider = await gql(
      `query($id: ID!) { projectActivities(projectId: $id) { id } }`,
      { id: ctx.project.id },
      ctx.otherOwner
    );
    expect(outsider.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('refuses a duplicate WBS code and a parent loop', async () => {
    const dup = await gql(
      `mutation($input: WbsNodeInput!) { createWbsNode(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, code: '1', name: 'Again' } },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');

    const loop = await gql(
      `mutation($id: ID!, $input: WbsNodeUpdateInput!) { updateWbsNode(id: $id, input: $input) { id } }`,
      { id: wbsRoot, input: { parentId: wbsChild } },
      ctx.owner
    );
    expect(loop.errors).toBeDefined();
  });

  it('refuses an end date before the start date', async () => {
    const res = await gql(
      `mutation($input: ProjectActivityInput!) { createProjectActivity(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, name: 'Wrong dates', startDate: '2027-02-10', endDate: '2027-02-01' } },
      ctx.owner
    );
    expect(res.errors).toBeDefined();
  });

  it('adds a dependency, refuses a loop and a duplicate, then removes it', async () => {
    const first = await gql(
      `mutation($input: ActivityDependencyInput!) {
        addActivityDependency(input: $input) { id type predecessor { id } }
      }`,
      { input: { predecessorId: actA, successorId: actB } },
      ctx.owner
    );
    expect(first.errors).toBeUndefined();

    const loop = await gql(
      `mutation($input: ActivityDependencyInput!) { addActivityDependency(input: $input) { id } }`,
      { input: { predecessorId: actB, successorId: actA } },
      ctx.owner
    );
    expect(loop.errors).toBeDefined();

    const dup = await gql(
      `mutation($input: ActivityDependencyInput!) { addActivityDependency(input: $input) { id } }`,
      { input: { predecessorId: actA, successorId: actB } },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');

    const removed = await gql(
      `mutation($id: ID!) { removeActivityDependency(id: $id) }`,
      { id: first.data!.addActivityDependency.id },
      ctx.owner
    );
    expect(removed.data!.removeActivityDependency).toBe(true);
  });

  it('clamps progress to 0-100 and saves status', async () => {
    const bad = await gql(
      `mutation($id: ID!, $input: ProjectActivityUpdateInput!) {
        updateProjectActivity(id: $id, input: $input) { id }
      }`,
      { id: actA, input: { progressPct: 120 } },
      ctx.owner
    );
    expect(bad.errors).toBeDefined();

    const ok = await gql(
      `mutation($id: ID!, $input: ProjectActivityUpdateInput!) {
        updateProjectActivity(id: $id, input: $input) { progressPct status }
      }`,
      { id: actA, input: { progressPct: 40, status: 'IN_PROGRESS' } },
      ctx.owner
    );
    expect(ok.data!.updateProjectActivity.progressPct).toBe(40);
    expect(ok.data!.updateProjectActivity.status).toBe('IN_PROGRESS');
  });
});
