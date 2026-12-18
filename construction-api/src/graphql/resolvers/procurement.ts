import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { nextNumber } from '../../lib/sequences.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];
const APPROVERS = ['OWNER', 'ENGINEER'];

const reqLineInput = z.object({
  itemId: z.string().uuid().optional().nullable(),
  boqItemId: z.string().uuid().optional().nullable(),
  costCodeId: z.string().uuid().optional().nullable(),
  description: z.string().min(2).max(500),
  quantity: moneyString,
  uom: z.string().max(20).optional(),
  estimatedPrice: moneyString.optional().nullable(),
});

const requisitionInput = z.object({
  projectId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  neededBy: dateString.optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  lines: z.array(reqLineInput).min(1).max(100),
});

const poLineInput = z.object({
  itemId: z.string().uuid().optional().nullable(),
  boqItemId: z.string().uuid().optional().nullable(),
  costCodeId: z.string().uuid().optional().nullable(),
  description: z.string().min(2).max(500),
  quantity: moneyString,
  uom: z.string().max(20).optional(),
  unitPrice: moneyString,
  taxAmount: moneyString.optional().nullable(),
});

const poInput = z.object({
  supplierId: z.string().uuid(),
  projectId: z.string().uuid().optional().nullable(),
  requisitionId: z.string().uuid().optional().nullable(),
  expectedAt: dateString.optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  lines: z.array(poLineInput).min(1).max(100).optional(),
});

const decisionInput = z.object({
  id: z.string().uuid(),
  approve: z.boolean(),
  reason: z.string().max(500).optional().nullable(),
});

