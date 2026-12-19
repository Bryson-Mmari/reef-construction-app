import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Partners Co');
  const other = await makeCompany('Other Partners Co');
  const owner = await makeUser(company.id, 'OWNER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  ctx = { company, other, owner, worker, otherOwner };
});

describe('business partners', () => {
  let supplierId = '';

  it('creates a supplier and filters by partner type', async () => {
    const created = await gql(
      `mutation($input: ClientInput!) { createClient(input: $input) { id partnerType } }`,
      { input: { type: 'COMPANY', partnerType: 'SUPPLIER', name: 'Cement Ltd' } },
      ctx.owner
    );
    expect(created.errors).toBeUndefined();
    expect(created.data!.createClient.partnerType).toBe('SUPPLIER');
    supplierId = created.data!.createClient.id;

    const customer = await gql(
      `mutation($input: ClientInput!) { createClient(input: $input) { partnerType } }`,
      { input: { type: 'PERSON', name: 'House Owner' } },
      ctx.owner
    );
    expect(customer.data!.createClient.partnerType).toBe('CUSTOMER');

    const suppliers = await gql(
      `query { clients(partnerType: SUPPLIER) { name } }`,
      {},
      ctx.owner
    );
    expect(suppliers.data!.clients.map((c: any) => c.name)).toEqual(['Cement Ltd']);

    const customers = await gql(
      `query { clients(partnerType: CUSTOMER) { name } }`,
      {},
      ctx.owner
    );
    expect(customers.data!.clients.map((c: any) => c.name)).toEqual(['House Owner']);
  });

  it('changes the partner type', async () => {
    const res = await gql(
      `mutation($id: ID!, $input: ClientInput!) {
        updateClient(id: $id, input: $input) { partnerType }
      }`,
      { id: supplierId, input: { type: 'COMPANY', name: 'Cement Ltd', partnerType: 'CUSTOMER' } },
      ctx.owner
    );
    expect(res.data!.updateClient.partnerType).toBe('CUSTOMER');
  });

  it('refuses a worker and hides other companies', async () => {
    const denied = await gql(
      `mutation($input: ClientInput!) { createClient(input: $input) { id } }`,
      { input: { type: 'PERSON', name: 'No' } },
      ctx.worker
    );
    expect(denied.errors?.[0].code).toBe('FORBIDDEN');

    const hidden = await gql(`query { clients { id } }`, {}, ctx.otherOwner);
    expect(hidden.data!.clients).toHaveLength(0);
  });
});
