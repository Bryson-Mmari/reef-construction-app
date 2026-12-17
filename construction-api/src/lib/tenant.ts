import { Prisma } from '@prisma/client';
import type { Context } from '../context.js';

// Runs a piece of work in a transaction. When the request already holds one
// (RLS mode), it reuses it: Prisma transaction clients cannot nest.
export const withTx = <T>(
  ctx: Context,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> => {
  if (ctx.inTransaction) {
    return fn(ctx.prisma as unknown as Prisma.TransactionClient);
  }
  return ctx.prisma.$transaction(fn);
};

// Sets the tenant for this transaction and switches to the restricted role.
// SET LOCAL is undone at commit, so a pooled connection never keeps it.
export const setTenant = async (
  tx: Prisma.TransactionClient,
  companyId: string,
  userId?: string
) => {
  await tx.$executeRaw`SELECT set_config('app.company_id', ${companyId}, true)`;
  if (userId) {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
  }
  // reef_app is a non-owner role, so row-level security applies.
  await tx.$executeRawUnsafe('SET LOCAL ROLE reef_app');
};

// Short tenant transaction, used by tests and by any path without a
// request-scoped transaction.
export const withTenant = <T>(
  client: { $transaction: (fn: (tx: Prisma.TransactionClient) => Promise<T>, opts?: any) => Promise<T> },
  companyId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> =>
  client.$transaction(
    async (tx) => {
      await setTenant(tx, companyId);
      return fn(tx);
    },
    { timeout: 60_000 }
  );