const cancelInput = z.object({
  id: z.string().uuid(),
  reason: z.string().min(3).max(500),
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

const approver = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!APPROVERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

const checkRefs = async (ctx: Context, companyId: string, line: any) => {
  if (line.itemId) {
    const i = await ctx.prisma.stockItem.findFirst({ where: { id: line.itemId, companyId } });
    if (!i) throw new GraphQLError('Stock item not found');
  }
  if (line.costCodeId) {
    const c = await ctx.prisma.costCode.findFirst({ where: { id: line.costCodeId, companyId } });
    if (!c) throw new GraphQLError('Cost code not found');
  }
  if (line.boqItemId) {
    const b = await ctx.prisma.boqItem.findFirst({ where: { id: line.boqItemId, companyId } });
    if (!b) throw new GraphQLError('BOQ item not found');
  }
};

export const procurementResolvers = {
  Query: {
    requisitions: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.purchaseRequisition.findMany({
        where: { companyId: user.companyId, ...(args?.status ? { status: args.status } : {}) },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    requisition: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const { id } = parseInput(idInput, args);
      return ctx.prisma.purchaseRequisition.findFirst({
        where: { id, companyId: user.companyId },
      });
    },

    purchaseOrders: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.purchaseOrder.findMany({
        where: { companyId: user.companyId, ...(args?.status ? { status: args.status } : {}) },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    purchaseOrder: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const { id } = parseInput(idInput, args);
      return ctx.prisma.purchaseOrder.findFirst({ where: { id, companyId: user.companyId } });
    },
  },

  Mutation: {
    createRequisition: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(requisitionInput, input);
      if (data.projectId) await loadProject(ctx, data.projectId);
      if (data.departmentId) {
        const d = await ctx.prisma.department.findFirst({
          where: { id: data.departmentId, companyId: user.companyId },
        });
        if (!d) throw new GraphQLError('Department not found');
      }
      for (const l of data.lines) await checkRefs(ctx, user.companyId, l);

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'REQUISITION',
          new Date().getFullYear(),
          'REQ-'
        );
        return tx.purchaseRequisition.create({
          data: {
            companyId: user.companyId,
            projectId: data.projectId ?? null,
            departmentId: data.departmentId ?? null,
            number,
            requestedById: user.userId,
            neededBy: data.neededBy ? new Date(data.neededBy) : null,
            currencyId: data.currencyId ?? null,
            notes: data.notes ?? null,
            lines: {
              create: data.lines.map((l) => {
                const qty = toDecimal(l.quantity);
                const price = l.estimatedPrice ? toDecimal(l.estimatedPrice) : null;
                return {
                  companyId: user.companyId,
                  itemId: l.itemId ?? null,
                  boqItemId: l.boqItemId ?? null,
                  costCodeId: l.costCodeId ?? null,
                  description: l.description,
                  quantity: qty,
                  uom: l.uom ?? 'unit',
                  estimatedPrice: price,
                  amount: price ? qty.mul(price) : null,
                };
              }),
            },
          },
        });
      });
    },

    submitRequisition: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.purchaseRequisition.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Requisition not found');
      if (row.status !== 'DRAFT') throw new GraphQLError('This requisition is not a draft');
      return ctx.prisma.purchaseRequisition.update({
        where: { id },
        data: { status: 'SUBMITTED' },
      });
    },

    decideRequisition: async (_: unknown, { input }: any, ctx: Context) => {
      const user = approver(ctx);
      const data = parseInput(decisionInput, input);
      const row = await ctx.prisma.purchaseRequisition.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Requisition not found');
      if (row.status !== 'SUBMITTED') throw new GraphQLError('This requisition is not waiting');
      if (!data.approve && !data.reason?.trim()) {
        throw new GraphQLError('Write a reason for rejecting');
      }
      return ctx.prisma.purchaseRequisition.update({
        where: { id: row.id },
        data: {
          status: data.approve ? 'APPROVED' : 'REJECTED',
          approvedById: user.userId,
          approvedAt: new Date(),
          rejectReason: data.approve ? null : data.reason?.trim() ?? null,
        },
      });
    },

    createPurchaseOrder: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(poInput, input);
      const supplier = await ctx.prisma.client.findFirst({
        where: { id: data.supplierId, companyId: user.companyId },
      });
      if (!supplier) throw new GraphQLError('Supplier not found');
      if (data.projectId) await loadProject(ctx, data.projectId);

      let lines: any[] = data.lines ?? [];
      if (data.requisitionId) {
        const req = await ctx.prisma.purchaseRequisition.findFirst({
          where: { id: data.requisitionId, companyId: user.companyId },
          include: { lines: true },
        });
        if (!req) throw new GraphQLError('Requisition not found');
        if (req.status !== 'APPROVED') throw new GraphQLError('The requisition is not approved');
        if (lines.length === 0) {
          lines = req.lines.map((l) => ({
            itemId: l.itemId,
            boqItemId: l.boqItemId,
            costCodeId: l.costCodeId,
            description: l.description,
            quantity: l.quantity.toString(),
            uom: l.uom,
            unitPrice: l.estimatedPrice?.toString() ?? '0',
            taxAmount: null,
          }));
        }
      }
      if (lines.length === 0) throw new GraphQLError('Add at least one line');
      for (const l of lines) await checkRefs(ctx, user.companyId, l);

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'PURCHASE_ORDER',
          new Date().getFullYear(),
          'PO-'
        );
        return tx.purchaseOrder.create({
          data: {
            companyId: user.companyId,
            projectId: data.projectId ?? null,
            supplierId: supplier.id,
            requisitionId: data.requisitionId ?? null,
            number,
            orderDate: new Date(),
            expectedAt: data.expectedAt ? new Date(data.expectedAt) : null,
            currencyId: data.currencyId ?? null,
            notes: data.notes ?? null,
            lines: {
              create: lines.map((l) => {
                const qty = toDecimal(l.quantity);
                const price = toDecimal(l.unitPrice);
                return {
                  companyId: user.companyId,
                  itemId: l.itemId ?? null,
                  boqItemId: l.boqItemId ?? null,
                  costCodeId: l.costCodeId ?? null,
                  description: l.description,
                  quantity: qty,
                  uom: l.uom ?? 'unit',
                  unitPrice: price,
                  amount: qty.mul(price),
                  taxAmount: l.taxAmount ? toDecimal(l.taxAmount) : toDecimal(0),
                };
              }),
            },
          },
        });
      });
    },

    submitPurchaseOrder: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.purchaseOrder.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Purchase order not found');
      if (row.status !== 'DRAFT') throw new GraphQLError('This order is not a draft');
      return ctx.prisma.purchaseOrder.update({
        where: { id },
        data: { status: 'PENDING_APPROVAL' },
      });
    },

    decidePurchaseOrder: async (_: unknown, { input }: any, ctx: Context) => {
      const user = approver(ctx);
      const data = parseInput(decisionInput, input);
      const row = await ctx.prisma.purchaseOrder.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Purchase order not found');
      if (row.status !== 'PENDING_APPROVAL') throw new GraphQLError('This order is not waiting');
      if (!data.approve && !data.reason?.trim()) {
        throw new GraphQLError('Write a reason for rejecting');
      }
      return ctx.prisma.purchaseOrder.update({
        where: { id: row.id },
        data: {
          status: data.approve ? 'APPROVED' : 'CANCELLED',
          approvedById: data.approve ? user.userId : null,
          approvedAt: data.approve ? new Date() : null,
          notes: data.approve
            ? row.notes
            : `${row.notes ? `${row.notes}\n` : ''}Rejected: ${data.reason?.trim()}`,
        },
      });
    },

    cancelPurchaseOrder: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(cancelInput, input);
      const row = await ctx.prisma.purchaseOrder.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Purchase order not found');
      if (!['DRAFT', 'PENDING_APPROVAL'].includes(row.status)) {
        throw new GraphQLError('An approved order cannot be cancelled this way');
      }
      return ctx.prisma.purchaseOrder.update({
        where: { id: row.id },
        data: {
          status: 'CANCELLED',
          notes: `${row.notes ? `${row.notes}\n` : ''}Cancelled: ${data.reason}`,
        },
      });
    },
  },

  PurchaseRequisition: {
    neededBy: (r: any) => isoDate(r.neededBy),
    approvedAt: (r: any) => r.approvedAt?.toISOString() ?? null,
    createdAt: (r: any) => r.createdAt.toISOString(),
    project: (r: any, _: unknown, ctx: Context) =>
      r.projectId ? ctx.prisma.project.findUnique({ where: { id: r.projectId } }) : null,
    requestedBy: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.user.findUnique({ where: { id: r.requestedById } }),
    approvedBy: (r: any, _: unknown, ctx: Context) =>
      r.approvedById ? ctx.prisma.user.findUnique({ where: { id: r.approvedById } }) : null,
    lines: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.purchaseRequisitionLine.findMany({ where: { requisitionId: r.id } }),
  },

  PurchaseRequisitionLine: {
    quantity: (l: any) => l.quantity.toString(),
    estimatedPrice: (l: any) => l.estimatedPrice?.toString() ?? null,
    amount: (l: any) => l.amount?.toString() ?? null,
    item: (l: any, _: unknown, ctx: Context) =>
      l.itemId ? ctx.prisma.stockItem.findUnique({ where: { id: l.itemId } }) : null,
    costCode: (l: any, _: unknown, ctx: Context) =>
      l.costCodeId ? ctx.prisma.costCode.findUnique({ where: { id: l.costCodeId } }) : null,
    boqItem: (l: any, _: unknown, ctx: Context) =>
      l.boqItemId ? ctx.prisma.boqItem.findUnique({ where: { id: l.boqItemId } }) : null,
  },

  PurchaseOrder: {
    orderDate: (o: any) => isoDate(o.orderDate),
    expectedAt: (o: any) => isoDate(o.expectedAt),
    approvedAt: (o: any) => o.approvedAt?.toISOString() ?? null,
    createdAt: (o: any) => o.createdAt.toISOString(),
    supplier: (o: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: o.supplierId } }),
    project: (o: any, _: unknown, ctx: Context) =>
      o.projectId ? ctx.prisma.project.findUnique({ where: { id: o.projectId } }) : null,
    requisition: (o: any, _: unknown, ctx: Context) =>
      o.requisitionId
        ? ctx.prisma.purchaseRequisition.findUnique({ where: { id: o.requisitionId } })
        : null,
    approvedBy: (o: any, _: unknown, ctx: Context) =>
      o.approvedById ? ctx.prisma.user.findUnique({ where: { id: o.approvedById } }) : null,
    lines: (o: any, _: unknown, ctx: Context) =>
      ctx.prisma.purchaseOrderLine.findMany({ where: { purchaseOrderId: o.id } }),
  },

  PurchaseOrderLine: {
    quantity: (l: any) => l.quantity.toString(),
    unitPrice: (l: any) => l.unitPrice.toString(),
    amount: (l: any) => l.amount.toString(),
    taxAmount: (l: any) => l.taxAmount.toString(),
    receivedQty: (l: any) => l.receivedQty.toString(),
    item: (l: any, _: unknown, ctx: Context) =>
      l.itemId ? ctx.prisma.stockItem.findUnique({ where: { id: l.itemId } }) : null,
    costCode: (l: any, _: unknown, ctx: Context) =>
      l.costCodeId ? ctx.prisma.costCode.findUnique({ where: { id: l.costCodeId } }) : null,
    boqItem: (l: any, _: unknown, ctx: Context) =>
      l.boqItemId ? ctx.prisma.boqItem.findUnique({ where: { id: l.boqItemId } }) : null,
  },
};
