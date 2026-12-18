import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { ensureChart } from '../../lib/accounts.js';
import { recordActivity } from '../../lib/activity.js';
import { page } from '../../lib/pagination.js';
import { loadProject } from '../../lib/projectAccess.js';
import { postEntry } from '../../lib/posting.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ACCOUNTANT'];

const accountInput = z.object({
  code: z.string().regex(/^[0-9A-Z.-]{2,20}$/, 'use a short code such as 5100'),
  name: z.string().min(2).max(200),
  type: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE']),
  normalBalance: z.enum(['DEBIT', 'CREDIT']).optional(),
  parentId: z.string().uuid().optional().nullable(),
  isControl: z.boolean().optional(),
  legalEntityId: z.string().uuid().optional().nullable(),
});

const accountUpdate = z.object({
  name: z.string().min(2).max(200).optional(),
  parentId: z.string().uuid().optional().nullable(),
  isControl: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const journalLine = z.object({
  accountId: z.string().uuid(),
  projectId: z.string().uuid().optional().nullable(),
  debit: moneyString.optional().nullable(),
  credit: moneyString.optional().nullable(),
  description: z.string().max(500).optional().nullable(),
});

const journalInput = z.object({
  date: dateString,
  description: z.string().max(500).optional().nullable(),
  legalEntityId: z.string().uuid().optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
  exchangeRate: z
    .string()
    .regex(/^\d+(\.\d{1,8})?$/, 'enter a valid rate')
    .optional()
    .nullable(),
  projectId: z.string().uuid().optional().nullable(),
  sourceType: z.string().max(50).optional().nullable(),
  sourceId: z.string().max(100).optional().nullable(),
  lines: z.array(journalLine).min(1).max(100),
});

const reverseInput = z.object({
  id: z.string().uuid(),
  reason: z.string().min(3).max(500),
  date: dateString.optional().nullable(),
});

const STATEMENT_READERS = ['OWNER', 'ACCOUNTANT'];

const statementReader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!STATEMENT_READERS.includes(user.role)) throw forbid();
  return user;
};

