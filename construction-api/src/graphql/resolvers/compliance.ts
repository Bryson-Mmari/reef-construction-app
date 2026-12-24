import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { recordActivity } from '../../lib/activity.js';
import { dateString, parseInput } from '../../lib/validate.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'];
const EDITORS = ['OWNER', 'ENGINEER'];
const REVIEWERS = ['OWNER', 'ACCOUNTANT'];
const role = z.enum(['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT', 'WORKER', 'CLIENT']);

const ruleInput = z.object({
  jurisdiction: z.string().min(2).max(30),
  legalEntityId: z.string().uuid().optional().nullable(),
  code: z.string().min(2).max(40).optional().nullable(),
  title: z.string().min(3).max(200),
  legalSource: z.string().max(300).optional().nullable(),
  provision: z.string().max(500).optional().nullable(),
  sourceUrl: z.string().url().max(500).optional().nullable(),
  publicationDate: dateString.optional().nullable(),
  effectiveFrom: dateString.optional().nullable(),
  effectiveTo: dateString.optional().nullable(),
  applicability: z.string().max(2000).optional().nullable(),
  responsibleRole: role,
  evidenceType: z.string().min(2).max(100),
  workflowCode: z.string().max(40).optional().nullable(),
});

const versionInput = ruleInput.omit({ jurisdiction: true, legalEntityId: true, code: true, title: true }).extend({
  ruleId: z.string().uuid(),
});

const evidenceInput = z.object({
  versionId: z.string().uuid(),
  legalEntityId: z.string().uuid(),
  projectId: z.string().uuid().optional().nullable(),
  fileKey: z.string().min(5).max(500).optional().nullable(),
  title: z.string().min(2).max(200),
  notes: z.string().max(2000).optional().nullable(),
  issuedAt: dateString.optional().nullable(),
  expiresAt: dateString.optional().nullable(),
});

const reviewInput = z.object({
  versionId: z.string().uuid(),
  reviewerName: z.string().min(3).max(200),
  credentials: z.string().max(300).optional().nullable(),
  outcome: z.enum(['VERIFIED', 'LEGAL_REVIEW_REQUIRED']),
  note: z.string().min(3).max(2000),
});

const getUser = (ctx: Context, roles: string[]) => {
  const { user } = requireUser(ctx);
  if (!roles.includes(user.role)) throw forbid();
  return user;
};

const date = (value?: string | null) => value ? new Date(value) : null;
const latestVersionInclude = {
  versions: {
    orderBy: { version: 'desc' as const },
    include: { evidence: { orderBy: { createdAt: 'desc' as const } }, reviews: { orderBy: { reviewedAt: 'desc' as const } } },
  },
};

const evidenceIsCurrent = (evidence: any[], now = new Date()) =>
  evidence.some((item) => !item.expiresAt || item.expiresAt >= now);

