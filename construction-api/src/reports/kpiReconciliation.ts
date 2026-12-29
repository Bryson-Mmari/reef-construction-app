import { GraphQLError } from 'graphql';
import { Context } from '../context.js';
import { toDecimal } from '../lib/money.js';
import { overviewResolvers } from '../graphql/resolvers/overview.js';
import { financeResolvers } from '../graphql/resolvers/finance.js';
import { ensureReadModelsForKpi, reconcileStoredReadModels } from './readModels.js';

type Check = {
  code: string;
  label: string;
  baselineSource: string;
  baselineValue: string;
  comparedSource: string;
  comparedValue: string;
  variance: string;
  tolerance: string;
  reconciled: boolean;
  detail: string | null;
};

const TOL = toDecimal('0.01');

const money = (v: any) => toDecimal(v ?? 0).toFixed(2);

const check = (
  code: string,
  label: string,
  baselineSource: string,
  baselineValue: any,
  comparedSource: string,
  comparedValue: any,
  detail: string | null = null,
  tolerance = TOL,
): Check => {
  const base = toDecimal(baselineValue ?? 0);
  const comp = toDecimal(comparedValue ?? 0);
  const variance = comp.sub(base);
  const reconciled = variance.abs().lte(tolerance);
  return {
    code,
    label,
    baselineSource,
    baselineValue: base.toFixed(2),
    comparedSource,
    comparedValue: comp.toFixed(2),
    variance: variance.toFixed(2),
    tolerance: tolerance.toFixed(2),
    reconciled,
    detail,
  };
};

const parseDate = (value: string | null | undefined, label: string) => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new GraphQLError(`Invalid ${label} date`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return d;
};

const postedLineWhere = (companyId: string, asOf: Date) => ({
  companyId,
  entry: { companyId, status: { in: ['POSTED', 'REVERSED'] as any }, date: { lte: asOf } },
});

