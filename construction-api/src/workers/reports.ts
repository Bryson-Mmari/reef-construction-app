import { Context } from '../context.js';
import { prisma } from '../lib/prisma.js';
import { sendMail } from '../lib/mail.js';
import { overviewResolvers } from '../graphql/resolvers/overview.js';
import { financeResolvers } from '../graphql/resolvers/finance.js';
import { defineAbilityFor } from '../abilities/defineAbility.js';

const csvCell = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const addFrequency = (date: Date, frequency: string) => {
  const next = new Date(date);
  if (frequency === 'DAILY') next.setDate(next.getDate() + 1);
  else if (frequency === 'WEEKLY') next.setDate(next.getDate() + 7);
  else {
    const day = next.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + 1);
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(day, lastDay));
  }
  return next;
};

const makeContext = (schedule: any): Context => {
  const user = {
    userId: schedule.ownerId,
    companyId: schedule.companyId,
    role: 'OWNER',
    companyWide: true,
    projectIds: [],
    clientIds: [],
    assignments: [],
  };
  return {
  prisma,
  user,
  ability: defineAbilityFor(user),
  superAdmin: null,
  requestInfo: { ip: null, userAgent: 'report-scheduler', idempotencyKey: null },
  res: null,
  cookies: {},
  inTransaction: false,
  mfaPending: false,
  };
};

export const drainReportSchedulesOnce = async (limit = 10) => {
  const due = await prisma.reportSchedule.findMany({
    where: { active: true, nextRunAt: { lte: new Date() } },
    orderBy: { nextRunAt: 'asc' },
    take: Math.min(limit, 50),
  });
  let sent = 0;
  for (const schedule of due) {
    const now = new Date();
    const claimed = await prisma.reportSchedule.updateMany({
      where: { id: schedule.id, active: true, nextRunAt: { lte: now } },
      data: { nextRunAt: addFrequency(schedule.nextRunAt, schedule.frequency), lastRunAt: now },
    });
    if (!claimed.count) continue;

    try {
      const filters = (schedule.filters ?? {}) as { from?: string; to?: string };
      const to = filters.to || now.toISOString().slice(0, 10);
      const from = filters.from || `${to.slice(0, 7)}-01`;
      const ctx = makeContext(schedule);
      let reportDate = to;
      let csvRows: unknown[][];
      if (schedule.template === 'EXECUTIVE_DASHBOARD') {
        const dashboard = await overviewResolvers.Query.executiveDashboard(
          null, { from, to, asOf: to }, ctx,
        ) as any;
        csvRows = [
          ['Metric', 'Value', 'Currency'],
          ['Period from', dashboard.from, ''], ['Period to', dashboard.to, ''], ['Reporting currency', dashboard.currency, ''],
          ['Revenue', dashboard.revenue, dashboard.currency], ['Expenses', dashboard.expenses, dashboard.currency], ['Net profit', dashboard.netProfit, dashboard.currency],
          ['Cash position', dashboard.cashPosition, dashboard.currency], ['Receivables', dashboard.receivables, dashboard.currency], ['Payables', dashboard.payables, dashboard.currency],
          ['Inventory value', dashboard.inventoryValue, dashboard.currency], ['Active projects', dashboard.activeProjects, 'count'],
          ['Open incidents', dashboard.openIncidents, 'count'], ['Open NCRs', dashboard.openNcrs, 'count'],
          ['Trial balance difference', dashboard.reconciliation.trialBalanceDifference, dashboard.currency],
          ['Inventory variance', dashboard.reconciliation.inventoryVariance, dashboard.currency],
          ...dashboard.portfolio.flatMap((project: any) => [
            [`${project.name} · phase`, project.phase, ''], [`${project.name} · health`, project.health, ''],
            [`${project.name} · progress`, project.progressPercent, 'percent'],
            [`${project.name} · contract value`, project.contractValue, dashboard.currency],
            [`${project.name} · certified`, project.certifiedRevenue, dashboard.currency],
            [`${project.name} · period cost`, project.cost, dashboard.currency],
            [`${project.name} · period profit`, project.profit, dashboard.currency],
          ]),
        ];
      } else if (schedule.template === 'TRIAL_BALANCE') {
        const report = await financeResolvers.Query.trialBalance(null, { asOf: to }, ctx) as any;
        csvRows = [
          ['Account code', 'Account name', 'Debit', 'Credit', 'Net'],
          ...report.rows.map((row: any) => [row.account.code, row.account.name, row.debit, row.credit, row.net]),
          ['TOTAL', '', report.totalDebit, report.totalCredit, ''],
        ];
      } else if (schedule.template === 'INCOME_STATEMENT') {
        const report = await financeResolvers.Query.incomeStatement(null, { from, to }, ctx) as any;
        csvRows = [
          ['Section', 'Account code', 'Account name', 'Amount'],
          ...report.revenue.rows.map((row: any) => ['Revenue', row.account.code, row.account.name, row.amount]),
          ['Revenue total', '', '', report.revenue.total],
          ...report.expenses.rows.map((row: any) => ['Expense', row.account.code, row.account.name, row.amount]),
          ['Expense total', '', '', report.expenses.total],
          ['Net profit', '', '', report.netProfit],
        ];
      } else {
        const resolver = schedule.template === 'AR_AGING' ? financeResolvers.Query.arAging : financeResolvers.Query.apAging;
        const report = await resolver(null, { asOf: to }, ctx) as any;
        reportDate = report.asOf;
        csvRows = [
          ['Party', 'Current', '1-30 days', '31-60 days', '61-90 days', 'Over 90 days', 'Total'],
          ...report.rows.map((row: any) => [row.party.name, row.current, row.days1_30, row.days31_60, row.days61_90, row.over90, row.total]),
          ['TOTAL', '', '', '', '', '', report.total],
        ];
      }
      const csv = csvRows.map((row) => row.map(csvCell).join(',')).join('\r\n');
      await sendMail(
        schedule.recipients.join(', '),
        `${schedule.name} · ${reportDate}`,
        `Your scheduled ${schedule.template.toLowerCase().replaceAll('_', ' ')} report is attached.`,
        [{ filename: `${schedule.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${reportDate}.csv`, content: csv, contentType: 'text/csv' }],
      );
      await prisma.reportDelivery.create({
        data: { companyId: schedule.companyId, scheduleId: schedule.id, status: 'SENT', recipients: schedule.recipients },
      });
      sent++;
    } catch (error: any) {
      await prisma.reportDelivery.create({
        data: {
          companyId: schedule.companyId,
          scheduleId: schedule.id,
          status: 'FAILED',
          recipients: schedule.recipients,
          error: String(error?.message ?? error).slice(0, 500),
        },
      });
    }
  }
  return sent;
};

let running = false;
export const startReportScheduleWorker = () => {
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await drainReportSchedulesOnce();
    } catch (error) {
      console.error('scheduled report worker failed:', String((error as any)?.message ?? error).slice(0, 200));
    } finally {
      running = false;
    }
  }, 60_000);
  timer.unref();
  return timer;
};
