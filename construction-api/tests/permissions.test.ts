import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
  makeStage,
  makeTask,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Permissions Co');
  const client = await makeClient(company.id);

  // Three projects, so we can see who is allowed to see which
  const p1 = await makeProject(company.id, client.id, { name: 'Project One' });
  const p2 = await makeProject(company.id, client.id, { name: 'Project Two' });
  const p3 = await makeProject(company.id, client.id, { name: 'Project Three' });

  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const wideAccountant = await makeUser(company.id, 'ACCOUNTANT', {
    companyWideAccess: true,
  });
  const worker = await makeUser(company.id, 'WORKER');
  const otherWorker = await makeUser(company.id, 'WORKER');

  // Assignments: engineer, supervisor and accountant are on project one only
  await addMember(p1.id, engineer.user.id, 'ENGINEER');
  await addMember(p1.id, supervisor.user.id, 'SUPERVISOR');
  await addMember(p1.id, accountant.user.id, 'ACCOUNTANT');
  await addMember(p1.id, worker.user.id, 'WORKER');
  await addMember(p1.id, otherWorker.user.id, 'WORKER');

  const stage = await makeStage(company.id, p1.id);
  const myTask = await makeTask(company.id, p1.id, stage.id, worker.user.id);
  const theirTask = await makeTask(
    company.id,
    p1.id,
    stage.id,
    otherWorker.user.id
  );

  ctx = {
    company,
    client,
    p1,
    p2,
    p3,
    owner,
    engineer,
    supervisor,
    accountant,
    wideAccountant,
    worker,
    otherWorker,
    stage,
    myTask,
    theirTask,
  };
});

const projectNames = async (caller: any) => {
  const res = await gql('query { projects { name } }', {}, caller);
  return (res.data?.projects ?? []).map((p: any) => p.name).sort();
};

describe('who sees which projects', () => {
  it('the owner sees every project in the company', async () => {
    expect(await projectNames(ctx.owner)).toEqual([
      'Project One',
      'Project Three',
      'Project Two',
    ]);
  });

  it('an accountant sees only the projects they are assigned to', async () => {
    expect(await projectNames(ctx.accountant)).toEqual(['Project One']);
  });

  it('an accountant with company-wide access sees every project', async () => {
    expect(await projectNames(ctx.wideAccountant)).toEqual([
      'Project One',
      'Project Three',
      'Project Two',
    ]);
  });

  it('an engineer sees only the projects they are assigned to', async () => {
    expect(await projectNames(ctx.engineer)).toEqual(['Project One']);
  });

  it('a worker sees only the projects they belong to', async () => {
    expect(await projectNames(ctx.worker)).toEqual(['Project One']);
  });

  it('turning on company-wide access takes effect on the next request', async () => {
    const extra = await makeUser(ctx.company.id, 'ACCOUNTANT');
    expect(await projectNames(extra)).toEqual([]);

    await prisma.user.update({
      where: { id: extra.user.id },
      data: { companyWideAccess: true },
    });
    // The token is the same one, the database decides
    expect((await projectNames(extra)).length).toBe(3);
  });

  it('a deactivated user loses access immediately', async () => {
    const temp = await makeUser(ctx.company.id, 'ENGINEER');
    await addMember(ctx.p1.id, temp.user.id, 'ENGINEER');
    expect(await projectNames(temp)).toEqual(['Project One']);

    await prisma.user.update({
      where: { id: temp.user.id },
      data: { isActive: false },
    });
    const res = await gql('query { projects { name } }', {}, temp);
    expect(res.errors?.[0].code).toBe('UNAUTHENTICATED');
  });
});