export const complianceResolvers = {
  Query: {
    complianceJurisdictions: async (_: unknown, __: unknown, ctx: Context) => {
      getUser(ctx, READERS);
      return ctx.prisma.legalJurisdiction.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } });
    },

    complianceRules: async (_: unknown, args: any, ctx: Context) => {
      const user = getUser(ctx, READERS);
      return ctx.prisma.complianceRule.findMany({
        where: {
          companyId: user.companyId,
          ...(args.jurisdiction ? { jurisdiction: { code: args.jurisdiction } } : {}),
          ...(args.legalEntityId ? { OR: [{ legalEntityId: args.legalEntityId }, { legalEntityId: null }] } : {}),
        },
        include: latestVersionInclude,
        orderBy: [{ jurisdictionId: 'asc' }, { code: 'asc' }],
        ...page(args),
      });
    },

    complianceReport: async (_: unknown, args: any, ctx: Context) => {
      const user = getUser(ctx, READERS);
      const legalEntityId = args.legalEntityId as string | undefined;
      if (legalEntityId) {
        const entity = await ctx.prisma.legalEntity.findFirst({ where: { id: legalEntityId, companyId: user.companyId } });
        if (!entity) throw new GraphQLError('Legal entity not found');
      }
      if (args.projectId) {
        const project = await ctx.prisma.project.findFirst({ where: { id: args.projectId, companyId: user.companyId } });
        if (!project) throw new GraphQLError('Project not found');
      }
      const rules = await ctx.prisma.complianceRule.findMany({
        where: {
          companyId: user.companyId,
          ...(args.jurisdiction ? { jurisdiction: { code: args.jurisdiction } } : {}),
          ...(legalEntityId ? { OR: [{ legalEntityId }, { legalEntityId: null }] } : {}),
        },
        include: latestVersionInclude,
        orderBy: [{ jurisdictionId: 'asc' }, { code: 'asc' }],
      });
      const now = new Date();
      let verifiedRules = 0;
      let reviewRequired = 0;
      let missingEvidence = 0;
      let expiredEvidence = 0;
      for (const rule of rules) {
        const current = rule.versions[0];
        if (!current || current.reviewStatus !== 'VERIFIED') reviewRequired++;
        const evidence = (current?.evidence ?? []).filter((item) =>
          (!legalEntityId || item.legalEntityId === legalEntityId) &&
          (!args.projectId || item.projectId === args.projectId || item.projectId === null)
        );
        if (evidence.length === 0) missingEvidence++;
        if (evidence.some((item) => item.expiresAt && item.expiresAt < now)) expiredEvidence++;
        if (current?.reviewStatus === 'VERIFIED' && evidenceIsCurrent(evidence, now)) verifiedRules++;
      }
      return { generatedAt: now.toISOString(), totalRules: rules.length, verifiedRules, reviewRequired, missingEvidence, expiredEvidence, rules };
    },
  },

  Mutation: {
    createComplianceRule: async (_: unknown, { input }: any, ctx: Context) => {
      const user = getUser(ctx, EDITORS);
      const data = parseInput(ruleInput, input);
      const jurisdiction = await ctx.prisma.legalJurisdiction.findFirst({ where: { code: data.jurisdiction, isActive: true } });
      if (!jurisdiction) throw new GraphQLError('Unsupported jurisdiction');
      if (data.legalEntityId && !await ctx.prisma.legalEntity.findFirst({ where: { id: data.legalEntityId, companyId: user.companyId } })) {
        throw new GraphQLError('Legal entity not found');
      }
      const code = data.code?.trim() || `RULE-${Date.now().toString(36).toUpperCase()}`;
      const rule = await ctx.prisma.$transaction(async (tx) => {
        const created = await tx.complianceRule.create({
          data: { companyId: user.companyId, jurisdictionId: jurisdiction.id, legalEntityId: data.legalEntityId ?? null, code, title: data.title, createdById: user.userId },
        });
        await tx.complianceRuleVersion.create({
          data: {
            companyId: user.companyId, ruleId: created.id, version: 1,
            legalSource: data.legalSource ?? null, provision: data.provision ?? null, sourceUrl: data.sourceUrl ?? null,
            publicationDate: date(data.publicationDate), effectiveFrom: date(data.effectiveFrom), effectiveTo: date(data.effectiveTo),
            applicability: data.applicability ? { note: data.applicability } : undefined,
            responsibleRole: data.responsibleRole, evidenceType: data.evidenceType,
            workflowCode: data.workflowCode ?? null,
          },
        });
        return tx.complianceRule.findUniqueOrThrow({ where: { id: created.id }, include: latestVersionInclude });
      });
      await recordActivity(ctx, { action: 'leg.rule.created', entityType: 'ComplianceRule', entityId: rule.id, legalEntityId: data.legalEntityId ?? undefined, after: { code, jurisdiction: data.jurisdiction, reviewStatus: 'LEGAL_REVIEW_REQUIRED' } });
      return rule;
    },

    createComplianceRuleVersion: async (_: unknown, { input }: any, ctx: Context) => {
      const user = getUser(ctx, EDITORS);
      const data = parseInput(versionInput, input);
      const rule = await ctx.prisma.complianceRule.findFirst({ where: { id: data.ruleId, companyId: user.companyId } });
      if (!rule) throw new GraphQLError('Compliance rule not found');
      const max = await ctx.prisma.complianceRuleVersion.aggregate({ where: { ruleId: rule.id }, _max: { version: true } });
      const version = await ctx.prisma.complianceRuleVersion.create({
        data: {
          companyId: user.companyId, ruleId: rule.id, version: (max._max.version ?? 0) + 1,
          legalSource: data.legalSource ?? null, provision: data.provision ?? null, sourceUrl: data.sourceUrl ?? null,
          publicationDate: date(data.publicationDate), effectiveFrom: date(data.effectiveFrom), effectiveTo: date(data.effectiveTo),
          applicability: data.applicability ? { note: data.applicability } : undefined,
          responsibleRole: data.responsibleRole, evidenceType: data.evidenceType, workflowCode: data.workflowCode ?? null,
        },
      });
      await recordActivity(ctx, { action: 'leg.rule.version_created', entityType: 'ComplianceRule', entityId: rule.id, after: { version: version.version, reviewStatus: version.reviewStatus } });
      return version;
    },

    recordComplianceEvidence: async (_: unknown, { input }: any, ctx: Context) => {
      const user = getUser(ctx, EDITORS);
      const data = parseInput(evidenceInput, input);
      const [version, entity] = await Promise.all([
        ctx.prisma.complianceRuleVersion.findFirst({ where: { id: data.versionId, companyId: user.companyId }, include: { rule: true } }),
        ctx.prisma.legalEntity.findFirst({ where: { id: data.legalEntityId, companyId: user.companyId } }),
      ]);
      if (!version || !entity) throw new GraphQLError('Compliance rule version or legal entity not found');
      if (version.rule.legalEntityId && version.rule.legalEntityId !== entity.id) {
        throw new GraphQLError('This rule is scoped to another legal entity');
      }
      let projectId = data.projectId ?? null;
      if (projectId && !await ctx.prisma.project.findFirst({ where: { id: projectId, companyId: user.companyId } })) throw new GraphQLError('Project not found');
      if (data.fileKey) {
        const file = await ctx.prisma.storedFile.findFirst({ where: { key: data.fileKey, companyId: user.companyId, ...(projectId ? { projectId } : {}) } });
        if (!file) throw new GraphQLError('Evidence file not found in this company or project');
        projectId ??= file.projectId;
      }
      const evidence = await ctx.prisma.complianceEvidence.create({
        data: {
          companyId: user.companyId, versionId: version.id, legalEntityId: entity.id, projectId,
          fileKey: data.fileKey ?? null, title: data.title, notes: data.notes ?? null,
          issuedAt: date(data.issuedAt), expiresAt: date(data.expiresAt), recordedById: user.userId,
        },
      });
      await recordActivity(ctx, { action: 'leg.evidence.recorded', entityType: 'ComplianceEvidence', entityId: evidence.id, legalEntityId: entity.id, projectId: projectId ?? undefined, after: { versionId: version.id, expiresAt: data.expiresAt ?? null } });
      return evidence;
    },

    reviewComplianceRule: async (_: unknown, { input }: any, ctx: Context) => {
      const user = getUser(ctx, REVIEWERS);
      const data = parseInput(reviewInput, input);
      const version = await ctx.prisma.complianceRuleVersion.findFirst({ where: { id: data.versionId, companyId: user.companyId }, include: { rule: true } });
      if (!version) throw new GraphQLError('Compliance rule version not found');
      if (data.outcome === 'VERIFIED' && (!version.legalSource || !version.provision || !data.credentials?.trim())) {
        throw new GraphQLError('A legal source, provision, and reviewer credentials are required to verify a rule');
      }
      const review = await ctx.prisma.$transaction(async (tx) => {
        const created = await tx.complianceReview.create({
          data: {
            companyId: user.companyId, versionId: version.id, reviewerId: user.userId,
            reviewerName: data.reviewerName, credentials: data.credentials ?? null,
            outcome: data.outcome, note: data.note,
          },
        });
        await tx.complianceRuleVersion.update({
          where: { id: version.id },
          data: { reviewStatus: data.outcome, lastVerifiedAt: data.outcome === 'VERIFIED' ? created.reviewedAt : null },
        });
        return created;
      });
      await recordActivity(ctx, { action: 'leg.rule.reviewed', entityType: 'ComplianceRule', entityId: version.ruleId, legalEntityId: version.rule.legalEntityId ?? undefined, after: { version: version.version, outcome: data.outcome, reviewerName: data.reviewerName } });
      return review;
    },
  },

  ComplianceRule: {
    jurisdiction: (rule: any, _: unknown, ctx: Context) => rule.jurisdiction ?? ctx.prisma.legalJurisdiction.findUnique({ where: { id: rule.jurisdictionId } }),
    versions: (rule: any, _: unknown, ctx: Context) => rule.versions ?? ctx.prisma.complianceRuleVersion.findMany({ where: { ruleId: rule.id, companyId: ctx.user?.companyId }, include: { evidence: true, reviews: true }, orderBy: { version: 'desc' } }),
  },
  ComplianceRuleVersion: {
    applicability: (version: any) => typeof version.applicability === 'string' ? version.applicability : version.applicability?.note ?? null,
    evidence: (version: any, _: unknown, ctx: Context) => version.evidence ?? ctx.prisma.complianceEvidence.findMany({ where: { versionId: version.id, companyId: ctx.user?.companyId }, orderBy: { createdAt: 'desc' } }),
    reviews: (version: any, _: unknown, ctx: Context) => version.reviews ?? ctx.prisma.complianceReview.findMany({ where: { versionId: version.id, companyId: ctx.user?.companyId }, orderBy: { reviewedAt: 'desc' } }),
  },
  ComplianceEvidence: {
    status: (evidence: any) => evidence.expiresAt && evidence.expiresAt < new Date() ? 'EXPIRED' : evidence.expiresAt ? 'CURRENT' : 'RECORDED',
    recordedByName: async (evidence: any, _: unknown, ctx: Context) => {
      const user = await ctx.prisma.user.findFirst({ where: { id: evidence.recordedById, companyId: evidence.companyId } });
      return user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : 'Unknown';
    },
  },
};
