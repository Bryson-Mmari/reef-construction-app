import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, dateString } from '../../lib/validate.js';
import { withTx } from '../../lib/tenant.js';
import { toDecimal } from '../../lib/money.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];

const currencyInput = z.object({
  code: z.string().regex(/^[A-Za-z]{3}$/, 'use a three-letter code'),
  name: z.string().min(2).max(100),
  symbol: z.string().max(10).optional().nullable(),
  decimals: z.number().int().min(0).max(4).optional(),
});

const currencyUpdate = z.object({
  name: z.string().min(2).max(100).optional(),
  symbol: z.string().max(10).optional().nullable(),
  decimals: z.number().int().min(0).max(4).optional(),
  isActive: z.boolean().optional(),
});

const rateInput = z.object({
  fromCurrencyId: z.string().uuid(),
  toCurrencyId: z.string().uuid(),
  rate: z.string().regex(/^\d+(\.\d{1,8})?$/, 'enter a valid rate'),
  effectiveDate: dateString,
  source: z.string().max(100).optional().nullable(),
});

const fiscalInput = z.object({
  name: z.string().min(2).max(100),
  startDate: dateString,
  endDate: dateString,
  periodCount: z.number().int().min(1).max(12).optional(),
});

const periodInput = z.object({
  id: z.string().uuid(),
  status: z.enum(['OPEN', 'CLOSED', 'LOCKED']),
});

const sequenceInput = z.object({
  key: z.string().regex(/^[A-Za-z0-9_]{2,30}$/, 'letters, numbers and _ only'),
  year: z.number().int().min(0).max(2200).optional(),
  prefix: z.string().min(1).max(20),
  padding: z.number().int().min(1).max(10).optional(),
});

const sequenceUpdate = z.object({
  prefix: z.string().min(1).max(20).optional(),
  padding: z.number().int().min(1).max(10).optional(),
});

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (user.role !== 'OWNER') throw forbid();
  return user;
};

const save = async <T>(fn: () => Promise<T>, duplicate: string): Promise<T> => {
  try {
    return await fn();
  } catch (e: any) {
    if (e?.code === 'P2002') {
      throw new GraphQLError(duplicate, { extensions: { code: 'CONFLICT' } });
    }
    throw e;
  }
};

const addMonths = (d: Date, n: number) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate()));

