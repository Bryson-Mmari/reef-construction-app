import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Org Co');
  const other = await makeCompany('Other Org Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const legal = await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Org Co HQ', code: 'HQ' },
  });
  ctx = { company, other, owner, engineer, otherOwner, legal };
});

describe('organization structure', () => {
  let branchId = '';
  let departmentId = '';

  it('an owner creates a branch and it carries its legal entity', async () => {
    const res = await gql(
      `mutation($input: BranchInput!) {
        createBranch(input: $input) { id name legalEntity { name } }
      }`,
      { input: { legalEntityId: ctx.legal.id, name: 'Dar office', code: 'DAR' } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createBranch.legalEntity.name).toBe('Org Co HQ');
    branchId = res.data!.createBranch.id;
  });

  it('an engineer can read but not create a branch', async () => {
    const read = await gql(`query { branches { name } }`, {}, ctx.engineer);
    expect(read.data!.branches.map((b: any) => b.name)).toContain('Dar office');

    const write = await gql(
      `mutation($input: BranchInput!) { createBranch(input: $input) { id } }`,
      { input: { legalEntityId: ctx.legal.id, name: 'Mwanza', code: 'MWZ' } },
      ctx.engineer
    );
    expect(write.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('another company never sees the branch', async () => {
    const res = await gql(`query { branches { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.branches).toHaveLength(0);
  });

  it('refuses a duplicate branch code', async () => {
    const res = await gql(
      `mutation($input: BranchInput!) { createBranch(input: $input) { id } }`,
      { input: { legalEntityId: ctx.legal.id, name: 'Second', code: 'DAR' } },
      ctx.owner
    );
    expect(res.errors?.[0].code).toBe('CONFLICT');
  });

  it('creates a department under the branch and a cost center under it', async () => {
    const dept = await gql(
      `mutation($input: DepartmentInput!) {
        createDepartment(input: $input) { id name branch { name } }
      }`,
      { input: { branchId, name: 'Engineering', code: 'ENG' } },
      ctx.owner
    );
    expect(dept.errors).toBeUndefined();
    expect(dept.data!.createDepartment.branch.name).toBe('Dar office');
    departmentId = dept.data!.createDepartment.id;

    const cost = await gql(
      `mutation($input: CostCenterInput!) {
        createCostCenter(input: $input) { id name department { name } }
      }`,
      { input: { branchId, departmentId, name: 'Site costs', code: 'SC' } },
      ctx.owner
    );
    expect(cost.errors).toBeUndefined();
    expect(cost.data!.createCostCenter.department.name).toBe('Engineering');
  });

  it('updates the legal entity, owner only', async () => {
    const denied = await gql(
      `mutation($id: ID!, $input: LegalEntityInput!) {
        updateLegalEntity(id: $id, input: $input) { id }
      }`,
      { id: ctx.legal.id, input: { name: 'Org Co HQ' } },
      ctx.engineer
    );
    expect(denied.errors?.[0].code).toBe('FORBIDDEN');

    const res = await gql(
      `mutation($id: ID!, $input: LegalEntityInput!) {
        updateLegalEntity(id: $id, input: $input) { id tin }
      }`,
      { id: ctx.legal.id, input: { name: 'Org Co HQ', tin: '123-456-789' } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.updateLegalEntity.tin).toBe('123-456-789');
  });
});
