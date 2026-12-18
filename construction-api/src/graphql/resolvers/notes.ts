import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { postEntry } from '../../lib/posting.js';
import { nextNumber } from '../../lib/sequences.js';
import { ensureChart } from '../../lib/accounts.js';
import { recordActivity } from '../../lib/activity.js';
import { page } from '../../lib/pagination.js';
import { assertApprovedIfGated } from '../../lib/approvalGate.js';

const WRITERS = ['OWNER', 'ACCOUNTANT'];
const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];

const noteFields = {
  date: dateString,
  amount: moneyString,
  taxAmount: moneyString.optional().nullable(),
  reason: z.string().min(3).max(500),
  currencyId: z.string().uuid().optional().nullable(),
  invoiceId: z.string().uuid().optional().nullable(),
};

const creditInput = z.object({ clientId: z.string().uuid(), ...noteFields });
const debitInput = z.object({ supplierId: z.string().uuid(), ...noteFields });

const idInput = z.object({ id: z.string().uuid() });

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!WRITERS.includes(user.role)) throw forbid();
  return user;
};

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

const noteAccounts = async (tx: any, companyId: string) => {
  await ensureChart(tx, companyId);
  const rows = await tx.account.findMany({
    where: {
      companyId,
      code: { in: ['1100', '2000', '2100', '2110', '4000', '5000'] },
    },
  });
  const by = new Map(rows.map((r: any) => [r.code, r]));
  for (const code of ['1100', '2000', '2100', '2110', '4000', '5000']) {
    if (!by.get(code)) throw new GraphQLError(`The chart is missing account ${code}`);
  }
  return by as Map<string, any>;
};

