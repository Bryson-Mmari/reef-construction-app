import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser, makeClient, makeProject, addMember } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;
let central = '';
let site = '';
let item = '';

beforeAll(async () => {
  const company = await makeCompany('Stock Draft Co');
  const other = await makeCompany('Other Stock Draft Co');
  const owner = await makeUser(company.id, 'OWNER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const worker = await makeUser(company.id, 'WORKER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, supervisor.user.id, 'SUPERVISOR');
  await addMember(project.id, worker.user.id, 'WORKER');
  ctx = { company, other, owner, supervisor, worker, accountant, otherOwner, project };
});

const submit = (input: any, caller: any, idempotencyKey?: string) =>
  gql(
    `mutation($input: StockDraftInput!) {
      submitStockDraft(input: $input) {
        outcome code message kind warehouseId itemId quantity
        balance { warehouseId itemId quantity value averageCost }
        movementIds replayed
      }
    }`,
    { input },
    { ...caller, idempotencyKey }
  );

describe('submitStockDraft', () => {
  it('creates warehouses and item', async () => {
    const c = await gql(
      `mutation($input: WarehouseInput!) { createWarehouse(input: $input) { id } }`,
      { input: { code: 'C1', name: 'Central', type: 'CENTRAL' } },
      ctx.owner
    );
    expect(c.errors).toBeUndefined();
    central = c.data!.createWarehouse.id;

    const s = await gql(
      `mutation($input: WarehouseInput!) { createWarehouse(input: $input) { id } }`,
      { input: { code: 'S1', name: 'Site', type: 'PROJECT', projectId: ctx.project.id } },
      ctx.owner
    );
    expect(s.errors).toBeUndefined();
    site = s.data!.createWarehouse.id;

    const i = await gql(
      `mutation($input: StockItemInput!) { createStockItem(input: $input) { id } }`,
      { input: { sku: 'DRAFT-1', name: 'Cement Draft', baseUom: 'bag' } },
      ctx.owner
    );
    expect(i.errors).toBeUndefined();
    item = i.data!.createStockItem.id;
  });

  it('RECEIVE is accepted and idempotent by idempotency key', async () => {
    const key = 'draft-receive-1';
    const input = { kind: 'RECEIVE', warehouseId: central, itemId: item, quantity: '10', unitCost: '100' };
    const first = await submit(input, ctx.owner, key);
    expect(first.errors).toBeUndefined();
    const r1 = first.data!.submitStockDraft;
    expect(r1.outcome).toBe('ACCEPTED');
    expect(r1.code).toBeNull();
    expect(r1.movementIds).toHaveLength(1);
    expect(r1.balance.quantity).toBe('10');
    expect(r1.balance.value).toBe('1000');

    const balBefore = await prisma.stockBalance.findUnique({ where: { warehouseId_itemId: { warehouseId: central, itemId: item } } });
    const second = await submit(input, ctx.owner, key);
    expect(second.errors).toBeUndefined();
    const r2 = second.data!.submitStockDraft;
    expect(r2.outcome).toBe('ACCEPTED');
    const balAfter = await prisma.stockBalance.findUnique({ where: { warehouseId_itemId: { warehouseId: central, itemId: item } } });
    expect(balAfter?.quantity.toString()).toBe(balBefore?.quantity.toString());
    expect(balAfter?.quantity.toString()).toBe('10');
  });

  it('ISSUE within stock accepted; ISSUE exceeding stock is HELD with no movement and sync.conflict audit', async () => {
    const ok = await submit({ kind: 'ISSUE', warehouseId: central, itemId: item, quantity: '4', projectId: ctx.project.id }, ctx.owner, 'draft-issue-ok');
    expect(ok.errors).toBeUndefined();
    expect(ok.data!.submitStockDraft.outcome).toBe('ACCEPTED');
    expect(ok.data!.submitStockDraft.balance.quantity).toBe('6');

    const movesBefore = await prisma.stockMovement.count({ where: { companyId: ctx.company.id, warehouseId: central, itemId: item } });
    const conflictsBefore = await prisma.activityEvent.count({ where: { companyId: ctx.company.id, action: 'sync.conflict' } });

    const bad = await submit({ kind: 'ISSUE', warehouseId: central, itemId: item, quantity: '999', projectId: ctx.project.id }, ctx.owner, 'draft-issue-held');
    expect(bad.errors).toBeUndefined();
    const r = bad.data!.submitStockDraft;
    expect(r.outcome).toBe('HELD');
    expect(r.code).toBe('STOCK_INSUFFICIENT');
    expect(r.message).toContain('Not enough stock');
    expect(r.balance.quantity).toBe('6');
    expect(r.movementIds).toHaveLength(0);

    const movesAfter = await prisma.stockMovement.count({ where: { companyId: ctx.company.id, warehouseId: central, itemId: item } });
    const conflictsAfter = await prisma.activityEvent.count({ where: { companyId: ctx.company.id, action: 'sync.conflict' } });
    expect(movesAfter).toBe(movesBefore);
    expect(conflictsAfter).toBeGreaterThanOrEqual(conflictsBefore + 1);
  });

  it('TRANSFER insufficient is HELD with full rollback; then reduced transfer succeeds', async () => {
    // central currently has 6
    const beforeCentral = await prisma.stockBalance.findUnique({ where: { warehouseId_itemId: { warehouseId: central, itemId: item } } });
    const beforeSite = await prisma.stockBalance.findUnique({ where: { warehouseId_itemId: { warehouseId: site, itemId: item } } });
    const movesBefore = await prisma.stockMovement.count({ where: { companyId: ctx.company.id, itemId: item, type: { in: ['TRANSFER_OUT', 'TRANSFER_IN'] } } });

    const held = await submit({ kind: 'TRANSFER', fromWarehouseId: central, toWarehouseId: site, itemId: item, quantity: '10' }, ctx.owner, 'draft-transfer-held');
    expect(held.errors).toBeUndefined();
    const hr = held.data!.submitStockDraft;
    expect(hr.outcome).toBe('HELD');
    expect(hr.code).toBe('STOCK_INSUFFICIENT');
    expect(hr.movementIds).toHaveLength(0);
    expect(hr.warehouseId).toBe(central);

    const afterCentral = await prisma.stockBalance.findUnique({ where: { warehouseId_itemId: { warehouseId: central, itemId: item } } });
    const afterSite = await prisma.stockBalance.findUnique({ where: { warehouseId_itemId: { warehouseId: site, itemId: item } } });
    const movesAfter = await prisma.stockMovement.count({ where: { companyId: ctx.company.id, itemId: item, type: { in: ['TRANSFER_OUT', 'TRANSFER_IN'] } } });
    expect(afterCentral?.quantity.toString()).toBe(beforeCentral?.quantity.toString());
    expect((afterSite?.quantity.toString() ?? '0')).toBe((beforeSite?.quantity.toString() ?? '0'));
    expect(movesAfter).toBe(movesBefore);

    const ok = await submit({ kind: 'TRANSFER', fromWarehouseId: central, toWarehouseId: site, itemId: item, quantity: '3' }, ctx.owner, 'draft-transfer-ok');
    expect(ok.errors).toBeUndefined();
    const or = ok.data!.submitStockDraft;
    expect(or.outcome).toBe('ACCEPTED');
    expect(or.movementIds).toHaveLength(2);

    const cBal = await prisma.stockBalance.findUnique({ where: { warehouseId_itemId: { warehouseId: central, itemId: item } } });
    const sBal = await prisma.stockBalance.findUnique({ where: { warehouseId_itemId: { warehouseId: site, itemId: item } } });
    expect(cBal?.quantity.toString()).toBe('3');
    expect(sBal?.quantity.toString()).toBe('3');
  });

  it('validation failure is REJECTED with no exception', async () => {
    const badAdjust = await submit({ kind: 'ADJUST', warehouseId: central, itemId: item, quantityDelta: '1', reason: 'ab' }, ctx.owner, 'draft-bad-adjust');
    expect(badAdjust.errors).toBeUndefined();
    expect(badAdjust.data!.submitStockDraft.outcome).toBe('REJECTED');
    expect(badAdjust.data!.submitStockDraft.code).toBeTruthy();
    expect(badAdjust.data!.submitStockDraft.message).toBeTruthy();

    const badReceive = await submit({ kind: 'RECEIVE', warehouseId: central, itemId: item, quantity: '1', unitCost: '' }, ctx.owner, 'draft-bad-receive');
    expect(badReceive.errors).toBeUndefined();
    expect(badReceive.data!.submitStockDraft.outcome).toBe('REJECTED');
    expect(badReceive.data!.submitStockDraft.code).toBeTruthy();
  });

  it('non-writer role is FORBIDDEN GraphQL error', async () => {
    const asWorker = await submit({ kind: 'RECEIVE', warehouseId: central, itemId: item, quantity: '1', unitCost: '10' }, ctx.worker, 'draft-worker');
    expect(asWorker.errors?.[0].code).toBe('FORBIDDEN');
    expect(asWorker.data).toBeNull();

    const asAccountant = await submit({ kind: 'RECEIVE', warehouseId: central, itemId: item, quantity: '1', unitCost: '10' }, ctx.accountant, 'draft-accountant');
    expect(asAccountant.errors?.[0].code).toBe('FORBIDDEN');
  });
});
