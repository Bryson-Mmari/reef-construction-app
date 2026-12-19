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

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ACCOUNTANT'];

const lineInput = z.object({
  accountId: z.string().uuid(),
  description: z.string().min(1).max(500),
  quantity: moneyString,
  unitPrice: moneyString,
});

const invoiceBase = {
  projectId: z.string().uuid().optional().nullable(),
  description: z.string().max(500).optional().nullable(),
  invoiceDate: dateString,
  dueDate: dateString.optional().nullable(),
  taxAmount: moneyString.optional().nullable(),
  taxCodeVersionId: z.string().uuid().optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
  lines: z.array(lineInput).min(1).max(100),
};

const customerInvoiceInput = z.object({
  clientId: z.string().uuid(),
  retentionAmount: moneyString.optional().nullable(),
  advanceRecovery: moneyString.optional().nullable(),
  ...invoiceBase,
});

const supplierInvoiceInput = z.object({
  supplierId: z.string().uuid(),
  number: z.string().min(1).max(100),
  purchaseOrderId: z.string().uuid().optional().nullable(),
  grnId: z.string().uuid().optional().nullable(),
  ...invoiceBase,
});

const receiptInput = z.object({
  clientId: z.string().uuid().optional().nullable(),
  invoiceId: z.string().uuid().optional().nullable(),
  cashAccountId: z.string().uuid(),
  date: dateString,
  amount: moneyString,
  method: z.enum(['CASH', 'BANK', 'MOBILE_MONEY', 'OTHER']).optional(),
  reference: z.string().max(100).optional().nullable(),
});

