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
let cash = '';
let revenue = '';
let expense = '';

beforeAll(async () => {
  const company = await makeCompany('Statements Co');
  const other = await makeCompany('Other Statements Co');
  const owner = await makeUser(company.id, 'OWNER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');

  const legal = await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Statements HQ', code: 'HQ' },
  });
  const year = await prisma.fiscalYear.create({
    data: {
      companyId: company.id,
      name: '2027',
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
    },
  });
  const period = await prisma.accountingPeriod.create({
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

  ctx = { company, other, owner, accountant, engineer, otherOwner, project, legal, period };

  const accounts = await gql(`query { accounts(take: 100) { id code } }`, {}, ctx.owner);
  const map: Record<string, string> = {};
  for (const a of accounts.data!.accounts) map[a.code] = a.id;
  cash = map['1000'];
  revenue = map['4000'];
  expense = map['5000'];
});

const post = async (lines: any[], projectId?: string) => {
  const res = await gql(
    `mutation($input: PostJournalEntryInput!) { postJournalEntry(input: $input) { id } }`,
    {
      input: {
        date: '2027-02-10',
        description: 'Statement test',
        projectId: projectId ?? null,
        lines,
      },
    },
    ctx.owner
  );
  return res;
};

beforeAll(async () => {
  await post([
    { accountId: cash, debit: '1000' },
    { accountId: revenue, credit: '1000' },
  ]);
  await post([
    { accountId: expense, debit: '400' },
    { accountId: cash, credit: '400' },
  ]);
  await post(
    [
      { accountId: cash, debit: '200' },
      { accountId: revenue, credit: '200' },
    ],
    ctx.project.id
  );
  await post(
    [
      { accountId: expense, debit: '100' },
      { accountId: cash, credit: '100' },
    ],
    ctx.project.id
  );
});

describe('financial statements', () => {
  it('trial balance has equal debit and credit totals', async () => {
    const res = await gql(
      `query { trialBalance(asOf: "2027-12-31") { rows { account { code } debit credit net } totalDebit totalCredit } }`,
      {},
      ctx.accountant
    );
    expect(res.errors).toBeUndefined();
    const tb = res.data!.trialBalance;
    expect(tb.totalDebit).toBe(tb.totalCredit);
    expect(tb.totalDebit).toBe('1700');
    const cashRow = tb.rows.find((r: any) => r.account.code === '1000');
    expect(cashRow.net).toBe('700');
  });

  it('income statement totals revenue, expenses and profit', async () => {
    const res = await gql(
      `query { incomeStatement(from: "2027-01-01", to: "2027-12-31") { revenue { total } expenses { total } netProfit } }`,
      {},
      ctx.owner
    );
    expect(res.data!.incomeStatement.revenue.total).toBe('1200');
    expect(res.data!.incomeStatement.expenses.total).toBe('500');
    expect(res.data!.incomeStatement.netProfit).toBe('700');
  });

  it('balance sheet balances with the current profit', async () => {
    const res = await gql(
      `query { balanceSheet(asOf: "2027-12-31") { totalAssets totalLiabilitiesAndEquity profitForPeriod balanced } }`,
      {},
      ctx.owner
    );
    const bs = res.data!.balanceSheet;
    expect(bs.totalAssets).toBe('700');
    expect(bs.profitForPeriod).toBe('700');
    expect(bs.totalLiabilitiesAndEquity).toBe('700');
    expect(bs.balanced).toBe(true);
  });

  it('project profitability uses only that project', async () => {
    const res = await gql(
      `query($id: ID!) { projectProfitability(projectId: $id, from: "2027-01-01", to: "2027-12-31") { revenue cost profit marginPct } }`,
      { id: ctx.project.id },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.projectProfitability.revenue).toBe('200');
    expect(res.data!.projectProfitability.cost).toBe('100');
    expect(res.data!.projectProfitability.profit).toBe('100');
    expect(res.data!.projectProfitability.marginPct).toBe('50.00');
  });

  it('company statements are not for an engineer, and another company sees nothing', async () => {
    const denied = await gql(`query { trialBalance(asOf: "2027-12-31") { totalDebit } }`, {}, ctx.engineer);
    expect(denied.errors?.[0].code).toBe('FORBIDDEN');

    const other = await gql(
      `query { trialBalance(asOf: "2027-12-31") { rows { id: account { id } } totalDebit totalCredit } }`,
      {},
      ctx.otherOwner
    );
    expect(other.errors).toBeUndefined();
    expect(other.data!.trialBalance.rows).toHaveLength(0);
    expect(other.data!.trialBalance.totalDebit).toBe('0');
  });
});

describe('period close', () => {
  it('refuses to close over a draft entry, then closes', async () => {
    const draft = await prisma.journalEntry.create({
      data: {
        companyId: ctx.company.id,
        legalEntityId: ctx.legal.id,
        periodId: ctx.period.id,
        number: 'DRAFT-TEST',
        date: new Date('2027-02-10'),
      },
    });

    const close = () =>
      gql(
        `mutation($id: ID!, $status: AccountingPeriodStatus!) {
          setPeriodStatus(id: $id, status: $status) { id status }
        }`,
        { id: ctx.period.id, status: 'CLOSED' },
        ctx.owner
      );

    const refused = await close();
    expect(refused.errors?.[0].message).toContain('draft');

    await prisma.journalEntry.delete({ where: { id: draft.id } });
    const ok = await close();
    expect(ok.errors).toBeUndefined();
    expect(ok.data!.setPeriodStatus.status).toBe('CLOSED');
  });
});
