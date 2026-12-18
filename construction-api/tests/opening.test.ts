import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;
let cash = '';
let equity = '';

beforeAll(async () => {
  const company = await makeCompany('Opening Co');
  const owner = await makeUser(company.id, 'OWNER');
  const legal = await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Opening HQ', code: 'HQ' },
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
  ctx = { company, owner, legal };

  const chart = await gql(`query { accounts(take: 100) { id code } }`, {}, owner);
  const map: Record<string, string> = {};
  for (const a of chart.data!.accounts) map[a.code] = a.id;
  cash = map['1000'];
  equity = map['3000'];
});

const post = (lines: any[], legalEntityId?: string) =>
  gql(
    `mutation($input: PostJournalEntryInput!) {
      postOpeningBalance(input: $input) { id number totalDebit }
    }`,
    {
      input: {
        date: '2027-01-01',
        description: 'Balances carried from the old books',
        legalEntityId: legalEntityId ?? null,
        lines,
      },
    },
    ctx.owner
  );

describe('opening balances', () => {
  it('posts once per legal entity and shows in the trial balance', async () => {
    const res = await post([
      { accountId: cash, debit: '500' },
      { accountId: equity, credit: '500' },
    ]);
    expect(res.errors).toBeUndefined();
    expect(res.data!.postOpeningBalance.totalDebit).toBe('500');

    const again = await post([
      { accountId: cash, debit: '1' },
      { accountId: equity, credit: '1' },
    ]);
    expect(again.errors?.[0].code).toBe('CONFLICT');

    const tb = await gql(
      `query { trialBalance(asOf: "2027-12-31") { totalDebit totalCredit } }`,
      {},
      ctx.owner
    );
    expect(tb.data!.trialBalance.totalDebit).toBe('500');
    expect(tb.data!.trialBalance.totalCredit).toBe('500');
  });

  it('still requires a balanced entry', async () => {
    const legal2 = await prisma.legalEntity.create({
      data: { companyId: ctx.company.id, name: 'Second entity', code: 'ENT2' },
    });
    const res = await post(
      [
        { accountId: cash, debit: '100' },
        { accountId: equity, credit: '90' },
      ],
      legal2.id
    );
    expect(res.errors).toBeDefined();
  });
});