const paymentInput = z.object({
  supplierId: z.string().uuid().optional().nullable(),
  invoiceId: z.string().uuid().optional().nullable(),
  cashAccountId: z.string().uuid(),
  date: dateString,
  amount: moneyString,
  method: z.enum(['CASH', 'BANK', 'MOBILE_MONEY', 'OTHER']).optional(),
  reference: z.string().max(100).optional().nullable(),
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

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

const sumLines = (lines: { quantity: string; unitPrice: string }[]) =>
  lines.reduce(
    (s, l) => s.add(toDecimal(l.quantity).mul(toDecimal(l.unitPrice))),
    toDecimal(0)
  );

const controlAccounts = async (db: any, companyId: string) => {
  await ensureChart(db, companyId);
  const rows = await db.account.findMany({
    where: { companyId, code: { in: ['1100', '1400', '2000', '2100', '2110', '2300'] } },
  });
  const byCode = new Map(rows.map((r: any) => [r.code, r]));
  const needed = ['1100', '2000'];
  for (const code of needed) {
    if (!byCode.get(code)) {
      throw new GraphQLError(`The chart is missing account ${code}`);
    }
  }
  return byCode as Map<string, any>;
};

const legalEntityFor = async (tx: any, companyId: string) => {
  const legal = await tx.legalEntity.findFirst({
    where: { companyId },
    orderBy: { createdAt: 'asc' },
  });
  if (!legal) throw new GraphQLError('Create a legal entity first');
  return legal;
};

// A chosen tax code wins over a typed tax amount. The rate is copied onto the
// invoice, so a later change of the platform rate never rewrites it.
const resolveTax = async (
  ctx: Context,
  subtotal: any,
  taxCodeVersionId: string | null | undefined,
  typedTax: string | null | undefined,
  date: Date
) => {
  if (taxCodeVersionId && typedTax) {
    throw new GraphQLError('Choose a tax code or type the tax amount, not both');
  }
  if (!taxCodeVersionId) {
    return { id: null, rate: null, tax: toDecimal(typedTax ?? '0') };
  }
  const version = await ctx.prisma.taxCodeVersion.findUnique({
    where: { id: taxCodeVersionId },
    include: { taxCode: { include: { pack: true } } },
  });
  if (!version) throw new GraphQLError('Tax code not found');
  if (version.taxCode.pack.reviewStatus !== 'PUBLISHED') {
    throw new GraphQLError('This tax code is not published');
  }
  if (
    version.effectiveFrom > date ||
    (version.effectiveTo && version.effectiveTo < date)
  ) {
    throw new GraphQLError('This tax code is not valid on the invoice date');
  }
  return {
    id: version.id,
    rate: version.rate,
    tax: subtotal.mul(version.rate).div(100).toDecimalPlaces(4),
  };
};

// Value ordered, received and already invoiced for a purchase order.
const poMatch = async (ctx: Context, companyId: string, purchaseOrderId: string) => {
  const po = await ctx.prisma.purchaseOrder.findFirst({
    where: { id: purchaseOrderId, companyId },
    include: { lines: true },
  });
  if (!po) throw new GraphQLError('Purchase order not found');

  const grnLines = await ctx.prisma.goodsReceivedNoteLine.findMany({
    where: { grn: { purchaseOrderId: po.id } },
    select: { quantity: true, unitCost: true },
  });
  const receivedValue = grnLines.reduce(
    (sum, l) => sum.add(l.quantity.mul(l.unitCost)),
    toDecimal(0)
  );
  const invoiced = await ctx.prisma.supplierInvoice.aggregate({
    where: { companyId, purchaseOrderId: po.id, status: { not: 'CANCELLED' } },
    _sum: { subtotal: true },
  });
  const invoicedValue = invoiced._sum.subtotal ?? toDecimal(0);
  const orderedValue = po.lines.reduce((sum, l) => sum.add(l.amount), toDecimal(0));

  return {
    purchaseOrder: po,
    orderedValue,
    receivedValue,
    invoicedValue,
    remainingValue: receivedValue.sub(invoicedValue),
  };
};

const baseCurrency = (tx: any, companyId: string, currencyId?: string | null) =>
  currencyId
    ? tx.currency.findFirst({ where: { id: currencyId, companyId } })
    : tx.currency.findFirst({ where: { companyId, isBase: true } });

export const invoiceResolvers = {
  Query: {
    customerInvoices: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.customerInvoice.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(user.role === 'ENGINEER'
            ? { projectId: { in: user.projectIds } }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    supplierInvoices: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.supplierInvoice.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.projectId ? { projectId: args.projectId } : {}),
          ...(user.role === 'ENGINEER'
            ? { projectId: { in: user.projectIds } }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    supplierInvoiceMatch: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const { id } = parseInput(idInput, args);
      const match = await poMatch(ctx, user.companyId, id);
      return {
        orderedValue: match.orderedValue.toString(),
        receivedValue: match.receivedValue.toString(),
        invoicedValue: match.invoicedValue.toString(),
        remainingValue: match.remainingValue.toString(),
      };
    },

    receipts: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.receipt.findMany({
        where: { companyId: user.companyId },
        orderBy: { date: 'desc' },
        ...page(args),
      });
    },

    supplierPayments: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.supplierPayment.findMany({
        where: { companyId: user.companyId },
        orderBy: { date: 'desc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createCustomerInvoice: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(customerInvoiceInput, input);

      const client = await ctx.prisma.client.findFirst({
        where: { id: data.clientId, companyId: user.companyId },
      });
      if (!client) throw new GraphQLError('Client not found');
      if (data.projectId) {
        const project = await ctx.prisma.project.findFirst({
          where: { id: data.projectId, companyId: user.companyId },
        });
        if (!project) throw new GraphQLError('Project not found');
      }
      const accountIds = [...new Set(data.lines.map((l) => l.accountId))];
      const accounts = await ctx.prisma.account.count({
        where: { id: { in: accountIds }, companyId: user.companyId, isActive: true },
      });
      if (accounts !== accountIds.length) throw new GraphQLError('An account is missing or inactive');

      const subtotal = sumLines(data.lines);
      const date = new Date(data.invoiceDate);
      const tax = await resolveTax(
        ctx,
        subtotal,
        data.taxCodeVersionId,
        data.taxAmount,
        date
      );
      const retention = toDecimal(data.retentionAmount ?? '0');
      const advance = toDecimal(data.advanceRecovery ?? '0');
      if (retention.add(advance).gt(subtotal.add(tax.tax))) {
        throw new GraphQLError('Retention and advance are more than the invoice');
      }
      const total = subtotal.add(tax.tax).sub(retention).sub(advance);

      return withTx(ctx, async (tx) => {
        const legal = await legalEntityFor(tx, user.companyId);
        const currency = await baseCurrency(tx, user.companyId, data.currencyId);
        const number = await nextNumber(tx, user.companyId, 'INVOICE', date.getFullYear(), 'INV-');
        return tx.customerInvoice.create({
          data: {
            companyId: user.companyId,
            legalEntityId: legal.id,
            clientId: client.id,
            projectId: data.projectId ?? null,
            number,
            description: data.description ?? null,
            invoiceDate: date,
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            currencyId: currency?.id ?? null,
            subtotal,
            taxCodeVersionId: tax.id,
            taxRate: tax.rate,
            taxAmount: tax.tax,
            retentionAmount: retention,
            advanceRecovery: advance,
            total,
            createdById: user.userId,
            lines: {
              create: data.lines.map((l) => ({
                companyId: user.companyId,
                accountId: l.accountId,
                description: l.description,
                quantity: toDecimal(l.quantity),
                unitPrice: toDecimal(l.unitPrice),
                amount: toDecimal(l.quantity).mul(toDecimal(l.unitPrice)),
              })),
            },
          },
        });
      });
    },

    postCustomerInvoice: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);

      const invoice = await ctx.prisma.customerInvoice.findFirst({
        where: { id, companyId: user.companyId },
        include: { lines: true },
      });
      if (!invoice) throw new GraphQLError('Invoice not found');
      if (invoice.status !== 'DRAFT') throw new GraphQLError('This invoice was already posted');
      await assertApprovedIfGated(ctx, 'CustomerInvoice', invoice.id);

      return withTx(ctx, async (tx) => {
        const acc = await controlAccounts(tx, user.companyId);
        const legal = await legalEntityFor(tx, user.companyId);
        const lines: any[] = [
          {
            accountId: acc.get('1100')!.id,
            debit: invoice.total,
            credit: toDecimal(0),
            description: `Invoice ${invoice.number}`,
          },
        ];
        if (invoice.retentionAmount.gt(0)) {
          lines.push({
            accountId: acc.get('1400')?.id ?? acc.get('1100')!.id,
            debit: invoice.retentionAmount,
            credit: toDecimal(0),
            description: 'Retention',
          });
        }
        if (invoice.advanceRecovery.gt(0)) {
          lines.push({
            accountId: acc.get('2300')?.id ?? acc.get('1100')!.id,
            debit: invoice.advanceRecovery,
            credit: toDecimal(0),
            description: 'Advance recovery',
          });
        }
        for (const l of invoice.lines) {
          lines.push({
            accountId: l.accountId,
            debit: toDecimal(0),
            credit: l.amount,
            description: l.description,
          });
        }
        if (invoice.taxAmount.gt(0)) {
          lines.push({
            accountId: acc.get('2100')?.id ?? acc.get('2000')!.id,
            debit: toDecimal(0),
            credit: invoice.taxAmount,
            description: 'VAT output',
          });
        }

        const entry = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId: legal.id,
          currencyId: invoice.currencyId,
          date: invoice.invoiceDate,
          description: `Customer invoice ${invoice.number}`,
          lines,
          sourceType: 'CUSTOMER_INVOICE',
          sourceId: invoice.id,
          projectId: invoice.projectId,
        });

        const updated = await tx.customerInvoice.update({
          where: { id: invoice.id },
          data: { status: 'POSTED', journalEntryId: entry.id },
        });

        await recordActivity(ctx, {
          action: 'finance.customer_invoice.posted',
          entityType: 'CustomerInvoice',
          entityId: invoice.id,
          projectId: invoice.projectId ?? undefined,
          legalEntityId: legal.id,
          after: { number: invoice.number, total: invoice.total.toString() },
        });
        return updated;
      });
    },

    recordReceipt: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(receiptInput, input);

      const invoice = data.invoiceId
        ? await ctx.prisma.customerInvoice.findFirst({
            where: { id: data.invoiceId, companyId: user.companyId },
          })
        : null;
      if (data.invoiceId && !invoice) throw new GraphQLError('Invoice not found');
      const clientId = invoice?.clientId ?? data.clientId;
      if (!clientId) throw new GraphQLError('Choose a client or an invoice');
      if (invoice) {
        if (!['POSTED', 'PARTIALLY_PAID'].includes(invoice.status)) {
          throw new GraphQLError('This invoice is not waiting for payment');
        }
        if (toDecimal(data.amount).gt(invoice.total.sub(invoice.paidAmount))) {
          throw new GraphQLError('The amount is more than what is still owed');
        }
      }
      const cash = await ctx.prisma.account.findFirst({
        where: { id: data.cashAccountId, companyId: user.companyId, isActive: true },
      });
      if (!cash) throw new GraphQLError('Cash account not found');

      const date = new Date(data.date);
      return withTx(ctx, async (tx) => {
        const acc = await controlAccounts(tx, user.companyId);
        const legal = await legalEntityFor(tx, user.companyId);
        const number = await nextNumber(tx, user.companyId, 'RECEIPT', date.getFullYear(), 'RCT-');
        const receipt = await tx.receipt.create({
          data: {
            companyId: user.companyId,
            clientId,
            invoiceId: invoice?.id ?? null,
            cashAccountId: cash.id,
            number,
            date,
            amount: toDecimal(data.amount),
            method: (data.method as any) ?? 'BANK',
            reference: data.reference ?? null,
            createdById: user.userId,
          },
        });

        const entry = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId: legal.id,
          currencyId: invoice?.currencyId ?? null,
          date,
          description: `Receipt ${number}`,
          lines: [
            { accountId: cash.id, debit: toDecimal(data.amount), credit: toDecimal(0) },
            { accountId: acc.get('1100')!.id, debit: toDecimal(0), credit: toDecimal(data.amount) },
          ],
          sourceType: 'RECEIPT',
          sourceId: receipt.id,
          projectId: invoice?.projectId ?? null,
        });

        await tx.receipt.update({ where: { id: receipt.id }, data: { journalEntryId: entry.id } });

        if (invoice) {
          const paid = invoice.paidAmount.add(toDecimal(data.amount));
          await tx.customerInvoice.update({
            where: { id: invoice.id },
            data: {
              paidAmount: paid,
              status: paid.gte(invoice.total) ? 'PAID' : 'PARTIALLY_PAID',
            },
          });
        }

        return tx.receipt.findUniqueOrThrow({ where: { id: receipt.id } });
      });
    },

    createSupplierInvoice: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(supplierInvoiceInput, input);

      const supplier = await ctx.prisma.client.findFirst({
        where: { id: data.supplierId, companyId: user.companyId },
      });
      if (!supplier) throw new GraphQLError('Supplier not found');
      if (data.projectId) {
        const project = await ctx.prisma.project.findFirst({
          where: { id: data.projectId, companyId: user.companyId },
        });
        if (!project) throw new GraphQLError('Project not found');
      }
      const accountIds = [...new Set(data.lines.map((l) => l.accountId))];
      const accounts = await ctx.prisma.account.count({
        where: { id: { in: accountIds }, companyId: user.companyId, isActive: true },
      });
      if (accounts !== accountIds.length) throw new GraphQLError('An account is missing or inactive');

      const subtotal = sumLines(data.lines);
      const date = new Date(data.invoiceDate);
      const tax = await resolveTax(
        ctx,
        subtotal,
        data.taxCodeVersionId,
        data.taxAmount,
        date
      );
      const total = subtotal.add(tax.tax);

      // Three-way match: the order's supplier, and no more than the value
      // actually received and not yet invoiced.
      if (data.purchaseOrderId) {
        const match = await poMatch(ctx, user.companyId, data.purchaseOrderId);
        if (match.purchaseOrder.supplierId !== supplier.id) {
          throw new GraphQLError('The purchase order belongs to another supplier');
        }
        if (!['APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(match.purchaseOrder.status)) {
          throw new GraphQLError('The purchase order is not approved');
        }
        if (subtotal.gt(match.remainingValue)) {
          throw new GraphQLError(
            `The invoice is more than the received value left (${match.remainingValue.toString()})`
          );
        }
        if (data.grnId) {
          const grn = await ctx.prisma.goodsReceivedNote.findFirst({
            where: {
              id: data.grnId,
              companyId: user.companyId,
              purchaseOrderId: match.purchaseOrder.id,
            },
          });
          if (!grn) throw new GraphQLError('Goods received note not found for this order');
        }
      }

      return withTx(ctx, async (tx) => {
        const legal = await legalEntityFor(tx, user.companyId);
        const currency = await baseCurrency(tx, user.companyId, data.currencyId);
        const internalNumber = await nextNumber(tx, user.companyId, 'BILL', date.getFullYear(), 'BILL-');
        return tx.supplierInvoice.create({
          data: {
            companyId: user.companyId,
            legalEntityId: legal.id,
            supplierId: supplier.id,
            projectId: data.projectId ?? null,
            purchaseOrderId: data.purchaseOrderId ?? null,
            grnId: data.grnId ?? null,
            number: data.number,
            internalNumber,
            description: data.description ?? null,
            invoiceDate: date,
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            currencyId: currency?.id ?? null,
            subtotal,
            taxCodeVersionId: tax.id,
            taxRate: tax.rate,
            taxAmount: tax.tax,
            total,
            createdById: user.userId,
            lines: {
              create: data.lines.map((l) => ({
                companyId: user.companyId,
                accountId: l.accountId,
                description: l.description,
                quantity: toDecimal(l.quantity),
                unitPrice: toDecimal(l.unitPrice),
                amount: toDecimal(l.quantity).mul(toDecimal(l.unitPrice)),
              })),
            },
          },
        });
      });
    },

    postSupplierInvoice: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);

      const invoice = await ctx.prisma.supplierInvoice.findFirst({
        where: { id, companyId: user.companyId },
        include: { lines: true },
      });
      if (!invoice) throw new GraphQLError('Supplier invoice not found');
      if (invoice.status !== 'DRAFT') throw new GraphQLError('This invoice was already posted');
      await assertApprovedIfGated(ctx, 'SupplierInvoice', invoice.id);

      return withTx(ctx, async (tx) => {
        const acc = await controlAccounts(tx, user.companyId);
        const legal = await legalEntityFor(tx, user.companyId);

        const lines: any[] = invoice.lines.map((l) => ({
          accountId: l.accountId,
          debit: l.amount,
          credit: toDecimal(0),
          description: l.description,
        }));
        if (invoice.taxAmount.gt(0)) {
          lines.push({
            accountId: acc.get('2110')?.id ?? acc.get('1100')!.id,
            debit: invoice.taxAmount,
            credit: toDecimal(0),
            description: 'VAT input',
          });
        }
        lines.push({
          accountId: acc.get('2000')!.id,
          debit: toDecimal(0),
          credit: invoice.total,
          description: `Supplier invoice ${invoice.number}`,
        });

        const entry = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId: legal.id,
          currencyId: invoice.currencyId,
          date: invoice.invoiceDate,
          description: `Supplier invoice ${invoice.number}`,
          lines,
          sourceType: 'SUPPLIER_INVOICE',
          sourceId: invoice.id,
          projectId: invoice.projectId,
        });

        const updated = await tx.supplierInvoice.update({
          where: { id: invoice.id },
          data: { status: 'POSTED', journalEntryId: entry.id },
        });
        await recordActivity(ctx, {
          action: 'finance.supplier_invoice.posted',
          entityType: 'SupplierInvoice',
          entityId: invoice.id,
          projectId: invoice.projectId ?? undefined,
          legalEntityId: legal.id,
          after: { number: invoice.number, total: invoice.total.toString() },
        });
        return updated;
      });
    },

    paySupplier: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(paymentInput, input);

      const invoice = data.invoiceId
        ? await ctx.prisma.supplierInvoice.findFirst({
            where: { id: data.invoiceId, companyId: user.companyId },
          })
        : null;
      if (data.invoiceId && !invoice) throw new GraphQLError('Supplier invoice not found');
      const supplierId = invoice?.supplierId ?? data.supplierId;
      if (!supplierId) throw new GraphQLError('Choose a supplier or an invoice');
      if (invoice) {
        if (!['POSTED', 'PARTIALLY_PAID'].includes(invoice.status)) {
          throw new GraphQLError('This invoice is not waiting for payment');
        }
        if (toDecimal(data.amount).gt(invoice.total.sub(invoice.paidAmount))) {
          throw new GraphQLError('The amount is more than what is still owed');
        }
      }
      const cash = await ctx.prisma.account.findFirst({
        where: { id: data.cashAccountId, companyId: user.companyId, isActive: true },
      });
      if (!cash) throw new GraphQLError('Cash account not found');

      const date = new Date(data.date);
      return withTx(ctx, async (tx) => {
        const acc = await controlAccounts(tx, user.companyId);
        const legal = await legalEntityFor(tx, user.companyId);
        const number = await nextNumber(tx, user.companyId, 'PAYMENT', date.getFullYear(), 'PAY-');
        const payment = await tx.supplierPayment.create({
          data: {
            companyId: user.companyId,
            supplierId,
            invoiceId: invoice?.id ?? null,
            cashAccountId: cash.id,
            number,
            date,
            amount: toDecimal(data.amount),
            method: (data.method as any) ?? 'BANK',
            reference: data.reference ?? null,
            createdById: user.userId,
          },
        });

        const entry = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId: legal.id,
          currencyId: invoice?.currencyId ?? null,
          date,
          description: `Supplier payment ${number}`,
          lines: [
            { accountId: acc.get('2000')!.id, debit: toDecimal(data.amount), credit: toDecimal(0) },
            { accountId: cash.id, debit: toDecimal(0), credit: toDecimal(data.amount) },
          ],
          sourceType: 'SUPPLIER_PAYMENT',
          sourceId: payment.id,
          projectId: invoice?.projectId ?? null,
        });

        await tx.supplierPayment.update({ where: { id: payment.id }, data: { journalEntryId: entry.id } });

        if (invoice) {
          const paid = invoice.paidAmount.add(toDecimal(data.amount));
          await tx.supplierInvoice.update({
            where: { id: invoice.id },
            data: {
              paidAmount: paid,
              status: paid.gte(invoice.total) ? 'PAID' : 'PARTIALLY_PAID',
            },
          });
        }

        return tx.supplierPayment.findUniqueOrThrow({ where: { id: payment.id } });
      });
    },
  },

  CustomerInvoice: {
    invoiceDate: (i: any) => isoDate(i.invoiceDate),
    dueDate: (i: any) => (i.dueDate ? isoDate(i.dueDate) : null),
    createdAt: (i: any) => i.createdAt.toISOString(),
    subtotal: (i: any) => i.subtotal.toString(),
    taxAmount: (i: any) => i.taxAmount.toString(),
    taxRate: (i: any) => (i.taxRate ? i.taxRate.toString() : null),
    retentionAmount: (i: any) => i.retentionAmount.toString(),
    advanceRecovery: (i: any) => i.advanceRecovery.toString(),
    total: (i: any) => i.total.toString(),
    paidAmount: (i: any) => i.paidAmount.toString(),
    client: (i: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: i.clientId } }),
    project: (i: any, _: unknown, ctx: Context) =>
      i.projectId ? ctx.prisma.project.findUnique({ where: { id: i.projectId } }) : null,
    lines: (i: any, _: unknown, ctx: Context) =>
      ctx.prisma.customerInvoiceLine.findMany({ where: { invoiceId: i.id } }),
  },

  CustomerInvoiceLine: {
    quantity: (l: any) => l.quantity.toString(),
    unitPrice: (l: any) => l.unitPrice.toString(),
    amount: (l: any) => l.amount.toString(),
    account: (l: any, _: unknown, ctx: Context) =>
      ctx.prisma.account.findUniqueOrThrow({ where: { id: l.accountId } }),
  },

  SupplierInvoice: {
    invoiceDate: (i: any) => isoDate(i.invoiceDate),
    dueDate: (i: any) => (i.dueDate ? isoDate(i.dueDate) : null),
    createdAt: (i: any) => i.createdAt.toISOString(),
    subtotal: (i: any) => i.subtotal.toString(),
    taxAmount: (i: any) => i.taxAmount.toString(),
    taxRate: (i: any) => (i.taxRate ? i.taxRate.toString() : null),
    total: (i: any) => i.total.toString(),
    paidAmount: (i: any) => i.paidAmount.toString(),
    supplier: (i: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: i.supplierId } }),
    purchaseOrder: (i: any, _: unknown, ctx: Context) =>
      i.purchaseOrderId ? ctx.prisma.purchaseOrder.findUnique({ where: { id: i.purchaseOrderId } }) : null,
    grn: (i: any, _: unknown, ctx: Context) =>
      i.grnId ? ctx.prisma.goodsReceivedNote.findUnique({ where: { id: i.grnId } }) : null,
    project: (i: any, _: unknown, ctx: Context) =>
      i.projectId ? ctx.prisma.project.findUnique({ where: { id: i.projectId } }) : null,
    lines: (i: any, _: unknown, ctx: Context) =>
      ctx.prisma.supplierInvoiceLine.findMany({ where: { invoiceId: i.id } }),
  },

  SupplierInvoiceLine: {
    quantity: (l: any) => l.quantity.toString(),
    unitPrice: (l: any) => l.unitPrice.toString(),
    amount: (l: any) => l.amount.toString(),
    account: (l: any, _: unknown, ctx: Context) =>
      ctx.prisma.account.findUniqueOrThrow({ where: { id: l.accountId } }),
  },

  Receipt: {
    date: (r: any) => isoDate(r.date),
    createdAt: (r: any) => r.createdAt.toISOString(),
    amount: (r: any) => r.amount.toString(),
    client: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: r.clientId } }),
    invoice: (r: any, _: unknown, ctx: Context) =>
      r.invoiceId
        ? ctx.prisma.customerInvoice.findUnique({ where: { id: r.invoiceId } })
        : null,
  },

  SupplierPayment: {
    date: (r: any) => isoDate(r.date),
    createdAt: (r: any) => r.createdAt.toISOString(),
    amount: (r: any) => r.amount.toString(),
    supplier: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: r.supplierId } }),
    invoice: (r: any, _: unknown, ctx: Context) =>
      r.invoiceId
        ? ctx.prisma.supplierInvoice.findUnique({ where: { id: r.invoiceId } })
        : null,
  },
};
