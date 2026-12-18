import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser, makeClient } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;
let client = '';
let supplier = '';

beforeAll(async () => {
  const company = await makeCompany('Notes Co');
  const other = await makeCompany('Other Notes Co');
  const owner = await makeUser(company.id, 'OWNER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const c = await makeClient(company.id, 'Note Client');
  const sup = await makeClient(company.id, 'Note Supplier');
  client = c.id;
  supplier = sup.id;

  await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Notes HQ', code: 'HQ' },
  });
  const year = await prisma.fiscalYear.create({
    data: {
      companyId: company.id,
      name: '2027',
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
    },
  });
  await prisma.accountingPeriod.create({
    data: {
      companyId: company.id,
      fiscalYearId: year.id,
      number: 1,
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
    },
  });
  await prisma.currency.create({
    data: { companyId: company.id, code: 'TZS', name: 'Tanzanian Shilling', isBase: true },
  });
  ctx = { company, other, owner, accountant, otherOwner };
});

const credit = () =>
  gql(
    `mutation($input: CreateCreditNoteInput!) {
      createCreditNote(input: $input) { id number total status }
    }`,
    {
      input: {
        clientId: client,
        date: '2027-04-01',
        amount: '200',
        taxAmount: '36',
        reason: 'Over-measured work',
      },
    },
    ctx.owner
  );

describe('credit notes', () => {
  let id = '';

  it('creates and posts a credit note', async () => {
    const created = await credit();
    expect(created.errors).toBeUndefined();
    expect(created.data!.createCreditNote.total).toBe('236');
    expect(created.data!.createCreditNote.status).toBe('DRAFT');
    id = created.data!.createCreditNote.id;

    const posted = await gql(
      `mutation($id: ID!) { postCreditNote(id: $id) { id status } }`,
      { id },
      ctx.accountant
    );
    expect(posted.errors).toBeUndefined();
    expect(posted.data!.postCreditNote.status).toBe('POSTED');

    const again = await gql(
      `mutation($id: ID!) { postCreditNote(id: $id) { id } }`,
      { id },
      ctx.accountant
    );
    expect(again.errors).toBeDefined();
  });

  it('reduces receivables and revenue in the trial balance', async () => {
    const tb = await gql(
      `query { trialBalance(asOf: "2027-12-31") { rows { account { code } net } totalDebit totalCredit } }`,
      {},
      ctx.owner
    );
    const rows = tb.data!.trialBalance.rows;
    const ar = rows.find((r: any) => r.account.code === '1100');
    const revenue = rows.find((r: any) => r.account.code === '4000');
    expect(ar.net).toBe('-236');
    expect(revenue.net).toBe('200');
    expect(tb.data!.trialBalance.totalDebit).toBe(tb.data!.trialBalance.totalCredit);
  });
});

describe('debit notes', () => {
  it('creates and posts a debit note against a supplier', async () => {
    const created = await gql(
      `mutation($input: CreateDebitNoteInput!) {
        createDebitNote(input: $input) { id total status }
      }`,
      {
        input: {
          supplierId: supplier,
          date: '2027-04-02',
          amount: '100',
          taxAmount: '18',
          reason: 'Returned cement',
        },
      },
      ctx.owner
    );
    expect(created.errors).toBeUndefined();
    expect(created.data!.createDebitNote.total).toBe('118');

    const posted = await gql(
      `mutation($id: ID!) { postDebitNote(id: $id) { status } }`,
      { id: created.data!.createDebitNote.id },
      ctx.owner
    );
    expect(posted.errors).toBeUndefined();
    expect(posted.data!.postDebitNote.status).toBe('POSTED');
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { creditNotes { id } debitNotes { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.creditNotes).toHaveLength(0);
    expect(res.data!.debitNotes).toHaveLength(0);
  });
});
