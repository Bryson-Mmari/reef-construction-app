import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Finance Foundation Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  ctx = { company, owner, engineer, accountant };
});

const createCurrency = (caller: any, code: string, name = code) =>
  gql(
    `mutation($input: CurrencyInput!) { createCurrency(input: $input) { id code isBase } }`,
    { input: { code, name } },
    caller
  );

describe('currencies', () => {
  let tzs: any;
  let usd: any;

  it('the first currency becomes the base', async () => {
    const res = await createCurrency(ctx.owner, 'TZS', 'Tanzanian Shilling');
    expect(res.errors).toBeUndefined();
    expect(res.data!.createCurrency.isBase).toBe(true);
    tzs = res.data!.createCurrency;
  });

  it('a second currency is not base, and codes are unique', async () => {
    const res = await createCurrency(ctx.owner, 'USD', 'US Dollar');
    usd = res.data!.createCurrency;
    expect(usd.isBase).toBe(false);

    const again = await createCurrency(ctx.owner, 'USD');
    expect(again.errors?.[0].code).toBe('CONFLICT');
  });

  it('only one currency is base at a time', async () => {
    const res = await gql(
      `mutation($id: ID!) { setBaseCurrency(id: $id) { id isBase } }`,
      { id: usd.id },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();

    const list = await gql(`query { currencies { code isBase } }`, {}, ctx.engineer);
    const bases = list.data!.currencies.filter((c: any) => c.isBase);
    expect(bases).toHaveLength(1);
    expect(bases[0].code).toBe('USD');

    // Put TZS back for the rate tests.
    await gql(`mutation($id: ID!) { setBaseCurrency(id: $id) { id } }`, { id: tzs.id }, ctx.owner);
  });

  it('an accountant can read but not create', async () => {
    const read = await gql(`query { currencies { code } }`, {}, ctx.accountant);
    expect(read.errors).toBeUndefined();
    const write = await createCurrency(ctx.accountant, 'EUR');
    expect(write.errors?.[0].code).toBe('FORBIDDEN');
  });
});

describe('exchange rates', () => {
  it('records a dated rate and refuses duplicates or the same currency', async () => {
    const list = await gql(`query { currencies { id code } }`, {}, ctx.owner);
    const tzs = list.data!.currencies.find((c: any) => c.code === 'TZS');
    const usd = list.data!.currencies.find((c: any) => c.code === 'USD');

    const add = (extra = {}) =>
      gql(
        `mutation($input: ExchangeRateInput!) { addExchangeRate(input: $input) { id rate effectiveDate } }`,
        {
          input: {
            fromCurrencyId: tzs.id,
            toCurrencyId: usd.id,
            rate: '0.0004',
            effectiveDate: '2027-01-15',
            ...extra,
          },
        },
        ctx.owner
      );

    const first = await add();
    expect(first.errors).toBeUndefined();
    expect(first.data!.addExchangeRate.effectiveDate).toBe('2027-01-15');

    expect((await add()).errors?.[0].code).toBe('CONFLICT');
    expect((await add({ effectiveDate: '2027-01-16', toCurrencyId: tzs.id })).errors).toBeDefined();
  });
});

describe('fiscal years and periods', () => {
  let year: any;

  it('creates a fiscal year with twelve monthly periods', async () => {
    const res = await gql(
      `mutation($input: FiscalYearInput!) {
        createFiscalYear(input: $input) { id name periods { id number startDate endDate status } }
      }`,
      { input: { name: '2027', startDate: '2027-01-01', endDate: '2027-12-31' } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    year = res.data!.createFiscalYear;
    expect(year.periods).toHaveLength(12);
    expect(year.periods[0].startDate).toBe('2027-01-01');
    expect(year.periods[11].endDate).toBe('2027-12-31');
  });

  it('refuses an overlapping fiscal year', async () => {
    const res = await gql(
      `mutation($input: FiscalYearInput!) { createFiscalYear(input: $input) { id } }`,
      { input: { name: '2027 second', startDate: '2027-06-01', endDate: '2028-05-31' } },
      ctx.owner
    );
    expect(res.errors).toBeDefined();
  });

  it('moves a period forward and never reopens a locked one', async () => {
    const first = year.periods[0];
    const set = (status: string) =>
      gql(
        `mutation($id: ID!, $status: AccountingPeriodStatus!) { setPeriodStatus(id: $id, status: $status) { id status } }`,
        { id: first.id, status },
        ctx.owner
      );

    expect((await set('CLOSED')).data!.setPeriodStatus.status).toBe('CLOSED');
    expect((await set('LOCKED')).data!.setPeriodStatus.status).toBe('LOCKED');
    expect((await set('OPEN')).errors).toBeDefined();
  });
});

describe('sequences', () => {
  let id = '';

  it('creates and updates a numbering sequence', async () => {
    const res = await gql(
      `mutation($input: SequenceInput!) { createSequence(input: $input) { id key prefix padding nextNumber } }`,
      { input: { key: 'INVOICE', year: 2027, prefix: 'INV-', padding: 5 } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    id = res.data!.createSequence.id;
    expect(res.data!.createSequence.prefix).toBe('INV-');

    const dup = await gql(
      `mutation($input: SequenceInput!) { createSequence(input: $input) { id } }`,
      { input: { key: 'INVOICE', year: 2027, prefix: 'X' } },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');

    const upd = await gql(
      `mutation($id: ID!, $input: SequenceUpdateInput!) { updateSequence(id: $id, input: $input) { prefix padding } }`,
      { id, input: { prefix: 'SI-', padding: 6 } },
      ctx.owner
    );
    expect(upd.data!.updateSequence.prefix).toBe('SI-');
  });
});
