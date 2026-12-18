import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser, makeClient, makeProject } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;
let invoiceId = '';

beforeAll(async () => {
  const company = await makeCompany('Gate Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);

  await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Gate HQ', code: 'HQ' },
  });
  const year = await prisma.fiscalYear.create({
    data: {
      companyId: company.id,
      name: '2027',
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
    },
  });
  await prisma.accountingPeriod.create({
    data: {
      companyId: company.id,
      fiscalYearId: year.id,
      number: 1,
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
    },
  });
  await prisma.currency.create({
    data: { companyId: company.id, code: 'TZS', name: 'Tanzanian Shilling', isBase: true },
  });
  ctx = { company, owner, engineer, client, project };

  const chart = await gql(`query { accounts(take: 100) { id code } }`, {}, owner);
  const revenue = chart.data!.accounts.find((a: any) => a.code === '4000').id;

  const workflow = await gql(
    `mutation($input: ApprovalWorkflowInput!) { createApprovalWorkflow(input: $input) { id } }`,
    {
      input: {
        code: 'CUST_INV',
        name: 'Customer invoice approval',
        entityType: 'CustomerInvoice',
        steps: [{ position: 1, role: 'ENGINEER' }],
      },
    },
    owner
  );
  expect(workflow.errors).toBeUndefined();

  const invoice = await gql(
    `mutation($input: CustomerInvoiceInput!) { createCustomerInvoice(input: $input) { id } }`,
    {
      input: {
        clientId: client.id,
        projectId: project.id,
        invoiceDate: '2027-02-10',
        lines: [
          { accountId: revenue, description: 'Work', quantity: '1', unitPrice: '1000' },
        ],
      },
    },
    owner
  );
  expect(invoice.errors).toBeUndefined();
  invoiceId = invoice.data!.createCustomerInvoice.id;
});

describe('approval gate on documents', () => {
  it('blocks posting until the approval is granted', async () => {
    const blocked = await gql(
      `mutation($id: ID!) { postCustomerInvoice(id: $id) { id } }`,
      { id: invoiceId },
      ctx.owner
    );
    expect(blocked.errors?.[0].code).toBe('APPROVAL_REQUIRED');

    // The workflow is found from the document type; no code is needed.
    const submitted = await gql(
      `mutation($input: SubmitApprovalInput!) {
        submitForApproval(input: $input) { id status }
      }`,
      {
        input: {
          entityType: 'CustomerInvoice',
          entityId: invoiceId,
          amount: '1000',
        },
      },
      ctx.owner
    );
    expect(submitted.errors).toBeUndefined();
    const requestId = submitted.data!.submitForApproval.id;

    const approved = await gql(
      `mutation($input: DecideApprovalInput!) {
        decideApproval(input: $input) { status }
      }`,
      { input: { requestId, approve: true } },
      ctx.engineer
    );
    expect(approved.data!.decideApproval.status).toBe('APPROVED');

    const posted = await gql(
      `mutation($id: ID!) { postCustomerInvoice(id: $id) { status } }`,
      { id: invoiceId },
      ctx.owner
    );
    expect(posted.errors).toBeUndefined();
    expect(posted.data!.postCustomerInvoice.status).toBe('POSTED');
  });
});
