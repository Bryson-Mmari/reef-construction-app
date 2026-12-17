import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;
let bank = '';
let revenue = '';

beforeAll(async () => {
  const company = await makeCompany('Banking Co');
  const other = await makeCompany('Other Banking Co');
  const owner = await makeUser(company.id, 'OWNER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);

  await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Banking HQ', code: 'HQ' },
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

  ctx = { company, other, owner, accountant, otherOwner, project };

  const chart = await gql(`query { accounts(take: 100) { id code } }`, {}, owner);
  const map: Record<string, string> = {};
  for (const a of chart.data!.accounts) map[a.code] = a.id;
  bank = map['1010'];
  revenue = map['4000'];
});

const post = (amount: string) =>
  gql(
    `mutation($input: PostJournalEntryInput!) { postJournalEntry(input: $input) { id } }`,
    {
      input: {
        date: '2027-03-01',
        description: 'Customer paid into the bank',
        lines: [
          { accountId: bank, debit: amount },
          { accountId: revenue, credit: amount },
        ],
      },
    },
    ctx.owner
  );

describe('bank reconciliation', () => {
  let accountId = '';
  let statementId = '';

  it('creates a bank account linked to a GL account', async () => {
    const res = await gql(
      `mutation($input: BankAccountInput!) {
        createBankAccount(input: $input) { id name glAccount { code } }
      }`,
      { input: { name: 'CRDB main', type: 'BANK', glAccountId: bank } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createBankAccount.glAccount.code).toBe('1010');
    accountId = res.data!.createBankAccount.id;

    const dup = await gql(
      `mutation($input: BankAccountInput!) { createBankAccount(input: $input) { id } }`,
      { input: { name: 'Second', glAccountId: bank } },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');
  });

  it('imports a statement and summarizes the difference', async () => {
    await post('500');

    const imp = await gql(
      `mutation($input: ImportStatementInput!) { importStatement(input: $input) }`,
      {
        input: {
          bankAccountId: accountId,
          periodStart: '2027-03-01',
          periodEnd: '2027-03-31',
          openingBalance: '0',
          closingBalance: '300',
          lines: [
            { date: '2027-03-02', description: 'Customer payment', debit: '500' },
            { date: '2027-03-05', description: 'Bank charge', credit: '200' },
          ],
        },
      },
      ctx.accountant
    );
    expect(imp.errors).toBeUndefined();
    statementId = imp.data!.importStatement;

    const sum = await gql(
      `query($id: ID!) { bankAccountSummary(accountId: $id) { glBalance statementBalance difference matchedCount unmatchedCount } }`,
      { id: accountId },
      ctx.owner
    );
    expect(sum.data!.bankAccountSummary.glBalance).toBe('500');
    expect(sum.data!.bankAccountSummary.statementBalance).toBe('300');
    expect(sum.data!.bankAccountSummary.difference).toBe('200');
    expect(sum.data!.bankAccountSummary.unmatchedCount).toBe(2);
  });

  it('auto-matches the unambiguous line only', async () => {
    const res = await gql(
      `mutation($id: ID!) { autoMatchStatement(statementId: $id) }`,
      { id: statementId },
      ctx.accountant
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.autoMatchStatement).toBe(1);

    const sum = await gql(
      `query($id: ID!) { bankAccountSummary(accountId: $id) { matchedCount unmatchedCount } }`,
      { id: accountId },
      ctx.owner
    );
    expect(sum.data!.bankAccountSummary.matchedCount).toBe(1);
    expect(sum.data!.bankAccountSummary.unmatchedCount).toBe(1);
  });

  it('unmatches and refuses a wrong manual match', async () => {
    const lines = await gql(
      `query($id: ID!) { bankStatementLines(accountId: $id) { id debit credit status matchedJournalLine { id } } }`,
      { id: accountId },
      ctx.owner
    );
    const matched = lines.data!.bankStatementLines.find((l: any) => l.status === 'MATCHED');
    const unmatched = lines.data!.bankStatementLines.find((l: any) => l.status === 'UNMATCHED');

    const un = await gql(
      `mutation($id: ID!) { unmatchStatementLine(lineId: $id) { id status } }`,
      { id: matched.id },
      ctx.owner
    );
    expect(un.data!.unmatchStatementLine.status).toBe('UNMATCHED');

    // The charge line (credit 200) has no ledger line of that amount.
    const wrong = await gql(
      `mutation($input: MatchStatementInput!) { matchStatementLine(input: $input) { id } }`,
      { input: { lineId: unmatched.id, journalLineId: matched.matchedJournalLine.id } },
      ctx.owner
    );
    expect(wrong.errors).toBeDefined();
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { bankAccounts { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.bankAccounts).toHaveLength(0);
  });
});
