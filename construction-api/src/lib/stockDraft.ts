import { GraphQLError } from 'graphql';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { toDecimal } from './money.js';
import { writeMovement } from './stock.js';

export type StockDraftKind = 'RECEIVE' | 'ISSUE' | 'TRANSFER' | 'ADJUST';
export type StockDraftOutcome = 'ACCEPTED' | 'HELD' | 'REJECTED';

export type StockDraftBalance = {
  warehouseId: string;
  itemId: string;
  quantity: string;
  value: string;
  averageCost: string;
};

export type StockDraftResult = {
  outcome: StockDraftOutcome;
  code: string | null;
  message: string | null;
  kind: StockDraftKind;
  warehouseId: string;
  itemId: string;
  quantity: string;
  balance: StockDraftBalance | null;
  movementIds: string[];
  replayed: boolean;
};

export const decimalString = (v: any) => {
  if (v == null) return '0';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return String(v);
  if (typeof (v as Prisma.Decimal).toString === 'function') return (v as Prisma.Decimal).toString();
  return String(v);
};

export const shapeBalance = (b: any): StockDraftBalance | null => {
  if (!b) return null;
  return {
    warehouseId: b.warehouseId,
    itemId: b.itemId,
    quantity: decimalString(b.quantity),
    value: decimalString(b.value),
    averageCost: decimalString(b.averageCost),
  };
};

export const draftError = (opts: {
  outcome: StockDraftOutcome;
  err: unknown;
  kind: StockDraftKind;
  warehouseId: string;
  itemId: string;
  quantity: string;
  balance?: any;
}): StockDraftResult => {
  const err = opts.err;
  const gqlErr = err instanceof GraphQLError ? err : null;
  const code = gqlErr ? String((gqlErr.extensions?.code as string) ?? 'BAD_REQUEST') : 'BAD_REQUEST';
  const message = err instanceof Error ? err.message : 'Invalid request';
  return {
    outcome: opts.outcome,
    code,
    message,
    kind: opts.kind,
    warehouseId: opts.warehouseId,
    itemId: opts.itemId,
    quantity: opts.quantity,
    balance: shapeBalance(opts.balance),
    movementIds: [],
    replayed: false,
  };
};

export const isDomainDraftError = (err: unknown) => {
  if (!(err instanceof GraphQLError)) return false;
  const code = String(err.extensions?.code ?? '');
  if (['BAD_USER_INPUT', 'BAD_REQUEST', 'NOT_FOUND', 'CONFLICT'].includes(code)) return true;
  return ['Warehouse not found', 'Stock item not found', 'Choose two different warehouses', 'Parent category not found', 'Branch not found', 'Category not found', 'Cost code not found', 'BOQ item not found', 'Wastage cannot be more than the quantity issued', 'The adjustment is zero', 'Movement not found', 'This movement was already reversed'].includes(err.message);
};

export const asDraftQuantity = (input: any) => {
  const q = input?.quantity ?? input?.quantityDelta ?? '0';
  return typeof q === 'string' ? q : String(q ?? '0');
};
