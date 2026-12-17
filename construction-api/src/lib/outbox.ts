import { prisma } from './prisma.js';

export type OutboxHandler = (payload: any) => Promise<void>;

export const enqueue = (
  type: string,
  payload: unknown,
  companyId?: string | null
) =>
  prisma.outboxEvent.create({
    data: {
      type,
      payload: payload as any,
      companyId: companyId ?? null,
    },
  });

export const enqueueLater = (
  type: string,
  payload: unknown,
  companyId?: string | null
) => {
  void enqueue(type, payload, companyId).catch((e) =>
    console.error('outbox enqueue failed:', e)
  );
};

// Claims a batch with SKIP LOCKED, so several API/worker instances can drain
// the same queue without sending anything twice.
export const drain = async (
  handlers: Record<string, OutboxHandler>,
  limit = 10
) => {
  const rows: any[] = await prisma.$queryRaw`
    UPDATE "outbox_event"
    SET status = 'PROCESSING', "lockedAt" = now(), attempts = attempts + 1
    WHERE id IN (
      SELECT id FROM "outbox_event"
      WHERE status = 'PENDING' AND "availableAt" <= now()
      ORDER BY "createdAt"
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, type, payload, attempts
  `;

  for (const row of rows) {
    try {
      const handler = handlers[row.type];
      if (!handler) throw new Error(`No handler for ${row.type}`);
      await handler(row.payload);
      await prisma.outboxEvent.update({
        where: { id: row.id },
        data: { status: 'DONE', processedAt: new Date(), lockedAt: null },
      });
    } catch (e: any) {
      const failed = row.attempts >= 5;
      await prisma.outboxEvent.update({
        where: { id: row.id },
        data: {
          status: failed ? 'FAILED' : 'PENDING',
          lockedAt: null,
          lastError: String(e?.message ?? e).slice(0, 500),
          availableAt: new Date(
            Date.now() + Math.min(2 ** row.attempts * 5000, 3600_000)
          ),
        },
      });
    }
  }
  return rows.length;
};