export const noteResolvers = {
  Query: {
    creditNotes: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.creditNote.findMany({
        where: { companyId: user.companyId },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    debitNotes: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.debitNote.findMany({
        where: { companyId: user.companyId },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createCreditNote: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(creditInput, input);
      const client = await ctx.prisma.client.findFirst({
        where: { id: data.clientId, companyId: user.companyId },
      });
      if (!client) throw new GraphQLError('Client not found');
      if (data.invoiceId) {
        const inv = await ctx.prisma.customerInvoice.findFirst({
          where: { id: data.invoiceId, companyId: user.companyId, clientId: client.id },
        });
        if (!inv) throw new GraphQLError('Invoice not found for this client');
      }

      const amount = toDecimal(data.amount);
      const tax = toDecimal(data.taxAmount ?? '0');
      const date = new Date(data.date);

      return withTx(ctx, async (tx) => {
        const legal = await tx.legalEntity.findFirst({
          where: { companyId: user.companyId },
          orderBy: { createdAt: 'asc' },
        });
        if (!legal) throw new GraphQLError('Create a legal entity first');
        const number = await nextNumber(tx, user.companyId, 'CREDIT_NOTE', date.getFullYear(), 'CN-');
        return tx.creditNote.create({
          data: {
            companyId: user.companyId,
            clientId: client.id,
            invoiceId: data.invoiceId ?? null,
            number,
            date,
            currencyId: data.currencyId ?? null,
            amount,
            taxAmount: tax,
            total: amount.add(tax),
            reason: data.reason,
            createdById: user.userId,
          },
        });
      });
    },

    postCreditNote: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const note = await ctx.prisma.creditNote.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!note) throw new GraphQLError('Credit note not found');
      if (note.status !== 'DRAFT') throw new GraphQLError('This note was already posted');
      await assertApprovedIfGated(ctx, 'CreditNote', note.id);

      return withTx(ctx, async (tx) => {
        const acc = await noteAccounts(tx, user.companyId);
        const legal = await tx.legalEntity.findFirstOrThrow({
          where: { companyId: user.companyId },
          orderBy: { createdAt: 'asc' },
        });
        const lines: any[] = [
          { accountId: acc.get('4000')!.id, debit: note.amount, credit: toDecimal(0) },
          { accountId: acc.get('1100')!.id, debit: toDecimal(0), credit: note.total },
        ];
        if (note.taxAmount.gt(0)) {
          lines.push({ accountId: acc.get('2100')!.id, debit: note.taxAmount, credit: toDecimal(0) });
        }

        const entry = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId: legal.id,
          currencyId: note.currencyId,
          date: note.date,
          description: `Credit note ${note.number}: ${note.reason}`,
          lines,
          sourceType: 'CREDIT_NOTE',
          sourceId: note.id,
        });

        const updated = await tx.creditNote.update({
          where: { id: note.id },
          data: { status: 'POSTED', journalEntryId: entry.id },
        });
        await recordActivity(ctx, {
          action: 'finance.credit_note.posted',
          entityType: 'CreditNote',
          entityId: note.id,
          legalEntityId: legal.id,
          after: { number: note.number, total: note.total.toString() },
          reason: note.reason,
        });
        return updated;
      });
    },

    createDebitNote: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(debitInput, input);
      const supplier = await ctx.prisma.client.findFirst({
        where: { id: data.supplierId, companyId: user.companyId },
      });
      if (!supplier) throw new GraphQLError('Supplier not found');
      if (data.invoiceId) {
        const inv = await ctx.prisma.supplierInvoice.findFirst({
          where: { id: data.invoiceId, companyId: user.companyId, supplierId: supplier.id },
        });
        if (!inv) throw new GraphQLError('Supplier invoice not found');
      }

      const amount = toDecimal(data.amount);
      const tax = toDecimal(data.taxAmount ?? '0');
      const date = new Date(data.date);

      return withTx(ctx, async (tx) => {
        const legal = await tx.legalEntity.findFirst({
          where: { companyId: user.companyId },
          orderBy: { createdAt: 'asc' },
        });
        if (!legal) throw new GraphQLError('Create a legal entity first');
        const number = await nextNumber(tx, user.companyId, 'DEBIT_NOTE', date.getFullYear(), 'DN-');
        return tx.debitNote.create({
          data: {
            companyId: user.companyId,
            supplierId: supplier.id,
            invoiceId: data.invoiceId ?? null,
            number,
            date,
            currencyId: data.currencyId ?? null,
            amount,
            taxAmount: tax,
            total: amount.add(tax),
            reason: data.reason,
            createdById: user.userId,
          },
        });
      });
    },

    postDebitNote: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const note = await ctx.prisma.debitNote.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!note) throw new GraphQLError('Debit note not found');
      if (note.status !== 'DRAFT') throw new GraphQLError('This note was already posted');
      await assertApprovedIfGated(ctx, 'DebitNote', note.id);

      return withTx(ctx, async (tx) => {
        const acc = await noteAccounts(tx, user.companyId);
        const legal = await tx.legalEntity.findFirstOrThrow({
          where: { companyId: user.companyId },
          orderBy: { createdAt: 'asc' },
        });
        const lines: any[] = [
          { accountId: acc.get('2000')!.id, debit: note.total, credit: toDecimal(0) },
          { accountId: acc.get('5000')!.id, debit: toDecimal(0), credit: note.amount },
        ];
        if (note.taxAmount.gt(0)) {
          lines.push({ accountId: acc.get('2110')!.id, debit: toDecimal(0), credit: note.taxAmount });
        }

        const entry = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId: legal.id,
          currencyId: note.currencyId,
          date: note.date,
          description: `Debit note ${note.number}: ${note.reason}`,
          lines,
          sourceType: 'DEBIT_NOTE',
          sourceId: note.id,
        });

        const updated = await tx.debitNote.update({
          where: { id: note.id },
          data: { status: 'POSTED', journalEntryId: entry.id },
        });
        await recordActivity(ctx, {
          action: 'finance.debit_note.posted',
          entityType: 'DebitNote',
          entityId: note.id,
          legalEntityId: legal.id,
          after: { number: note.number, total: note.total.toString() },
          reason: note.reason,
        });
        return updated;
      });
    },
  },

  CreditNote: {
    date: (n: any) => isoDate(n.date),
    createdAt: (n: any) => n.createdAt.toISOString(),
    amount: (n: any) => n.amount.toString(),
    taxAmount: (n: any) => n.taxAmount.toString(),
    total: (n: any) => n.total.toString(),
    client: (n: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: n.clientId } }),
    invoice: (n: any, _: unknown, ctx: Context) =>
      n.invoiceId
        ? ctx.prisma.customerInvoice.findUnique({ where: { id: n.invoiceId } })
        : null,
  },

  DebitNote: {
    date: (n: any) => isoDate(n.date),
    createdAt: (n: any) => n.createdAt.toISOString(),
    amount: (n: any) => n.amount.toString(),
    taxAmount: (n: any) => n.taxAmount.toString(),
    total: (n: any) => n.total.toString(),
    supplier: (n: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: n.supplierId } }),
    invoice: (n: any, _: unknown, ctx: Context) =>
      n.invoiceId
        ? ctx.prisma.supplierInvoice.findUnique({ where: { id: n.invoiceId } })
        : null,
  },
};
