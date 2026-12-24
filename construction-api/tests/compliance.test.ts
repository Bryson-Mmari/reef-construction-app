import { beforeAll, describe, expect, it } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { runComplianceEvidenceExpiryJob } from '../src/jobs/overdue.js';

let ctx: any;

beforeAll(async () => {
  for (const [code, name] of [
    ['TZ-MAINLAND', 'Tanzania - Mainland'],
    ['TZ-ZANZIBAR', 'Tanzania - Zanzibar'],
  ]) {
    await prisma.legalJurisdiction.upsert({ where: { code }, create: { id: code, code, name }, update: { name, isActive: true } });
  }
  const company = await makeCompany('Compliance Co');
  const other = await makeCompany('Other Compliance Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const legalEntity = await prisma.legalEntity.create({ data: { companyId: company.id, name: 'Compliance Co Ltd', code: 'HQ' } });
  ctx = { company, other, owner, engineer, worker, otherOwner, legalEntity };
});

describe('jurisdiction compliance register', () => {
  let ruleId = '';
  let versionId = '';

  it('lists separate jurisdiction records without inventing legal rules', async () => {
    const result = await gql(`query { complianceJurisdictions { code name } complianceRules { id } }`, {}, ctx.owner);
    expect(result.errors).toBeUndefined();
    expect(result.data!.complianceJurisdictions.map((j: any) => j.code)).toContain('TZ-ZANZIBAR');
    expect(result.data!.complianceRules).toHaveLength(0);
  });

  it('creates a rule version in legal review required state', async () => {
    const result = await gql(
      `mutation($input: ComplianceRuleInput!) {
        createComplianceRule(input: $input) {
          id code jurisdiction { code } versions { id version reviewStatus legalSource evidenceType }
        }
      }`,
      { input: {
        jurisdiction: 'TZ-MAINLAND', legalEntityId: ctx.legalEntity.id,
        code: 'TEST-PERMIT-01', title: 'Test construction permit evidence',
        legalSource: 'Test source supplied for compliance workflow coverage', provision: 'Test provision',
        applicability: 'Test projects only', responsibleRole: 'ENGINEER', evidenceType: 'Permit record',
      } },
      ctx.owner,
    );
    expect(result.errors).toBeUndefined();
    ruleId = result.data!.createComplianceRule.id;
    versionId = result.data!.createComplianceRule.versions[0].id;
    expect(result.data!.createComplianceRule.versions[0].reviewStatus).toBe('LEGAL_REVIEW_REQUIRED');
  });

  it('records expiring evidence and reports missing, expired and verified counts', async () => {
    const noEvidence = await gql(
      `query($entityId: ID!) { complianceReport(legalEntityId: $entityId) { totalRules missingEvidence reviewRequired } }`,
      { entityId: ctx.legalEntity.id }, ctx.owner,
    );
    expect(noEvidence.data!.complianceReport).toMatchObject({ totalRules: 1, missingEvidence: 1, reviewRequired: 1 });

    const evidence = await gql(
      `mutation($input: ComplianceEvidenceInput!) { recordComplianceEvidence(input: $input) { id status } }`,
      { input: {
        versionId, legalEntityId: ctx.legalEntity.id, title: 'Expired test permit record',
        issuedAt: '2025-01-01', expiresAt: '2025-02-01',
      } }, ctx.engineer,
    );
    expect(evidence.errors).toBeUndefined();
    expect(evidence.data!.recordComplianceEvidence.status).toBe('EXPIRED');

    const reviewWithoutCredentials = await gql(
      `mutation($input: ComplianceReviewInput!) { reviewComplianceRule(input: $input) { id } }`,
      { input: { versionId, reviewerName: 'Reviewer', outcome: 'VERIFIED', note: 'Reviewed source' } }, ctx.owner,
    );
    expect(reviewWithoutCredentials.errors?.[0].message).toContain('credentials');

    const review = await gql(
      `mutation($input: ComplianceReviewInput!) { reviewComplianceRule(input: $input) { id outcome } }`,
      { input: {
        versionId, reviewerName: 'Qualified Reviewer', credentials: 'Test credential',
        outcome: 'VERIFIED', note: 'Test source and provision reviewed',
      } }, ctx.owner,
    );
    expect(review.errors).toBeUndefined();
    const report = await gql(
      `query($entityId: ID!) { complianceReport(legalEntityId: $entityId) { verifiedRules expiredEvidence missingEvidence rules { versions { reviewStatus reviews { reviewerName } } } } }`,
      { entityId: ctx.legalEntity.id }, ctx.owner,
    );
    expect(report.data!.complianceReport).toMatchObject({ verifiedRules: 0, expiredEvidence: 1, missingEvidence: 0 });
    expect(report.data!.complianceReport.rules[0].versions[0].reviews[0].reviewerName).toBe('Qualified Reviewer');
  });

  it('sends a once-only reminder before evidence expires', async () => {
    const expiry = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const evidence = await gql(
      `mutation($input: ComplianceEvidenceInput!) { recordComplianceEvidence(input: $input) { id } }`,
      { input: { versionId, legalEntityId: ctx.legalEntity.id, title: 'Upcoming test permit', expiresAt: expiry } },
      ctx.engineer,
    );
    const evidenceId = evidence.data!.recordComplianceEvidence.id;
    expect(await runComplianceEvidenceExpiryJob()).toBe(1);
    const notice = await prisma.notification.findFirst({
      where: { companyId: ctx.company.id, userId: ctx.owner.user.id, targetId: evidenceId },
    });
    expect(notice?.type).toBe('COMPLIANCE_EVIDENCE_EXPIRING');
    expect(await runComplianceEvidenceExpiryJob()).toBe(0);
  });

  it('keeps versions immutable and scopes reads and writes to the tenant', async () => {
    const next = await gql(
      `mutation($input: ComplianceRuleVersionInput!) { createComplianceRuleVersion(input: $input) { version reviewStatus } }`,
      { input: { ruleId, responsibleRole: 'ENGINEER', evidenceType: 'Updated test record' } }, ctx.engineer,
    );
    expect(next.errors).toBeUndefined();
    expect(next.data!.createComplianceRuleVersion).toMatchObject({ version: 2, reviewStatus: 'LEGAL_REVIEW_REQUIRED' });

    const worker = await gql(`query { complianceRules { id } }`, {}, ctx.worker);
    expect(worker.errors?.[0].code).toBe('FORBIDDEN');
    const other = await gql(`query { complianceRules { id } }`, {}, ctx.otherOwner);
    expect(other.errors).toBeUndefined();
    expect(other.data!.complianceRules).toHaveLength(0);
    const hiddenEntity = await gql(
      `query($entityId: ID!) { complianceReport(legalEntityId: $entityId) { totalRules } }`,
      { entityId: ctx.legalEntity.id }, ctx.otherOwner,
    );
    expect(hiddenEntity.errors).toBeDefined();
  });
});
