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
import { toDecimal } from '../src/lib/money.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Sub Co');
  const other = await makeCompany('Other Sub Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const sub = await makeClient(company.id, 'Mason Ltd');
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');
  await addMember(project.id, worker.user.id, 'WORKER');

  await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Sub HQ', code: 'HQ' },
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

  ctx = { company, other, owner, engineer, worker, otherOwner, project, sub };
});

describe('subcontracts', () => {
  let agreementId = '';
  let packageId = '';

  it('creates a subcontract', async () => {
    const res = await gql(
      `mutation($input: SubcontractInput!) {
        createSubcontract(input: $input) { id number status value retentionPct advanceAmount }
      }`,
      {
        input: {
          projectId: ctx.project.id,
          subcontractorId: ctx.sub.id,
          title: 'Blockwork package',
          value: '1000000',
          retentionPct: '10',
          advanceAmount: '100000',
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createSubcontract.status).toBe('DRAFT');
    expect(res.data!.createSubcontract.number).toMatch(/^SC-\d{4}$/);
    agreementId = res.data!.createSubcontract.id;
  });

  it('a worker cannot create one', async () => {
    const res = await gql(
      `mutation($input: SubcontractInput!) { createSubcontract(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, subcontractorId: ctx.sub.id, title: 'No', value: '1' } },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('adds a work package and refuses a valuation before activation', async () => {
    const pkg = await gql(
      `mutation($input: WorkPackageInput!) { addWorkPackage(input: $input) { id amount } }`,
      { input: { agreementId, code: '1', description: 'Block walls', quantity: '100', uom: 'm2', rate: '1000' } },
      ctx.engineer
    );
    expect(pkg.data!.addWorkPackage.amount).toBe('100000');
    packageId = pkg.data!.addWorkPackage.id;

    const valuation = await gql(
      `mutation($input: SubValuationInput!) { createSubValuation(input: $input) { id } }`,
      {
        input: {
          agreementId,
          periodStart: '2027-02-01',
          periodEnd: '2027-02-28',
          lines: [{ packageId, quantity: '50' }],
        },
      },
      ctx.engineer
    );
    expect(valuation.errors).toBeDefined();
  });

  it('activates the subcontract', async () => {
    const res = await gql(
      `mutation($id: ID!) { activateSubcontract(id: $id) { status signedAt } }`,
      { id: agreementId },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.activateSubcontract.status).toBe('ACTIVE');
  });

  let valuationId = '';

  it('creates a valuation with retention and advance recovery', async () => {
    const res = await gql(
      `mutation($input: SubValuationInput!) {
        createSubValuation(input: $input) {
          id number grossAmount retentionAmount advanceRecovery netAmount status
        }
      }`,
      {
        input: {
          agreementId,
          periodStart: '2027-02-01',
          periodEnd: '2027-02-28',
          advanceRecovery: '10000',
          lines: [{ packageId, quantity: '50' }],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createSubValuation.grossAmount).toBe('50000');
    expect(res.data!.createSubValuation.retentionAmount).toBe('5000');
    expect(res.data!.createSubValuation.netAmount).toBe('35000');
    valuationId = res.data!.createSubValuation.id;
  });

  it('refuses over-valuation and too much advance recovery', async () => {
    const tooMuch = await gql(
      `mutation($input: SubValuationInput!) { createSubValuation(input: $input) { id } }`,
      {
        input: {
          agreementId,
          periodStart: '2027-03-01',
          periodEnd: '2027-03-31',
          lines: [{ packageId, quantity: '1000' }],
        },
      },
      ctx.engineer
    );
    expect(tooMuch.errors).toBeDefined();

    const advance = await gql(
      `mutation($input: SubValuationInput!) { createSubValuation(input: $input) { id } }`,
      {
        input: {
          agreementId,
          periodStart: '2027-03-01',
          periodEnd: '2027-03-31',
          advanceRecovery: '900000',
          lines: [{ packageId, quantity: '10' }],
        },
      },
      ctx.engineer
    );
    expect(advance.errors).toBeDefined();
  });

  it('submits and approves, posting the journal', async () => {
    await gql(`mutation($id: ID!) { submitSubValuation(id: $id) { id } }`, { id: valuationId }, ctx.engineer);
    const approved = await gql(
      `mutation($id: ID!) { approveSubValuation(id: $id) { status journalEntryId } }`,
      { id: valuationId },
      ctx.owner
    );
    expect(approved.errors).toBeUndefined();
    expect(approved.data!.approveSubValuation.status).toBe('APPROVED');
    const entryId = approved.data!.approveSubValuation.journalEntryId;

    const entry = await prisma.journalEntry.findUniqueOrThrow({
      where: { id: entryId },
      include: { lines: { include: { account: true } } },
    });
    expect(entry.status).toBe('POSTED');
    const debit = entry.lines.reduce((s, l) => s.add(l.debit), toDecimal(0));
    const credit = entry.lines.reduce((s, l) => s.add(l.credit), toDecimal(0));
    expect(debit.toString()).toBe(credit.toString());
    expect(entry.lines.find((l) => l.account.code === '5300')!.debit.toString()).toBe('50000');

    const twice = await gql(
      `mutation($id: ID!) { approveSubValuation(id: $id) { id } }`,
      { id: valuationId },
      ctx.owner
    );
    expect(twice.errors).toBeDefined();
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { subcontracts { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.subcontracts).toHaveLength(0);
  });
});
