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
import { writeMovement } from '../../lib/stock.js';
import { recordActivity } from '../../lib/activity.js';
import {
  asDraftQuantity,
  draftError,
  isDomainDraftError,
  shapeBalance,
  type StockDraftResult,
} from '../../lib/stockDraft.js';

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
  wastageQty: moneyString.optional().nullable(),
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

const checkWarehouse = async (ctx: Context, companyId: string, warehouseId: string) => {
  const w = await ctx.prisma.warehouse.findFirst({
    where: { id: warehouseId, companyId },
  });
  if (!w) throw new GraphQLError('Warehouse not found', { extensions: { code: 'NOT_FOUND' } });
  if (w.projectId) await loadProject(ctx, w.projectId);
  return w;
};

const checkItem = async (ctx: Context, companyId: string, itemId: string) => {
  const item = await ctx.prisma.stockItem.findFirst({
    where: { id: itemId, companyId, isActive: true },
  });
  if (!item) throw new GraphQLError('Stock item not found', { extensions: { code: 'NOT_FOUND' } });
  return item;
};

const runReceive = async (ctx: Context, user: any, data: any) => {
  const warehouse = await checkWarehouse(ctx, user.companyId, data.warehouseId);
  await checkItem(ctx, user.companyId, data.itemId);
  if (data.projectId) await loadProject(ctx, data.projectId);
  if (data.costCodeId) {
    const c = await ctx.prisma.costCode.findFirst({
      where: { id: data.costCodeId, companyId: user.companyId },
    });
    if (!c) throw new GraphQLError('Cost code not found', { extensions: { code: 'NOT_FOUND' } });
  }
  if (data.boqItemId) {
    const b = await ctx.prisma.boqItem.findFirst({
      where: { id: data.boqItemId, companyId: user.companyId },
    });
    if (!b) throw new GraphQLError('BOQ item not found', { extensions: { code: 'NOT_FOUND' } });
  }

  const movement = await withTx(ctx, (tx) =>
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
  return { movement, movements: [movement], warehouseId: warehouse.id, itemId: data.itemId, quantity: String(data.quantity) };
};

const runIssue = async (ctx: Context, user: any, data: any) => {
  const warehouse = await checkWarehouse(ctx, user.companyId, data.warehouseId);
  await checkItem(ctx, user.companyId, data.itemId);
  if (data.projectId) await loadProject(ctx, data.projectId);

  const qty = toDecimal(data.quantity);
  const wastage = data.wastageQty ? toDecimal(data.wastageQty) : toDecimal(0);
  if (wastage.gt(qty)) {
    throw new GraphQLError('Wastage cannot be more than the quantity issued', { extensions: { code: 'BAD_REQUEST' } });
  }
  if (data.boqItemId) {
    const boqItem = await ctx.prisma.boqItem.findFirst({
      where: {
        id: data.boqItemId,
        companyId: user.companyId,
        ...(data.projectId ? { boq: { projectId: data.projectId } } : {}),
      },
    });
    if (!boqItem) throw new GraphQLError('BOQ item not found', { extensions: { code: 'NOT_FOUND' } });
  }

  const movement = await withTx(ctx, async (tx) => {
    const movement = await writeMovement(tx, {
      companyId: user.companyId,
      warehouseId: warehouse.id,
      itemId: data.itemId,
      type: 'ISSUE',
      quantity: qty.neg(),
      unitCost: null, // the current average cost
      projectId: data.projectId ?? warehouse.projectId ?? null,
      boqItemId: data.boqItemId ?? null,
      costCodeId: data.costCodeId ?? null,
      reference: data.reference ?? null,
      note: data.note ?? null,
      wastageQty: wastage,
      occurredAt: data.occurredAt ? new Date(data.occurredAt) : undefined,
      createdById: user.userId,
    });

    // Wastage is part of the issue but not part of usable consumption.
    if (data.boqItemId) {
      await tx.boqItem.update({
        where: { id: data.boqItemId },
        data: {
          consumedQty: { increment: qty.sub(wastage) },
          wastedQty: { increment: wastage },
        },
      });
    }
    return movement;
  });
  return { movement, movements: [movement], warehouseId: warehouse.id, itemId: data.itemId, quantity: String(data.quantity) };
};

const runTransfer = async (ctx: Context, user: any, data: any) => {
  if (data.fromWarehouseId === data.toWarehouseId) {
    throw new GraphQLError('Choose two different warehouses', { extensions: { code: 'BAD_REQUEST' } });
  }
  await checkWarehouse(ctx, user.companyId, data.fromWarehouseId);
  await checkWarehouse(ctx, user.companyId, data.toWarehouseId);
  await checkItem(ctx, user.companyId, data.itemId);

  const movements = await withTx(ctx, async (tx) => {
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
  return { movements, warehouseId: data.fromWarehouseId, itemId: data.itemId, quantity: String(data.quantity) };
};

const runAdjust = async (ctx: Context, user: any, data: any) => {
  const warehouse = await checkWarehouse(ctx, user.companyId, data.warehouseId);
  await checkItem(ctx, user.companyId, data.itemId);

  const delta = new Prisma.Decimal(data.quantityDelta);
  if (delta.eq(0)) throw new GraphQLError('The adjustment is zero', { extensions: { code: 'BAD_REQUEST' } });

  const movement = await withTx(ctx, (tx) =>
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
  return { movement, movements: [movement], warehouseId: warehouse.id, itemId: data.itemId, quantity: String(data.quantityDelta) };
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
        if (!parent) throw new GraphQLError('Parent category not found', { extensions: { code: 'NOT_FOUND' } });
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
        if (!b) throw new GraphQLError('Branch not found', { extensions: { code: 'NOT_FOUND' } });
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
        if (!c) throw new GraphQLError('Category not found', { extensions: { code: 'NOT_FOUND' } });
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
      return (await runReceive(ctx, user, data)).movement;
    },

    issueStock: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(issueInput, input);
      return (await runIssue(ctx, user, data)).movement;
    },

    transferStock: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(transferInput, input);
      return (await runTransfer(ctx, user, data)).movements;
    },

    adjustStock: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(adjustInput, input);
      return (await runAdjust(ctx, user, data)).movement;
    },

    submitStockDraft: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const kind = input?.kind as 'RECEIVE' | 'ISSUE' | 'TRANSFER' | 'ADJUST';
      const rawWarehouseId = input?.warehouseId ?? input?.fromWarehouseId ?? '';
      const rawItemId = input?.itemId ?? '';
      const rawQuantity = asDraftQuantity(input);

      let data: any;
      try {
        if (kind === 'RECEIVE') {
          data = parseInput(receiveInput, {
            warehouseId: input.warehouseId,
            itemId: input.itemId,
            quantity: input.quantity,
            unitCost: input.unitCost,
            projectId: input.projectId ?? null,
            boqItemId: input.boqItemId ?? null,
            costCodeId: input.costCodeId ?? null,
            reference: input.reference ?? null,
            note: input.note ?? null,
            occurredAt: input.occurredAt ?? null,
          });
        } else if (kind === 'ISSUE') {
          data = parseInput(issueInput, {
            warehouseId: input.warehouseId,
            itemId: input.itemId,
            quantity: input.quantity,
            wastageQty: input.wastageQty ?? null,
            projectId: input.projectId ?? null,
            boqItemId: input.boqItemId ?? null,
            costCodeId: input.costCodeId ?? null,
            reference: input.reference ?? null,
            note: input.note ?? null,
            occurredAt: input.occurredAt ?? null,
          });
        } else if (kind === 'TRANSFER') {
          data = parseInput(transferInput, {
            fromWarehouseId: input.fromWarehouseId ?? input.warehouseId,
            toWarehouseId: input.toWarehouseId,
            itemId: input.itemId,
            quantity: input.quantity,
            reference: input.reference ?? null,
            note: input.note ?? null,
          });
        } else if (kind === 'ADJUST') {
          data = parseInput(adjustInput, {
            warehouseId: input.warehouseId,
            itemId: input.itemId,
            quantityDelta: input.quantityDelta ?? input.quantity,
            unitCost: input.unitCost ?? null,
            reason: input.reason,
          });
        } else {
          return {
            outcome: 'REJECTED',
            code: 'BAD_REQUEST',
            message: 'Unknown stock draft kind',
            kind: (kind ?? 'RECEIVE') as any,
            warehouseId: rawWarehouseId,
            itemId: rawItemId,
            quantity: rawQuantity,
            balance: null,
            movementIds: [],
            replayed: false,
          } as StockDraftResult;
        }
      } catch (err) {
        const result = draftError({
          outcome: 'REJECTED',
          err,
          kind,
          warehouseId: rawWarehouseId,
          itemId: rawItemId,
          quantity: rawQuantity,
        });
        await recordActivity(ctx, {
          action: 'sync.conflict',
          entityType: 'StockDraft',
          entityId: ctx.requestInfo.idempotencyKey ?? crypto.randomUUID(),
          projectId: input?.projectId ?? undefined,
          reason: result.message ?? undefined,
          after: { outcome: result.outcome, code: result.code, kind, warehouseId: rawWarehouseId, itemId: rawItemId, quantity: rawQuantity },
        }).catch(() => {});
        return result;
      }

      const warehouseId = kind === 'TRANSFER' ? data.fromWarehouseId : data.warehouseId;
      const itemId = data.itemId;
      const quantity = kind === 'ADJUST' ? String(data.quantityDelta) : String(data.quantity);

      try {
        let run: { movements: any[]; warehouseId: string; itemId: string; quantity: string };
        if (kind === 'RECEIVE') run = await runReceive(ctx, user, data);
        else if (kind === 'ISSUE') run = await runIssue(ctx, user, data);
        else if (kind === 'TRANSFER') run = await runTransfer(ctx, user, data);
        else run = await runAdjust(ctx, user, data);

        const balance = await ctx.prisma.stockBalance.findUnique({
          where: { warehouseId_itemId: { warehouseId: run.warehouseId, itemId: run.itemId } },
        });
        const movementIds = run.movements.map((m: any) => m.id);
        await recordActivity(ctx, {
          action: 'sync.push',
          entityType: 'StockDraft',
          entityId: movementIds[0] ?? crypto.randomUUID(),
          projectId: (data as any).projectId ?? undefined,
          after: { kind, warehouseId: run.warehouseId, itemId: run.itemId, quantity: run.quantity, movementIds },
        }).catch(() => {});
        return {
          outcome: 'ACCEPTED',
          code: null,
          message: null,
          kind,
          warehouseId: run.warehouseId,
          itemId: run.itemId,
          quantity: run.quantity,
          balance: shapeBalance(balance),
          movementIds,
          replayed: false,
        } as StockDraftResult;
      } catch (err) {
        if (err instanceof GraphQLError && err.extensions?.code === 'STOCK_INSUFFICIENT') {
          const balance = await ctx.prisma.stockBalance
            .findUnique({ where: { warehouseId_itemId: { warehouseId, itemId } } })
            .catch(() => null);
          await recordActivity(ctx, {
            action: 'sync.conflict',
            entityType: 'StockDraft',
            entityId: ctx.requestInfo.idempotencyKey ?? crypto.randomUUID(),
            projectId: (data as any).projectId ?? undefined,
            reason: err.message,
            after: { outcome: 'HELD', code: 'STOCK_INSUFFICIENT', kind, warehouseId, itemId, requestedQuantity: quantity },
          }).catch(() => {});
          return {
            outcome: 'HELD',
            code: 'STOCK_INSUFFICIENT',
            message: err.message,
            kind,
            warehouseId,
            itemId,
            quantity,
            balance: shapeBalance(balance),
            movementIds: [],
            replayed: false,
          } as StockDraftResult;
        }
        if (isDomainDraftError(err)) {
          const balance = await ctx.prisma.stockBalance
            .findUnique({ where: { warehouseId_itemId: { warehouseId, itemId } } })
            .catch(() => null);
          const result = draftError({ outcome: 'REJECTED', err, kind, warehouseId, itemId, quantity, balance });
          await recordActivity(ctx, {
            action: 'sync.conflict',
            entityType: 'StockDraft',
            entityId: ctx.requestInfo.idempotencyKey ?? crypto.randomUUID(),
            projectId: (data as any).projectId ?? undefined,
            reason: result.message ?? undefined,
            after: { outcome: 'REJECTED', code: result.code, kind, warehouseId, itemId, quantity },
          }).catch(() => {});
          return result;
        }
        throw err;
      }
    },

    // Corrects a mistake without editing history: an opposite movement.
    reverseStockMovement: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(reverseInput, args);
      const original = await ctx.prisma.stockMovement.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!original) throw new GraphQLError('Movement not found', { extensions: { code: 'NOT_FOUND' } });
      if (original.reversalOfId || (await ctx.prisma.stockMovement.findFirst({ where: { reversalOfId: original.id } }))) {
        throw new GraphQLError('This movement was already reversed', { extensions: { code: 'CONFLICT' } });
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
