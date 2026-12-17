import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { nextNumber } from '../../lib/sequences.js';
import { ensureChart } from '../../lib/accounts.js';
import { recordActivity } from '../../lib/activity.js';
import { page } from '../../lib/pagination.js';
import { loadProject } from '../../lib/projectAccess.js';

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

    postJournalEntry: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(journalInput, input);

      const lines = data.lines.map((l) => {
        const debit = toDecimal(l.debit ?? '0');
        const credit = toDecimal(l.credit ?? '0');
        if (debit.gt(0) === credit.gt(0)) {
          throw new GraphQLError(
            'Each line needs a debit or a credit, not both',
            { extensions: { code: 'BAD_REQUEST' } }
          );
        }
        return {
          accountId: l.accountId,
          projectId: l.projectId ?? null,
          debit,
          credit,
          description: l.description ?? null,
        };
      });

      const totalDebit = lines.reduce((s, l) => s.add(l.debit), toDecimal(0));
      const totalCredit = lines.reduce((s, l) => s.add(l.credit), toDecimal(0));
      if (!totalDebit.eq(totalCredit) || totalDebit.lte(0)) {
        throw new GraphQLError('The entry must balance and be above zero', {
          extensions: { code: 'BAD_REQUEST' },
        });
      }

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
        const period = await tx.accountingPeriod.findFirst({
          where: {
            companyId: user.companyId,
            startDate: { lte: date },
            endDate: { gte: date },
          },
        });
        if (!period) throw new GraphQLError('No accounting period for this date');
        if (period.status !== 'OPEN') {
          throw new GraphQLError('This accounting period is closed');
        }

        const accountIds = [...new Set(lines.map((l) => l.accountId))];
        const accounts = await tx.account.findMany({
          where: { id: { in: accountIds }, companyId: user.companyId, isActive: true },
        });
        if (accounts.length !== accountIds.length) {
          throw new GraphQLError('An account is missing or inactive');
        }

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

        const number = await nextNumber(
          tx,
          user.companyId,
          'JOURNAL',
          date.getFullYear(),
          'JV-'
        );

        const entry = await tx.journalEntry.create({
          data: {
            companyId: user.companyId,
            legalEntityId: legalEntity.id,
            periodId: period.id,
            currencyId: currency?.id ?? null,
            number,
            date,
            description: data.description ?? null,
            sourceType: data.sourceType ?? null,
            sourceId: data.sourceId ?? null,
            exchangeRate: data.exchangeRate ? toDecimal(data.exchangeRate) : toDecimal(1),
            totalDebit,
            totalCredit,
            projectId: data.projectId ?? null,
            lines: {
              create: lines.map((l) => ({
                companyId: user.companyId,
                accountId: l.accountId,
                // A line without its own project belongs to the entry's.
                projectId: l.projectId ?? data.projectId ?? null,
                debit: l.debit,
                credit: l.credit,
                description: l.description,
              })),
            },
          },
        });

        const posted = await tx.journalEntry.update({
          where: { id: entry.id },
          data: { status: 'POSTED', postedAt: new Date(), postedById: user.userId },
        });

        if (data.sourceType && data.sourceId) {
          try {
            await tx.journalSource.create({
              data: {
                companyId: user.companyId,
                entryId: entry.id,
                sourceType: data.sourceType,
                sourceId: data.sourceId,
              },
            });
          } catch (e: any) {
            if (e?.code === 'P2002') {
              throw new GraphQLError('This document was already posted', {
                extensions: { code: 'CONFLICT' },
              });
            }
            throw e;
          }
        }

        await recordActivity(ctx, {
          action: 'finance.journal.posted',
          entityType: 'JournalEntry',
          entityId: entry.id,
          projectId: data.projectId ?? undefined,
          legalEntityId: legalEntity.id,
          after: { number, totalDebit: totalDebit.toString(), totalCredit: totalCredit.toString() },
          reason: data.description ?? undefined,
        });

        return posted;
      });
    },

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
        const period = await tx.accountingPeriod.findFirst({
          where: {
            companyId: user.companyId,
            startDate: { lte: date },
            endDate: { gte: date },
          },
        });
        if (!period) throw new GraphQLError('No accounting period for today');
        if (period.status !== 'OPEN') {
          throw new GraphQLError('This accounting period is closed');
        }

        const number = await nextNumber(
          tx,
          user.companyId,
          'JOURNAL',
          date.getFullYear(),
          'JV-'
        );

        const reversal = await tx.journalEntry.create({
          data: {
            companyId: user.companyId,
            legalEntityId: original.legalEntityId,
            periodId: period.id,
            currencyId: original.currencyId,
            number,
            date,
            description: `Reversal of ${original.number}: ${data.reason}`,
            status: 'POSTED',
            exchangeRate: original.exchangeRate,
            totalDebit: original.totalCredit,
            totalCredit: original.totalDebit,
            postedAt: new Date(),
            postedById: user.userId,
            reversalOfId: original.id,
            projectId: original.projectId,
            lines: {
              create: original.lines.map((l) => ({
                companyId: user.companyId,
                accountId: l.accountId,
                projectId: l.projectId,
                debit: l.credit,
                credit: l.debit,
                description: `Reversal: ${l.description ?? original.number}`,
              })),
            },
          },
        });

        await tx.journalSource.create({
          data: {
            companyId: user.companyId,
            entryId: reversal.id,
            sourceType: 'REVERSAL',
            sourceId: original.id,
          },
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
          legalEntityId: original.legalEntityId ?? undefined,
          before: { status: 'POSTED' },
          after: { status: 'REVERSED', reversalId: reversal.id, reversalNumber: number },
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
    debit: (l: any) => l.debit.toString(),
    credit: (l: any) => l.credit.toString(),
    amountCurrency: (l: any) => l.amountCurrency?.toString() ?? null,
    account: (l: any, _: unknown, ctx: Context) =>
      ctx.prisma.account.findUniqueOrThrow({ where: { id: l.accountId } }),
    project: (l: any, _: unknown, ctx: Context) =>
      l.projectId ? ctx.prisma.project.findUnique({ where: { id: l.projectId } }) : null,
  },
};
