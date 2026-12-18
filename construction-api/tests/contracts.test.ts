import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Contract Co');
  const other = await makeCompany('Other Contract Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id, 'Contract Client');
  const project = await makeProject(company.id, client.id);

  await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Contract HQ', code: 'HQ' },
  });
  await prisma.currency.create({
    data: { companyId: company.id, code: 'TZS', name: 'Tanzanian Shilling', isBase: true },
  });
  ctx = { company, other, owner, engineer, worker, otherOwner, client, project };
});

const createContract = (caller: any = ctx.owner) =>
  gql(
    `mutation($input: ContractInput!) {
      createContract(input: $input) { id number status value retentionPct advanceAmount }
    }`,
    {
      input: {
        clientId: ctx.client.id,
        projectId: ctx.project.id,
        title: 'Office building',
        value: '10000000',
        retentionPct: '10',
        advanceAmount: '1000000',
        startDate: '2027-01-01',
        endDate: '2027-12-31',
      },
    },
    caller
  );

describe('contracts', () => {
  let contractId = '';
  let certificateId = '';

  it('creates and activates a contract', async () => {
    const created = await createContract();
    expect(created.errors).toBeUndefined();
    expect(created.data!.createContract.status).toBe('DRAFT');
    expect(created.data!.createContract.number).toMatch(/^CT-\d{4}$/);
    contractId = created.data!.createContract.id;

    const active = await gql(
      `mutation($id: ID!) { activateContract(id: $id) { status signedAt } }`,
      { id: contractId },
      ctx.owner
    );
    expect(active.errors).toBeUndefined();
    expect(active.data!.activateContract.status).toBe('ACTIVE');
    expect(active.data!.activateContract.signedAt).toBeTruthy();
  });

  it('a worker cannot create one', async () => {
    const res = await createContract(ctx.worker);
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('adds and approves a variation', async () => {
    const added = await gql(
      `mutation($input: ContractVariationInput!) {
        addContractVariation(input: $input) { id number amount status }
      }`,
      { input: { contractId, description: 'Extra floor', amount: '500000' } },
      ctx.engineer
    );
    expect(added.errors).toBeUndefined();
    expect(added.data!.addContractVariation.number).toBe('V-1');

    const approved = await gql(
      `mutation($id: ID!, $approve: Boolean!) {
        approveContractVariation(id: $id, approve: $approve) { status }
      }`,
      { id: added.data!.addContractVariation.id, approve: true },
      ctx.owner
    );
    expect(approved.data!.approveContractVariation.status).toBe('APPROVED');
  });

  it('creates a certificate with retention and advance recovery', async () => {
    const res = await gql(
      `mutation($input: CertificateInput!) {
        createCertificate(input: $input) {
          id number grossAmount retentionAmount advanceRecovery netAmount status
        }
      }`,
      {
        input: {
          contractId,
          periodStart: '2027-01-01',
          periodEnd: '2027-01-31',
          advanceRecovery: '200000',
          lines: [
            { description: 'Foundation', amount: '2000000' },
            { description: 'Walls', amount: '1000000' },
          ],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createCertificate.grossAmount).toBe('3000000');
    expect(res.data!.createCertificate.retentionAmount).toBe('300000');
    expect(res.data!.createCertificate.netAmount).toBe('2500000');
    certificateId = res.data!.createCertificate.id;
  });

  it('refuses more than the contract value and approved variations', async () => {
    const res = await gql(
      `mutation($input: CertificateInput!) { createCertificate(input: $input) { id } }`,
      {
        input: {
          contractId,
          periodStart: '2027-02-01',
          periodEnd: '2027-02-28',
          lines: [{ description: 'Too much', amount: '8000000' }],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeDefined();
  });

  it('refuses advance recovery above the advance', async () => {
    const res = await gql(
      `mutation($input: CertificateInput!) { createCertificate(input: $input) { id } }`,
      {
        input: {
          contractId,
          periodStart: '2027-02-01',
          periodEnd: '2027-02-28',
          advanceRecovery: '9000000',
          lines: [{ description: 'x', amount: '100' }],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeDefined();
  });

  it('submits, approves and invoices the certificate once', async () => {
    await gql(`mutation($id: ID!) { submitCertificate(id: $id) { id } }`, { id: certificateId }, ctx.owner);
    await gql(`mutation($id: ID!) { approveCertificate(id: $id) { id } }`, { id: certificateId }, ctx.owner);

    const invoiced = await gql(
      `mutation($id: ID!) {
        invoiceCertificate(id: $id) { id number subtotal retentionAmount advanceRecovery total status }
      }`,
      { id: certificateId },
      ctx.owner
    );
    expect(invoiced.errors).toBeUndefined();
    expect(invoiced.data!.invoiceCertificate.total).toBe('2500000');
    expect(invoiced.data!.invoiceCertificate.retentionAmount).toBe('300000');
    expect(invoiced.data!.invoiceCertificate.status).toBe('DRAFT');

    const again = await gql(
      `mutation($id: ID!) { invoiceCertificate(id: $id) { id } }`,
      { id: certificateId },
      ctx.owner
    );
    expect(again.errors).toBeDefined();
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { contracts { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.contracts).toHaveLength(0);
  });
});
