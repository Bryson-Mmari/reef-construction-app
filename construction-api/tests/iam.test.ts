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
  const company = await makeCompany('IAM Co');
  const other = await makeCompany('Other IAM Co');
  const owner = await makeUser(company.id, 'OWNER');
  const worker = await makeUser(company.id, 'WORKER');
  const outsider = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const a = await makeProject(company.id, client.id, { name: 'IAM A' });
  const b = await makeProject(company.id, client.id, { name: 'IAM B' });
  await addMember(a.id, worker.user.id, 'WORKER');
  await addMember(b.id, worker.user.id, 'WORKER');
  ctx = { company, other, owner, worker, outsider, a, b };
});

const summary = (caller: any, id: string) =>
  gql(
    `query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }`,
    { id },
    caller
  );

describe('scoped role assignments', () => {
  let accountantRoleId = '';
  let assignmentId = '';

  it('every company has the standard roles', async () => {
    const res = await gql(`query { iamRoles { id code isSystem } }`, {}, ctx.owner);
    expect(res.errors).toBeUndefined();
    const codes = res.data!.iamRoles.map((r: any) => r.code);
    expect(codes).toEqual(
      expect.arrayContaining(['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT', 'WORKER', 'CLIENT'])
    );
    accountantRoleId = res.data!.iamRoles.find((r: any) => r.code === 'ACCOUNTANT').id;
  });

  it('a worker cannot read budgets before the assignment', async () => {
    const res = await summary(ctx.worker, ctx.a.id);
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('only an owner assigns roles', async () => {
    const res = await gql(
      `mutation($input: AssignRoleInput!) { assignRole(input: $input) { id } }`,
      {
        input: {
          userId: ctx.worker.user.id,
          roleId: accountantRoleId,
          scopeType: 'PROJECT',
          scopeId: ctx.a.id,
        },
      },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('a project-scoped accountant assignment applies to that project only', async () => {
    const res = await gql(
      `mutation($input: AssignRoleInput!) { assignRole(input: $input) { id scopeType } }`,
      {
        input: {
          userId: ctx.worker.user.id,
          roleId: accountantRoleId,
          scopeType: 'PROJECT',
          scopeId: ctx.a.id,
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    assignmentId = res.data!.assignRole.id;

    expect((await summary(ctx.worker, ctx.a.id)).errors).toBeUndefined();
    expect((await summary(ctx.worker, ctx.b.id)).errors?.[0].code).toBe('FORBIDDEN');
  });

  it('refuses a duplicate and an owner role outside company scope', async () => {
    const dup = await gql(
      `mutation($input: AssignRoleInput!) { assignRole(input: $input) { id } }`,
      {
        input: {
          userId: ctx.worker.user.id,
          roleId: accountantRoleId,
          scopeType: 'PROJECT',
          scopeId: ctx.a.id,
        },
      },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');

    const roles = await gql(`query { iamRoles { id code } }`, {}, ctx.owner);
    const ownerRole = roles.data!.iamRoles.find((r: any) => r.code === 'OWNER');
    const bad = await gql(
      `mutation($input: AssignRoleInput!) { assignRole(input: $input) { id } }`,
      {
        input: {
          userId: ctx.worker.user.id,
          roleId: ownerRole.id,
          scopeType: 'PROJECT',
          scopeId: ctx.a.id,
        },
      },
      ctx.owner
    );
    expect(bad.errors?.[0].code).toBe('BAD_REQUEST');
  });

  it('cannot assign a role to a person of another company', async () => {
    const res = await gql(
      `mutation($input: AssignRoleInput!) { assignRole(input: $input) { id } }`,
      {
        input: {
          userId: ctx.outsider.user.id,
          roleId: accountantRoleId,
          scopeType: 'PROJECT',
          scopeId: ctx.a.id,
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeDefined();
  });

  it('revoking the assignment removes the extra access', async () => {
    const res = await gql(
      `mutation($id: ID!) { revokeRole(id: $id) }`,
      { id: assignmentId },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.revokeRole).toBe(true);

    const after = await summary(ctx.worker, ctx.a.id);
    expect(after.errors?.[0].code).toBe('FORBIDDEN');
  });
});
