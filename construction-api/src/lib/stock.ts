import { GraphQLError } from 'graphql';
import { Prisma } from '@prisma/client';
import { toDecimal } from './money.js';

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

export const writeMovement = async (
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
    wastageQty?: Prisma.Decimal;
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
      wastageQty: opts.wastageQty ?? new Prisma.Decimal(0),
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
