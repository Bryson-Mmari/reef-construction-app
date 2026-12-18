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
let expenseAccount = '';
let cashAccount = '';

beforeAll(async () => {
  const company = await makeCompany('Cost Co');
  const other = await makeCompany('Other Cost Co');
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
  await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Cost HQ', code: 'HQ' },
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
  ctx = { company, other, owner, engineer, accountant, worker, otherOwner, project };

  const chart = await gql(`query { accounts(take: 100) { id code } }`, {}, owner);
  const map: Record<string, string> = {};
  for (const a of chart.data!.accounts) map[a.code] = a.id;
  expenseAccount = map['5000'];
  cashAccount = map['1000'];
});

describe('cost control', () => {
  let codeId = '';
  let commitmentId = '';

  it('creates a cost code and a budget line against it', async () => {
    const code = await gql(
      `mutation($input: CostCodeInput!) { createCostCode(input: $input) { id code } }`,
      { input: { code: '01', name: 'Materials' } },
      ctx.owner
    );
    expect(code.errors).toBeUndefined();
    codeId = code.data!.createCostCode.id;

    const dup = await gql(
      `mutation($input: CostCodeInput!) { createCostCode(input: $input) { id } }`,
      { input: { code: '01', name: 'Again' } },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');

    const budget = await gql(
      `mutation($input: BudgetLineInput!) { createBudgetLine(input: $input) { id costCodeId } }`,
      { input: { projectId: ctx.project.id, costCodeId: codeId, category: 'Materials', plannedAmount: '1000000' } },
      ctx.owner
    );
    expect(budget.errors).toBeUndefined();
    expect(budget.data!.createBudgetLine.costCodeId).toBe(codeId);
  });

  it('adds a commitment', async () => {
    const res = await gql(
      `mutation($input: CostCommitmentInput!) { addCostCommitment(input: $input) { id amount } }`,
      { input: { projectId: ctx.project.id, costCodeId: codeId, description: 'Cement order', amount: '300000' } },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    commitmentId = res.data!.addCostCommitment.id;
  });

  it('counts ledger and expense actuals, commitments and forecast', async () => {
    const entry = await gql(
      `mutation($input: PostJournalEntryInput!) { postJournalEntry(input: $input) { id } }`,
      {
        input: {
          date: '2027-02-01',
          projectId: ctx.project.id,
          lines: [
            { accountId: expenseAccount, debit: '200000' },
            { accountId: cashAccount, credit: '200000' },
          ],
        },
      },
      ctx.owner
    );
    expect(entry.errors).toBeUndefined();

    const expense = await gql(
      `mutation($input: ExpenseInput!) { addExpense(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, amount: '100000', description: 'Fuel', spentOn: '2027-02-02' } },
      ctx.owner
    );
    expect(expense.errors).toBeUndefined();

    const forecast = await gql(
      `mutation($input: CostForecastInput!) { setCostForecast(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, costToComplete: '400000', note: 'Remaining work' } },
      ctx.owner
    );
    expect(forecast.errors).toBeUndefined();

    const report = await gql(
      `query($id: ID!) {
        projectCostReport(projectId: $id) {
          budget committed actual ledgerActual expenseActual forecast eac variance utilizationPct
          rows { budget committed costCode { code } }
        }
      }`,
      { id: ctx.project.id },
      ctx.accountant
    );
    expect(report.errors).toBeUndefined();
    const r = report.data!.projectCostReport;
    expect(r.budget).toBe('1000000');
    expect(r.committed).toBe('300000');
    expect(r.ledgerActual).toBe('200000');
    expect(r.expenseActual).toBe('100000');
    expect(r.actual).toBe('300000');
    expect(r.forecast).toBe('400000');
    expect(r.eac).toBe('1000000');
    expect(r.variance).toBe('0');
    expect(r.utilizationPct).toBe('60.00');
    expect(r.rows[0].costCode.code).toBe('01');
  });

  it('closing a commitment frees the money', async () => {
    await gql(`mutation($id: ID!) { closeCostCommitment(id: $id) { id } }`, { id: commitmentId }, ctx.owner);
    const report = await gql(`query($id: ID!) { projectCostReport(projectId: $id) { committed eac variance } }`, { id: ctx.project.id }, ctx.owner);
    expect(report.data!.projectCostReport.committed).toBe('0');
    expect(report.data!.projectCostReport.eac).toBe('700000');
    expect(report.data!.projectCostReport.variance).toBe('300000');
  });

  it('keeps the report from workers and other companies', async () => {
    const worker = await gql(`query($id: ID!) { projectCostReport(projectId: $id) { budget } }`, { id: ctx.project.id }, ctx.worker);
    expect(worker.errors?.[0].code).toBe('FORBIDDEN');
    const other = await gql(`query($id: ID!) { projectCostReport(projectId: $id) { budget } }`, { id: ctx.project.id }, ctx.otherOwner);
    expect(other.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('refuses a parent loop in cost codes', async () => {
    const child = await gql(
      `mutation($input: CostCodeInput!) { createCostCode(input: $input) { id } }`,
      { input: { code: '01.1', name: 'Cement', parentId: codeId } },
      ctx.owner
    );
    const loop = await gql(
      `mutation($id: ID!, $input: CostCodeUpdateInput!) { updateCostCode(id: $id, input: $input) { id } }`,
      { id: codeId, input: { parentId: child.data!.createCostCode.id } },
      ctx.owner
    );
    expect(loop.errors).toBeDefined();
  });
});
