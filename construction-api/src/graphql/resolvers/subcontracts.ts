import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { nextNumber } from '../../lib/sequences.js';
import { postEntry } from '../../lib/posting.js';
import { ensureChart } from '../../lib/accounts.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER'];

const agreementInput = z.object({
  projectId: z.string().uuid(),
  subcontractorId: z.string().uuid(),
  title: z.string().min(2).max(200),
  value: moneyString,
  retentionPct: z.string().regex(/^\d+(\.\d{1,4})?$/).optional().nullable(),
  advanceAmount: moneyString.optional().nullable(),
  startDate: dateString.optional().nullable(),
  endDate: dateString.optional().nullable(),
});

const packageInput = z.object({
  agreementId: z.string().uuid(),
  code: z.string().min(1).max(30),
  description: z.string().min(2).max(500),
  quantity: moneyString,
  uom: z.string().max(20).optional(),
  rate: moneyString,
});

const valuationInput = z.object({
  agreementId: z.string().uuid(),
  periodStart: dateString,
  periodEnd: dateString,
  advanceRecovery: moneyString.optional().nullable(),
  lines: z
    .array(
      z.object({
        packageId: z.string().uuid(),
        quantity: moneyString,
      })
    )
    .min(1)
    .max(100),
});

const idInput = z.object({ id: z.string().uuid() });

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!WRITERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

