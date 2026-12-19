import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
} from './helpers/factory.js';

let ctx: any;
let warehouseId = '';
let itemId = '';
let boqItemId = '';

beforeAll(async () => {
  const company = await makeCompany('Consumption Co');
  const other = await makeCompany('Other Consumption Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');
  ctx = { company, other, owner, engineer, otherOwner, project };

  const wh = await gql(
    `mutation($input: WarehouseInput!) { createWarehouse(input: $input) { id } }`,
    { input: { code: 'MAIN', name: 'Main store' } },
    owner
  );
  warehouseId = wh.data!.createWarehouse.id;

  const item = await gql(
    `mutation($input: StockItemInput!) { createStockItem(input: $input) { id } }`,
    { input: { sku: 'CEM', name: 'Cement', baseUom: 'bag' } },
    owner
  );
  itemId = item.data!.createStockItem.id;

  await gql(
    `mutation($input: ReceiveStockInput!) { receiveStock(input: $input) { id } }`,
    { input: { warehouseId, itemId, quantity: '20', unitCost: '100' } },
    owner
  );

  const boq = await gql(
    `mutation($id: ID!) { createBoq(projectId: $id) { id } }`,
    { id: project.id },
    owner
  );
  const boqItem = await gql(
    `mutation($input: BoqItemInput!) { addBoqItem(input: $input) { id } }`,
    {
      input: {
        boqId: boq.data!.createBoq.id,
        code: '1.1',
        description: 'Block work',
        uom: 'm2',
        quantity: '5',
        rate: '1000',
      },
    },
    owner
  );
  boqItemId = boqItem.data!.addBoqItem.id;
});

const issue = (qty: string, wastage: string) =>
  gql(
    `mutation($input: IssueStockInput!) { issueStock(input: $input) { id quantity wastageQty } }`,
    {
      input: {
        warehouseId,
        itemId,
        quantity: qty,
        wastageQty: wastage,
        projectId: ctx.project.id,
        boqItemId,
      },
    },
    ctx.owner
  );

describe('BOQ material consumption', () => {
  it('splits an issue into consumed and wasted quantities', async () => {
    const res = await issue('10', '2');
    expect(res.errors).toBeUndefined();
    expect(res.data!.issueStock.quantity).toBe('-10');
    expect(res.data!.issueStock.wastageQty).toBe('2');

    const balance = await gql(
      `query($w: ID!, $i: ID!) { stockBalances(warehouseId: $w, itemId: $i) { quantity value } }`,
      { w: warehouseId, i: itemId },
      ctx.owner
    );
    // The whole issue left the store, wastage included.
    expect(balance.data!.stockBalances[0].quantity).toBe('10');
    expect(balance.data!.stockBalances[0].value).toBe('1000');
  });

  it('reports the variance against the BOQ', async () => {
    const res = await gql(
      `query($id: ID!) {
        boqMaterialVariance(projectId: $id) {
          totalVarianceValue totalIssuedValue
          rows { boqQty consumed wasted varianceQty rate varianceValue issuedValue }
        }
      }`,
      { id: ctx.project.id },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    const row = res.data!.boqMaterialVariance.rows[0];
    expect(row.boqQty).toBe('5');
    expect(row.consumed).toBe('8');
    expect(row.wasted).toBe('2');
    expect(row.varianceQty).toBe('5');
    expect(row.rate).toBe('1000');
    expect(row.varianceValue).toBe('5000');
    expect(row.issuedValue).toBe('1000');
    expect(res.data!.boqMaterialVariance.totalVarianceValue).toBe('5000');
  });

  it('refuses wastage above the issued quantity', async () => {
    const res = await issue('2', '3');
    expect(res.errors).toBeDefined();
  });

  it('hides the project from another company', async () => {
    const res = await gql(
      `query($id: ID!) { boqMaterialVariance(projectId: $id) { totalVarianceValue } }`,
      { id: ctx.project.id },
      ctx.otherOwner
    );
    expect(res.errors?.[0].code).toBe('NOT_FOUND');
  });
});