describe('budget amounts', () => {
  const budget = (caller: any, projectId: string) =>
    gql(
      'query($id: ID!) { project(id: $id) { totalBudget } }',
      { id: projectId },
      caller
    );

  it('owner, engineer and accountant see the budget', async () => {
    for (const who of [ctx.owner, ctx.engineer, ctx.accountant]) {
      const res = await budget(who, ctx.p1.id);
      expect(res.data?.project.totalBudget).not.toBeNull();
    }
  });

  it('supervisor and worker do not see the budget amount', async () => {
    for (const who of [ctx.supervisor, ctx.worker]) {
      const res = await budget(who, ctx.p1.id);
      expect(res.data?.project.totalBudget).toBeNull();
    }
  });

  it('a worker cannot read the budget summary', async () => {
    const res = await gql(
      'query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }',
      { id: ctx.p1.id },
      ctx.worker
    );
    expect(res.errors).toBeDefined();
  });

  it('an assigned accountant cannot read the budget of another project', async () => {
    const res = await gql(
      'query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }',
      { id: ctx.p2.id },
      ctx.accountant
    );
    expect(res.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('a company-wide accountant can read the budget of any project', async () => {
    const res = await gql(
      'query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }',
      { id: ctx.p2.id },
      ctx.wideAccountant
    );
    expect(res.errors).toBeUndefined();
  });
});

describe('tasks', () => {
  it('a worker sees only their own task', async () => {
    const res = await gql('query { myTasks { id } }', {}, ctx.worker);
    const ids = res.data?.myTasks.map((t: any) => t.id);
    expect(ids).toContain(ctx.myTask.id);
    expect(ids).not.toContain(ctx.theirTask.id);
  });

  it('a worker cannot open a task assigned to someone else', async () => {
    const res = await gql(
      'query($id: ID!) { task(id: $id) { id } }',
      { id: ctx.theirTask.id },
      ctx.worker
    );
    expect(res.data?.task ?? null).toBeNull();
  });

  it('a worker cannot assign tasks', async () => {
    const res = await gql(
      'mutation($id: ID!, $to: ID) { assignTask(id: $id, assigneeId: $to) { id } }',
      { id: ctx.theirTask.id, to: ctx.worker.user.id },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('a worker cannot mark their own task as done', async () => {
    const res = await gql(
      'mutation($id: ID!) { updateTaskStatus(id: $id, status: DONE) { id } }',
      { id: ctx.myTask.id },
      ctx.worker
    );
    expect(res.errors).toBeDefined();
  });

  it('a supervisor can assign a task to a project member', async () => {
    const res = await gql(
      'mutation($id: ID!, $to: ID) { assignTask(id: $id, assigneeId: $to) { id } }',
      { id: ctx.myTask.id, to: ctx.worker.user.id },
      ctx.supervisor
    );
    expect(res.errors).toBeUndefined();
  });

  it('a task cannot be given to someone outside the project', async () => {
    const outsider = await makeUser(ctx.company.id, 'WORKER');
    const res = await gql(
      'mutation($id: ID!, $to: ID) { assignTask(id: $id, assigneeId: $to) { id } }',
      { id: ctx.myTask.id, to: outsider.user.id },
      ctx.supervisor
    );
    expect(res.errors).toBeDefined();
  });
});

describe('invitations and company-wide access', () => {
  it('a worker cannot create an invitation', async () => {
    const res = await gql(
      'mutation { createInvitation(input: { role: WORKER }) { code } }',
      {},
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('nobody can invite an owner', async () => {
    const res = await gql(
      'mutation { createInvitation(input: { role: OWNER }) { code } }',
      {},
      ctx.owner
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('an engineer cannot invite an accountant', async () => {
    const res = await gql(
      `mutation($pid: ID!) { createInvitation(input: { role: ACCOUNTANT, projectId: $pid }) { code } }`,
      { pid: ctx.p1.id },
      ctx.engineer
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('an engineer cannot invite a worker without a project', async () => {
    const res = await gql(
      'mutation { createInvitation(input: { role: WORKER }) { code } }',
      {},
      ctx.engineer
    );
    expect(res.errors).toBeDefined();
  });

  it('only the owner can give an accountant company-wide access', async () => {
    const mutation =
      'mutation($id: ID!) { setCompanyWideAccess(userId: $id, enabled: true) { id } }';
    const asEngineer = await gql(
      mutation,
      { id: ctx.accountant.user.id },
      ctx.engineer
    );
    expect(asEngineer.errors?.[0].code).toBe('FORBIDDEN');

    const asOwner = await gql(
      mutation,
      { id: ctx.accountant.user.id },
      ctx.owner
    );
    expect(asOwner.errors).toBeUndefined();
  });

  it('company-wide access cannot be given to a worker', async () => {
    const res = await gql(
      'mutation($id: ID!) { setCompanyWideAccess(userId: $id, enabled: true) { id } }',
      { id: ctx.worker.user.id },
      ctx.owner
    );
    expect(res.errors).toBeDefined();
  });
});
