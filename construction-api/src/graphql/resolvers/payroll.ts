import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { postEntry } from '../../lib/posting.js';
import { ensureChart } from '../../lib/accounts.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ACCOUNTANT'];

const generateInput = z.object({
  periodStart: dateString,
  periodEnd: dateString,
  overtimeMultiplier: z.string().regex(/^\d+(\.\d{1,2})?$/).optional().nullable(),
});

const payslipUpdate = z.object({
  allowancesAmount: moneyString.optional().nullable(),
  deductionsAmount: moneyString.optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

const idInput = z.object({ id: z.string().uuid() });

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!WRITERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

const quote = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Payslip gross and net from its parts; the run totals from its payslips.
const recalcPayslipAndRun = async (tx: any, payslipId: string) => {
  const p = await tx.payslip.findUniqueOrThrow({ where: { id: payslipId } });
  const gross = p.basicAmount.add(p.overtimeAmount).add(p.allowancesAmount);
  const net = gross.sub(p.deductionsAmount);
  if (net.lt(0)) throw new GraphQLError('Deductions are more than the gross pay');
  const updated = await tx.payslip.update({
    where: { id: p.id },
    data: { grossAmount: gross, netAmount: net },
  });

  const sums = await tx.payslip.aggregate({
    where: { payrollRunId: p.payrollRunId },
    _sum: { grossAmount: true, deductionsAmount: true, netAmount: true },
  });
  await tx.payrollRun.update({
    where: { id: p.payrollRunId },
    data: {
      totalGross: sums._sum.grossAmount ?? toDecimal(0),
      totalDeductions: sums._sum.deductionsAmount ?? toDecimal(0),
      totalNet: sums._sum.netAmount ?? toDecimal(0),
    },
  });
  return updated;
};

export const payrollResolvers = {
  Query: {
    payrollRuns: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      return ctx.prisma.payrollRun.findMany({
        where: { companyId: ctx.user!.companyId },
        orderBy: { periodEnd: 'desc' },
        ...page(args),
      });
    },

    payrollRun: async (_: unknown, { id }: any, ctx: Context) => {
      reader(ctx);
      if (!id) throw new GraphQLError('An id is required');
      return ctx.prisma.payrollRun.findFirst({ where: { id, companyId: ctx.user!.companyId } });
    },

    payrollCsv: async (_: unknown, { payrollRunId }: any, ctx: Context) => {
      reader(ctx);
      const run = await ctx.prisma.payrollRun.findFirst({
        where: { id: payrollRunId, companyId: ctx.user!.companyId },
      });
      if (!run) throw new GraphQLError('Payroll run not found');
      const slips = await ctx.prisma.payslip.findMany({
        where: { payrollRunId: run.id },
        include: { employee: true },
        orderBy: { employee: { firstName: 'asc' } },
      });
      const header = 'employee_no,first_name,last_name,hours,overtime_hours,basic,overtime,allowances,deductions,gross,net';
      const rows = slips.map((p) =>
        [
          p.employee.employeeNo,
          p.employee.firstName,
          p.employee.lastName,
          p.hours.toString(),
          p.overtimeHours.toString(),
          p.basicAmount.toString(),
          p.overtimeAmount.toString(),
          p.allowancesAmount.toString(),
          p.deductionsAmount.toString(),
          p.grossAmount.toString(),
          p.netAmount.toString(),
        ].map(quote).join(',')
      );
      return [header, ...rows].join('\\n');
    },
  },

  Mutation: {
    generatePayrollRun: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(generateInput, input);
      const start = new Date(data.periodStart);
      const end = new Date(data.periodEnd);
      if (start > end) throw new GraphQLError('The period end is before its start');
      const multiplier = toDecimal(data.overtimeMultiplier ?? '1.5');

      const existing = await ctx.prisma.payrollRun.findFirst({
        where: { companyId: user.companyId, periodStart: start, periodEnd: end },
      });
      if (existing) {
        throw new GraphQLError('A payroll run already exists for this period', {
          extensions: { code: 'CONFLICT' },
        });
      }

      // Only approved timesheets fully inside the period.
      const sheets = await ctx.prisma.timesheet.findMany({
        where: {
          companyId: user.companyId,
          status: 'APPROVED',
          periodStart: { gte: start },
          periodEnd: { lte: end },
        },
        include: { employee: true },
      });
      if (sheets.length === 0) {
        throw new GraphQLError('No approved timesheets in this period');
      }

      const byEmployee = new Map<string, { hours: any; overtime: any; hourly: any }>();
      for (const t of sheets) {
        const row =
          byEmployee.get(t.employeeId) ?? {
            hours: toDecimal(0),
            overtime: toDecimal(0),
            hourly: t.employee.hourlyRate ?? toDecimal(0),
          };
        row.hours = row.hours.add(t.totalHours);
        row.overtime = row.overtime.add(t.overtimeHours);
        byEmployee.set(t.employeeId, row);
      }

      return withTx(ctx, async (tx) => {
        const run = await tx.payrollRun.create({
          data: {
            companyId: user.companyId,
            periodStart: start,
            periodEnd: end,
            createdById: user.userId,
          },
        });

        for (const [employeeId, row] of byEmployee) {
          const basic = row.hours.mul(row.hourly);
          const overtime = row.overtime.mul(row.hourly).mul(multiplier);
          const gross = basic.add(overtime);
          const payslip = await tx.payslip.create({
            data: {
              companyId: user.companyId,
              payrollRunId: run.id,
              employeeId,
              hours: row.hours,
              overtimeHours: row.overtime,
              basicAmount: basic,
              overtimeAmount: overtime,
              grossAmount: gross,
              netAmount: gross,
            },
          });
          await recalcPayslipAndRun(tx, payslip.id);
        }

        return tx.payrollRun.findUniqueOrThrow({ where: { id: run.id } });
      });
    },

    updatePayslip: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(payslipUpdate, input);
      const payslip = await ctx.prisma.payslip.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!payslip) throw new GraphQLError('Payslip not found');
      const run = await ctx.prisma.payrollRun.findUniqueOrThrow({
        where: { id: payslip.payrollRunId },
      });
      if (run.status !== 'DRAFT') throw new GraphQLError('This payroll was already approved');

      return withTx(ctx, async (tx) => {
        await tx.payslip.update({
          where: { id: payslip.id },
          data: {
            ...(data.allowancesAmount !== undefined
              ? { allowancesAmount: data.allowancesAmount ? toDecimal(data.allowancesAmount) : toDecimal(0) }
              : {}),
            ...(data.deductionsAmount !== undefined
              ? { deductionsAmount: data.deductionsAmount ? toDecimal(data.deductionsAmount) : toDecimal(0) }
              : {}),
            ...(data.note !== undefined ? { note: data.note } : {}),
          },
        });
        return recalcPayslipAndRun(tx, payslip.id);
      });
    },

    approvePayrollRun: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const run = await ctx.prisma.payrollRun.findFirst({
        where: { id, companyId: user.companyId },
        include: { payslips: true },
      });
      if (!run) throw new GraphQLError('Payroll run not found');
      if (run.status !== 'DRAFT') throw new GraphQLError('This payroll is not a draft');
      if (run.payslips.length === 0) throw new GraphQLError('This payroll has no payslips');
      if (run.totalGross.lte(0)) throw new GraphQLError('The gross pay is zero');

      return ctx.prisma.payrollRun.update({
        where: { id },
        data: { status: 'APPROVED', approvedById: user.userId, approvedAt: new Date() },
      });
    },

    postPayrollRun: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const run = await ctx.prisma.payrollRun.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!run) throw new GraphQLError('Payroll run not found');
      if (run.status !== 'APPROVED') {
        throw new GraphQLError('Approve the payroll before posting it');
      }

      return withTx(ctx, async (tx) => {
        const acc = await ensureChart(tx, user.companyId).then(() =>
          tx.account.findMany({
            where: {
              companyId: user.companyId,
              code: { in: ['5200', '2400', '2500'] },
            },
          })
        );
        const by = new Map(acc.map((a: any) => [a.code, a]));
        for (const code of ['5200', '2400']) {
          if (!by.get(code)) throw new GraphQLError(`The chart is missing account ${code}`);
        }
        const legal = await tx.legalEntity.findFirst({
          where: { companyId: user.companyId },
          orderBy: { createdAt: 'asc' },
        });
        if (!legal) throw new GraphQLError('Create a legal entity first');

        const lines: any[] = [
          { accountId: by.get('5200')!.id, debit: run.totalGross, credit: toDecimal(0) },
          { accountId: by.get('2400')!.id, debit: toDecimal(0), credit: run.totalNet },
        ];
        if (run.totalDeductions.gt(0)) {
          lines.push({
            accountId: (by.get('2500') ?? by.get('2400'))!.id,
            debit: toDecimal(0),
            credit: run.totalDeductions,
          });
        }

        const entry = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId: legal.id,
          date: run.periodEnd,
          description: `Payroll ${run.periodStart.toISOString().slice(0, 10)} to ${run.periodEnd.toISOString().slice(0, 10)}`,
          lines,
          sourceType: 'PAYROLL_RUN',
          sourceId: run.id,
        });

        return tx.payrollRun.update({
          where: { id: run.id },
          data: { status: 'POSTED', postedAt: new Date(), journalEntryId: entry.id },
        });
      });
    },
  },

  PayrollRun: {
    periodStart: (r: any) => isoDate(r.periodStart),
    periodEnd: (r: any) => isoDate(r.periodEnd),
    totalGross: (r: any) => r.totalGross.toString(),
    totalDeductions: (r: any) => r.totalDeductions.toString(),
    totalNet: (r: any) => r.totalNet.toString(),
    approvedAt: (r: any) => r.approvedAt?.toISOString() ?? null,
    postedAt: (r: any) => r.postedAt?.toISOString() ?? null,
    createdAt: (r: any) => r.createdAt.toISOString(),
    payslips: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.payslip.findMany({ where: { payrollRunId: r.id } }),
  },

  Payslip: {
    hours: (p: any) => p.hours.toString(),
    overtimeHours: (p: any) => p.overtimeHours.toString(),
    basicAmount: (p: any) => p.basicAmount.toString(),
    overtimeAmount: (p: any) => p.overtimeAmount.toString(),
    allowancesAmount: (p: any) => p.allowancesAmount.toString(),
    deductionsAmount: (p: any) => p.deductionsAmount.toString(),
    grossAmount: (p: any) => p.grossAmount.toString(),
    netAmount: (p: any) => p.netAmount.toString(),
    employee: (p: any, _: unknown, ctx: Context) =>
      ctx.prisma.employee.findUniqueOrThrow({ where: { id: p.employeeId } }),
  },
};
