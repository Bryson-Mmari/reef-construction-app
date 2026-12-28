import { beforeAll, describe, expect, it } from 'vitest';
import { gql } from './helpers/server.js';
import { addMember, makeClient, makeCompany, makeProject, makeStage, makeTask, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { drainReportSchedulesOnce } from '../src/workers/reports.js';

let ctx: any;
let accountIds: Record<string, string>;

const post = async (lines: any[], projectId: string) => gql(
  `mutation($input: PostJournalEntryInput!) { postJournalEntry(input: $input) { id status } }`,
  { input: { date: '2027-06-15', projectId, description: 'Reporting KPI source', lines } },
  ctx.owner,
);

beforeAll(async () => {
  const company = await makeCompany('Reporting Co');
  const other = await makeCompany('Other Reporting Co');
  const owner = await makeUser(company.id, 'OWNER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id, { name: 'Weighted progress project' });
  const lateProject = await makeProject(company.id, client.id, { name: 'Late project' });
  const taskFallbackProject = await makeProject(company.id, client.id, { name: 'Task fallback project' });
  const otherClient = await makeClient(other.id);
  const otherProject = await makeProject(other.id, otherClient.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');

  await prisma.project.update({
    where: { id: project.id },
    data: { startDate: new Date('2027-01-01'), endDate: new Date('2027-12-31') },
  });
  await prisma.project.update({
    where: { id: lateProject.id },
    data: { startDate: new Date('2027-01-01'), endDate: new Date('2027-03-31') },
  });
  await prisma.projectActivity.createMany({
    data: [
      { companyId: company.id, projectId: project.id, name: 'High weight complete', weight: 3, progressPct: 100 },
      { companyId: company.id, projectId: project.id, name: 'Low weight pending', weight: 1, progressPct: 0 },
      { companyId: company.id, projectId: lateProject.id, name: 'Late work', weight: 1, progressPct: 60 },
    ],
  });
  const stage = await makeStage(company.id, taskFallbackProject.id, 'Task progress');
  const task1 = await makeTask(company.id, taskFallbackProject.id, stage.id);
  const task2 = await makeTask(company.id, taskFallbackProject.id, stage.id);
  await prisma.task.update({ where: { id: task1.id }, data: { progressPercent: 20 } });
  await prisma.task.update({ where: { id: task2.id }, data: { progressPercent: 60 } });

  const legal = await prisma.legalEntity.create({ data: { companyId: company.id, name: 'Reporting HQ', code: 'HQ' } });
  const year = await prisma.fiscalYear.create({
    data: { companyId: company.id, name: '2027', startDate: new Date('2027-01-01'), endDate: new Date('2027-12-31') },
  });
  await prisma.accountingPeriod.create({
    data: { companyId: company.id, fiscalYearId: year.id, number: 1, startDate: new Date('2027-01-01'), endDate: new Date('2027-12-31') },
  });
  await prisma.currency.create({ data: { companyId: company.id, code: 'TZS', name: 'Tanzanian Shilling', isBase: true } });

  ctx = { company, other, owner, accountant, engineer, otherOwner, project, lateProject, taskFallbackProject, otherProject, legal };
  const accounts = await gql(`query { accounts(take: 100) { id code } }`, {}, owner);
  accountIds = Object.fromEntries(accounts.data!.accounts.map((account: any) => [account.code, account.id]));

  const rev = await post([
    { accountId: accountIds['1000'], debit: '1000' },
    { accountId: accountIds['4000'], credit: '1000' },
  ], project.id);
  const cost = await post([
    { accountId: accountIds['5000'], debit: '400' },
    { accountId: accountIds['1000'], credit: '400' },
  ], project.id);
  const stock = await post([
    { accountId: accountIds['1200'], debit: '300' },
    { accountId: accountIds['1000'], credit: '300' },
  ], project.id);
  expect(rev.errors).toBeUndefined();
  expect(cost.errors).toBeUndefined();
  expect(stock.errors).toBeUndefined();

  const warehouse = await prisma.warehouse.create({ data: { companyId: company.id, code: 'MAIN', name: 'Main store' } });
  const item = await prisma.stockItem.create({ data: { companyId: company.id, sku: 'CEMENT-01', name: 'Cement' } });
  await prisma.stockBalance.create({ data: { companyId: company.id, warehouseId: warehouse.id, itemId: item.id, quantity: '10', value: '300', averageCost: '30' } });
});

describe('Phase 7 reporting', () => {
  it('reconciles executive KPIs with their posted ledger and stock sources', async () => {
    const response = await gql(`query {
      executiveDashboard(from: "2027-06-01", to: "2027-06-30", asOf: "2027-06-30") {
        revenue expenses netProfit cashPosition inventoryValue
        reconciliation { trialBalanceDifference inventoryGlValue inventoryVariance trialBalanceBalanced inventoryBalanced }
        portfolio { projectId progressPercent health cost profit }
      }
    }`, {}, ctx.owner);
    expect(response.errors).toBeUndefined();
    const report = response.data!.executiveDashboard;
    expect(report).toMatchObject({ revenue: '1000', expenses: '400', netProfit: '600', cashPosition: '300', inventoryValue: '300' });
    expect(report.reconciliation).toMatchObject({
      trialBalanceDifference: '0', inventoryGlValue: '300', inventoryVariance: '0',
      trialBalanceBalanced: true, inventoryBalanced: true,
    });
    const weighted = report.portfolio.find((row: any) => row.projectId === ctx.project.id);
    expect(weighted.progressPercent).toBe(75);
    expect(weighted.health).toBe('GREEN');
    const late = report.portfolio.find((row: any) => row.projectId === ctx.lateProject.id);
    expect(late.health).toBe('RED');
    const fallback = report.portfolio.find((row: any) => row.projectId === ctx.taskFallbackProject.id);
    expect(fallback).toMatchObject({ progressPercent: 40, health: 'UNPLANNED' });
  });

  it('enforces financial role access and tenant isolation', async () => {
    const denied = await gql(`query { executiveDashboard { activeProjects } }`, {}, ctx.engineer);
    expect(denied.errors?.[0].code).toBe('FORBIDDEN');

    const other = await gql(`query {
      executiveDashboard { activeProjects revenue portfolio { projectId } reconciliation { trialBalanceBalanced inventoryBalanced } }
      reportSchedules { id }
    }`, {}, ctx.otherOwner);
    expect(other.errors).toBeUndefined();
    expect(other.data!.executiveDashboard).toMatchObject({ activeProjects: 1, revenue: '0' });
    expect(other.data!.executiveDashboard.portfolio.map((row: any) => row.projectId)).toEqual([ctx.otherProject.id]);
    expect(other.data!.reportSchedules).toEqual([]);
  });

  it('schedules and records a tenant-owned finance export delivery', async () => {
    const templates = ['EXECUTIVE_DASHBOARD', 'TRIAL_BALANCE', 'INCOME_STATEMENT', 'AR_AGING', 'AP_AGING'];
    const ids: string[] = [];
    for (const template of templates) {
      const created = await gql(`mutation($input: ReportScheduleInput!) {
        scheduleReport(input: $input) { id template }
      }`, {
        input: {
          name: `${template} schedule`, template, recipients: ['finance@example.com'],
          filters: JSON.stringify({ from: '2027-06-01', to: '2027-06-30' }), frequency: 'MONTHLY', language: 'en',
        },
      }, ctx.accountant);
      expect(created.errors, template).toBeUndefined();
      expect(created.data!.scheduleReport.template).toBe(template);
      ids.push(created.data!.scheduleReport.id);
    }

    const sentCount = await drainReportSchedulesOnce();
    const deliveries = await prisma.reportDelivery.findMany({ where: { scheduleId: { in: ids } } });
    expect(deliveries).toHaveLength(5);
    expect(deliveries.every((delivery) => delivery.status === 'SENT'), JSON.stringify(deliveries)).toBe(true);
    expect(sentCount).toBe(5);
  });
});
