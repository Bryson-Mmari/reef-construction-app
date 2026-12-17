import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { enqueue } from '../src/lib/outbox.js';
import { drainOutboxOnce } from '../src/workers/outbox.js';
import { withTenant } from '../src/lib/tenant.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Outbox Co');
  const other = await makeCompany('Other Outbox Co');
  const owner = await makeUser(company.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  ctx = { company, other, owner, client, project };
});

describe('outbox', () => {
  it('delivers a queued notification once', async () => {
    await enqueue(
      'NOTIFY',
      {
        companyId: ctx.company.id,
        userIds: [ctx.owner.user.id],
        type: 'TASK_ASSIGNED',
        title: 'Queued hello',
        body: 'Delivered by the worker',
      },
      ctx.company.id
    );

    const count = await prisma.notification.count({
      where: { userId: ctx.owner.user.id, title: 'Queued hello' },
    });
    expect(count).toBe(0);

    await drainOutboxOnce();

    const after = await prisma.notification.count({
      where: { userId: ctx.owner.user.id, title: 'Queued hello' },
    });
    expect(after).toBe(1);

    // Nothing left to claim.
    await drainOutboxOnce();
    expect(
      await prisma.notification.count({
        where: { userId: ctx.owner.user.id, title: 'Queued hello' },
      })
    ).toBe(1);
  });

  it('keeps a failing event with its error for a retry', async () => {
    const row = await enqueue('NOT_HANDLED', {}, ctx.company.id);
    await drainOutboxOnce();
    const after = await prisma.outboxEvent.findUniqueOrThrow({ where: { id: row.id } });
    expect(after.status).toBe('PENDING');
    expect(after.attempts).toBe(1);
    expect(after.lastError).toContain('No handler');
  });
});

describe('activity timeline', () => {
  it('records a budget change with before, after and reason', async () => {
    const line = await gql(
      `mutation($input: BudgetLineInput!) { createBudgetLine(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, category: 'Materials', plannedAmount: '1000000' } },
      ctx.owner
    );
    const id = line.data!.createBudgetLine.id;

    const changed = await gql(
      `mutation($id: ID!, $newAmount: String!, $reason: String!) {
        changeBudgetLine(id: $id, newAmount: $newAmount, reason: $reason) { id }
      }`,
      { id, newAmount: '1500000', reason: 'Cement price rose' },
      ctx.owner
    );
    expect(changed.errors).toBeUndefined();

    const event = await prisma.activityEvent.findFirstOrThrow({
      where: { entityType: 'BudgetLine', entityId: id },
      orderBy: { createdAt: 'desc' },
    });
    expect(event.action).toBe('budget.line.changed');
    expect(event.actingRole).toBe('OWNER');
    expect(event.reason).toBe('Cement price rose');
    expect((event.before as any).plannedAmount).toBe('1000000');
    expect((event.after as any).plannedAmount).toBe('1500000');
  });

  it('is tenant isolated', async () => {
    const own = await withTenant(prisma, ctx.company.id, (tx) =>
      tx.activityEvent.count()
    );
    expect(own).toBeGreaterThan(0);

    const other = await withTenant(prisma, ctx.other.id, (tx) =>
      tx.activityEvent.count()
    );
    expect(other).toBe(0);
  });
});
