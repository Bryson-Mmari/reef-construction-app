import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { withTx } from '../../lib/tenant.js';
import { toDecimal } from '../../lib/money.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ACCOUNTANT'];

const accountInput = z.object({
  name: z.string().min(2).max(200),
  type: z.enum(['BANK', 'MOBILE_MONEY', 'CASH']).optional(),
  provider: z.string().max(100).optional().nullable(),
  accountNo: z.string().max(100).optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
  glAccountId: z.string().uuid(),
});

const statementLine = z.object({
  date: dateString,
  description: z.string().min(1).max(500),
  reference: z.string().max(100).optional().nullable(),
  debit: moneyString.optional().nullable(),
  credit: moneyString.optional().nullable(),
});

const importInput = z.object({
  bankAccountId: z.string().uuid(),
  periodStart: dateString.optional().nullable(),
  periodEnd: dateString.optional().nullable(),
  openingBalance: moneyString.optional().nullable(),
  closingBalance: moneyString.optional().nullable(),
  fileName: z.string().max(200).optional().nullable(),
  lines: z.array(statementLine).min(1).max(1000),
});

const matchInput = z.object({
  lineId: z.string().uuid(),
  journalLineId: z.string().uuid(),
});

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
const DAY = 86_400_000;

export const bankingResolvers = {
  Query: {
    bankAccounts: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.bankAccount.findMany({
        where: { companyId: user.companyId },
        orderBy: { name: 'asc' },
      });
    },

    bankStatementLines: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const user = reader(ctx);
      const account = await ctx.prisma.bankAccount.findFirst({
        where: { id: args.accountId, companyId: user.companyId },
      });
      if (!account) throw new GraphQLError('Account not found');
      return ctx.prisma.bankStatementLine.findMany({
        where: {
          companyId: user.companyId,
          statement: { bankAccountId: account.id },
          ...(args.status ? { status: args.status } : {}),
        },
        orderBy: { date: 'desc' },
        ...page(args),
      });
    },

    bankAccountSummary: async (_: unknown, { accountId }: any, ctx: Context) => {
      const user = reader(ctx);
      const account = await ctx.prisma.bankAccount.findFirst({
        where: { id: accountId, companyId: user.companyId },
      });
      if (!account) throw new GraphQLError('Account not found');

      const [gl, statement, lines] = await Promise.all([
        ctx.prisma.journalLine.aggregate({
          where: {
            companyId: user.companyId,
            accountId: account.glAccountId,
            entry: { companyId: user.companyId, status: { in: ['POSTED', 'REVERSED'] } },
          },
          _sum: { debit: true, credit: true },
        }),
        ctx.prisma.bankStatement.findFirst({
          where: { companyId: user.companyId, bankAccountId: account.id },
          orderBy: { createdAt: 'desc' },
        }),
        ctx.prisma.bankStatementLine.findMany({
          where: { companyId: user.companyId, statement: { bankAccountId: account.id } },
          select: { debit: true, credit: true, status: true },
        }),
      ]);

      const glBalance = (gl._sum.debit ?? toDecimal(0)).sub(gl._sum.credit ?? toDecimal(0));
      const move = lines.reduce(
        (s, l) => s.add(l.debit).sub(l.credit),
        toDecimal(0)
      );
      const statementBalance = (statement?.openingBalance ?? toDecimal(0)).add(move);

      return {
        glBalance: glBalance.toString(),
        statementBalance: statementBalance.toString(),
        difference: glBalance.sub(statementBalance).toString(),
        matchedCount: lines.filter((l) => l.status === 'MATCHED').length,
        unmatchedCount: lines.filter((l) => l.status === 'UNMATCHED').length,
        lastStatementAt: statement?.createdAt.toISOString() ?? null,
      };
    },
  },

  Mutation: {
    createBankAccount: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(accountInput, input);
      const gl = await ctx.prisma.account.findFirst({
        where: { id: data.glAccountId, companyId: user.companyId, type: 'ASSET', isActive: true },
      });
      if (!gl) throw new GraphQLError('Choose an active asset account');
      try {
        return await ctx.prisma.bankAccount.create({
          data: {
            companyId: user.companyId,
            name: data.name,
            type: (data.type as any) ?? 'BANK',
            provider: data.provider ?? null,
            accountNo: data.accountNo ?? null,
            currencyId: data.currencyId ?? null,
            glAccountId: gl.id,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This GL account already has a cash/bank account', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    importStatement: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(importInput, input);
      const account = await ctx.prisma.bankAccount.findFirst({
        where: { id: data.bankAccountId, companyId: user.companyId },
      });
      if (!account) throw new GraphQLError('Account not found');

      for (const l of data.lines) {
        const debit = toDecimal(l.debit ?? '0');
        const credit = toDecimal(l.credit ?? '0');
        if (debit.gt(0) === credit.gt(0)) {
          throw new GraphQLError('Each statement line has money in or money out');
        }
      }

      return withTx(ctx, async (tx) => {
        const statement = await tx.bankStatement.create({
          data: {
            companyId: user.companyId,
            bankAccountId: account.id,
            periodStart: data.periodStart ? new Date(data.periodStart) : null,
            periodEnd: data.periodEnd ? new Date(data.periodEnd) : null,
            openingBalance: toDecimal(data.openingBalance ?? '0'),
            closingBalance: toDecimal(data.closingBalance ?? '0'),
            fileName: data.fileName ?? null,
            createdById: user.userId,
          },
        });
        await tx.bankStatementLine.createMany({
          data: data.lines.map((l) => ({
            companyId: user.companyId,
            statementId: statement.id,
            date: new Date(l.date),
            description: l.description,
            reference: l.reference ?? null,
            debit: toDecimal(l.debit ?? '0'),
            credit: toDecimal(l.credit ?? '0'),
          })),
        });
        return statement.id;
      });
    },

    matchStatementLine: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(matchInput, input);

      const line = await ctx.prisma.bankStatementLine.findFirst({
        where: { id: data.lineId, companyId: user.companyId },
        include: { statement: { include: { account: true } } },
      });
      if (!line) throw new GraphQLError('Statement line not found');
      if (line.matchedJournalLineId) throw new GraphQLError('This line is already matched');

      const journal = await ctx.prisma.journalLine.findFirst({
        where: {
          id: data.journalLineId,
          companyId: user.companyId,
          accountId: line.statement.account.glAccountId,
        },
      });
      if (!journal) throw new GraphQLError('That ledger line is not on this account');

      const amountOk = line.debit.gt(0)
        ? journal.debit.eq(line.debit)
        : journal.credit.eq(line.credit);
      if (!amountOk) throw new GraphQLError('The amounts do not match');

      const taken = await ctx.prisma.bankStatementLine.findFirst({
        where: { matchedJournalLineId: journal.id },
      });
      if (taken) throw new GraphQLError('That ledger line is already matched');

      return ctx.prisma.bankStatementLine.update({
        where: { id: line.id },
        data: { matchedJournalLineId: journal.id, status: 'MATCHED' },
      });
    },

    unmatchStatementLine: async (_: unknown, { lineId }: any, ctx: Context) => {
      const user = writer(ctx);
      const line = await ctx.prisma.bankStatementLine.findFirst({
        where: { id: lineId, companyId: user.companyId, status: 'MATCHED' },
      });
      if (!line) throw new GraphQLError('Matched statement line not found');
      return ctx.prisma.bankStatementLine.update({
        where: { id: line.id },
        data: { matchedJournalLineId: null, status: 'UNMATCHED' },
      });
    },

    // Pairs lines that have exactly one same-amount ledger candidate within
    // seven days. Anything ambiguous is left for a person.
    autoMatchStatement: async (_: unknown, { statementId }: any, ctx: Context) => {
      const user = writer(ctx);
      const statement = await ctx.prisma.bankStatement.findFirst({
        where: { id: statementId, companyId: user.companyId },
        include: { account: true },
      });
      if (!statement) throw new GraphQLError('Statement not found');

      const lines = await ctx.prisma.bankStatementLine.findMany({
        where: { statementId: statement.id, status: 'UNMATCHED' },
      });

      let matched = 0;
      for (const line of lines) {
        const from = new Date(line.date.getTime() - 7 * DAY);
        const to = new Date(line.date.getTime() + 7 * DAY);
        const candidates = await ctx.prisma.journalLine.findMany({
          where: {
            companyId: user.companyId,
            accountId: statement.account.glAccountId,
            entry: {
              companyId: user.companyId,
              status: { in: ['POSTED', 'REVERSED'] },
              date: { gte: from, lte: to },
            },
            ...(line.debit.gt(0)
              ? { debit: line.debit }
              : { credit: line.credit }),
            statementLine: null,
          },
          select: { id: true },
        });
        if (candidates.length !== 1) continue;
        await ctx.prisma.bankStatementLine.update({
          where: { id: line.id },
          data: { matchedJournalLineId: candidates[0].id, status: 'MATCHED' },
        });
        matched++;
      }
      return matched;
    },
  },

  BankAccount: {
    createdAt: (a: any) => a.createdAt.toISOString(),
    glAccount: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.account.findUniqueOrThrow({ where: { id: a.glAccountId } }),
  },

  BankStatementLine: {
    date: (l: any) => isoDate(l.date),
    createdAt: (l: any) => l.createdAt.toISOString(),
    debit: (l: any) => l.debit.toString(),
    credit: (l: any) => l.credit.toString(),
    matchedJournalLine: (l: any, _: unknown, ctx: Context) =>
      l.matchedJournalLineId
        ? ctx.prisma.journalLine.findUnique({ where: { id: l.matchedJournalLineId } })
        : null,
  },
};
