import { GraphQLError } from 'graphql';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

const categoryInput = z.object({
  code: z.string().min(1).max(30),
  name: z.string().min(2).max(200),
  parentId: z.string().uuid().optional().nullable(),
});

const warehouseInput = z.object({
  code: z.string().min(1).max(30),
  name: z.string().min(2).max(200),
  type: z.enum(['CENTRAL', 'PROJECT', 'SITE']).optional(),
  branchId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
});

const itemInput = z.object({
  sku: z.string().min(1).max(50),
  name: z.string().min(2).max(200),
  description: z.string().max(500).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  baseUom: z.string().max(20).optional(),
  reorderLevel: moneyString.optional().nullable(),
  isStocked: z.boolean().optional(),
});

const movementFields = {
  warehouseId: z.string().uuid(),
  itemId: z.string().uuid(),
  projectId: z.string().uuid().optional().nullable(),
  boqItemId: z.string().uuid().optional().nullable(),
  costCodeId: z.string().uuid().optional().nullable(),
  reference: z.string().max(100).optional().nullable(),
  note: z.string().max(500).optional().nullable(),
  occurredAt: dateString.optional().nullable(),
};

const receiveInput = z.object({
  ...movementFields,
  quantity: moneyString,
  unitCost: moneyString,
});

const issueInput = z.object({
  ...movementFields,
  quantity: moneyString,
});

