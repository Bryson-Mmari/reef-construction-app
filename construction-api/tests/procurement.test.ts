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

beforeAll(async () => {
  const company = await makeCompany('Procurement Co');
  const other = await makeCompany('Other Procurement Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const supplier = await makeClient(company.id, 'Cement Supplier');
  const project = await makeProject(company.id, client.id);
  for (const u of [engineer, supervisor, worker]) {
    await addMember(project.id, u.user.id, u.user.role);
  }
  ctx = { company, other, owner, engineer, supervisor, worker, otherOwner, project, supplier };
});

const CREATE_REQ = `mutation($input: RequisitionInput!) {
  createRequisition(input: $input) { id number status }
}`;

const createReq = (caller: any, notes = 'Site materials') =>
  gql(
    CREATE_REQ,
    {
      input: {
        projectId: ctx.project.id,
        neededBy: '2027-02-01',
        notes,
        lines: [
          { description: 'Cement 50kg', quantity: '20', uom: 'bag', estimatedPrice: '15000' },
          { description: 'Sand', quantity: '5', uom: 'truck', estimatedPrice: '120000' },
        ],
      },
    },
    caller
  );

describe('procurement', () => {
  let reqId = '';

  it('creates a requisition with line amounts', async () => {
    const res = await createReq(ctx.supervisor);
    expect(res.errors).toBeUndefined();
    expect(res.data!.createRequisition.status).toBe('DRAFT');
    expect(res.data!.createRequisition.number).toMatch(/^REQ-\d{4}$/);
    reqId = res.data!.createRequisition.id;

    const detail = await gql(
      `query($id: ID!) { requisition(id: $id) { lines { amount } } }`,
      { id: reqId },
      ctx.owner
    );
    expect(detail.data!.requisition.lines.map((l: any) => l.amount)).toEqual(['300000', '600000']);
  });

  it('a worker cannot create one', async () => {
    const res = await createReq(ctx.worker);
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('submits and approves', async () => {
    const sub = await gql(`mutation($id: ID!) { submitRequisition(id: $id) { status } }`, { id: reqId }, ctx.supervisor);
    expect(sub.data!.submitRequisition.status).toBe('SUBMITTED');

    const dec = await gql(
      `mutation($input: ProcurementDecisionInput!) {
        decideRequisition(input: $input) { status approvedBy { id } }
      }`,
      { input: { id: reqId, approve: true } },
      ctx.owner
    );
    expect(dec.errors).toBeUndefined();
    expect(dec.data!.decideRequisition.status).toBe('APPROVED');
    expect(dec.data!.decideRequisition.approvedBy.id).toBe(ctx.owner.user.id);
  });

  it('rejecting needs a reason', async () => {
    const created = await createReq(ctx.supervisor);
    const id = created.data!.createRequisition.id;
    await gql(`mutation($id: ID!) { submitRequisition(id: $id) { id } }`, { id }, ctx.supervisor);

    const noReason = await gql(
      `mutation($input: ProcurementDecisionInput!) { decideRequisition(input: $input) { id } }`,
      { input: { id, approve: false } },
      ctx.owner
    );
    expect(noReason.errors).toBeDefined();

    const rejected = await gql(
      `mutation($input: ProcurementDecisionInput!) { decideRequisition(input: $input) { status rejectReason } }`,
      { input: { id, approve: false, reason: 'Too early' } },
      ctx.owner
    );
    expect(rejected.data!.decideRequisition.status).toBe('REJECTED');
    expect(rejected.data!.decideRequisition.rejectReason).toBe('Too early');
  });

  let poId = '';

  it('turns an approved requisition into a purchase order', async () => {
    const res = await gql(
      `mutation($input: PurchaseOrderInput!) {
        createPurchaseOrder(input: $input) { id number status supplier { name } lines { quantity unitPrice amount } }
      }`,
      { input: { supplierId: ctx.supplier.id, projectId: ctx.project.id, requisitionId: reqId } },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createPurchaseOrder.status).toBe('DRAFT');
    expect(res.data!.createPurchaseOrder.supplier.name).toBe('Cement Supplier');
    expect(res.data!.createPurchaseOrder.lines).toHaveLength(2);
    expect(res.data!.createPurchaseOrder.lines[0].unitPrice).toBe('15000');
    poId = res.data!.createPurchaseOrder.id;
  });

  it('refuses a PO from a requisition that is not approved', async () => {
    const created = await createReq(ctx.supervisor);
    const res = await gql(
      `mutation($input: PurchaseOrderInput!) { createPurchaseOrder(input: $input) { id } }`,
      { input: { supplierId: ctx.supplier.id, requisitionId: created.data!.createRequisition.id } },
      ctx.engineer
    );
    expect(res.errors).toBeDefined();
  });

  it('submits and approves the PO', async () => {
    await gql(`mutation($id: ID!) { submitPurchaseOrder(id: $id) { id } }`, { id: poId }, ctx.engineer);
    const dec = await gql(
      `mutation($input: ProcurementDecisionInput!) {
        decidePurchaseOrder(input: $input) { status approvedBy { id } }
      }`,
      { input: { id: poId, approve: true } },
      ctx.owner
    );
    expect(dec.data!.decidePurchaseOrder.status).toBe('APPROVED');
    expect(dec.data!.decidePurchaseOrder.approvedBy.id).toBe(ctx.owner.user.id);
  });

  it('cancels a draft PO with a reason', async () => {
    const created = await gql(
      `mutation($input: PurchaseOrderInput!) { createPurchaseOrder(input: $input) { id } }`,
      {
        input: {
          supplierId: ctx.supplier.id,
          lines: [{ description: 'Nails', quantity: '10', unitPrice: '500' }],
        },
      },
      ctx.engineer
    );
    const cancel = await gql(
      `mutation($input: CancelPurchaseOrderInput!) { cancelPurchaseOrder(input: $input) { status notes } }`,
      { input: { id: created.data!.createPurchaseOrder.id, reason: 'Duplicate' } },
      ctx.engineer
    );
    expect(cancel.data!.cancelPurchaseOrder.status).toBe('CANCELLED');
    expect(cancel.data!.cancelPurchaseOrder.notes).toContain('Duplicate');
  });

  it('is tenant isolated', async () => {
    const reqs = await gql(`query { requisitions { id } }`, {}, ctx.otherOwner);
    const pos = await gql(`query { purchaseOrders { id } }`, {}, ctx.otherOwner);
    expect(reqs.data!.requisitions).toHaveLength(0);
    expect(pos.data!.purchaseOrders).toHaveLength(0);
  });
});
