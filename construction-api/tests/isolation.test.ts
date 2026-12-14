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

let a: any; // company A data
let b: any; // company B data

beforeAll(async () => {
  const companyA = await makeCompany('Company A');
  const companyB = await makeCompany('Company B');

  const ownerA = await makeUser(companyA.id, 'OWNER');
  const ownerB = await makeUser(companyB.id, 'OWNER');
  const workerA = await makeUser(companyA.id, 'WORKER');

  const clientA = await makeClient(companyA.id);
  const projectA = await makeProject(companyA.id, clientA.id);
  await addMember(projectA.id, workerA.user.id, 'WORKER');
  const stageA = await makeStage(companyA.id, projectA.id);
  const taskA = await makeTask(
    companyA.id,
    projectA.id,
    stageA.id,
    workerA.user.id
  );

  a = { companyA, ownerA, workerA, clientA, projectA, stageA, taskA };
  b = { companyB, ownerB };
});

describe('company isolation', () => {
  it('owner of company A sees the project', async () => {
    const res = await gql('query { projects { id } }', {}, a.ownerA);
    expect(res.data?.projects.map((p: any) => p.id)).toContain(a.projectA.id);
  });

  it('owner of company B sees no projects of company A', async () => {
    const res = await gql('query { projects { id } }', {}, b.ownerB);
    expect(res.data?.projects).toEqual([]);
  });

  it('owner of company B cannot open a project of company A by its id', async () => {
    const res = await gql(
      'query($id: ID!) { project(id: $id) { id name } }',
      { id: a.projectA.id },
      b.ownerB
    );
    expect(res.data?.project ?? null).toBeNull();
  });

  it('owner of company B cannot read budget lines of company A', async () => {
    const res = await gql(
      'query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }',
      { id: a.projectA.id },
      b.ownerB
    );
    expect(res.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('owner of company B cannot add an expense to a project of company A', async () => {
    const res = await gql(
      `mutation($input: ExpenseInput!) { addExpense(input: $input) { id } }`,
      {
        input: {
          projectId: a.projectA.id,
          amount: '1000',
          description: 'sneaky',
          spentOn: new Date().toISOString(),
        },
      },
      b.ownerB
    );
    expect(res.errors).toBeDefined();
    expect(res.data?.addExpense ?? null).toBeNull();
  });

  it('owner of company B cannot create a stage in a project of company A', async () => {
    const res = await gql(
      `mutation($input: StageInput!) { createStage(input: $input) { id } }`,
      { input: { projectId: a.projectA.id, name: 'Hacked stage' } },
      b.ownerB
    );
    expect(res.errors).toBeDefined();
  });

  it('owner of company B cannot read a task of company A', async () => {
    const res = await gql(
      'query($id: ID!) { task(id: $id) { id } }',
      { id: a.taskA.id },
      b.ownerB
    );
    expect(res.data?.task ?? null).toBeNull();
  });

  it('owner of company B cannot read clients of company A', async () => {
    const res = await gql('query { clients { id } }', {}, b.ownerB);
    expect(res.data?.clients).toEqual([]);
  });

  it('a request with no token sees nothing', async () => {
    const res = await gql('query { projects { id } }');
    expect(res.errors?.[0].code).toBe('UNAUTHENTICATED');
  });
});