const transferInput = z.object({
  fromWarehouseId: z.string().uuid(),
  toWarehouseId: z.string().uuid(),
  itemId: z.string().uuid(),
  quantity: moneyString,
  reference: z.string().max(100).optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

const adjustInput = z.object({
  warehouseId: z.string().uuid(),
  itemId: z.string().uuid(),
  quantityDelta: z.string().regex(/^-?\d+(\.\d{1,6})?$/, 'enter a quantity'),
  unitCost: moneyString.optional().nullable(),
  reason: z.string().min(3).max(500),
});

const reverseInput = z.object({ id: z.string().uuid(), reason: z.string().min(3).max(500) });
const listInput = z.object({
  warehouseId: z.string().uuid().optional().nullable(),
  itemId: z.string().uuid().optional().nullable(),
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

// Locks the balance row for this item and warehouse (creating a zero row if
// needed), so two issues can never read the same quantity.
const lockBalance = async (tx: any, companyId: string, warehouseId: string, itemId: string) => {
  await tx.$executeRaw`
    INSERT INTO "inv_stock_balance" ("id", "companyId", "warehouseId", "itemId")
    VALUES (gen_random_uuid()::text, ${companyId}, ${warehouseId}, ${itemId})
    ON CONFLICT ("warehouseId", "itemId") DO NOTHING
  `;
  const rows: any[] = await tx.$queryRaw`
    SELECT * FROM "inv_stock_balance"
    WHERE "warehouseId" = ${warehouseId} AND "itemId" = ${itemId}
    FOR UPDATE
  `;
  return rows[0];
};

const writeMovement = async (
  tx: any,
  opts: {
    companyId: string;
    warehouseId: string;
    itemId: string;
    type: any;
    quantity: Prisma.Decimal; // signed
    unitCost: Prisma.Decimal | null; // null = use the current average
    projectId?: string | null;
    boqItemId?: string | null;
    costCodeId?: string | null;
    reference?: string | null;
    note?: string | null;
    occurredAt?: Date;
    sourceType?: string | null;
    sourceId?: string | null;
    transferGroupId?: string | null;
    reversalOfId?: string | null;
    createdById: string;
  }
) => {
  const bal = await lockBalance(tx, opts.companyId, opts.warehouseId, opts.itemId);
  const qty = toDecimal(bal.quantity);
  const val = toDecimal(bal.value);
  const avg = toDecimal(bal.averageCost);

  const newQty = qty.add(opts.quantity);
  if (newQty.lt(0)) {
    throw new GraphQLError('Not enough stock in this warehouse', {
      extensions: { code: 'STOCK_INSUFFICIENT' },
    });
  }

  const unitCost = opts.unitCost ?? avg;
  const value = opts.quantity.mul(unitCost).toDecimalPlaces(4);
  const newVal = newQty.eq(0) ? toDecimal(0) : val.add(value);
  const newAvg = newQty.eq(0) ? toDecimal(0) : newVal.div(newQty).toDecimalPlaces(4);

  const movement = await tx.stockMovement.create({
    data: {
      companyId: opts.companyId,
      warehouseId: opts.warehouseId,
      itemId: opts.itemId,
      type: opts.type,
      quantity: opts.quantity,
      unitCost,
      value,
      occurredAt: opts.occurredAt ?? new Date(),
      sourceType: opts.sourceType ?? null,
      sourceId: opts.sourceId ?? null,
      projectId: opts.projectId ?? null,
      boqItemId: opts.boqItemId ?? null,
      costCodeId: opts.costCodeId ?? null,
      reference: opts.reference ?? null,
      note: opts.note ?? null,
      transferGroupId: opts.transferGroupId ?? null,
      reversalOfId: opts.reversalOfId ?? null,
      createdById: opts.createdById,
    },
  });

  await tx.stockBalance.update({
    where: { id: bal.id },
    data: { quantity: newQty, value: newVal, averageCost: newAvg },
  });

  return movement;
};

const checkWarehouse = async (ctx: Context, companyId: string, warehouseId: string) => {
  const w = await ctx.prisma.warehouse.findFirst({
    where: { id: warehouseId, companyId },
  });
  if (!w) throw new GraphQLError('Warehouse not found');
  if (w.projectId) await loadProject(ctx, w.projectId);
  return w;
};

const checkItem = async (ctx: Context, companyId: string, itemId: string) => {
  const item = await ctx.prisma.stockItem.findFirst({
    where: { id: itemId, companyId, isActive: true },
  });
  if (!item) throw new GraphQLError('Stock item not found');
  return item;
};

export const inventoryResolvers = {
  Query: {
    materialCategories: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.materialCategory.findMany({
        where: { companyId: user.companyId },
        orderBy: { code: 'asc' },
      });
    },

    warehouses: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.warehouse.findMany({
        where: { companyId: user.companyId },
        orderBy: { name: 'asc' },
      });
    },

    stockItems: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.stockItem.findMany({
        where: { companyId: user.companyId },
        orderBy: { name: 'asc' },
      });
    },

    stockBalances: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const { warehouseId, itemId } = parseInput(listInput, args ?? {});
      return ctx.prisma.stockBalance.findMany({
        where: {
          companyId: user.companyId,
          ...(warehouseId ? { warehouseId } : {}),
          ...(itemId ? { itemId } : {}),
        },
        orderBy: { value: 'desc' },
        ...page(args),
      });
    },

    stockMovements: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const { warehouseId, itemId } = parseInput(listInput, args ?? {});
      return ctx.prisma.stockMovement.findMany({
        where: {
          companyId: user.companyId,
          ...(warehouseId ? { warehouseId } : {}),
          ...(itemId ? { itemId } : {}),
        },
        orderBy: { occurredAt: 'desc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createMaterialCategory: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(categoryInput, input);
      if (data.parentId) {
        const parent = await ctx.prisma.materialCategory.findFirst({
          where: { id: data.parentId, companyId: user.companyId },
        });
        if (!parent) throw new GraphQLError('Parent category not found');
      }
      try {
        return await ctx.prisma.materialCategory.create({
          data: { companyId: user.companyId, ...data, parentId: data.parentId ?? null },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This category code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    createWarehouse: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(warehouseInput, input);
      if (data.projectId) {
        await loadProject(ctx, data.projectId);
      }
      if (data.branchId) {
        const b = await ctx.prisma.branch.findFirst({
          where: { id: data.branchId, companyId: user.companyId },
        });
        if (!b) throw new GraphQLError('Branch not found');
      }
      try {
        return await ctx.prisma.warehouse.create({
          data: {
            companyId: user.companyId,
            code: data.code,
            name: data.name,
            type: (data.type as any) ?? 'CENTRAL',
            branchId: data.branchId ?? null,
            projectId: data.projectId ?? null,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This warehouse code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    createStockItem: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(itemInput, input);
      if (data.categoryId) {
        const c = await ctx.prisma.materialCategory.findFirst({
          where: { id: data.categoryId, companyId: user.companyId },
        });
        if (!c) throw new GraphQLError('Category not found');
      }
      try {
        return await ctx.prisma.stockItem.create({
          data: {
            companyId: user.companyId,
            sku: data.sku,
            name: data.name,
            description: data.description ?? null,
            categoryId: data.categoryId ?? null,
            baseUom: data.baseUom ?? 'unit',
            reorderLevel: data.reorderLevel ? toDecimal(data.reorderLevel) : null,
            isStocked: data.isStocked ?? true,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This SKU already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    receiveStock: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(receiveInput, input);
      const warehouse = await checkWarehouse(ctx, user.companyId, data.warehouseId);
      await checkItem(ctx, user.companyId, data.itemId);
      if (data.projectId) await loadProject(ctx, data.projectId);
      if (data.costCodeId) {
        const c = await ctx.prisma.costCode.findFirst({
          where: { id: data.costCodeId, companyId: user.companyId },
        });
        if (!c) throw new GraphQLError('Cost code not found');
      }
      if (data.boqItemId) {
        const b = await ctx.prisma.boqItem.findFirst({
          where: { id: data.boqItemId, companyId: user.companyId },
        });
        if (!b) throw new GraphQLError('BOQ item not found');
      }

      return withTx(ctx, (tx) =>
        writeMovement(tx, {
          companyId: user.companyId,
          warehouseId: warehouse.id,
          itemId: data.itemId,
          type: 'RECEIPT',
          quantity: toDecimal(data.quantity),
          unitCost: toDecimal(data.unitCost),
          projectId: data.projectId ?? warehouse.projectId ?? null,
          boqItemId: data.boqItemId ?? null,
          costCodeId: data.costCodeId ?? null,
          reference: data.reference ?? null,
          note: data.note ?? null,
          occurredAt: data.occurredAt ? new Date(data.occurredAt) : undefined,
          createdById: user.userId,
        })
      );
    },

    issueStock: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(issueInput, input);
      const warehouse = await checkWarehouse(ctx, user.companyId, data.warehouseId);
      await checkItem(ctx, user.companyId, data.itemId);
      if (data.projectId) await loadProject(ctx, data.projectId);

      return withTx(ctx, (tx) =>
        writeMovement(tx, {
          companyId: user.companyId,
          warehouseId: warehouse.id,
          itemId: data.itemId,
          type: 'ISSUE',
          quantity: toDecimal(data.quantity).neg(),
          unitCost: null, // the current average cost
          projectId: data.projectId ?? warehouse.projectId ?? null,
          boqItemId: data.boqItemId ?? null,
          costCodeId: data.costCodeId ?? null,
          reference: data.reference ?? null,
          note: data.note ?? null,
          occurredAt: data.occurredAt ? new Date(data.occurredAt) : undefined,
          createdById: user.userId,
        })
      );
    },

    transferStock: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(transferInput, input);
      if (data.fromWarehouseId === data.toWarehouseId) {
        throw new GraphQLError('Choose two different warehouses');
      }
      await checkWarehouse(ctx, user.companyId, data.fromWarehouseId);
      await checkWarehouse(ctx, user.companyId, data.toWarehouseId);
      await checkItem(ctx, user.companyId, data.itemId);

      return withTx(ctx, async (tx) => {
        const group = crypto.randomUUID();
        const out = await writeMovement(tx, {
          companyId: user.companyId,
          warehouseId: data.fromWarehouseId,
          itemId: data.itemId,
          type: 'TRANSFER_OUT',
          quantity: toDecimal(data.quantity).neg(),
          unitCost: null,
          reference: data.reference ?? null,
          note: data.note ?? null,
          transferGroupId: group,
          createdById: user.userId,
        });
        const inn = await writeMovement(tx, {
          companyId: user.companyId,
          warehouseId: data.toWarehouseId,
          itemId: data.itemId,
          type: 'TRANSFER_IN',
          quantity: toDecimal(data.quantity),
          unitCost: out.unitCost,
          reference: data.reference ?? null,
          note: data.note ?? null,
          transferGroupId: group,
          createdById: user.userId,
        });
        return [out, inn];
      });
    },

    adjustStock: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(adjustInput, input);
      const warehouse = await checkWarehouse(ctx, user.companyId, data.warehouseId);
      await checkItem(ctx, user.companyId, data.itemId);

      const delta = new Prisma.Decimal(data.quantityDelta);
      if (delta.eq(0)) throw new GraphQLError('The adjustment is zero');

      return withTx(ctx, (tx) =>
        writeMovement(tx, {
          companyId: user.companyId,
          warehouseId: warehouse.id,
          itemId: data.itemId,
          type: 'ADJUSTMENT',
          quantity: delta,
          unitCost: data.unitCost ? toDecimal(data.unitCost) : null,
          projectId: warehouse.projectId ?? null,
          note: data.reason,
          createdById: user.userId,
        })
      );
    },

    // Corrects a mistake without editing history: an opposite movement.
    reverseStockMovement: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(reverseInput, args);
      const original = await ctx.prisma.stockMovement.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!original) throw new GraphQLError('Movement not found');
      if (original.reversalOfId || (await ctx.prisma.stockMovement.findFirst({ where: { reversalOfId: original.id } }))) {
        throw new GraphQLError('This movement was already reversed');
      }

      return withTx(ctx, (tx) =>
        writeMovement(tx, {
          companyId: user.companyId,
          warehouseId: original.warehouseId,
          itemId: original.itemId,
          type: 'RETURN',
          quantity: original.quantity.neg(),
          unitCost: original.unitCost,
          projectId: original.projectId,
          boqItemId: original.boqItemId,
          costCodeId: original.costCodeId,
          reference: original.reference,
          note: `Reversal of ${original.id}: ${data.reason}`,
          reversalOfId: original.id,
          createdById: user.userId,
        })
      );
    },
  },

  MaterialCategory: {
    parent: (c: any, _: unknown, ctx: Context) =>
      c.parentId ? ctx.prisma.materialCategory.findUnique({ where: { id: c.parentId } }) : null,
  },

  Warehouse: {
    createdAt: (w: any) => w.createdAt.toISOString(),
    project: (w: any, _: unknown, ctx: Context) =>
      w.projectId ? ctx.prisma.project.findUnique({ where: { id: w.projectId } }) : null,
    branch: (w: any, _: unknown, ctx: Context) =>
      w.branchId ? ctx.prisma.branch.findUnique({ where: { id: w.branchId } }) : null,
  },

  StockItem: {
    reorderLevel: (i: any) => i.reorderLevel?.toString() ?? null,
    createdAt: (i: any) => i.createdAt.toISOString(),
    category: (i: any, _: unknown, ctx: Context) =>
      i.categoryId ? ctx.prisma.materialCategory.findUnique({ where: { id: i.categoryId } }) : null,
  },

  StockBalance: {
    quantity: (b: any) => b.quantity.toString(),
    value: (b: any) => b.value.toString(),
    averageCost: (b: any) => b.averageCost.toString(),
    warehouse: (b: any, _: unknown, ctx: Context) =>
      ctx.prisma.warehouse.findUniqueOrThrow({ where: { id: b.warehouseId } }),
    item: (b: any, _: unknown, ctx: Context) =>
      ctx.prisma.stockItem.findUniqueOrThrow({ where: { id: b.itemId } }),
  },

  StockMovement: {
    quantity: (m: any) => m.quantity.toString(),
    unitCost: (m: any) => m.unitCost.toString(),
    value: (m: any) => m.value.toString(),
    occurredAt: (m: any) => m.occurredAt.toISOString(),
    createdAt: (m: any) => m.createdAt.toISOString(),
    warehouse: (m: any, _: unknown, ctx: Context) =>
      ctx.prisma.warehouse.findUniqueOrThrow({ where: { id: m.warehouseId } }),
    item: (m: any, _: unknown, ctx: Context) =>
      ctx.prisma.stockItem.findUniqueOrThrow({ where: { id: m.itemId } }),
    project: (m: any, _: unknown, ctx: Context) =>
      m.projectId ? ctx.prisma.project.findUnique({ where: { id: m.projectId } }) : null,
    boqItem: (m: any, _: unknown, ctx: Context) =>
      m.boqItemId ? ctx.prisma.boqItem.findUnique({ where: { id: m.boqItemId } }) : null,
  },
};
