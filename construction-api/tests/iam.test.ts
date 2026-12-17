import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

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

  it('a custom role gets exactly the configured permissions', async () => {
    // A fresh worker, so earlier assignments in this file cannot interfere.
    const fresh = await makeUser(ctx.company.id, 'WORKER');
    await addMember(ctx.a.id, fresh.user.id, 'WORKER');
    await addMember(ctx.b.id, fresh.user.id, 'WORKER');

    const created = await gql(
      `mutation($input: IamRoleInput!) { createIamRole(input: $input) { id } }`,
      { input: { code: 'BUDGET_VIEWER', name: 'Budget viewer' } },
      ctx.owner
    );
    const roleId = created.data!.createIamRole.id;

    const saved = await gql(
      `mutation($input: SetRolePermissionsInput!) {
        setRolePermissions(input: $input) { id permissions { action subject } }
      }`,
      { input: { roleId, permissions: [{ action: 'read', subject: 'BudgetLine' }] } },
      ctx.owner
    );
    expect(saved.errors).toBeUndefined();
    expect(saved.data!.setRolePermissions.permissions).toEqual([
      { action: 'read', subject: 'BudgetLine' },
    ]);

    await gql(
      `mutation($input: AssignRoleInput!) { assignRole(input: $input) { id } }`,
      {
        input: {
          userId: fresh.user.id,
          roleId,
          scopeType: 'PROJECT',
          scopeId: ctx.a.id,
        },
      },
      ctx.owner
    );

    expect((await summary(fresh, ctx.a.id)).errors).toBeUndefined();
    expect((await summary(fresh, ctx.b.id)).errors?.[0].code).toBe('FORBIDDEN');

    await gql(
      `mutation($input: SetRolePermissionsInput!) { setRolePermissions(input: $input) { id } }`,
      { input: { roleId, permissions: [] } },
      ctx.owner
    );
    expect((await summary(fresh, ctx.a.id)).errors?.[0].code).toBe('FORBIDDEN');
  });

  it('built-in role permissions are not editable', async () => {
    const roles = await gql(`query { iamRoles { id isSystem } }`, {}, ctx.owner);
    const system = roles.data!.iamRoles.find((r: any) => r.isSystem);
    const res = await gql(
      `mutation($input: SetRolePermissionsInput!) { setRolePermissions(input: $input) { id } }`,
      { input: { roleId: system.id, permissions: [] } },
      ctx.owner
    );
    expect(res.errors?.[0].code).toBe('BAD_REQUEST');
  });

  it('a branch-scoped assignment covers the projects of that branch', async () => {
    const legal = await prisma.legalEntity.create({
      data: { companyId: ctx.company.id, name: 'Scope HQ', code: 'HQ' },
    });
    const branch = await prisma.branch.create({
      data: {
        companyId: ctx.company.id,
        legalEntityId: legal.id,
        name: 'Branch A',
        code: 'BRA',
      },
    });
    await prisma.project.update({
      where: { id: ctx.a.id },
      data: { branchId: branch.id },
    });

    const person = await makeUser(ctx.company.id, 'WORKER');
    const roles = await gql(`query { iamRoles { id code } }`, {}, ctx.owner);
    const accountant = roles.data!.iamRoles.find((r: any) => r.code === 'ACCOUNTANT');

    const assigned = await gql(
      `mutation($input: AssignRoleInput!) { assignRole(input: $input) { id } }`,
      {
        input: {
          userId: person.user.id,
          roleId: accountant.id,
          scopeType: 'BRANCH',
          scopeId: branch.id,
        },
      },
      ctx.owner
    );
    expect(assigned.errors).toBeUndefined();

    expect((await summary(person, ctx.a.id)).errors).toBeUndefined();
    // No access at all is answered as not found, not as forbidden.
    expect((await summary(person, ctx.b.id)).errors?.[0].code).toBe('NOT_FOUND');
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
