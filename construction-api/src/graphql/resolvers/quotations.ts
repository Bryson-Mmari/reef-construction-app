import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { nextNumber } from '../../lib/sequences.js';
import { page } from '../../lib/pagination.js';

const MANAGERS = ['OWNER', 'ENGINEER'];

const lineInput = z.object({
  description: z.string().min(1).max(500),
  quantity: moneyString,
  unitPrice: moneyString,
});

const quotationInput = z.object({
  clientId: z.string().uuid(),
  opportunityId: z.string().uuid().optional().nullable(),
  validUntil: dateString.optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  taxAmount: moneyString.optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
  lines: z.array(lineInput).min(1).max(100),
});

const draftInput = z.object({
  validUntil: dateString.optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  taxAmount: moneyString.optional().nullable(),
  lines: z.array(lineInput).min(1).max(100).optional(),
});

const idInput = z.object({ id: z.string().uuid() });
const rejectInput = z.object({
  id: z.string().uuid(),
  reason: z.string().min(3).max(500),
});

const manager = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!MANAGERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

const totals = (
  lines: { quantity: string; unitPrice: string }[],
  taxAmount?: string | null
) => {
  const subtotal = lines.reduce(
    (s, l) => s.add(toDecimal(l.quantity).mul(toDecimal(l.unitPrice))),
    toDecimal(0)
  );
  const tax = toDecimal(taxAmount ?? '0');
  return { subtotal, tax, total: subtotal.add(tax) };
};

const expectStatus = (q: any, status: string, message: string) => {
  if (q.status !== status) throw new GraphQLError(message);
};

