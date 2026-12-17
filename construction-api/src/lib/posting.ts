import { GraphQLError } from 'graphql';
import { Prisma } from '@prisma/client';
import { nextNumber } from './sequences.js';

export type PostLine = {
  accountId: string;
  projectId?: string | null;
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
  description?: string | null;
};

// The one place that writes to the ledger: checks the open period and the
// accounts, numbers the entry, posts it and records its source document.
// Must run inside a transaction.
export const postEntry = async (
  tx: Prisma.TransactionClient,
  opts: {
    companyId: string;
    userId: string;
    legalEntityId: string;
    date: Date;
    lines: PostLine[];
    description?: string | null;
    currencyId?: string | null;
    exchangeRate?: Prisma.Decimal;
    sourceType?: string | null;
    sourceId?: string | null;
    projectId?: string | null;
  }
) => {
  const totalDebit = opts.lines.reduce(
    (s, l) => s.add(l.debit),
    new Prisma.Decimal(0)
  );
  const totalCredit = opts.lines.reduce(
    (s, l) => s.add(l.credit),
    new Prisma.Decimal(0)
  );
  if (!totalDebit.eq(totalCredit) || totalDebit.lte(0)) {
    throw new GraphQLError('The entry must balance and be above zero', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }

  const period = await tx.accountingPeriod.findFirst({
    where: {
      companyId: opts.companyId,
      startDate: { lte: opts.date },
      endDate: { gte: opts.date },
    },
  });
  if (!period) throw new GraphQLError('No accounting period for this date');
  if (period.status !== 'OPEN') {
    throw new GraphQLError('This accounting period is closed');
  }

  const accountIds = [...new Set(opts.lines.map((l) => l.accountId))];
  const accounts = await tx.account.findMany({
    where: { id: { in: accountIds }, companyId: opts.companyId, isActive: true },
  });
  if (accounts.length !== accountIds.length) {
    throw new GraphQLError('An account is missing or inactive');
  }

  const number = await nextNumber(
    tx,
    opts.companyId,
    'JOURNAL',
    opts.date.getFullYear(),
    'JV-'
  );

  const entry = await tx.journalEntry.create({
    data: {
      companyId: opts.companyId,
      legalEntityId: opts.legalEntityId,
      periodId: period.id,
      currencyId: opts.currencyId ?? null,
      number,
      date: opts.date,
      description: opts.description ?? null,
      sourceType: opts.sourceType ?? null,
      sourceId: opts.sourceId ?? null,
      exchangeRate: opts.exchangeRate ?? new Prisma.Decimal(1),
      totalDebit,
      totalCredit,
      projectId: opts.projectId ?? null,
      lines: {
        create: opts.lines.map((l) => ({
          companyId: opts.companyId,
          accountId: l.accountId,
          projectId: l.projectId ?? opts.projectId ?? null,
          debit: l.debit,
          credit: l.credit,
          description: l.description ?? null,
        })),
      },
    },
  });

  const posted = await tx.journalEntry.update({
    where: { id: entry.id },
    data: { status: 'POSTED', postedAt: new Date(), postedById: opts.userId },
  });

  if (opts.sourceType && opts.sourceId) {
    try {
      await tx.journalSource.create({
        data: {
          companyId: opts.companyId,
          entryId: entry.id,
          sourceType: opts.sourceType,
          sourceId: opts.sourceId,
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

  return posted;
};