export const buildKpiReconciliation = async (
  ctx: Context,
  args: { from?: string | null; to?: string | null; projectId?: string | null },
) => {
  const user = ctx.user;
  if (!user) throw new GraphQLError('Unauthenticated', { extensions: { code: 'UNAUTHENTICATED' } });
  if (!['OWNER', 'ACCOUNTANT'].includes(user.role)) {
    throw new GraphQLError('Only owners and accountants can view financial dashboards', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  const fromDate = parseDate(args.from, 'from');
  const toDate = parseDate(args.to, 'to');
  if (fromDate && toDate && fromDate > toDate) {
    throw new GraphQLError('The start date is after the end date', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (args.projectId) {
    const project = await ctx.prisma.project.findFirst({
      where: { id: args.projectId, companyId: user.companyId },
      select: { id: true },
    });
    if (!project) throw new GraphQLError('Project not found', { extensions: { code: 'NOT_FOUND' } });
  }

  const asOf = toDate ?? new Date();
  const from = fromDate ?? new Date(asOf.getFullYear(), asOf.getMonth(), 1);
  const to = toDate ?? asOf;
  const companyId = user.companyId;

  const [dashboard, trialBalance, periodLines, allLines, accounts, arInvoices, apInvoices, stockBalances, movementAgg, company] = await Promise.all([
    overviewResolvers.Query.executiveDashboard(null, { from: args.from ?? from.toISOString().slice(0, 10), to: args.to ?? to.toISOString().slice(0, 10), asOf: (args.to ?? asOf.toISOString().slice(0, 10)) }, ctx) as Promise<any>,
    financeResolvers.Query.trialBalance(null, { asOf: to.toISOString().slice(0, 10) }, ctx) as Promise<any>,
    ctx.prisma.journalLine.groupBy({
      by: ['accountId'],
      where: {
        companyId,
        entry: { companyId, status: { in: ['POSTED', 'REVERSED'] as any }, date: { gte: from, lte: to } },
      },
      _sum: { debit: true, credit: true },
    }),
    ctx.prisma.journalLine.groupBy({
      by: ['accountId'],
      where: postedLineWhere(companyId, asOf),
      _sum: { debit: true, credit: true },
    }),
    ctx.prisma.account.findMany({ where: { companyId }, select: { id: true, code: true, type: true } }),
    ctx.prisma.customerInvoice.findMany({
      where: { companyId, status: { in: ['POSTED', 'PARTIALLY_PAID'] as any } },
      select: { total: true, paidAmount: true },
    }),
    ctx.prisma.supplierInvoice.findMany({
      where: { companyId, status: { in: ['POSTED', 'PARTIALLY_PAID'] as any } },
      select: { total: true, paidAmount: true },
    }),
    ctx.prisma.stockBalance.aggregate({ where: { companyId }, _sum: { value: true, quantity: true } }),
    ctx.prisma.stockMovement.aggregate({ where: { companyId }, _sum: { value: true, quantity: true } }),
    ctx.prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { currency: true } }),
  ]);

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const balanceByCode = new Map<string, any>();
  let rawDebit = toDecimal(0);
  let rawCredit = toDecimal(0);
  for (const line of allLines) {
    const debit = toDecimal(line._sum.debit ?? 0);
    const credit = toDecimal(line._sum.credit ?? 0);
    rawDebit = rawDebit.add(debit);
    rawCredit = rawCredit.add(credit);
    const account = accountById.get(line.accountId);
    if (account) {
      const prev = toDecimal(balanceByCode.get(account.code) ?? 0);
      balanceByCode.set(account.code, prev.add(debit.sub(credit)));
    }
  }

  let glRevenue = toDecimal(0);
  let glExpenses = toDecimal(0);
  for (const line of periodLines) {
    const account = accountById.get(line.accountId);
    if (!account) continue;
    const debit = toDecimal(line._sum.debit ?? 0);
    const credit = toDecimal(line._sum.credit ?? 0);
    if (account.type === 'REVENUE') glRevenue = glRevenue.add(credit.sub(debit));
    if (account.type === 'EXPENSE') glExpenses = glExpenses.add(debit.sub(credit));
  }
  const glNetIncome = glRevenue.sub(glExpenses);

  const outstanding = (rows: { total: any; paidAmount: any }[]) =>
    rows.reduce((sum, row) => sum.add(toDecimal(row.total).sub(toDecimal(row.paidAmount))), toDecimal(0));

  const arSubledger = outstanding(arInvoices);
  const apSubledger = outstanding(apInvoices);
  const cashCodes = ['1000', '1010', '1020'];
  const glCash = cashCodes.reduce((sum, code) => sum.add(toDecimal(balanceByCode.get(code) ?? 0)), toDecimal(0));
  const glAr = toDecimal(balanceByCode.get('1100') ?? 0);
  const glAp = toDecimal(balanceByCode.get('2000') ?? 0);
  const glInventory = toDecimal(balanceByCode.get('1200') ?? 0);
  const stockBalanceValue = toDecimal(stockBalances._sum.value ?? 0);
  const stockBalanceQty = toDecimal(stockBalances._sum.quantity ?? 0);
  const movementValue = toDecimal(movementAgg._sum.value ?? 0);
  const movementQty = toDecimal(movementAgg._sum.quantity ?? 0);

  const checks: Check[] = [];
  checks.push(check(
    'TRIAL_BALANCE_BALANCED',
    'Trial balance debits equal credits',
    'finance.trialBalance.totalDebit',
    trialBalance.totalDebit,
    'finance.trialBalance.totalCredit',
    trialBalance.totalCredit,
    'Independent totals from trial balance resolver for the same as-of date.',
  ));
  checks.push(check(
    'JOURNAL_LINES_BALANCED',
    'Posted journal lines debits equal credits',
    'journalLine.sum(debit) posted/reversed',
    rawDebit,
    'journalLine.sum(credit) posted/reversed',
    rawCredit,
    'Raw journal line aggregate over posted and reversed entries.',
  ));
  checks.push(check(
    'EXECUTIVE_REVENUE_VS_GL',
    'Executive dashboard revenue matches GL revenue',
    'executiveDashboard.revenue',
    dashboard.revenue,
    'gl.revenue(period posted lines)',
    glRevenue,
    `Period ${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}.`,
  ));
  checks.push(check(
    'EXECUTIVE_EXPENSES_VS_GL',
    'Executive dashboard expenses match GL expenses',
    'executiveDashboard.expenses',
    dashboard.expenses,
    'gl.expenses(period posted lines)',
    glExpenses,
    `Period ${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}.`,
  ));
  checks.push(check(
    'EXECUTIVE_NET_INCOME_VS_GL',
    'Executive dashboard net profit matches GL net income',
    'executiveDashboard.netProfit',
    dashboard.netProfit,
    'gl.revenue-expenses(period)',
    glNetIncome,
    'Net income computed from posted journal lines by account type.',
  ));
  checks.push(check(
    'DASHBOARD_CASH_VS_GL',
    'Executive dashboard cash matches GL cash accounts',
    'executiveDashboard.cashPosition',
    dashboard.cashPosition,
    'gl.accounts(1000,1010,1020).balance',
    glCash,
    'Cash uses signed posted balance for cash/bank/mobile money accounts.',
  ));
  checks.push(check(
    'AR_CONTROL_VS_SUBLEDGER',
    'AR control account matches customer invoice subledger',
    'gl.account(1100).balance',
    glAr,
    'customerInvoice.total-paidAmount(posted/partially paid)',
    arSubledger,
    `Dashboard receivables: ${money(dashboard.receivables)} ${company.currency}.`,
  ));
  checks.push(check(
    'AP_CONTROL_VS_SUBLEDGER',
    'AP control account matches supplier invoice subledger',
    'gl.account(2000).balance',
    glAp,
    'supplierInvoice.total-paidAmount(posted/partially paid)',
    apSubledger,
    `Dashboard payables: ${money(dashboard.payables)} ${company.currency}.`,
  ));
  checks.push(check(
    'STOCK_SUBLEDGER_VALUE',
    'Stock balance cache matches stock movement ledger value',
    'stockBalance.sum(value)',
    stockBalanceValue,
    'stockMovement.sum(signed value)',
    movementValue,
    'Detects stock balance cache drift versus signed movement ledger.',
  ));
  checks.push(check(
    'STOCK_SUBLEDGER_QTY',
    'Stock balance cache matches stock movement ledger quantity',
    'stockBalance.sum(quantity)',
    stockBalanceQty,
    'stockMovement.sum(signed quantity)',
    movementQty,
    'Exact quantity invariant across stock balance and movement ledger.',
  ));
  checks.push(check(
    'DASHBOARD_INVENTORY_VS_STOCK_LEDGER',
    'Executive dashboard inventory matches stock balance ledger',
    'executiveDashboard.inventoryValue',
    dashboard.inventoryValue,
    'stockBalance.sum(value)',
    stockBalanceValue,
    'Dashboard inventory is computed from stock balances.',
  ));
  checks.push(check(
    'DASHBOARD_INVENTORY_GL_VS_TRIAL_BALANCE',
    'Executive dashboard inventory GL matches GL account 1200',
    'executiveDashboard.reconciliation.inventoryGlValue',
    dashboard.reconciliation.inventoryGlValue,
    'gl.account(1200).balance',
    glInventory,
    `Dashboard inventory variance: ${money(dashboard.reconciliation.inventoryVariance)}.`,
  ));

  // Read model drift check: populate only when company has no financial summary rows.
  await ensureReadModelsForKpi(ctx);
  const drift = await reconcileStoredReadModels(ctx);
  checks.push(check(
    'READ_MODEL_FINANCIAL_DRIFT',
    'Stored report read models match live source totals',
    'reportReadModel.storedValues',
    drift.totalBaseline,
    'reportReadModel.recomputedValues',
    drift.totalCompared,
    drift.driftedRows > 0
      ? `Drifted rows: ${drift.driftedRows}. ${drift.detail}`
      : 'No read-model drift detected.',
  ));

  return {
    companyId,
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
    generatedAt: new Date().toISOString(),
    reconciled: checks.every((c) => c.reconciled),
    checks,
  };
};
