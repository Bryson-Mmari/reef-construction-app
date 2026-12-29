import { Context } from '../context.js';
import { toDecimal } from '../lib/money.js';

type Summary = {
  modelName: string;
  grainKey: string;
  values: Record<string, string | number | boolean | null>;
};

const money = (v: any) => toDecimal(v ?? 0).toFixed(2);
const qty = (v: any) => toDecimal(v ?? 0).toFixed(6);

const sameNumber = (a: any, b: any) => toDecimal(a ?? 0).sub(toDecimal(b ?? 0)).abs().lte(toDecimal('0.01'));
const sameQty = (a: any, b: any) => toDecimal(a ?? 0).sub(toDecimal(b ?? 0)).abs().lte(toDecimal('0.000001'));

const normalize = (values: any) => {
  if (!values || typeof values !== 'object' || Array.isArray(values)) return {} as Record<string, any>;
  return values as Record<string, any>;
};

const computeFinancialSummary = async (ctx: Context): Promise<Summary[]> => {
  const companyId = ctx.user!.companyId;
  const [lines, accounts, stock, ar, ap, company] = await Promise.all([
    ctx.prisma.journalLine.findMany({
      where: { companyId, entry: { companyId, status: { in: ['POSTED', 'REVERSED'] as any } } },
      select: { debit: true, credit: true, accountId: true },
    }),
    ctx.prisma.account.findMany({ where: { companyId }, select: { id: true, code: true, type: true } }),
    ctx.prisma.stockBalance.aggregate({ where: { companyId }, _sum: { value: true, quantity: true } }),
    ctx.prisma.customerInvoice.findMany({ where: { companyId, status: { in: ['POSTED', 'PARTIALLY_PAID'] as any } }, select: { total: true, paidAmount: true } }),
    ctx.prisma.supplierInvoice.findMany({ where: { companyId, status: { in: ['POSTED', 'PARTIALLY_PAID'] as any } }, select: { total: true, paidAmount: true } }),
    ctx.prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { currency: true } }),
  ]);
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const balanceByCode = new Map<string, any>();
  let debit = toDecimal(0);
  let credit = toDecimal(0);
  let revenue = toDecimal(0);
  let expenses = toDecimal(0);
  for (const line of lines) {
    const d = toDecimal(line.debit ?? 0);
    const c = toDecimal(line.credit ?? 0);
    debit = debit.add(d);
    credit = credit.add(c);
    const account = accountById.get(line.accountId);
    if (!account) continue;
    const prev = toDecimal(balanceByCode.get(account.code) ?? 0);
    balanceByCode.set(account.code, prev.add(d.sub(c)));
    if (account.type === 'REVENUE') revenue = revenue.add(c.sub(d));
    if (account.type === 'EXPENSE') expenses = expenses.add(d.sub(c));
  }
  const arTotal = ar.reduce((sum, row) => sum.add(toDecimal(row.total).sub(toDecimal(row.paidAmount))), toDecimal(0));
  const apTotal = ap.reduce((sum, row) => sum.add(toDecimal(row.total).sub(toDecimal(row.paidAmount))), toDecimal(0));
  const cash = ['1000', '1010', '1020'].reduce((sum, code) => sum.add(toDecimal(balanceByCode.get(code) ?? 0)), toDecimal(0));
  return [{
    modelName: 'rpt_financial_summary',
    grainKey: 'company:all-time',
    values: {
      currency: company.currency,
      totalDebit: money(debit),
      totalCredit: money(credit),
      trialBalanceDifference: money(debit.sub(credit)),
      revenue: money(revenue),
      expenses: money(expenses),
      netProfit: money(revenue.sub(expenses)),
      cashPosition: money(cash),
      receivables: money(arTotal),
      payables: money(apTotal),
      inventoryValue: money(stock._sum.value ?? 0),
      inventoryQuantity: qty(stock._sum.quantity ?? 0),
    },
  }];
};