export const quotationResolvers = {
  Query: {
    crmQuotations: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      return ctx.prisma.crmQuotation.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.clientId ? { clientId: args.clientId } : {}),
          ...(args?.status ? { status: args.status } : {}),
        },
        orderBy: [{ number: 'desc' }, { version: 'desc' }],
        ...page(args),
      });
    },

    crmQuotation: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);
      return ctx.prisma.crmQuotation.findFirst({
        where: { id, companyId: user.companyId },
      });
    },
  },

  Mutation: {
    createQuotation: async (_: unknown, { input }: any, ctx: Context) => {
      const user = manager(ctx);
      const data = parseInput(quotationInput, input);

      const client = await ctx.prisma.client.findFirst({
        where: { id: data.clientId, companyId: user.companyId },
      });
      if (!client) throw new GraphQLError('Client not found');
      if (data.opportunityId) {
        const opp = await ctx.prisma.crmOpportunity.findFirst({
          where: { id: data.opportunityId, companyId: user.companyId },
        });
        if (!opp) throw new GraphQLError('Opportunity not found');
      }

      const { subtotal, tax, total } = totals(data.lines, data.taxAmount);

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'QUOTE',
          new Date().getFullYear(),
          'QT-'
        );
        return tx.crmQuotation.create({
          data: {
            companyId: user.companyId,
            clientId: client.id,
            opportunityId: data.opportunityId ?? null,
            number,
            version: 1,
            currencyId: data.currencyId ?? null,
            subtotal,
            taxAmount: tax,
            total,
            validUntil: data.validUntil ? new Date(data.validUntil) : null,
            notes: data.notes ?? null,
            createdById: user.userId,
            lines: {
              create: data.lines.map((l) => ({
                companyId: user.companyId,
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

    updateQuotationDraft: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = manager(ctx);
      const data = parseInput(draftInput, input);
      const q = await ctx.prisma.crmQuotation.findFirst({
        where: { id, companyId: user.companyId },
        include: { lines: true },
      });
      if (!q) throw new GraphQLError('Quotation not found');
      expectStatus(q, 'DRAFT', 'Only a draft can be edited');

      const lines = data.lines ?? q.lines.map((l) => ({
        description: l.description,
        quantity: l.quantity.toString(),
        unitPrice: l.unitPrice.toString(),
      }));
      const { subtotal, tax, total } = totals(lines, data.taxAmount ?? q.taxAmount.toString());

      return withTx(ctx, async (tx) => {
        if (data.lines) {
          await tx.crmQuotationLine.deleteMany({ where: { quotationId: q.id } });
          await tx.crmQuotationLine.createMany({
            data: data.lines.map((l) => ({
              companyId: user.companyId,
              quotationId: q.id,
              description: l.description,
              quantity: toDecimal(l.quantity),
              unitPrice: toDecimal(l.unitPrice),
              amount: toDecimal(l.quantity).mul(toDecimal(l.unitPrice)),
            })),
          });
        }
        return tx.crmQuotation.update({
          where: { id: q.id },
          data: {
            subtotal,
            taxAmount: tax,
            total,
            ...(data.validUntil !== undefined
              ? { validUntil: data.validUntil ? new Date(data.validUntil) : null }
              : {}),
            ...(data.notes !== undefined ? { notes: data.notes } : {}),
          },
        });
      });
    },

    // A revision keeps the number and becomes the next version.
    reviseQuotation: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);
      const q = await ctx.prisma.crmQuotation.findFirst({
        where: { id, companyId: user.companyId },
        include: { lines: true },
      });
      if (!q) throw new GraphQLError('Quotation not found');
      if (q.status === 'DRAFT') throw new GraphQLError('Finish or discard this draft first');

      const openDraft = await ctx.prisma.crmQuotation.findFirst({
        where: { companyId: user.companyId, number: q.number, status: 'DRAFT' },
      });
      if (openDraft) throw new GraphQLError('An open draft of this quotation already exists');

      const max = await ctx.prisma.crmQuotation.aggregate({
        where: { companyId: user.companyId, number: q.number },
        _max: { version: true },
      });

      return ctx.prisma.crmQuotation.create({
        data: {
          companyId: user.companyId,
          clientId: q.clientId,
          opportunityId: q.opportunityId,
          number: q.number,
          version: (max._max.version ?? q.version) + 1,
          currencyId: q.currencyId,
          subtotal: q.subtotal,
          taxAmount: q.taxAmount,
          total: q.total,
          validUntil: q.validUntil,
          notes: q.notes,
          createdById: user.userId,
          lines: {
            create: q.lines.map((l) => ({
              companyId: user.companyId,
              description: l.description,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              amount: l.amount,
            })),
          },
        },
      });
    },

    submitQuotation: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);
      const q = await ctx.prisma.crmQuotation.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!q) throw new GraphQLError('Quotation not found');
      expectStatus(q, 'DRAFT', 'Only a draft can be submitted');
      return ctx.prisma.crmQuotation.update({ where: { id }, data: { status: 'SUBMITTED' } });
    },

    approveQuotation: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);
      const q = await ctx.prisma.crmQuotation.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!q) throw new GraphQLError('Quotation not found');
      expectStatus(q, 'SUBMITTED', 'Only a submitted quotation can be approved');
      return ctx.prisma.crmQuotation.update({
        where: { id },
        data: { status: 'APPROVED', approvedAt: new Date(), approvedById: user.userId },
      });
    },

    sendQuotation: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);
      const q = await ctx.prisma.crmQuotation.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!q) throw new GraphQLError('Quotation not found');
      expectStatus(q, 'APPROVED', 'Approve the quotation before sending it');
      return ctx.prisma.crmQuotation.update({
        where: { id },
        data: { status: 'SENT', sentAt: new Date() },
      });
    },

    acceptQuotation: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);
      const q = await ctx.prisma.crmQuotation.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!q) throw new GraphQLError('Quotation not found');
      expectStatus(q, 'SENT', 'Only a sent quotation can be accepted');

      return withTx(ctx, async (tx) => {
        const updated = await tx.crmQuotation.update({
          where: { id },
          data: { status: 'ACCEPTED', decidedAt: new Date() },
        });
        if (q.opportunityId) {
          await tx.crmOpportunity.update({
            where: { id: q.opportunityId },
            data: { stage: 'WON', wonAt: new Date(), probability: 100 },
          });
        }
        return updated;
      });
    },

    rejectQuotation: async (_: unknown, { input }: any, ctx: Context) => {
      const user = manager(ctx);
      const data = parseInput(rejectInput, input);
      const q = await ctx.prisma.crmQuotation.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!q) throw new GraphQLError('Quotation not found');
      expectStatus(q, 'SENT', 'Only a sent quotation can be rejected');
      return ctx.prisma.crmQuotation.update({
        where: { id: q.id },
        data: {
          status: 'REJECTED',
          decidedAt: new Date(),
          rejectReason: data.reason,
        },
      });
    },
  },

  CrmQuotation: {
    subtotal: (q: any) => q.subtotal.toString(),
    taxAmount: (q: any) => q.taxAmount.toString(),
    total: (q: any) => q.total.toString(),
    validUntil: (q: any) => isoDate(q.validUntil),
    approvedAt: (q: any) => q.approvedAt?.toISOString() ?? null,
    sentAt: (q: any) => q.sentAt?.toISOString() ?? null,
    decidedAt: (q: any) => q.decidedAt?.toISOString() ?? null,
    createdAt: (q: any) => q.createdAt.toISOString(),
    client: (q: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: q.clientId } }),
    opportunity: (q: any, _: unknown, ctx: Context) =>
      q.opportunityId
        ? ctx.prisma.crmOpportunity.findUnique({ where: { id: q.opportunityId } })
        : null,
    lines: (q: any, _: unknown, ctx: Context) =>
      ctx.prisma.crmQuotationLine.findMany({ where: { quotationId: q.id } }),
  },

  CrmQuotationLine: {
    quantity: (l: any) => l.quantity.toString(),
    unitPrice: (l: any) => l.unitPrice.toString(),
    amount: (l: any) => l.amount.toString(),
  },
};
