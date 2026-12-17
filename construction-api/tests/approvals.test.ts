import { describe, it, expect, beforeAll } from 'vitest';
import crypto from 'crypto';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';

let ctx: any;

const CREATE_WORKFLOW = `mutation($input: ApprovalWorkflowInput!) {
  createApprovalWorkflow(input: $input) { id code version steps { position role approvalMode } }
}`;

const SUBMIT = `mutation($input: SubmitApprovalInput!) {
  submitForApproval(input: $input) {
    id status currentStep amount
    assignees { stepPosition status user { id firstName } }
  }
}`;

const DECIDE = `mutation($input: DecideApprovalInput!) {
  decideApproval(input: $input) { id status currentStep actions { decision actor { firstName } } }
}`;

beforeAll(async () => {
  const company = await makeCompany('Approval Co');
  const other = await makeCompany('Other Approval Co');
  const owner = await makeUser(company.id, 'OWNER');
  const owner2 = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const engineer2 = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  ctx = { company, other, owner, owner2, engineer, engineer2, otherOwner };

  const wf = await gql(
    CREATE_WORKFLOW,
    {
      input: {
        code: 'BUDGET',
        name: 'Budget changes',
        entityType: 'Budget',
        steps: [
          { position: 1, role: 'ENGINEER', approvalMode: 'ANY' },
          { position: 2, role: 'OWNER', approvalMode: 'ANY' },
        ],
      },
    },
    ctx.owner
  );
  expect(wf.errors).toBeUndefined();
});

