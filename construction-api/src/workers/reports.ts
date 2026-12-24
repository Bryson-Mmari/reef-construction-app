import { Context } from '../context.js';
import { prisma } from '../lib/prisma.js';
import { sendMail } from '../lib/mail.js';
import { overviewResolvers } from '../graphql/resolvers/overview.js';

const csvCell = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const addFrequency = (date: Date, frequency: string) => {
  const next = new Date(date);
  if (frequency === 'DAILY') next.setDate(next.getDate() + 1);
  else if (frequency === 'WEEKLY') next.setDate(next.getDate() + 7);
  else next.setMonth(next.getMonth() + 1);
  return next;
};

const makeContext = (schedule: any): Context => ({
  prisma,
  user: {
    userId: schedule.ownerId,
    companyId: schedule.companyId,
    role: 'OWNER',
    companyWide: true,
    projectIds: [],
    clientIds: [],
    assignments: [],
  },
  ability: null,
  superAdmin: null,
  requestInfo: { ip: null, userAgent: 'report-scheduler' },
  res: null,
  cookies: {},
  inTransaction: false,
  mfaPending: false,
});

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
      const dashboard = await overviewResolvers.Query.executiveDashboard(
        null,
        { from: filters.from, to, asOf: to },
        makeContext(schedule),
      ) as any;
      const values: [string, unknown][] = [
        ['Period from', dashboard.from], ['Period to', dashboard.to], ['Currency', dashboard.currency],
        ['Revenue', dashboard.revenue], ['Expenses', dashboard.expenses], ['Gross profit', dashboard.grossProfit],
        ['Cash position', dashboard.cashPosition], ['Receivables', dashboard.receivables], ['Payables', dashboard.payables],
        ['Inventory value', dashboard.inventoryValue], ['Active projects', dashboard.activeProjects],
        ['Open incidents', dashboard.openIncidents], ['Open NCRs', dashboard.openNcrs],
        ['Trial balance difference', dashboard.reconciliation.trialBalanceDifference],
        ['Inventory variance', dashboard.reconciliation.inventoryVariance],
      ];
      const csv = [['Metric', 'Value'], ...values].map((row) => row.map(csvCell).join(',')).join('\r\n');
      await sendMail(
        schedule.recipients.join(', '),
        `${schedule.name} · ${dashboard.to}`,
        `Your scheduled executive dashboard report is attached.\nReporting currency: ${dashboard.currency}.`,
        [{ filename: `${schedule.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${dashboard.to}.csv`, content: csv, contentType: 'text/csv' }],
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
