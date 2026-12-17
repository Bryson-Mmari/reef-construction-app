import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { withTenant } from '../src/lib/tenant.js';

let ctx: any;

const POST = `mutation($input: PostJournalEntryInput!) {
  postJournalEntry(input: $input) {
    id number status totalDebit totalCredit
    lines { debit credit account { code } }
  }
}`;

beforeAll(async () => {
  const company = await makeCompany('Ledger Co');
  const other = await makeCompany('Other Ledger Co');
  const owner = await makeUser(company.id, 'OWNER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  const legal = await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Ledger HQ', code: 'HQ' },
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
  ctx = { company, other, owner, otherOwner, project, legal, period };
});

const accounts = async () => {
  const res = await gql(`query { accounts(take: 100) { id code } }`, {}, ctx.owner);
  const map: Record<string, string> = {};
  for (const a of res.data!.accounts) map[a.code] = a.id;
  return map;
};

const entry = (debitId: string, creditId: string, amount = '1000') => ({
  date: '2027-03-15',
  description: 'Test entry',
  projectId: ctx.project.id,
  lines: [
    { accountId: debitId, debit: amount },
    { accountId: creditId, credit: amount },
  ],
});

describe('general ledger', () => {
  let cash = '';
  let revenue = '';
  let postedId = '';

  it('seeds a chart of accounts', async () => {
    const map = await accounts();
    expect(map['1000']).toBeTruthy();
    expect(map['4000']).toBeTruthy();
    cash = map['1000'];
    revenue = map['4000'];
  });

  it('posts a balanced entry', async () => {
    const res = await gql(POST, { input: entry(cash, revenue) }, ctx.owner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.postJournalEntry.status).toBe('POSTED');
    expect(res.data!.postJournalEntry.number).toMatch(/^JV-\d{4}$/);
    expect(res.data!.postJournalEntry.totalDebit).toBe('1000');
    expect(res.data!.postJournalEntry.lines).toHaveLength(2);
    postedId = res.data!.postJournalEntry.id;
  });

  it('rejects an unbalanced entry', async () => {
    const res = await gql(
      POST,
      {
        input: {
          date: '2027-03-15',
          lines: [
            { accountId: cash, debit: '1000' },
            { accountId: revenue, credit: '900' },
          ],
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeDefined();
  });

  it('rejects a line with both debit and credit', async () => {
    const res = await gql(
      POST,
      {
        input: {
          date: '2027-03-15',
          lines: [{ accountId: cash, debit: '1000', credit: '1000' }],
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeDefined();
  });

  it('posts a source document only once', async () => {
    const input = { ...entry(cash, revenue), sourceType: 'TEST', sourceId: 'doc-1' };
    expect((await gql(POST, { input }, ctx.owner)).errors).toBeUndefined();
    const again = await gql(POST, { input }, ctx.owner);
    expect(again.errors?.[0].code).toBe('CONFLICT');
  });

  it('reverses an entry and keeps the original', async () => {
    const res = await gql(
      `mutation($id: ID!, $reason: String!) {
        reverseJournalEntry(id: $id, reason: $reason) {
          id number status lines { debit credit }
        }
      }`,
      { id: postedId, reason: 'Wrong account used' },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.reverseJournalEntry.status).toBe('POSTED');
    expect(res.data!.reverseJournalEntry.lines.map((l: any) => l.credit)).toContain('1000');

    const original = await prisma.journalEntry.findUniqueOrThrow({ where: { id: postedId } });
    expect(original.status).toBe('REVERSED');
    expect(original.reversedById).toBe(res.data!.reverseJournalEntry.id);

    const twice = await gql(
      `mutation($id: ID!, $reason: String!) { reverseJournalEntry(id: $id, reason: $reason) { id } }`,
      { id: postedId, reason: 'Again' },
      ctx.owner
    );
    expect(twice.errors).toBeDefined();
  });

  it('a posted entry cannot be changed or deleted', async () => {
    await expect(
      prisma.journalEntry.update({
        where: { id: postedId },
        data: { description: 'edited' },
      })
    ).rejects.toThrow();
    await expect(
      prisma.journalEntry.delete({ where: { id: postedId } })
    ).rejects.toThrow();
  });

  it('refuses a closed period', async () => {
    await gql(
      `mutation($id: ID!, $status: AccountingPeriodStatus!) {
        setPeriodStatus(id: $id, status: $status) { id }
      }`,
      { id: ctx.period.id, status: 'CLOSED' },
      ctx.owner
    );
    const res = await gql(POST, { input: entry(cash, revenue) }, ctx.owner);
    expect(res.errors?.[0].message).toContain('closed');
  });

  it('is tenant isolated, including under RLS', async () => {
    const other = await gql(
      `query($id: ID!) { journalEntry(id: $id) { id } }`,
      { id: postedId },
      ctx.otherOwner
    );
    expect(other.data!.journalEntry).toBeNull();

    const own = await withTenant(prisma, ctx.company.id, (tx) =>
      tx.journalEntry.count()
    );
    expect(own).toBeGreaterThan(0);

    const theirs = await withTenant(prisma, ctx.other.id, (tx) =>
      tx.journalEntry.count()
    );
    expect(theirs).toBe(0);
  });
});
