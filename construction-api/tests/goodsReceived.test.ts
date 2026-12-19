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
let itemId = '';
let warehouseId = '';
let poId = '';
let poLineId = '';

beforeAll(async () => {
  const company = await makeCompany('GRN Co');
  const other = await makeCompany('Other GRN Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const supplier = await makeClient(company.id, 'Supplier');
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');
  await addMember(project.id, worker.user.id, 'WORKER');
  ctx = { company, other, owner, engineer, worker, otherOwner, project, supplier };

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

  const req = await gql(
    `mutation($input: RequisitionInput!) { createRequisition(input: $input) { id } }`,
    {
      input: {
        projectId: project.id,
        lines: [
          {
            itemId,
            description: 'Cement',
            quantity: '10',
            uom: 'bag',
            estimatedPrice: '1000',
          },
        ],
      },
    },
    owner
  );
  const reqId = req.data!.createRequisition.id;
  await gql(`mutation($id: ID!) { submitRequisition(id: $id) { id } }`, { id: reqId }, owner);
  await gql(
    `mutation($input: ProcurementDecisionInput!) { decideRequisition(input: $input) { id } }`,
    { input: { id: reqId, approve: true } },
    owner
  );

  const po = await gql(
    `mutation($input: PurchaseOrderInput!) {
      createPurchaseOrder(input: $input) { id lines { id } }
    }`,
    { input: { supplierId: supplier.id, projectId: project.id, requisitionId: reqId } },
    owner
  );
  poId = po.data!.createPurchaseOrder.id;
  poLineId = po.data!.createPurchaseOrder.lines[0].id;
  await gql(`mutation($id: ID!) { submitPurchaseOrder(id: $id) { id } }`, { id: poId }, owner);
  await gql(
    `mutation($input: ProcurementDecisionInput!) { decidePurchaseOrder(input: $input) { id } }`,
    { input: { id: poId, approve: true } },
    owner
  );
});

const receive = (qty: string) =>
  gql(
    `mutation($input: GoodsReceivedInput!) {
      receivePurchaseOrder(input: $input) {
        id number
        purchaseOrder { status }
        lines { quantity stockMovement { id type } }
      }
    }`,
    {
      input: {
        purchaseOrderId: poId,
        warehouseId,
        lines: [{ poLineId, quantity: qty }],
      },
    },
    ctx.owner
  );

describe('goods received', () => {
  it('receives part of an order into stock', async () => {
    const res = await receive('5');
    expect(res.errors).toBeUndefined();
    expect(res.data!.receivePurchaseOrder.purchaseOrder.status).toBe('PARTIALLY_RECEIVED');
    expect(res.data!.receivePurchaseOrder.lines[0].stockMovement.type).toBe('RECEIPT');

    const balance = await gql(
      `query($w: ID!, $i: ID!) { stockBalances(warehouseId: $w, itemId: $i) { quantity value } }`,
      { w: warehouseId, i: itemId },
      ctx.owner
    );
    expect(balance.data!.stockBalances[0].quantity).toBe('5');
    expect(balance.data!.stockBalances[0].value).toBe('5000');
  });

  it('refuses to receive more than ordered', async () => {
    const res = await receive('6');
    expect(res.errors?.[0].message).toContain('More than the ordered');
  });

  it('finishes the order and then refuses more receipts', async () => {
    const res = await receive('5');
    expect(res.errors).toBeUndefined();
    expect(res.data!.receivePurchaseOrder.purchaseOrder.status).toBe('RECEIVED');

    const more = await receive('1');
    expect(more.errors).toBeDefined();
  });

  it('a worker cannot receive', async () => {
    const res = await gql(
      `mutation($input: GoodsReceivedInput!) { receivePurchaseOrder(input: $input) { id } }`,
      { input: { purchaseOrderId: poId, warehouseId, lines: [{ poLineId, quantity: '1' }] } },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('lists the notes only for the company', async () => {
    const own = await gql(`query { goodsReceivedNotes { id number } }`, {}, ctx.owner);
    expect(own.data!.goodsReceivedNotes).toHaveLength(2);

    const other = await gql(`query { goodsReceivedNotes { id } }`, {}, ctx.otherOwner);
    expect(other.data!.goodsReceivedNotes).toHaveLength(0);
  });
});

describe('supplier invoice matching', () => {
  let expense = '';

  beforeAll(async () => {
    await prisma.legalEntity.create({
      data: { companyId: ctx.company.id, name: 'GRN HQ', code: 'HQ' },
    });
    const chart = await gql(`query { accounts(take: 100) { id code } }`, {}, ctx.owner);
    expense = chart.data!.accounts.find((a: any) => a.code === '5000').id;
  });

  const bill = (unitPrice: string, supplierId = ctx.supplier.id) =>
    gql(
      `mutation($input: SupplierInvoiceInput!) {
        createSupplierInvoice(input: $input) { id subtotal }
      }`,
      {
        input: {
          supplierId,
          projectId: ctx.project.id,
          purchaseOrderId: poId,
          number: `SUP-${unitPrice}`,
          invoiceDate: '2027-02-10',
          lines: [
            {
              accountId: expense,
              description: 'Cement',
              quantity: '1',
              unitPrice,
            },
          ],
        },
      },
      ctx.owner
    );

  it('shows ordered, received, invoiced and remaining value', async () => {
    const res = await gql(
      `query($id: ID!) {
        supplierInvoiceMatch(id: $id) {
          orderedValue receivedValue invoicedValue remainingValue
        }
      }`,
      { id: poId },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.supplierInvoiceMatch.orderedValue).toBe('10000');
    expect(res.data!.supplierInvoiceMatch.receivedValue).toBe('10000');
    expect(res.data!.supplierInvoiceMatch.remainingValue).toBe('10000');
  });

  it('accepts a bill within the received value', async () => {
    expect((await bill('6000')).errors).toBeUndefined();
    const res = await gql(
      `query($id: ID!) { supplierInvoiceMatch(id: $id) { invoicedValue remainingValue } }`,
      { id: poId },
      ctx.owner
    );
    expect(res.data!.supplierInvoiceMatch.invoicedValue).toBe('6000');
    expect(res.data!.supplierInvoiceMatch.remainingValue).toBe('4000');
  });

  it('refuses a bill above the remainder and a wrong supplier', async () => {
    const tooMuch = await bill('5000');
    expect(tooMuch.errors).toBeDefined();

    const other = await makeClient(ctx.company.id, 'Other supplier');
    const wrong = await bill('1000', other.id);
    expect(wrong.errors?.[0].message).toContain('another supplier');
  });
});