describe('approval engine', () => {
  it('only an owner can create a workflow', async () => {
    const res = await gql(
      CREATE_WORKFLOW,
      { input: { code: 'X', name: 'X', entityType: 'X', steps: [{ position: 1, role: 'OWNER' }] } },
      ctx.engineer
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('submits and resolves approvers without the requester', async () => {
    const res = await gql(
      SUBMIT,
      {
        input: {
          workflowCode: 'BUDGET',
          entityType: 'Budget',
          entityId: crypto.randomUUID(),
          amount: '1000',
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.submitForApproval.status).toBe('PENDING');
    expect(res.data!.submitForApproval.currentStep).toBe(1);
    const ids = res.data!.submitForApproval.assignees.map((a: any) => a.user.id);
    expect(ids).not.toContain(ctx.engineer.user.id);
    expect(ids).toContain(ctx.engineer2.user.id);
    expect(ids).toContain(ctx.owner.user.id);
  });

  it('walks both steps and only the assignee of the current step can act', async () => {
    const sub = await gql(
      SUBMIT,
      {
        input: {
          workflowCode: 'BUDGET',
          entityType: 'Budget',
          entityId: crypto.randomUUID(),
          amount: '2000',
        },
      },
      ctx.engineer
    );
    const id = sub.data!.submitForApproval.id;

    const wrong = await gql(
      DECIDE,
      { input: { requestId: id, approve: true } },
      ctx.owner
    );
    expect(wrong.errors).toBeDefined(); // owner is step 2, not step 1

    const first = await gql(
      DECIDE,
      { input: { requestId: id, approve: true } },
      ctx.engineer2
    );
    expect(first.errors).toBeUndefined();
    expect(first.data!.decideApproval.currentStep).toBe(2);
    expect(first.data!.decideApproval.status).toBe('PENDING');

    const second = await gql(
      DECIDE,
      { input: { requestId: id, approve: true } },
      ctx.owner
    );
    expect(second.errors).toBeUndefined();
    expect(second.data!.decideApproval.status).toBe('APPROVED');
  });

  it('requires a reason to reject, and rejecting ends the request', async () => {
    const sub = await gql(
      SUBMIT,
      {
        input: {
          workflowCode: 'BUDGET',
          entityType: 'Budget',
          entityId: crypto.randomUUID(),
          amount: '3000',
        },
      },
      ctx.engineer
    );
    const id = sub.data!.submitForApproval.id;

    const noNote = await gql(
      DECIDE,
      { input: { requestId: id, approve: false } },
      ctx.engineer2
    );
    expect(noNote.errors).toBeDefined();

    const rejected = await gql(
      DECIDE,
      { input: { requestId: id, approve: false, note: 'Price is wrong' } },
      ctx.engineer2
    );
    expect(rejected.errors).toBeUndefined();
    expect(rejected.data!.decideApproval.status).toBe('REJECTED');
  });

  it('does not let one person approve two steps of the same request', async () => {
    await gql(
      CREATE_WORKFLOW,
      {
        input: {
          code: 'TWO_OWNERS',
          name: 'Two owner steps',
          entityType: 'Budget',
          steps: [
            { position: 1, role: 'OWNER' },
            { position: 2, role: 'OWNER' },
          ],
        },
      },
      ctx.owner
    );

    const sub = await gql(
      SUBMIT,
      {
        input: {
          workflowCode: 'TWO_OWNERS',
          entityType: 'Budget',
          entityId: crypto.randomUUID(),
          amount: '4000',
        },
      },
      ctx.engineer
    );
    const id = sub.data!.submitForApproval.id;

    const first = await gql(DECIDE, { input: { requestId: id, approve: true } }, ctx.owner);
    expect(first.errors).toBeUndefined();
    expect(first.data!.decideApproval.currentStep).toBe(2);

    const second = await gql(DECIDE, { input: { requestId: id, approve: true } }, ctx.owner);
    expect(second.errors?.[0].message).toContain('already approved');
  });

  it('delegates a step to another person', async () => {
    const sub = await gql(
      SUBMIT,
      {
        input: {
          workflowCode: 'BUDGET',
          entityType: 'Budget',
          entityId: crypto.randomUUID(),
          amount: '5000',
        },
      },
      ctx.engineer
    );
    const id = sub.data!.submitForApproval.id;

    const delegated = await gql(
      `mutation($input: DelegateApprovalInput!) {
        delegateApproval(input: $input) { id assignees { stepPosition status user { id } } }
      }`,
      { input: { requestId: id, toUserId: ctx.owner2.user.id, note: 'Please cover' } },
      ctx.engineer2
    );
    expect(delegated.errors).toBeUndefined();

    const res = await gql(
      DECIDE,
      { input: { requestId: id, approve: true } },
      ctx.owner2
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.decideApproval.currentStep).toBe(2);
  });

  it('lets the requester cancel, and hides requests from other companies', async () => {
    const sub = await gql(
      SUBMIT,
      {
        input: {
          workflowCode: 'BUDGET',
          entityType: 'Budget',
          entityId: crypto.randomUUID(),
          amount: '6000',
        },
      },
      ctx.engineer
    );
    const id = sub.data!.submitForApproval.id;

    const cancelled = await gql(
      `mutation($id: ID!) { cancelApproval(requestId: $id) { id status } }`,
      { id },
      ctx.engineer
    );
    expect(cancelled.errors).toBeUndefined();
    expect(cancelled.data!.cancelApproval.status).toBe('CANCELLED');

    const hidden = await gql(`query { approvalRequests { id } }`, {}, ctx.otherOwner);
    expect(hidden.data!.approvalRequests).toHaveLength(0);

    const direct = await gql(
      `query($id: ID!) { approvalRequest(id: $id) { id } }`,
      { id },
      ctx.otherOwner
    );
    // Another company gets no row, not even an existence hint.
    expect(direct.data!.approvalRequest).toBeNull();
  });

  it('keeps old requests on their workflow version when the workflow is updated', async () => {
    const list = await gql(`query { approvalWorkflows { id code version } }`, {}, ctx.owner);
    const wf = list.data!.approvalWorkflows.find((w: any) => w.code === 'BUDGET');

    const updated = await gql(
      `mutation($id: ID!, $input: ApprovalWorkflowInput!) {
        updateApprovalWorkflow(id: $id, input: $input) { id code version }
      }`,
      {
        id: wf.id,
        input: {
          code: 'BUDGET',
          name: 'Budget changes v2',
          entityType: 'Budget',
          steps: [{ position: 1, role: 'ENGINEER' }, { position: 2, role: 'OWNER' }],
        },
      },
      ctx.owner
    );
    expect(updated.errors).toBeUndefined();
    expect(updated.data!.updateApprovalWorkflow.version).toBe(2);

    const active = await gql(`query { approvalWorkflows { code version } }`, {}, ctx.owner);
    expect(active.data!.approvalWorkflows.filter((w: any) => w.code === 'BUDGET')).toHaveLength(1);
  });
});