// Sums debit/credit per account for posted entries (reversed originals still
// count: their reversal offsets them).
const postedLines = async (
  ctx: Context,
  companyId: string,
  from?: Date,
  to?: Date
) =>
  ctx.prisma.journalLine.groupBy({
    by: ['accountId'],
    where: {
      companyId,
      entry: {
        companyId,
        status: { in: ['POSTED', 'REVERSED'] },
        ...(from || to
          ? {
              date: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
    },
    _sum: { debit: true, credit: true },
  });

const accountsFor = async (ctx: Context, companyId: string, rows: any[]) => {
  const accounts = await ctx.prisma.account.findMany({
    where: { companyId, id: { in: rows.map((r) => r.accountId) } },
    orderBy: { code: 'asc' },
  });
  const map = new Map(accounts.map((a) => [a.id, a]));
  return rows
    .map((r) => ({ row: r, account: map.get(r.accountId) }))
    .filter((x) => x.account)
    .sort((a, b) => a.account!.code.localeCompare(b.account!.code));
};

const dateArg = (value: string | null | undefined, fallback: Date) => {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new GraphQLError('Invalid date');
  return d;
};

// Outstanding invoice amounts by how long they have been due.
const aging = async (
  ctx: Context,
  companyId: string,
  kind: 'customer' | 'supplier',
  asOf: Date
) => {
  const invoices: any[] =
    kind === 'customer'
      ? await ctx.prisma.customerInvoice.findMany({
          where: { companyId, status: { in: ['POSTED', 'PARTIALLY_PAID'] } },
          include: { client: { select: { id: true, name: true } } },
        })
      : await ctx.prisma.supplierInvoice.findMany({
          where: { companyId, status: { in: ['POSTED', 'PARTIALLY_PAID'] } },
          include: { supplier: { select: { id: true, name: true } } },
        });

  const buckets: Record<string, { party: any; current: any; d1_30: any; d31_60: any; d61_90: any; over90: any; total: any }> = {};
  for (const inv of invoices) {
    const outstanding = inv.total.sub(inv.paidAmount);
    if (outstanding.lte(0)) continue;
    const party = kind === 'customer' ? inv.client : inv.supplier;
    const due = inv.dueDate ?? inv.invoiceDate;
    const days = Math.floor((asOf.getTime() - due.getTime()) / 86_400_000);

    const row =
      buckets[party.id] ??
      (buckets[party.id] = {
        party,
        current: toDecimal(0),
        d1_30: toDecimal(0),
        d31_60: toDecimal(0),
        d61_90: toDecimal(0),
        over90: toDecimal(0),
        total: toDecimal(0),
      });
    if (days <= 0) row.current = row.current.add(outstanding);
    else if (days <= 30) row.d1_30 = row.d1_30.add(outstanding);
    else if (days <= 60) row.d31_60 = row.d31_60.add(outstanding);
    else if (days <= 90) row.d61_90 = row.d61_90.add(outstanding);
    else row.over90 = row.over90.add(outstanding);
    row.total = row.total.add(outstanding);
  }

  const rows = Object.values(buckets).sort((a, b) => b.total.cmp(a.total));
  const total = rows.reduce((s, r) => s.add(r.total), toDecimal(0));
  return {
    asOf: asOf.toISOString().slice(0, 10),
    total: total.toString(),
    rows: rows.map((r) => ({
      party: r.party,
      current: r.current.toString(),
      days1_30: r.d1_30.toString(),
      days31_60: r.d31_60.toString(),
      days61_90: r.d61_90.toString(),
      over90: r.over90.toString(),
      total: r.total.toString(),
    })),
  };
};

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

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

const normalFor = (type: string) =>
  ['ASSET', 'EXPENSE'].includes(type) ? 'DEBIT' : 'CREDIT';

// Shared by manual entries and opening balances.
const postFromInput = async (
  ctx: Context,
  input: any,
  source: 'MANUAL' | 'OPENING'
) => {
  const user = writer(ctx);
  const data = parseInput(journalInput, input);

  const lines = data.lines.map((l) => {
    const debit = toDecimal(l.debit ?? '0');
    const credit = toDecimal(l.credit ?? '0');
    if (debit.gt(0) === credit.gt(0)) {
      throw new GraphQLError('Each line needs a debit or a credit, not both', {
        extensions: { code: 'BAD_REQUEST' },
      });
    }
    return {
      accountId: l.accountId,
      projectId: l.projectId ?? null,
      debit,
      credit,
      description: l.description ?? null,
    };
  });

  const date = new Date(data.date);
  if (Number.isNaN(date.getTime())) {
    throw new GraphQLError('Invalid date', { extensions: { code: 'BAD_REQUEST' } });
  }

  if (data.projectId) {
    const project = await ctx.prisma.project.findFirst({
      where: { id: data.projectId, companyId: user.companyId },
    });
    if (!project) throw new GraphQLError('Project not found');
  }

  return withTx(ctx, async (tx) => {
    const legalEntity = data.legalEntityId
      ? await tx.legalEntity.findFirst({
          where: { id: data.legalEntityId, companyId: user.companyId },
        })
      : await tx.legalEntity.findFirst({
          where: { companyId: user.companyId },
          orderBy: { createdAt: 'asc' },
        });
    if (!legalEntity) throw new GraphQLError('Create a legal entity first');

    const currency = data.currencyId
      ? await tx.currency.findFirst({
          where: { id: data.currencyId, companyId: user.companyId },
        })
      : await tx.currency.findFirst({
          where: { companyId: user.companyId, isBase: true },
        });

    // Opening balances are entered once per legal entity.
    if (source === 'OPENING') {
      const existing = await tx.journalSource.findFirst({
        where: {
          companyId: user.companyId,
          sourceType: 'OPENING',
          sourceId: legalEntity.id,
        },
      });
      if (existing) {
        throw new GraphQLError('The opening balance was already posted', {
          extensions: { code: 'CONFLICT' },
        });
      }
    }

    const posted = await postEntry(tx, {
      companyId: user.companyId,
      userId: user.userId,
      legalEntityId: legalEntity.id,
      currencyId: currency?.id ?? null,
      date,
      description:
        source === 'OPENING'
          ? `Opening balance${data.description ? `: ${data.description}` : ''}`
          : data.description ?? null,
      lines,
      sourceType: source === 'OPENING' ? 'OPENING' : data.sourceType ?? null,
      sourceId: source === 'OPENING' ? legalEntity.id : data.sourceId ?? null,
      projectId: data.projectId ?? null,
      exchangeRate: data.exchangeRate ? toDecimal(data.exchangeRate) : undefined,
    });

    await recordActivity(ctx, {
      action:
        source === 'OPENING'
          ? 'finance.opening_balance.posted'
          : 'finance.journal.posted',
      entityType: 'JournalEntry',
      entityId: posted.id,
      projectId: data.projectId ?? undefined,
      legalEntityId: legalEntity.id,
      after: {
        number: posted.number,
        totalDebit: posted.totalDebit.toString(),
        totalCredit: posted.totalCredit.toString(),
      },
      reason: data.description ?? undefined,
    });

    return posted;
  });
};

export const financeResolvers = {
  Query: {
    accounts: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      await ensureChart(ctx.prisma, user.companyId);
      return ctx.prisma.account.findMany({
        where: { companyId: user.companyId },
        orderBy: { code: 'asc' },
        ...page(args),
      });
    },

    journalEntries: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const { periodId, projectId } = args ?? {};
      return ctx.prisma.journalEntry.findMany({
        where: {
          companyId: user.companyId,
          ...(periodId ? { periodId } : {}),
          ...(projectId ? { projectId } : {}),
          // Engineers see entries of their own projects only.
          ...(user.role === 'ENGINEER'
            ? { projectId: { in: user.projectIds } }
            : {}),
        },
        orderBy: [{ date: 'desc' }, { number: 'desc' }],
        ...page(args),
      });
    },

    trialBalance: async (_: unknown, { asOf }: any, ctx: Context) => {
      const user = statementReader(ctx);
      const to = dateArg(asOf, new Date());
      const rows = await postedLines(ctx, user.companyId, undefined, to);
      const lines = await accountsFor(ctx, user.companyId, rows);

      let totalDebit = toDecimal(0);
      let totalCredit = toDecimal(0);
      const shaped = lines.map(({ row, account }) => {
        const debit = (row._sum.debit ?? toDecimal(0)) as any;
        const credit = (row._sum.credit ?? toDecimal(0)) as any;
        totalDebit = totalDebit.add(debit);
        totalCredit = totalCredit.add(credit);
        return {
          account,
          debit: debit.toString(),
          credit: credit.toString(),
          net: debit.sub(credit).toString(),
        };
      });

      return {
        rows: shaped,
        totalDebit: totalDebit.toString(),
        totalCredit: totalCredit.toString(),
      };
    },

    incomeStatement: async (_: unknown, { from, to }: any, ctx: Context) => {
      const user = statementReader(ctx);
      const start = dateArg(from, new Date(0));
      const end = dateArg(to, new Date());
      const rows = await postedLines(ctx, user.companyId, start, end);
      const lines = await accountsFor(ctx, user.companyId, rows);

      const revenueRows: any[] = [];
      const expenseRows: any[] = [];
      let revenueTotal = toDecimal(0);
      let expenseTotal = toDecimal(0);

      for (const { row, account } of lines) {
        const debit = (row._sum.debit ?? toDecimal(0)) as any;
        const credit = (row._sum.credit ?? toDecimal(0)) as any;
        if (account!.type === 'REVENUE') {
          const amount = credit.sub(debit);
          revenueTotal = revenueTotal.add(amount);
          revenueRows.push({ account, amount: amount.toString() });
        } else if (account!.type === 'EXPENSE') {
          const amount = debit.sub(credit);
          expenseTotal = expenseTotal.add(amount);
          expenseRows.push({ account, amount: amount.toString() });
        }
      }

      return {
        from: start.toISOString().slice(0, 10),
        to: end.toISOString().slice(0, 10),
        revenue: { title: 'Revenue', rows: revenueRows, total: revenueTotal.toString() },
        expenses: { title: 'Expenses', rows: expenseRows, total: expenseTotal.toString() },
        grossProfit: revenueTotal.sub(expenseTotal).toString(),
        netProfit: revenueTotal.sub(expenseTotal).toString(),
      };
    },

    balanceSheet: async (_: unknown, { asOf }: any, ctx: Context) => {
      const user = statementReader(ctx);
      const to = dateArg(asOf, new Date());
      const rows = await postedLines(ctx, user.companyId, undefined, to);
      const lines = await accountsFor(ctx, user.companyId, rows);

      const assets: any[] = [];
      const liabilities: any[] = [];
      const equity: any[] = [];
      let assetTotal = toDecimal(0);
      let liabilityTotal = toDecimal(0);
      let equityTotal = toDecimal(0);
      let profit = toDecimal(0);

      for (const { row, account } of lines) {
        const debit = (row._sum.debit ?? toDecimal(0)) as any;
        const credit = (row._sum.credit ?? toDecimal(0)) as any;
        if (account!.type === 'ASSET') {
          const amount = debit.sub(credit);
          assetTotal = assetTotal.add(amount);
          assets.push({ account, amount: amount.toString() });
        } else if (account!.type === 'LIABILITY') {
          const amount = credit.sub(debit);
          liabilityTotal = liabilityTotal.add(amount);
          liabilities.push({ account, amount: amount.toString() });
        } else if (account!.type === 'EQUITY') {
          const amount = credit.sub(debit);
          equityTotal = equityTotal.add(amount);
          equity.push({ account, amount: amount.toString() });
        } else if (account!.type === 'REVENUE') {
          profit = profit.add(credit.sub(debit));
        } else if (account!.type === 'EXPENSE') {
          profit = profit.sub(debit.sub(credit));
        }
      }

      const liabAndEquity = liabilityTotal.add(equityTotal).add(profit);
      return {
        asOf: to.toISOString().slice(0, 10),
        assets: { title: 'Assets', rows: assets, total: assetTotal.toString() },
        liabilities: { title: 'Liabilities', rows: liabilities, total: liabilityTotal.toString() },
        equity: { title: 'Equity', rows: equity, total: equityTotal.toString() },
        profitForPeriod: profit.toString(),
        totalAssets: assetTotal.toString(),
        totalLiabilitiesAndEquity: liabAndEquity.toString(),
        balanced: assetTotal.eq(liabAndEquity),
      };
    },

    projectProfitability: async (
      _: unknown,
      { projectId, from, to }: any,
      ctx: Context
    ) => {
      const user = reader(ctx);
      const project = await loadProject(ctx, projectId);
      const start = dateArg(from, new Date(0));
      const end = dateArg(to, new Date());

      const lines = await ctx.prisma.journalLine.findMany({
        where: {
          companyId: user.companyId,
          projectId: project.id,
          entry: {
            companyId: user.companyId,
            status: { in: ['POSTED', 'REVERSED'] },
            date: { gte: start, lte: end },
          },
        },
        include: { account: { select: { type: true } } },
      });

      let revenue = toDecimal(0);
      let cost = toDecimal(0);
      for (const l of lines) {
        if (l.account.type === 'REVENUE') revenue = revenue.add(l.credit).sub(l.debit);
        if (l.account.type === 'EXPENSE') cost = cost.add(l.debit).sub(l.credit);
      }
      const profit = revenue.sub(cost);
      const margin = revenue.eq(0)
        ? toDecimal(0)
        : profit.div(revenue).mul(100);

      return {
        project,
        revenue: revenue.toString(),
        cost: cost.toString(),
        profit: profit.toString(),
        marginPct: margin.toFixed(2),
      };
    },

    arAging: async (_: unknown, { asOf }: any, ctx: Context) => {
      const user = statementReader(ctx);
      return aging(ctx, user.companyId, 'customer', dateArg(asOf, new Date()));
    },

    apAging: async (_: unknown, { asOf }: any, ctx: Context) => {
      const user = statementReader(ctx);
      return aging(ctx, user.companyId, 'supplier', dateArg(asOf, new Date()));
    },

    taxSummary: async (_: unknown, { from, to }: any, ctx: Context) => {
      const user = statementReader(ctx);
      const start = dateArg(from, new Date(0));
      const end = dateArg(to, new Date());

      const accounts = await ctx.prisma.account.findMany({
        where: { companyId: user.companyId, code: { in: ['2100', '2110'] } },
        select: { id: true, code: true },
      });
      const output = accounts.find((a) => a.code === '2100');
      const input = accounts.find((a) => a.code === '2110');

      const sums = await ctx.prisma.journalLine.groupBy({
        by: ['accountId'],
        where: {
          companyId: user.companyId,
          accountId: { in: [output?.id, input?.id].filter(Boolean) as string[] },
          entry: {
            companyId: user.companyId,
            status: { in: ['POSTED', 'REVERSED'] },
            date: { gte: start, lte: end },
          },
        },
        _sum: { debit: true, credit: true },
      });

      const sumOf = (id?: string) => {
        const row = sums.find((x) => x.accountId === id);
        const debit = (row?._sum.debit ?? toDecimal(0)) as any;
        const credit = (row?._sum.credit ?? toDecimal(0)) as any;
        return { debit, credit };
      };
      const out = sumOf(output?.id);
      const inp = sumOf(input?.id);
      const outputVat = out.credit.sub(out.debit);
      const inputVat = inp.debit.sub(inp.credit);

      return {
        from: start.toISOString().slice(0, 10),
        to: end.toISOString().slice(0, 10),
        outputVat: outputVat.toString(),
        inputVat: inputVat.toString(),
        netPayable: outputVat.sub(inputVat).toString(),
      };
    },

    // Cash in and out, grouped by what caused it.
    cashFlow: async (_: unknown, { from, to }: any, ctx: Context) => {
      const user = statementReader(ctx);
      const start = dateArg(from, new Date(0));
      const end = dateArg(to, new Date());

      const cashAccounts = await ctx.prisma.account.findMany({
        where: { companyId: user.companyId, code: { in: ['1000', '1010', '1020'] } },
        select: { id: true },
      });
      const cashIds = cashAccounts.map((a) => a.id);

      const empty = () => ({
        operating: new Map<string, any>(),
        investing: new Map<string, any>(),
        financing: new Map<string, any>(),
      });
      const groups = empty();

      if (cashIds.length > 0) {
        const entries = await ctx.prisma.journalEntry.findMany({
          where: {
            companyId: user.companyId,
            status: { in: ['POSTED', 'REVERSED'] },
            date: { gte: start, lte: end },
            lines: { some: { accountId: { in: cashIds } } },
          },
          include: {
            lines: {
              include: {
                account: { select: { id: true, code: true, name: true, type: true } },
              },
            },
          },
        });

        for (const e of entries) {
          const cash = e.lines.filter((l) => cashIds.includes(l.accountId));
          const delta = cash.reduce(
            (sum, l) => sum.add(l.debit).sub(l.credit),
            toDecimal(0)
          );
          if (delta.eq(0)) continue;

          // Classify by the largest non-cash line of the same entry.
          const others = e.lines
            .filter((l) => !cashIds.includes(l.accountId))
            .sort((a, b) =>
              b.debit.add(b.credit).cmp(a.debit.add(a.credit))
            );
          const main = others[0];
          const kind =
            main?.account.type === 'LIABILITY' || main?.account.type === 'EQUITY'
              ? 'financing'
              : main?.account.type === 'ASSET'
                ? 'investing'
                : 'operating';
          const label = main
            ? `${main.account.code} ${main.account.name}`
            : 'Other';

          const group = groups[kind as keyof typeof groups];
          group.set(label, (group.get(label) ?? toDecimal(0)).add(delta));
        }
      }

      const section = (title: string, map: Map<string, any>) => {
        const rows = [...map.entries()]
          .map(([label, amount]) => ({ label, amount: amount.toString() }))
          .sort((a, b) => a.label.localeCompare(b.label));
        const total = [...map.values()].reduce(
          (sum, v) => sum.add(v),
          toDecimal(0)
        );
        return { title, rows, total: total.toString() };
      };

      const operating = section('Operating', groups.operating);
      const investing = section('Investing', groups.investing);
      const financing = section('Financing', groups.financing);

      return {
        from: start.toISOString().slice(0, 10),
        to: end.toISOString().slice(0, 10),
        operating,
        investing,
        financing,
        netChange: toDecimal(operating.total)
          .add(investing.total)
          .add(financing.total)
          .toString(),
      };
    },

    journalEntry: async (_: unknown, { id }: any, ctx: Context) => {
      const user = reader(ctx);
      const entry = await ctx.prisma.journalEntry.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!entry) return null;
      if (
        user.role === 'ENGINEER' &&
        (!entry.projectId || !user.projectIds.includes(entry.projectId))
      ) {
        throw forbid();
      }
      return entry;
    },
  },

  Mutation: {
    createAccount: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(accountInput, input);
      if (data.parentId) {
        const parent = await ctx.prisma.account.findFirst({
          where: { id: data.parentId, companyId: user.companyId },
        });
        if (!parent) throw new GraphQLError('Parent account not found');
      }
      try {
        return await ctx.prisma.account.create({
          data: {
            companyId: user.companyId,
            legalEntityId: data.legalEntityId ?? null,
            parentId: data.parentId ?? null,
            code: data.code,
            name: data.name,
            type: data.type,
            normalBalance: data.normalBalance ?? (normalFor(data.type) as any),
            isControl: data.isControl ?? false,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('An account with this code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    updateAccount: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(accountUpdate, input);
      const existing = await ctx.prisma.account.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Account not found');
      if (data.parentId === id) {
        throw new GraphQLError('An account cannot be its own parent');
      }
      if (data.isActive === false) {
        const used = await ctx.prisma.journalLine.count({ where: { accountId: id } });
        if (used > 0) {
          throw new GraphQLError('An account with entries cannot be deactivated');
        }
      }
      return ctx.prisma.account.update({ where: { id }, data });
    },

    postJournalEntry: async (_: unknown, { input }: any, ctx: Context) =>
      postFromInput(ctx, input, 'MANUAL'),

    postOpeningBalance: async (_: unknown, { input }: any, ctx: Context) =>
      postFromInput(ctx, input, 'OPENING'),

    reverseJournalEntry: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(reverseInput, args);

      const original = await ctx.prisma.journalEntry.findFirst({
        where: { id: data.id, companyId: user.companyId },
        include: { lines: true },
      });
      if (!original) throw new GraphQLError('Journal entry not found');
      if (original.status !== 'POSTED' || original.reversedById) {
        throw new GraphQLError('Only a posted, not yet reversed entry can be reversed');
      }

      // Same date as the original by default, so it lands in the same books;
      // the caller may pass a date inside another open period.
      const date = data.date ? new Date(data.date) : original.date;

      return withTx(ctx, async (tx) => {
        const legalEntityId =
          original.legalEntityId ??
          (
            await tx.legalEntity.findFirst({
              where: { companyId: user.companyId },
              orderBy: { createdAt: 'asc' },
            })
          )?.id;
        if (!legalEntityId) throw new GraphQLError('Create a legal entity first');

        const reversal = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId,
          currencyId: original.currencyId,
          date,
          description: `Reversal of ${original.number}: ${data.reason}`,
          sourceType: 'REVERSAL',
          sourceId: original.id,
          projectId: original.projectId,
          lines: original.lines.map((l) => ({
            accountId: l.accountId,
            projectId: l.projectId,
            debit: l.credit,
            credit: l.debit,
            description: `Reversal: ${l.description ?? original.number}`,
          })),
        });

        await tx.journalEntry.update({
          where: { id: original.id },
          data: { status: 'REVERSED', reversedById: reversal.id },
        });

        await recordActivity(ctx, {
          action: 'finance.journal.reversed',
          entityType: 'JournalEntry',
          entityId: original.id,
          projectId: original.projectId ?? undefined,
          legalEntityId,
          before: { status: 'POSTED' },
          after: { status: 'REVERSED', reversalId: reversal.id, reversalNumber: reversal.number },
          reason: data.reason,
        });

        return reversal;
      });
    },
  },

  Account: {
    parent: (a: any, _: unknown, ctx: Context) =>
      a.parentId ? ctx.prisma.account.findUnique({ where: { id: a.parentId } }) : null,
  },

  JournalEntry: {
    date: (e: any) => isoDate(e.date),
    postedAt: (e: any) => e.postedAt?.toISOString() ?? null,
    createdAt: (e: any) => e.createdAt.toISOString(),
    exchangeRate: (e: any) => e.exchangeRate.toString(),
    totalDebit: (e: any) => e.totalDebit.toString(),
    totalCredit: (e: any) => e.totalCredit.toString(),
    lines: (e: any, _: unknown, ctx: Context) =>
      ctx.prisma.journalLine.findMany({ where: { entryId: e.id }, orderBy: { id: 'asc' } }),
    project: (e: any, _: unknown, ctx: Context) =>
      e.projectId ? ctx.prisma.project.findUnique({ where: { id: e.projectId } }) : null,
  },

  JournalLine: {
    entry: (l: any, _: unknown, ctx: Context) =>
      ctx.prisma.journalEntry.findUniqueOrThrow({ where: { id: l.entryId } }),
    debit: (l: any) => l.debit.toString(),
    credit: (l: any) => l.credit.toString(),
    amountCurrency: (l: any) => l.amountCurrency?.toString() ?? null,
    account: (l: any, _: unknown, ctx: Context) =>
      ctx.prisma.account.findUniqueOrThrow({ where: { id: l.accountId } }),
    project: (l: any, _: unknown, ctx: Context) =>
      l.projectId ? ctx.prisma.project.findUnique({ where: { id: l.projectId } }) : null,
  },
};
