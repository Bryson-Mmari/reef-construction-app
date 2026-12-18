import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;
let central = '';
let store = '';
let item = '';

beforeAll(async () => {
  const company = await makeCompany('Inventory Co');
  const other = await makeCompany('Other Inventory Co');
  const owner = await makeUser(company.id, 'OWNER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, supervisor.user.id, 'SUPERVISOR');
  await addMember(project.id, worker.user.id, 'WORKER');
  ctx = { company, other, owner, supervisor, worker, otherOwner, project };
});

describe('inventory', () => {
  it('creates a category, warehouses and an item', async () => {
    const cat = await gql(
      `mutation($input: MaterialCategoryInput!) { createMaterialCategory(input: $input) { id } }`,
      { input: { code: 'CEM', name: 'Cement' } },
      ctx.owner
    );
    expect(cat.errors).toBeUndefined();

    const c = await gql(
      `mutation($input: WarehouseInput!) { createWarehouse(input: $input) { id } }`,
      { input: { code: 'MAIN', name: 'Main store', type: 'CENTRAL' } },
      ctx.owner
    );
    central = c.data!.createWarehouse.id;

    const st = await gql(
      `mutation($input: WarehouseInput!) { createWarehouse(input: $input) { id } }`,
      { input: { code: 'SITE-A', name: 'Site A store', type: 'PROJECT', projectId: ctx.project.id } },
      ctx.owner
    );
    store = st.data!.createWarehouse.id;

    const i = await gql(
      `mutation($input: StockItemInput!) { createStockItem(input: $input) { id } }`,
      { input: { sku: 'CEM-50', name: 'Cement 50kg', categoryId: cat.data!.createMaterialCategory.id, baseUom: 'bag' } },
      ctx.owner
    );
    item = i.data!.createStockItem.id;

    const dup = await gql(
      `mutation($input: StockItemInput!) { createStockItem(input: $input) { id } }`,
      { input: { sku: 'CEM-50', name: 'Again' } },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');
  });

  const receive = (qty: string, cost: string, warehouse = central) =>
    gql(
      `mutation($input: ReceiveStockInput!) { receiveStock(input: $input) { id value } }`,
      { input: { warehouseId: warehouse, itemId: item, quantity: qty, unitCost: cost } },
      ctx.owner
    );

  const issue = (qty: string, warehouse = store) =>
    gql(
      `mutation($input: IssueStockInput!) {
        issueStock(input: $input) { id quantity value }
      }`,
      { input: { warehouseId: warehouse, itemId: item, quantity: qty, projectId: ctx.project.id } },
      ctx.owner
    );

  const balance = async (warehouse: string) =>
    (
      await gql(
        `query($w: ID!, $i: ID!) { stockBalances(warehouseId: $w, itemId: $i) { quantity value averageCost } }`,
        { w: warehouse, i: item },
        ctx.owner
      )
    ).data!.stockBalances[0];

  it('keeps the weighted average over receipts', async () => {
    await receive('10', '100');
    await receive('10', '200');
    const b = await balance(central);
    expect(b.quantity).toBe('20');
    expect(b.value).toBe('3000');
    expect(b.averageCost).toBe('150');
  });

  it('issues at the average cost', async () => {
    const res = await issue('5', central);
    expect(res.errors).toBeUndefined();
    const b = await balance(central);
    expect(b.quantity).toBe('15');
    expect(b.value).toBe('2250');
    expect(res.data!.issueStock.value).toBe('-750');
  });

  it('transfers with equal value on both sides', async () => {
    const res = await gql(
      `mutation($input: TransferStockInput!) {
        transferStock(input: $input) { id type value unitCost }
      }`,
      { input: { fromWarehouseId: central, toWarehouseId: store, itemId: item, quantity: '5' } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    const [out, inn] = res.data!.transferStock;
    expect(out.value).toBe('-750');
    expect(inn.value).toBe('750');
    expect(out.unitCost).toBe(inn.unitCost);

    expect((await balance(central)).quantity).toBe('10');
    expect((await balance(store)).quantity).toBe('5');
    expect((await balance(store)).value).toBe('750');
  });

  it('adjusts with a reason and refuses negative stock', async () => {
    const res = await gql(
      `mutation($input: AdjustStockInput!) { adjustStock(input: $input) { quantity } }`,
      { input: { warehouseId: central, itemId: item, quantityDelta: '-2', reason: 'Broken bags' } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect((await balance(central)).quantity).toBe('8');

    const tooMuch = await issue('100', central);
    expect(tooMuch.errors?.[0].code).toBe('STOCK_INSUFFICIENT');
  });

  it('serializes two issues, so stock never goes negative', async () => {
    const [a, b] = await Promise.all([issue('4'), issue('4')]);
    const ok = [a, b].filter((r) => !r.errors);
    const failed = [a, b].filter((r) => r.errors);
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((await balance(store)).quantity).toBe('1');
  });

  it('reverses a movement instead of editing it', async () => {
    const movements = await gql(
      `query($w: ID!) { stockMovements(warehouseId: $w) { id type quantity } }`,
      { w: store },
      ctx.owner
    );
    const issue = movements.data!.stockMovements.find((m: any) => m.type === 'ISSUE');

    const reversed = await gql(
      `mutation($id: ID!, $reason: String!) {
        reverseStockMovement(id: $id, reason: $reason) { id type quantity reversalOfId }
      }`,
      { id: issue.id, reason: 'Wrong item' },
      ctx.owner
    );
    expect(reversed.errors).toBeUndefined();
    expect(reversed.data!.reverseStockMovement.quantity).toBe('4');
    expect((await balance(store)).quantity).toBe('5');

    await expect(
      prisma.stockMovement.update({ where: { id: issue.id }, data: { note: 'edited' } })
    ).rejects.toThrow();
  });

  it('refuses a worker and hides other companies', async () => {
    const denied = await gql(
      `mutation($input: ReceiveStockInput!) { receiveStock(input: $input) { id } }`,
      { input: { warehouseId: central, itemId: item, quantity: '1', unitCost: '1' } },
      ctx.worker
    );
    expect(denied.errors?.[0].code).toBe('FORBIDDEN');

    const hidden = await gql(`query { warehouses { id } }`, {}, ctx.otherOwner);
    expect(hidden.data!.warehouses).toHaveLength(0);
  });
});