export const subcontractResolvers = {
  Query: {
    subcontracts: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.subcontractAgreement.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.status ? { status: args.status } : {}),
          ...(user.role === 'ENGINEER' ? { projectId: { in: user.projectIds } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    subcontract: async (_: unknown, { id }: any, ctx: Context) => {
      const user = reader(ctx);
      const row = await ctx.prisma.subcontractAgreement.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) return null;
      await loadProject(ctx, row.projectId);
      return row;
    },

    subValuations: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.subValuation.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.agreementId ? { agreementId: args.agreementId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createSubcontract: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(agreementInput, input);
      const project = await loadProject(ctx, data.projectId);
      const subcontractor = await ctx.prisma.client.findFirst({
        where: { id: data.subcontractorId, companyId: user.companyId },
      });
      if (!subcontractor) throw new GraphQLError('Subcontractor not found');
      if (data.startDate && data.endDate && new Date(data.endDate) < new Date(data.startDate)) {
        throw new GraphQLError('The end date is before the start date');
      }

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'SUBCONTRACT',
          new Date().getFullYear(),
          'SC-'
        );
        return tx.subcontractAgreement.create({
          data: {
            companyId: user.companyId,
            projectId: project.id,
            subcontractorId: subcontractor.id,
            number,
            title: data.title,
            value: toDecimal(data.value),
            retentionPct: data.retentionPct ? toDecimal(data.retentionPct) : toDecimal(0),
            advanceAmount: data.advanceAmount ? toDecimal(data.advanceAmount) : toDecimal(0),
            startDate: data.startDate ? new Date(data.startDate) : null,
            endDate: data.endDate ? new Date(data.endDate) : null,
            createdById: user.userId,
          },
        });
      });
    },

    activateSubcontract: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.subcontractAgreement.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Subcontract not found');
      if (row.status !== 'DRAFT') throw new GraphQLError('This subcontract is not a draft');
      await loadProject(ctx, row.projectId);
      return ctx.prisma.subcontractAgreement.update({
        where: { id },
        data: { status: 'ACTIVE', signedAt: new Date() },
      });
    },

    addWorkPackage: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(packageInput, input);
      const agreement = await ctx.prisma.subcontractAgreement.findFirst({
        where: { id: data.agreementId, companyId: user.companyId },
      });
      if (!agreement) throw new GraphQLError('Subcontract not found');
      if (agreement.status === 'TERMINATED') throw new GraphQLError('The subcontract is terminated');
      await loadProject(ctx, agreement.projectId);

      const qty = toDecimal(data.quantity);
      const rate = toDecimal(data.rate);
      try {
        return await ctx.prisma.subWorkPackage.create({
          data: {
            companyId: user.companyId,
            agreementId: agreement.id,
            code: data.code,
            description: data.description,
            quantity: qty,
            uom: data.uom ?? 'unit',
            rate,
            amount: qty.mul(rate),
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This package code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    createSubValuation: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(valuationInput, input);
      const agreement = await ctx.prisma.subcontractAgreement.findFirst({
        where: { id: data.agreementId, companyId: user.companyId },
        include: { packages: true, valuations: true },
      });
      if (!agreement) throw new GraphQLError('Subcontract not found');
      if (agreement.status !== 'ACTIVE') throw new GraphQLError('The subcontract is not active');
      if (data.periodEnd < data.periodStart) {
        throw new GraphQLError('The period end is before its start');
      }

      const lines = data.lines.map((l) => {
        const pkg = agreement.packages.find((p) => p.id === l.packageId);
        if (!pkg) throw new GraphQLError('A package is not on this subcontract');
        const qty = toDecimal(l.quantity);
        if (qty.lte(0)) throw new GraphQLError('The quantity must be above zero');
        return { packageId: pkg.id, quantity: qty, rate: pkg.rate, amount: qty.mul(pkg.rate) };
      });

      const gross = lines.reduce((s, l) => s.add(l.amount), toDecimal(0));
      const certified = agreement.valuations.reduce((s, v) => s.add(v.grossAmount), toDecimal(0));
      if (certified.add(gross).gt(agreement.value)) {
        throw new GraphQLError('This valuation is more than the subcontract value');
      }

      const retention = gross.mul(agreement.retentionPct).div(100).toDecimalPlaces(4);
      const advance = toDecimal(data.advanceRecovery ?? '0');
      if (advance.gt(agreement.advanceAmount)) {
        throw new GraphQLError('The advance recovery is more than the advance');
      }
      const net = gross.sub(retention).sub(advance);

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'SUB_VALUATION',
          new Date().getFullYear(),
          'SV-'
        );
        return tx.subValuation.create({
          data: {
            companyId: user.companyId,
            agreementId: agreement.id,
            number,
            periodStart: new Date(data.periodStart),
            periodEnd: new Date(data.periodEnd),
            grossAmount: gross,
            retentionAmount: retention,
            advanceRecovery: advance,
            netAmount: net,
            createdById: user.userId,
            lines: {
              create: lines.map((l) => ({
                companyId: user.companyId,
                packageId: l.packageId,
                quantity: l.quantity,
                rate: l.rate,
                amount: l.amount,
              })),
            },
          },
        });
      });
    },

    submitSubValuation: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.subValuation.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Valuation not found');
      if (row.status !== 'DRAFT') throw new GraphQLError('This valuation is not a draft');
      return ctx.prisma.subValuation.update({
        where: { id },
        data: { status: 'SUBMITTED' },
      });
    },

    approveSubValuation: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const valuation = await ctx.prisma.subValuation.findFirst({
        where: { id, companyId: user.companyId },
        include: { agreement: true },
      });
      if (!valuation) throw new GraphQLError('Valuation not found');
      if (valuation.status !== 'SUBMITTED') {
        throw new GraphQLError('Only a submitted valuation can be approved');
      }
      const project = await loadProject(ctx, valuation.agreement.projectId);

      return withTx(ctx, async (tx) => {
        const acc = await ensureChart(tx, user.companyId).then(() =>
          tx.account.findMany({
            where: { companyId: user.companyId, code: { in: ['5300', '2000', '2200', '1500'] } },
          })
        );
        const by = new Map(acc.map((a: any) => [a.code, a]));
        for (const c of ['5300', '2000']) {
          if (!by.get(c)) throw new GraphQLError(`The chart is missing account ${c}`);
        }
        const legal = await tx.legalEntity.findFirst({
          where: { companyId: user.companyId },
          orderBy: { createdAt: 'asc' },
        });
        if (!legal) throw new GraphQLError('Create a legal entity first');

        const lines: any[] = [
          {
            accountId: by.get('5300')!.id,
            debit: valuation.grossAmount,
            credit: toDecimal(0),
            projectId: project.id,
          },
          {
            accountId: by.get('2000')!.id,
            debit: toDecimal(0),
            credit: valuation.netAmount,
            projectId: project.id,
          },
        ];
        if (valuation.retentionAmount.gt(0) && by.get('2200')) {
          lines.push({
            accountId: by.get('2200')!.id,
            debit: toDecimal(0),
            credit: valuation.retentionAmount,
          });
        }
        if (valuation.advanceRecovery.gt(0) && by.get('1500')) {
          lines.push({
            accountId: by.get('1500')!.id,
            debit: toDecimal(0),
            credit: valuation.advanceRecovery,
          });
        }

        const entry = await postEntry(tx, {
          companyId: user.companyId,
          userId: user.userId,
          legalEntityId: legal.id,
          date: valuation.periodEnd,
          description: `Subcontract valuation ${valuation.number}`,
          lines,
          sourceType: 'SUB_VALUATION',
          sourceId: valuation.id,
          projectId: project.id,
        });

        return tx.subValuation.update({
          where: { id: valuation.id },
          data: {
            status: 'APPROVED',
            approvedById: user.userId,
            approvedAt: new Date(),
            journalEntryId: entry.id,
          },
        });
      });
    },
  },

  SubcontractAgreement: {
    value: (a: any) => a.value.toString(),
    retentionPct: (a: any) => a.retentionPct.toString(),
    advanceAmount: (a: any) => a.advanceAmount.toString(),
    startDate: (a: any) => isoDate(a.startDate),
    endDate: (a: any) => isoDate(a.endDate),
    signedAt: (a: any) => a.signedAt?.toISOString() ?? null,
    createdAt: (a: any) => a.createdAt.toISOString(),
    project: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.findUniqueOrThrow({ where: { id: a.projectId } }),
    subcontractor: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: a.subcontractorId } }),
    packages: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.subWorkPackage.findMany({ where: { agreementId: a.id }, orderBy: { code: 'asc' } }),
    valuations: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.subValuation.findMany({ where: { agreementId: a.id }, orderBy: { createdAt: 'desc' } }),
  },

  SubWorkPackage: {
    quantity: (p: any) => p.quantity.toString(),
    rate: (p: any) => p.rate.toString(),
    amount: (p: any) => p.amount.toString(),
  },

  SubValuation: {
    periodStart: (v: any) => isoDate(v.periodStart),
    periodEnd: (v: any) => isoDate(v.periodEnd),
    grossAmount: (v: any) => v.grossAmount.toString(),
    retentionAmount: (v: any) => v.retentionAmount.toString(),
    advanceRecovery: (v: any) => v.advanceRecovery.toString(),
    netAmount: (v: any) => v.netAmount.toString(),
    approvedAt: (v: any) => v.approvedAt?.toISOString() ?? null,
    createdAt: (v: any) => v.createdAt.toISOString(),
    lines: (v: any, _: unknown, ctx: Context) =>
      ctx.prisma.subValuationLine.findMany({ where: { valuationId: v.id } }),
  },

  SubValuationLine: {
    quantity: (l: any) => l.quantity.toString(),
    rate: (l: any) => l.rate.toString(),
    amount: (l: any) => l.amount.toString(),
    package: (l: any, _: unknown, ctx: Context) =>
      ctx.prisma.subWorkPackage.findUniqueOrThrow({ where: { id: l.packageId } }),
  },
};