const computeProjectSummary = async (ctx: Context): Promise<Summary[]> => {
  const companyId = ctx.user!.companyId;
  const projects = await ctx.prisma.project.findMany({
    where: { companyId },
    select: { id: true, name: true, phase: true, totalBudget: true },
    orderBy: { createdAt: 'asc' },
    take: 5000,
  });
  if (projects.length === 0) return [];
  const projectIds = projects.map((p) => p.id);
  const [costs, revenue] = await Promise.all([
    ctx.prisma.journalLine.groupBy({
      by: ['projectId'],
      where: { companyId, projectId: { in: projectIds }, entry: { companyId, status: { in: ['POSTED', 'REVERSED'] as any } }, account: { type: 'EXPENSE' } },
      _sum: { debit: true, credit: true },
    }),
    ctx.prisma.journalLine.groupBy({
      by: ['projectId'],
      where: { companyId, projectId: { in: projectIds }, entry: { companyId, status: { in: ['POSTED', 'REVERSED'] as any } }, account: { type: 'REVENUE' } },
      _sum: { debit: true, credit: true },
    }),
  ]);
  const costByProject = new Map(costs.map((row) => [row.projectId, toDecimal(row._sum.debit ?? 0).sub(toDecimal(row._sum.credit ?? 0))]));
  const revByProject = new Map(revenue.map((row) => [row.projectId, toDecimal(row._sum.credit ?? 0).sub(toDecimal(row._sum.debit ?? 0))]));
  return projects.map((project) => {
    const cost = toDecimal(costByProject.get(project.id) ?? 0);
    const rev = toDecimal(revByProject.get(project.id) ?? 0);
    return {
      modelName: 'rpt_project_summary',
      grainKey: `project:${project.id}`,
      values: {
        projectId: project.id,
        name: project.name,
        phase: String(project.phase),
        budget: money(project.totalBudget ?? 0),
        revenue: money(rev),
        cost: money(cost),
        profit: money(rev.sub(cost)),
      },
    };
  });
};

const computeInventorySummary = async (ctx: Context): Promise<Summary[]> => {
  const companyId = ctx.user!.companyId;
  const rows = await ctx.prisma.stockBalance.groupBy({
    by: ['warehouseId'],
    where: { companyId },
    _sum: { value: true, quantity: true },
  });
  return rows.map((row) => ({
    modelName: 'rpt_inventory_summary',
    grainKey: `warehouse:${row.warehouseId}`,
    values: {
      warehouseId: row.warehouseId,
      stockValue: money(row._sum.value ?? 0),
      stockQuantity: qty(row._sum.quantity ?? 0),
    },
  }));
};

export const computeReadModelSummaries = async (ctx: Context): Promise<Summary[]> => {
  const [financial, projects, inventory] = await Promise.all([
    computeFinancialSummary(ctx),
    computeProjectSummary(ctx),
    computeInventorySummary(ctx),
  ]);
  return [...financial, ...projects, ...inventory];
};

