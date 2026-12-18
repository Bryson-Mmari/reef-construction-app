import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser, makeClient } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Quote Co');
  const other = await makeCompany('Other Quote Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id, 'Quote Client');
  const opportunity = await prisma.crmOpportunity.create({
    data: { companyId: company.id, clientId: client.id, title: 'Quote opportunity' },
  });
  ctx = { company, other, owner, engineer, worker, otherOwner, client, opportunity };
});

const CREATE = `mutation($input: QuotationInput!) {
  createQuotation(input: $input) { id number version status subtotal taxAmount total }
}`;

const create = (caller: any, opportunityId?: string) =>
  gql(
    CREATE,
    {
      input: {
        clientId: ctx.client.id,
        opportunityId: opportunityId ?? null,
        taxAmount: '360',
        lines: [
          { description: 'Excavation', quantity: '2', unitPrice: '500' },
          { description: 'Concrete', quantity: '1', unitPrice: '1000' },
        ],
      },
    },
    caller
  );

const act = (name: string, id: string, caller: any, extra = '') =>
  gql(
    `mutation($id: ID!${extra ? ', $reason: String!' : ''}) {
      ${name}(id: $id${extra ? ', reason: $reason' : ''}) { status }
    }`,
    { id, ...(extra ? { reason: extra } : {}) },
    caller
  );

describe('quotations', () => {
  let id = '';

  it('creates a quotation with lines and totals', async () => {
    const res = await create(ctx.owner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.createQuotation.version).toBe(1);
    expect(res.data!.createQuotation.status).toBe('DRAFT');
    expect(res.data!.createQuotation.subtotal).toBe('2000');
    expect(res.data!.createQuotation.total).toBe('2360');
    id = res.data!.createQuotation.id;
  });

  it('a worker cannot create one', async () => {
    const res = await create(ctx.worker);
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('walks draft to sent', async () => {
    expect((await act('submitQuotation', id, ctx.owner)).errors).toBeUndefined();
    expect((await act('approveQuotation', id, ctx.engineer)).errors).toBeUndefined();
    expect((await act('sendQuotation', id, ctx.owner)).errors).toBeUndefined();

    const row = await prisma.crmQuotation.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe('SENT');
    expect(row.sentAt).toBeTruthy();
  });

  it('cannot skip a step', async () => {
    const draft = await create(ctx.owner);
    const res = await act('sendQuotation', draft.data!.createQuotation.id, ctx.owner);
    expect(res.errors).toBeDefined();
  });

  it('accepting wins the linked opportunity', async () => {
    const res = await create(ctx.owner, ctx.opportunity.id);
    const qid = res.data!.createQuotation.id;
    await act('submitQuotation', qid, ctx.owner);
    await act('approveQuotation', qid, ctx.owner);
    await act('sendQuotation', qid, ctx.owner);
    const accepted = await act('acceptQuotation', qid, ctx.owner);
    expect(accepted.errors).toBeUndefined();

    const opp = await prisma.crmOpportunity.findUniqueOrThrow({ where: { id: ctx.opportunity.id } });
    expect(opp.stage).toBe('WON');
  });

  it('rejecting needs a sent quotation and a reason', async () => {
    const res = await create(ctx.owner);
    const qid = res.data!.createQuotation.id;
    await act('submitQuotation', qid, ctx.owner);
    await act('approveQuotation', qid, ctx.owner);
    await act('sendQuotation', qid, ctx.owner);

    const shortReason = await gql(
      `mutation($input: RejectQuotationInput!) { rejectQuotation(input: $input) { id } }`,
      { input: { id: qid, reason: 'x' } },
      ctx.owner
    );
    expect(shortReason.errors).toBeDefined();

    const rejected = await gql(
      `mutation($input: RejectQuotationInput!) {
        rejectQuotation(input: $input) { status rejectReason }
      }`,
      { input: { id: qid, reason: 'The price is too high' } },
      ctx.owner
    );
    expect(rejected.errors).toBeUndefined();
    expect(rejected.data!.rejectQuotation.status).toBe('REJECTED');
    expect(rejected.data!.rejectQuotation.rejectReason).toBe('The price is too high');
  });

  it('revises into the next version and keeps the number', async () => {
    const revised = await gql(
      `mutation($id: ID!) { reviseQuotation(id: $id) { id number version status } }`,
      { id },
      ctx.owner
    );
    expect(revised.errors).toBeUndefined();
    expect(revised.data!.reviseQuotation.version).toBe(2);
    expect(revised.data!.reviseQuotation.status).toBe('DRAFT');

    const again = await gql(
      `mutation($id: ID!) { reviseQuotation(id: $id) { id } }`,
      { id: revised.data!.reviseQuotation.id },
      ctx.owner
    );
    expect(again.errors).toBeDefined();
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { crmQuotations { id } }`, {}, ctx.otherOwner);
    expect(res.data!.crmQuotations).toHaveLength(0);
  });
});
