import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { nextNumber } from '../../lib/sequences.js';
import { writeMovement } from '../../lib/stock.js';
import { recordActivity } from '../../lib/activity.js';
import { page } from '../../lib/pagination.js';

const WRITERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

const grnInput = z.object({
  purchaseOrderId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  receivedAt: dateString.optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  lines: z
    .array(
      z.object({
        poLineId: z.string().uuid(),
        quantity: moneyString,
        unitCost: moneyString.optional().nullable(),
      })
    )
    .min(1)
    .max(200),
});

const idInput = z.object({ id: z.string().uuid() });

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!WRITERS.includes(user.role)) throw forbid();
  return user;
};

const iso = (d: Date) => d.toISOString();

export const goodsReceivedResolvers = {
  Query: {
    goodsReceivedNotes: async (_: unknown, args: any, ctx: Context) => {
      writer(ctx);
      return ctx.prisma.goodsReceivedNote.findMany({
        where: {
          companyId: ctx.user!.companyId,
          ...(args?.purchaseOrderId ? { purchaseOrderId: args.purchaseOrderId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    goodsReceivedNote: async (_: unknown, args: any, ctx: Context) => {
      writer(ctx);
      const { id } = parseInput(idInput, args);
      return ctx.prisma.goodsReceivedNote.findFirst({
        where: { id, companyId: ctx.user!.companyId },
      });
    },
  },

  Mutation: {
    receivePurchaseOrder: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(grnInput, input);

      const po = await ctx.prisma.purchaseOrder.findFirst({
        where: { id: data.purchaseOrderId, companyId: user.companyId },
        include: { lines: true },
      });
      if (!po) throw new GraphQLError('Purchase order not found');
      if (!['APPROVED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
        throw new GraphQLError('Only an approved purchase order can be received');
      }

      const warehouse = await ctx.prisma.warehouse.findFirst({
        where: { id: data.warehouseId, companyId: user.companyId },
      });
      if (!warehouse) throw new GraphQLError('Warehouse not found');
      if (warehouse.projectId) await loadProject(ctx, warehouse.projectId);

      for (const line of data.lines) {
        const poLine = po.lines.find((l) => l.id === line.poLineId);
        if (!poLine) throw new GraphQLError('That line is not on this order');
        if (!poLine.itemId) {
          throw new GraphQLError('Only stock items can be received into a warehouse');
        }
        const qty = toDecimal(line.quantity);
        if (qty.lte(0)) throw new GraphQLError('The quantity must be above zero');
        if (poLine.receivedQty.add(qty).gt(poLine.quantity)) {
          throw new GraphQLError(`More than the ordered quantity on ${poLine.description}`);
        }
      }

      return withTx(ctx, async (tx) => {
        const receivedAt = data.receivedAt ? new Date(data.receivedAt) : new Date();
        const number = await nextNumber(
          tx,
          user.companyId,
          'GRN',
          receivedAt.getFullYear(),
          'GRN-'
        );

        const grn = await tx.goodsReceivedNote.create({
          data: {
            companyId: user.companyId,
            purchaseOrderId: po.id,
            warehouseId: warehouse.id,
            number,
            receivedAt,
            receivedById: user.userId,
            notes: data.notes ?? null,
          },
        });

        for (const line of data.lines) {
          const poLine = po.lines.find((l) => l.id === line.poLineId)!;
          const qty = toDecimal(line.quantity);
          const unitCost = line.unitCost
            ? toDecimal(line.unitCost)
            : poLine.unitPrice;

          const movement = await writeMovement(tx, {
            companyId: user.companyId,
            warehouseId: warehouse.id,
            itemId: poLine.itemId!,
            type: 'RECEIPT',
            quantity: qty,
            unitCost,
            projectId: po.projectId,
            boqItemId: poLine.boqItemId,
            costCodeId: poLine.costCodeId,
            sourceType: 'GRN',
            sourceId: grn.id,
            reference: number,
            createdById: user.userId,
          });

          await tx.goodsReceivedNoteLine.create({
            data: {
              companyId: user.companyId,
              grnId: grn.id,
              poLineId: poLine.id,
              itemId: poLine.itemId!,
              quantity: qty,
              unitCost,
              stockMovementId: movement.id,
            },
          });

          await tx.purchaseOrderLine.update({
            where: { id: poLine.id },
            data: { receivedQty: { increment: qty } },
          });
        }

        const updatedLines = await tx.purchaseOrderLine.findMany({
          where: { purchaseOrderId: po.id },
        });
        const complete = updatedLines.every((l) => l.receivedQty.gte(l.quantity));
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { status: complete ? 'RECEIVED' : 'PARTIALLY_RECEIVED' },
        });

        await recordActivity(ctx, {
          action: 'procurement.goods_received',
          entityType: 'GoodsReceivedNote',
          entityId: grn.id,
          projectId: po.projectId ?? undefined,
          after: { number, purchaseOrder: po.number },
        });

        return grn;
      });
    },
  },

  GoodsReceivedNote: {
    receivedAt: (g: any) => iso(g.receivedAt),
    createdAt: (g: any) => iso(g.createdAt),
    purchaseOrder: (g: any, _: unknown, ctx: Context) =>
      ctx.prisma.purchaseOrder.findUniqueOrThrow({ where: { id: g.purchaseOrderId } }),
    warehouse: (g: any, _: unknown, ctx: Context) =>
      ctx.prisma.warehouse.findUniqueOrThrow({ where: { id: g.warehouseId } }),
    receivedBy: (g: any, _: unknown, ctx: Context) =>
      ctx.prisma.user.findUniqueOrThrow({ where: { id: g.receivedById } }),
    lines: (g: any, _: unknown, ctx: Context) =>
      ctx.prisma.goodsReceivedNoteLine.findMany({ where: { grnId: g.id } }),
  },

  GoodsReceivedNoteLine: {
    quantity: (l: any) => l.quantity.toString(),
    unitCost: (l: any) => l.unitCost.toString(),
    item: (l: any, _: unknown, ctx: Context) =>
      ctx.prisma.stockItem.findUniqueOrThrow({ where: { id: l.itemId } }),
    poLine: (l: any, _: unknown, ctx: Context) =>
      ctx.prisma.purchaseOrderLine.findUniqueOrThrow({ where: { id: l.poLineId } }),
    stockMovement: (l: any, _: unknown, ctx: Context) =>
      l.stockMovementId
        ? ctx.prisma.stockMovement.findUnique({ where: { id: l.stockMovementId } })
        : null,
  },
};
