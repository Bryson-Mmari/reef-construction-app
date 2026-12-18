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
  const company = await makeCompany('BOQ Co');
  const other = await makeCompany('Other BOQ Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  for (const u of [engineer, accountant, worker]) {
    await addMember(project.id, u.user.id, u.user.role);
  }
  ctx = { company, other, owner, engineer, accountant, worker, otherOwner, project };
});

describe('bills of quantities', () => {
  let boq1 = '';
  let itemId = '';

  it('creates a BOQ and lets a reader read it', async () => {
    const created = await gql(
      `mutation($id: ID!) { createBoq(projectId: $id) { id version status total } }`,
      { id: ctx.project.id },
      ctx.engineer
    );
    expect(created.errors).toBeUndefined();
    expect(created.data!.createBoq.version).toBe(1);
    boq1 = created.data!.createBoq.id;

    const read = await gql(
      `query($id: ID!) { boqs(projectId: $id) { id } }`,
      { id: ctx.project.id },
      ctx.accountant
    );
    expect(read.data!.boqs).toHaveLength(1);
  });

  it('a worker cannot read the BOQ', async () => {
    const res = await gql(
      `query($id: ID!) { boqs(projectId: $id) { id } }`,
      { id: ctx.project.id },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('adds sections and items and keeps the total', async () => {
    const section = await gql(
      `mutation($input: BoqSectionInput!) { addBoqSection(input: $input) { id code } }`,
      { input: { boqId: boq1, code: '1', title: 'Earthworks' } },
      ctx.engineer
    );
    expect(section.errors).toBeUndefined();

    const item = await gql(
      `mutation($input: BoqItemInput!) { addBoqItem(input: $input) { id amount } }`,
      {
        input: {
          boqId: boq1,
          sectionId: section.data!.addBoqSection.id,
          code: '1.1',
          description: 'Excavation',
          uom: 'm3',
          quantity: '10',
          rate: '500',
        },
      },
      ctx.engineer
    );
    expect(item.errors).toBeUndefined();
    expect(item.data!.addBoqItem.amount).toBe('5000');
    itemId = item.data!.addBoqItem.id;

    const second = await gql(
      `mutation($input: BoqItemInput!) { addBoqItem(input: $input) { id } }`,
      { input: { boqId: boq1, code: '1.2', description: 'Backfill', quantity: '2', rate: '1000' } },
      ctx.engineer
    );
    expect(second.errors).toBeUndefined();

    let boq = await gql(`query($id: ID!) { boq(id: $id) { total } }`, { id: boq1 }, ctx.owner);
    expect(boq.data!.boq.total).toBe('7000');

    const updated = await gql(
      `mutation($id: ID!, $input: BoqItemUpdateInput!) {
        updateBoqItem(id: $id, input: $input) { amount }
      }`,
      { id: itemId, input: { quantity: '20' } },
      ctx.engineer
    );
    expect(updated.data!.updateBoqItem.amount).toBe('10000');

    boq = await gql(`query($id: ID!) { boq(id: $id) { total } }`, { id: boq1 }, ctx.owner);
    expect(boq.data!.boq.total).toBe('12000');
  });

  it('refuses a duplicate item code', async () => {
    const res = await gql(
      `mutation($input: BoqItemInput!) { addBoqItem(input: $input) { id } }`,
      { input: { boqId: boq1, code: '1.1', description: 'Again', quantity: '1', rate: '1' } },
      ctx.engineer
    );
    expect(res.errors?.[0].code).toBe('CONFLICT');
  });

  it('approves and supersedes the older version', async () => {
    const approved = await gql(
      `mutation($id: ID!) { approveBoq(id: $id) { status } }`,
      { id: boq1 },
      ctx.owner
    );
    expect(approved.data!.approveBoq.status).toBe('APPROVED');

    const locked = await gql(
      `mutation($input: BoqItemInput!) { addBoqItem(input: $input) { id } }`,
      { input: { boqId: boq1, code: '9', description: 'Locked', quantity: '1', rate: '1' } },
      ctx.owner
    );
    expect(locked.errors).toBeDefined();

    const v2 = await gql(
      `mutation($id: ID!) { createBoq(projectId: $id) { id version } }`,
      { id: ctx.project.id },
      ctx.owner
    );
    expect(v2.data!.createBoq.version).toBe(2);
    await gql(
      `mutation($input: BoqItemInput!) { addBoqItem(input: $input) { id } }`,
      { input: { boqId: v2.data!.createBoq.id, code: '1', description: 'Revised', quantity: '1', rate: '100' } },
      ctx.owner
    );
    const approvedV2 = await gql(
      `mutation($id: ID!) { approveBoq(id: $id) { id status } }`,
      { id: v2.data!.createBoq.id },
      ctx.owner
    );
    expect(approvedV2.errors).toBeUndefined();

    const list = await gql(
      `query($id: ID!) { boqs(projectId: $id) { version status } }`,
      { id: ctx.project.id },
      ctx.owner
    );
    expect(list.data!.boqs.find((b: any) => b.version === 1).status).toBe('SUPERSEDED');
    expect(list.data!.boqs.find((b: any) => b.version === 2).status).toBe('APPROVED');
  });

  it('does not let another company read it', async () => {
    const res = await gql(`query($id: ID!) { boq(id: $id) { id } }`, { id: boq1 }, ctx.otherOwner);
    expect(res.errors).toBeDefined();
  });
});
