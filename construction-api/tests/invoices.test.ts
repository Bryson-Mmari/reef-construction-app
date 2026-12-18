import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { toDecimal } from '../src/lib/money.js';

let ctx: any;
let accounts: Record<string, string> = {};

beforeAll(async () => {
  const company = await makeCompany('Invoices Co');
  const other = await makeCompany('Other Invoices Co');
  const owner = await makeUser(company.id, 'OWNER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id, 'Client Co');
  const supplier = await makeClient(company.id, 'Supplier Co');
  const project = await makeProject(company.id, client.id);

  await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Invoices HQ', code: 'HQ' },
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

  ctx = { company, other, owner, accountant, engineer, otherOwner, client, supplier, project };

  const chart = await gql(`query { accounts(take: 100) { id code } }`, {}, owner);
  for (const a of chart.data!.accounts) accounts[a.code] = a.id;
});

const createCustomer = () =>
  gql(
    `mutation($input: CustomerInvoiceInput!) {
      createCustomerInvoice(input: $input) { id number total status }
    }`,
    {
      input: {
        clientId: ctx.client.id,
        projectId: ctx.project.id,
        invoiceDate: '2027-02-10',
        taxAmount: '180',
        retentionAmount: '100',
        advanceRecovery: '50',
        lines: [
          {
            accountId: accounts['4000'],
            description: 'Certified work',
            quantity: '2',
            unitPrice: '500',
          },
        ],
      },
    },
    ctx.owner
  );

const createSupplier = () =>
  gql(
    `mutation($input: SupplierInvoiceInput!) {
      createSupplierInvoice(input: $input) { id internalNumber total status }
    }`,
    {
      input: {
        supplierId: ctx.supplier.id,
        projectId: ctx.project.id,
        number: 'SUP-001',
        invoiceDate: '2027-02-11',
        taxAmount: '126',
        lines: [
          {
            accountId: accounts['5000'],
            description: 'Cement',
            quantity: '7',
            unitPrice: '100',
          },
        ],
      },
    },
    ctx.owner
  );

describe('customer invoices and receipts', () => {
  let invoice: any;

  it('creates a customer invoice with retention and advance', async () => {
    const res = await createCustomer();
    expect(res.errors).toBeUndefined();
    invoice = res.data!.createCustomerInvoice;
    // 1000 + 180 - 100 - 50
    expect(invoice.total).toBe('1030');
    expect(invoice.status).toBe('DRAFT');
  });

  it('only a money role can create one', async () => {
    const res = await gql(
      `mutation($input: CustomerInvoiceInput!) { createCustomerInvoice(input: $input) { id } }`,
      { input: { clientId: ctx.client.id, invoiceDate: '2027-02-10', lines: [{ accountId: accounts['4000'], description: 'x', quantity: '1', unitPrice: '1' }] } },
      ctx.engineer
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('posts the invoice into the ledger', async () => {
    const res = await gql(
      `mutation($id: ID!) { postCustomerInvoice(id: $id) { id status } }`,
      { id: invoice.id },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.postCustomerInvoice.status).toBe('POSTED');

    const row = await prisma.customerInvoice.findUniqueOrThrow({ where: { id: invoice.id } });
    const entry = await prisma.journalEntry.findUniqueOrThrow({
      where: { id: row.journalEntryId! },
      include: { lines: true },
    });
    const debit = entry.lines.reduce((s, l) => s.add(l.debit), toDecimal(0));
    const credit = entry.lines.reduce((s, l) => s.add(l.credit), toDecimal(0));
    expect(debit.toString()).toBe(credit.toString());

    const again = await gql(
      `mutation($id: ID!) { postCustomerInvoice(id: $id) { id } }`,
      { id: invoice.id },
      ctx.owner
    );
    expect(again.errors).toBeDefined();
  });

  it('records partial then full receipts', async () => {
    const first = await gql(
      `mutation($input: ReceiptInput!) { recordReceipt(input: $input) { id number } }`,
      {
        input: {
          invoiceId: invoice.id,
          cashAccountId: accounts['1000'],
          date: '2027-02-12',
          amount: '500',
          method: 'MOBILE_MONEY',
        },
      },
      ctx.accountant
    );
    expect(first.errors).toBeUndefined();

    let row = await prisma.customerInvoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(row.paidAmount.toString()).toBe('500');
    expect(row.status).toBe('PARTIALLY_PAID');

    const rest = await gql(
      `mutation($input: ReceiptInput!) { recordReceipt(input: $input) { id } }`,
      {
        input: {
          invoiceId: invoice.id,
          cashAccountId: accounts['1000'],
          date: '2027-02-13',
          amount: '530',
        },
      },
      ctx.accountant
    );
    expect(rest.errors).toBeUndefined();

    row = await prisma.customerInvoice.findUniqueOrThrow({ where: { id: invoice.id } });
    expect(row.paidAmount.toString()).toBe('1030');
    expect(row.status).toBe('PAID');
  });

  it('refuses an overpayment', async () => {
    const res = await gql(
      `mutation($input: ReceiptInput!) { recordReceipt(input: $input) { id } }`,
      {
        input: {
          invoiceId: invoice.id,
          cashAccountId: accounts['1000'],
          date: '2027-02-14',
          amount: '1',
        },
      },
      ctx.accountant
    );
    expect(res.errors).toBeDefined();
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { customerInvoices { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.customerInvoices).toHaveLength(0);
  });
});

describe('supplier invoices and payments', () => {
  let bill: any;

  it('creates and posts a supplier invoice', async () => {
    const created = await createSupplier();
    expect(created.errors).toBeUndefined();
    bill = created.data!.createSupplierInvoice;
    expect(bill.total).toBe('826');

    const posted = await gql(
      `mutation($id: ID!) { postSupplierInvoice(id: $id) { id status } }`,
      { id: bill.id },
      ctx.owner
    );
    expect(posted.errors).toBeUndefined();
    expect(posted.data!.postSupplierInvoice.status).toBe('POSTED');
  });

  it('pays it in two parts', async () => {
    const pay = (amount: string) =>
      gql(
        `mutation($input: SupplierPaymentInput!) { paySupplier(input: $input) { id number } }`,
        {
          input: {
            invoiceId: bill.id,
            cashAccountId: accounts['1010'],
            date: '2027-02-15',
            amount,
          },
        },
        ctx.accountant
      );

    expect((await pay('300')).errors).toBeUndefined();
    let row = await prisma.supplierInvoice.findUniqueOrThrow({ where: { id: bill.id } });
    expect(row.status).toBe('PARTIALLY_PAID');

    expect((await pay('526')).errors).toBeUndefined();
    row = await prisma.supplierInvoice.findUniqueOrThrow({ where: { id: bill.id } });
    expect(row.status).toBe('PAID');
  });
});

describe('tax snapshot', () => {
  let versionId = '';
  let draftPackVersionId = '';

  it('computes tax from a published code', async () => {
    const pack = await prisma.taxRulePack.create({
      data: {
        jurisdiction: 'TZ-MAINLAND',
        code: 'VAT',
        name: 'VAT test pack',
        effectiveFrom: new Date('2026-01-01'),
        reviewStatus: 'PUBLISHED',
      },
    });
    const code = await prisma.taxCode.create({
      data: { packId: pack.id, code: 'VAT-STD', name: 'Standard VAT', category: 'VAT_OUTPUT' },
    });
    const version = await prisma.taxCodeVersion.create({
      data: { taxCodeId: code.id, rate: toDecimal('18'), effectiveFrom: new Date('2026-01-01') },
    });
    versionId = version.id;

    const draftPack = await prisma.taxRulePack.create({
      data: {
        jurisdiction: 'TZ-MAINLAND',
        code: 'VAT-DRAFT',
        name: 'Draft pack',
        effectiveFrom: new Date('2026-01-01'),
      },
    });
    const draftCode = await prisma.taxCode.create({
      data: { packId: draftPack.id, code: 'VAT-DRAFT', name: 'Draft VAT', category: 'VAT_OUTPUT' },
    });
    const draftVersion = await prisma.taxCodeVersion.create({
      data: { taxCodeId: draftCode.id, rate: toDecimal('20'), effectiveFrom: new Date('2026-01-01') },
    });
    draftPackVersionId = draftVersion.id;

    const res = await gql(
      `mutation($input: CustomerInvoiceInput!) {
        createCustomerInvoice(input: $input) { id taxAmount taxRate taxCodeVersionId }
      }`,
      {
        input: {
          clientId: ctx.client.id,
          invoiceDate: '2027-02-10',
          taxCodeVersionId: versionId,
          lines: [
            { accountId: accounts['4000'], description: 'Work', quantity: '1', unitPrice: '1000' },
          ],
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createCustomerInvoice.taxAmount).toBe('180');
    expect(res.data!.createCustomerInvoice.taxRate).toBe('18');
    expect(res.data!.createCustomerInvoice.taxCodeVersionId).toBe(versionId);
  });

  it('keeps the snapshot when the platform rate changes later', async () => {
    const code = await prisma.taxCode.findFirstOrThrow({ where: { code: 'VAT-STD' } });
    await prisma.taxCodeVersion.create({
      data: { taxCodeId: code.id, rate: toDecimal('20'), effectiveFrom: new Date('2027-06-01') },
    });

    const inv = await prisma.customerInvoice.findFirstOrThrow({
      where: { companyId: ctx.company.id, taxCodeVersionId: versionId },
    });
    expect(inv.taxAmount.toString()).toBe('180');
    expect(inv.taxRate!.toString()).toBe('18');
  });

  it('refuses both a code and a typed amount, and an unpublished pack', async () => {
    const both = await gql(
      `mutation($input: CustomerInvoiceInput!) { createCustomerInvoice(input: $input) { id } }`,
      {
        input: {
          clientId: ctx.client.id,
          invoiceDate: '2027-02-10',
          taxCodeVersionId: versionId,
          taxAmount: '50',
          lines: [{ accountId: accounts['4000'], description: 'x', quantity: '1', unitPrice: '10' }],
        },
      },
      ctx.owner
    );
    expect(both.errors).toBeDefined();

    const unpublished = await gql(
      `mutation($input: CustomerInvoiceInput!) { createCustomerInvoice(input: $input) { id } }`,
      {
        input: {
          clientId: ctx.client.id,
          invoiceDate: '2027-02-10',
          taxCodeVersionId: draftPackVersionId,
          lines: [{ accountId: accounts['4000'], description: 'x', quantity: '1', unitPrice: '10' }],
        },
      },
      ctx.owner
    );
    expect(unpublished.errors).toBeDefined();
  });
});

describe('aging and tax reports', () => {
  it('buckets an unpaid invoice by due date', async () => {
    const created = await gql(
      `mutation($input: CustomerInvoiceInput!) {
        createCustomerInvoice(input: $input) { id total }
      }`,
      {
        input: {
          clientId: ctx.client.id,
          projectId: ctx.project.id,
          invoiceDate: '2027-02-10',
          dueDate: '2027-02-15',
          taxAmount: '180',
          lines: [
            { accountId: accounts['4000'], description: 'Work', quantity: '1', unitPrice: '1000' },
          ],
        },
      },
      ctx.owner
    );
    expect(created.errors).toBeUndefined();
    const id = created.data!.createCustomerInvoice.id;
    const posted = await gql(
      `mutation($id: ID!) { postCustomerInvoice(id: $id) { id } }`,
      { id },
      ctx.owner
    );
    expect(posted.errors).toBeUndefined();

    const aging = await gql(
      `query { arAging(asOf: "2027-03-31") { total rows { party { name } days31_60 total } } }`,
      {},
      ctx.accountant
    );
    expect(aging.errors).toBeUndefined();
    expect(aging.data!.arAging.total).toBe('1180');
    expect(aging.data!.arAging.rows[0].days31_60).toBe('1180');
  });

  it('summarizes output and input VAT', async () => {
    const tax = await gql(
      `query { taxSummary(from: "2027-01-01", to: "2027-12-31") { outputVat inputVat netPayable } }`,
      {},
      ctx.owner
    );
    expect(tax.errors).toBeUndefined();
    // Two posted customer invoices at 180 each, one supplier bill at 126.
    expect(tax.data!.taxSummary.outputVat).toBe('360');
    expect(tax.data!.taxSummary.inputVat).toBe('126');
    expect(tax.data!.taxSummary.netPayable).toBe('234');
  });

  it('shows another company nothing', async () => {
    const aging = await gql(
      `query { arAging(asOf: "2027-03-31") { total rows { total } } apAging { total } }`,
      {},
      ctx.otherOwner
    );
    expect(aging.errors).toBeUndefined();
    expect(aging.data!.arAging.rows).toHaveLength(0);
    expect(aging.data!.arAging.total).toBe('0');
  });
});
