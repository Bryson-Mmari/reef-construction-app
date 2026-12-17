import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword, signSuperToken } from '../src/lib/auth.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Tax Co');
  const other = await makeCompany('Other Tax Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');

  const sa = await prisma.superAdmin.create({
    data: {
      firstName: 'Tax',
      lastName: 'Admin',
      email: `tax-admin-${Date.now()}@example.com`,
      passwordHash: await hashPassword('SuperAdmin123!'),
    },
  });
  const superToken = signSuperToken({ superAdminId: sa.id, kind: 'super' });

  // A legal entity is needed for the tax profile.
  const legal = await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Tax Co HQ', code: 'HQ' },
  });
  const otherLegal = await prisma.legalEntity.create({
    data: { companyId: other.id, name: 'Other HQ', code: 'HQ' },
  });

  ctx = { company, other, owner, engineer, otherOwner, superToken, legal, otherLegal };
});

const CREATE_PACK = `mutation($input: TaxRulePackInput!) {
  createTaxRulePack(input: $input) { id version reviewStatus }
}`;

const ADD_VERSION = `mutation($input: TaxCodeVersionInput!) {
  addTaxCodeVersion(input: $input) { id code rate effectiveFrom pack { code } }
}`;

describe('tax rule governance', () => {
  let packId = '';

  it('only a super admin manages platform packs', async () => {
    const denied = await gql(
      CREATE_PACK,
      {
        input: {
          jurisdiction: 'TZ-MAINLAND',
          code: 'VAT',
          name: 'VAT pack',
          effectiveFrom: '2026-01-01',
        },
      },
      ctx.owner
    );
    expect(denied.errors?.[0].code).toBe('FORBIDDEN');

    const res = await gql(
      CREATE_PACK,
      {
        input: {
          jurisdiction: 'TZ-MAINLAND',
          code: 'VAT',
          name: 'VAT pack',
          effectiveFrom: '2026-01-01',
          sourceLegislation: 'TEST FIXTURE - not legal content',
        },
      },
      { superToken: ctx.superToken }
    );
    expect(res.errors).toBeUndefined();
    packId = res.data!.createTaxRulePack.id;
    expect(res.data!.createTaxRulePack.reviewStatus).toBe('DRAFT');
  });

  it('does not expose unpublished packs to companies', async () => {
    const res = await gql(
      `query($j: String!, $d: String!) { applicableTaxCodes(jurisdiction: $j, onDate: $d) { code rate } }`,
      { j: 'TZ-MAINLAND', d: '2026-06-01' },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.applicableTaxCodes).toHaveLength(0);
  });

  it('adds code versions and publishes', async () => {
    const v1 = await gql(
      ADD_VERSION,
      {
        input: {
          packId,
          code: 'VAT-STD',
          name: 'Standard VAT',
          category: 'VAT_OUTPUT',
          rate: '18',
          effectiveFrom: '2026-01-01',
        },
      },
      { superToken: ctx.superToken }
    );
    expect(v1.errors).toBeUndefined();
    expect(v1.data!.addTaxCodeVersion.pack.code).toBe('VAT');

    const dup = await gql(
      ADD_VERSION,
      {
        input: {
          packId,
          code: 'VAT-STD',
          name: 'Standard VAT',
          category: 'VAT_OUTPUT',
          rate: '18',
          effectiveFrom: '2026-01-01',
        },
      },
      { superToken: ctx.superToken }
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');

    const pub = await gql(
      `mutation($id: ID!) { publishTaxRulePack(id: $id) { id reviewStatus publishedAt } }`,
      { id: packId },
      { superToken: ctx.superToken }
    );
    expect(pub.errors).toBeUndefined();
    expect(pub.data!.publishTaxRulePack.reviewStatus).toBe('PUBLISHED');
  });

  it('resolves the version valid on a date', async () => {
    const v2 = await gql(
      ADD_VERSION,
      {
        input: {
          packId,
          code: 'VAT-STD',
          name: 'Standard VAT',
          category: 'VAT_OUTPUT',
          rate: '20',
          effectiveFrom: '2027-01-01',
        },
      },
      { superToken: ctx.superToken }
    );
    expect(v2.errors).toBeUndefined();

    const in2026 = await gql(
      `query($j: String!, $d: String!) { applicableTaxCodes(jurisdiction: $j, onDate: $d) { code rate } }`,
      { j: 'TZ-MAINLAND', d: '2026-06-01' },
      ctx.owner
    );
    expect(in2026.data!.applicableTaxCodes).toEqual([{ code: 'VAT-STD', rate: '18' }]);

    const in2027 = await gql(
      `query($j: String!, $d: String!) { applicableTaxCodes(jurisdiction: $j, onDate: $d) { code rate } }`,
      { j: 'TZ-MAINLAND', d: '2027-02-01' },
      ctx.owner
    );
    expect(in2027.data!.applicableTaxCodes).toEqual([{ code: 'VAT-STD', rate: '20' }]);
  });

  it('a company sets its tax profile and registrations', async () => {
    const profile = await gql(
      `mutation($input: TaxProfileInput!) {
        upsertTaxProfile(input: $input) { id jurisdiction vatRegistered pack { code } }
      }`,
      {
        input: {
          legalEntityId: ctx.legal.id,
          jurisdiction: 'TZ-MAINLAND',
          packId,
          vatRegistered: true,
          effectiveFrom: '2026-01-01',
        },
      },
      ctx.owner
    );
    expect(profile.errors).toBeUndefined();
    expect(profile.data!.upsertTaxProfile.pack.code).toBe('VAT');

    const denied = await gql(
      `mutation($input: TaxProfileInput!) { upsertTaxProfile(input: $input) { id } }`,
      {
        input: {
          legalEntityId: ctx.legal.id,
          jurisdiction: 'TZ-ZANZIBAR',
          effectiveFrom: '2026-01-01',
        },
      },
      ctx.engineer
    );
    expect(denied.errors?.[0].code).toBe('FORBIDDEN');

    const reg = await gql(
      `mutation($input: TaxRegistrationInput!) { addTaxRegistration(input: $input) { id kind number } }`,
      { input: { legalEntityId: ctx.legal.id, kind: 'TIN', number: '123-456-789' } },
      ctx.owner
    );
    expect(reg.errors).toBeUndefined();

    const dup = await gql(
      `mutation($input: TaxRegistrationInput!) { addTaxRegistration(input: $input) { id } }`,
      { input: { legalEntityId: ctx.legal.id, kind: 'TIN', number: '999' } },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');
  });

  it('never shows another company tax data', async () => {
    const res = await gql(`query { taxProfiles { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.taxProfiles).toHaveLength(0);
  });
});