export const refreshCompanyReadModels = async (ctx: Context) => {
  const companyId = ctx.user!.companyId;
  const summaries = await computeReadModelSummaries(ctx);
  const byModel = new Map<string, Summary[]>();
  for (const row of summaries) {
    const list = byModel.get(row.modelName) ?? [];
    list.push(row);
    byModel.set(row.modelName, list);
  }
  const refreshedAt = new Date();
  for (const [modelName, rows] of byModel.entries()) {
    for (const row of rows) {
      await ctx.prisma.reportReadModel.upsert({
        where: { companyId_modelName_grainKey: { companyId, modelName, grainKey: row.grainKey } },
        update: { values: row.values as any, refreshedAt },
        create: { companyId, modelName, grainKey: row.grainKey, values: row.values as any, refreshedAt },
      });
    }
    const keys = rows.map((r) => r.grainKey);
    await ctx.prisma.reportReadModel.deleteMany({
      where: { companyId, modelName, ...(keys.length ? { grainKey: { notIn: keys } } : {}) },
    });
  }
  // If a model had no rows at all, clear it.
  for (const modelName of ['rpt_financial_summary', 'rpt_project_summary', 'rpt_inventory_summary']) {
    if (!byModel.has(modelName)) {
      await ctx.prisma.reportReadModel.deleteMany({ where: { companyId, modelName } });
    }
  }
  const statuses = await Promise.all(['rpt_financial_summary', 'rpt_project_summary', 'rpt_inventory_summary'].map(async (modelName) => {
    const rows = await ctx.prisma.reportReadModel.findMany({ where: { companyId, modelName }, select: { refreshedAt: true } });
    const latest = rows.reduce<Date | null>((acc, r) => !acc || r.refreshedAt > acc ? r.refreshedAt : acc, null);
    return {
      modelName,
      rows: rows.length,
      refreshedAt: (latest ?? refreshedAt).toISOString(),
      driftedRows: 0,
      lastReconciled: true,
    };
  }));
  return statuses;
};

export const ensureReadModelsForKpi = async (ctx: Context) => {
  const companyId = ctx.user!.companyId;
  const existing = await ctx.prisma.reportReadModel.count({
    where: { companyId, modelName: 'rpt_financial_summary' },
  });
  if (existing === 0) {
    await refreshCompanyReadModels(ctx);
  }
};

export const reconcileStoredReadModels = async (ctx: Context) => {
  const companyId = ctx.user!.companyId;
  const expected = await computeReadModelSummaries(ctx);
  const stored = await ctx.prisma.reportReadModel.findMany({
    where: { companyId, modelName: { in: ['rpt_financial_summary', 'rpt_project_summary', 'rpt_inventory_summary'] } },
  });
  const storedMap = new Map(stored.map((row) => [`${row.modelName}::${row.grainKey}`, row]));
  const expectedMap = new Map(expected.map((row) => [`${row.modelName}::${row.grainKey}`, row]));

  let driftedRows = 0;
  let totalBaseline = toDecimal(0);
  let totalCompared = toDecimal(0);
  const details: string[] = [];

  for (const [key, exp] of expectedMap.entries()) {
    const row = storedMap.get(key);
    if (!row) {
      driftedRows++;
      details.push(`missing ${key}`);
      continue;
    }
    const expectedValues = normalize(exp.values);
    const storedValues = normalize(row.values);
    const keys = new Set([...Object.keys(expectedValues), ...Object.keys(storedValues)]);
    let rowDrift = false;
    for (const field of keys) {
      const ev = expectedValues[field];
      const sv = storedValues[field];
      if (typeof ev === 'number' || typeof sv === 'number' || (typeof ev === 'string' && /^-?\d+(\.\d+)?$/.test(ev)) || (typeof sv === 'string' && /^-?\d+(\.\d+)?$/.test(sv))) {
        const isQty = field.toLowerCase().includes('quantity');
        const ok = isQty ? sameQty(ev, sv) : sameNumber(ev, sv);
        if (!ok) {
          rowDrift = true;
          totalBaseline = totalBaseline.add(toDecimal(sv ?? 0));
          totalCompared = totalCompared.add(toDecimal(ev ?? 0));
        }
      } else if ((ev ?? null) !== (sv ?? null)) {
        rowDrift = true;
      }
    }
    if (rowDrift) {
      driftedRows++;
      if (details.length < 10) details.push(`drift ${key}`);
    }
  }

  for (const key of storedMap.keys()) {
    if (!expectedMap.has(key)) {
      driftedRows++;
      if (details.length < 10) details.push(`extra ${key}`);
    }
  }

  return {
    driftedRows,
    detail: details.join('; '),
    totalBaseline: totalBaseline.toFixed(2),
    totalCompared: totalCompared.toFixed(2),
  };
};