const dayBefore = (d: Date) => new Date(d.getTime() - 86_400_000);

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export const financeSettingsResolvers = {
  Query: {
    currencies: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.currency.findMany({
        where: { companyId: user.companyId },
        orderBy: [{ isBase: 'desc' }, { code: 'asc' }],
      });
    },

    exchangeRates: async (_: unknown, { currencyId }: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.exchangeRate.findMany({
        where: {
          companyId: user.companyId,
          ...(currencyId
            ? { OR: [{ fromCurrencyId: currencyId }, { toCurrencyId: currencyId }] }
            : {}),
        },
        orderBy: { effectiveDate: 'desc' },
        take: 200,
      });
    },

    fiscalYears: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.fiscalYear.findMany({
        where: { companyId: user.companyId },
        orderBy: { startDate: 'desc' },
      });
    },

    accountingPeriods: async (_: unknown, { fiscalYearId }: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.accountingPeriod.findMany({
        where: {
          companyId: user.companyId,
          ...(fiscalYearId ? { fiscalYearId } : {}),
        },
        orderBy: [{ startDate: 'asc' }],
      });
    },

    sequences: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.sequence.findMany({
        where: { companyId: user.companyId },
        orderBy: [{ key: 'asc' }, { year: 'asc' }],
      });
    },
  },

  Mutation: {
    createCurrency: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(currencyInput, input);
      const count = await ctx.prisma.currency.count({ where: { companyId: user.companyId } });
      return save(
        () =>
          ctx.prisma.currency.create({
            data: {
              companyId: user.companyId,
              code: data.code.toUpperCase(),
              name: data.name,
              symbol: data.symbol ?? null,
              decimals: data.decimals ?? 2,
              // The first currency is the base until someone changes it.
              isBase: count === 0,
            },
          }),
        'This currency already exists'
      );
    },

    updateCurrency: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(currencyUpdate, input);
      const existing = await ctx.prisma.currency.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Currency not found');
      if (existing.isBase && data.isActive === false) {
        throw new GraphQLError('Choose another base currency before deactivating this one');
      }
      return ctx.prisma.currency.update({ where: { id }, data });
    },

    setBaseCurrency: async (_: unknown, { id }: any, ctx: Context) => {
      const user = writer(ctx);
      const target = await ctx.prisma.currency.findFirst({
        where: { id, companyId: user.companyId, isActive: true },
      });
      if (!target) throw new GraphQLError('Currency not found');
      return withTx(ctx, async (tx) => {
        await tx.currency.updateMany({
          where: { companyId: user.companyId, isBase: true },
          data: { isBase: false },
        });
        return tx.currency.update({ where: { id }, data: { isBase: true } });
      });
    },

    addExchangeRate: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(rateInput, input);
      if (data.fromCurrencyId === data.toCurrencyId) {
        throw new GraphQLError('Choose two different currencies');
      }
      if (!toDecimal(data.rate).gt(0)) throw new GraphQLError('The rate must be above zero');

      const found = await ctx.prisma.currency.count({
        where: {
          companyId: user.companyId,
          id: { in: [data.fromCurrencyId, data.toCurrencyId] },
        },
      });
      if (found !== 2) throw new GraphQLError('Currency not found');

      return save(
        () =>
          ctx.prisma.exchangeRate.create({
            data: {
              companyId: user.companyId,
              fromCurrencyId: data.fromCurrencyId,
              toCurrencyId: data.toCurrencyId,
              rate: toDecimal(data.rate),
              effectiveDate: new Date(data.effectiveDate),
              source: data.source ?? null,
              createdById: user.userId,
            },
          }),
        'A rate for these currencies and this date already exists'
      );
    },

    createFiscalYear: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(fiscalInput, input);
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      if (start >= end) throw new GraphQLError('The end date must be after the start date');

      const count = data.periodCount ?? 12;
      const periods: {
        companyId: string;
        number: number;
        startDate: Date;
        endDate: Date;
      }[] = [];
      for (let i = 0; i < count; i++) {
        const pStart = addMonths(start, i);
        if (pStart > end) break;
        const nextStart = addMonths(start, i + 1);
        const rawEnd = dayBefore(nextStart);
        periods.push({
          companyId: user.companyId,
          number: i + 1,
          startDate: pStart,
          endDate: rawEnd > end ? end : rawEnd,
        });
      }
      if (periods.length === 0) throw new GraphQLError('No period fits inside these dates');
      const last = periods[periods.length - 1];
      if (end < last.startDate || end > dayBefore(addMonths(start, count))) {
        throw new GraphQLError('The end date is outside the last period. Increase the period count.');
      }
      last.endDate = end;

      const existing = await ctx.prisma.fiscalYear.findFirst({
        where: {
          companyId: user.companyId,
          AND: [{ startDate: { lte: end } }, { endDate: { gte: start } }],
        },
      });
      if (existing) throw new GraphQLError('This fiscal year overlaps an existing one');

      return save(
        () =>
          ctx.prisma.fiscalYear.create({
            data: {
              companyId: user.companyId,
              name: data.name,
              startDate: start,
              endDate: end,
              periods: { create: periods },
            },
            include: { periods: { orderBy: { number: 'asc' } } },
          }),
        'A fiscal year with this name already exists'
      );
    },

    setPeriodStatus: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(periodInput, args);
      const period = await ctx.prisma.accountingPeriod.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!period) throw new GraphQLError('Period not found');
      if (period.status === 'LOCKED' && data.status !== 'LOCKED') {
        throw new GraphQLError('A locked period cannot be reopened');
      }
      // Never close a period over unposted drafts.
      if (data.status !== 'OPEN') {
        const drafts = await ctx.prisma.journalEntry.count({
          where: {
            companyId: user.companyId,
            periodId: period.id,
            status: 'DRAFT',
          },
        });
        if (drafts > 0) {
          throw new GraphQLError(
            `${drafts} draft journal entr${drafts === 1 ? 'y' : 'ies'} must be posted or removed first`
          );
        }
      }
      return ctx.prisma.accountingPeriod.update({
        where: { id: period.id },
        data: {
          status: data.status,
          closedAt: data.status === 'OPEN' ? null : period.closedAt ?? new Date(),
          closedById: data.status === 'OPEN' ? null : period.closedById ?? user.userId,
        },
      });
    },

    createSequence: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(sequenceInput, input);
      return save(
        () =>
          ctx.prisma.sequence.create({
            data: {
              companyId: user.companyId,
              key: data.key.toUpperCase(),
              year: data.year ?? 0,
              prefix: data.prefix,
              padding: data.padding ?? 4,
            },
          }),
        'A sequence for this key and year already exists'
      );
    },

    updateSequence: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(sequenceUpdate, input);
      const existing = await ctx.prisma.sequence.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Sequence not found');
      return ctx.prisma.sequence.update({
        where: { id },
        data: { ...data, version: { increment: 1 } },
      });
    },
  },

  ExchangeRate: {
    rate: (r: any) => r.rate.toString(),
    effectiveDate: (r: any) => isoDate(r.effectiveDate),
    createdAt: (r: any) => r.createdAt.toISOString(),
    from: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.currency.findUniqueOrThrow({ where: { id: r.fromCurrencyId } }),
    to: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.currency.findUniqueOrThrow({ where: { id: r.toCurrencyId } }),
  },

  FiscalYear: {
    startDate: (f: any) => isoDate(f.startDate),
    endDate: (f: any) => isoDate(f.endDate),
    createdAt: (f: any) => f.createdAt.toISOString(),
    periods: (f: any, _: unknown, ctx: Context) =>
      ctx.prisma.accountingPeriod.findMany({
        where: { fiscalYearId: f.id },
        orderBy: { number: 'asc' },
      }),
  },

  AccountingPeriod: {
    startDate: (p: any) => isoDate(p.startDate),
    endDate: (p: any) => isoDate(p.endDate),
  },
};
