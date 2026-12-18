import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { nextNumber } from '../../lib/sequences.js';
import { ensureChart } from '../../lib/accounts.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER'];

const percent = z.string().regex(/^\d+(\.\d{1,4})?$/, 'enter a percentage');

const contractInput = z.object({
  projectId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid(),
  title: z.string().min(2).max(200),
  type: z.enum(['LUMPSUM', 'UNIT_RATE', 'COST_PLUS', 'OTHER']).optional(),
  currencyId: z.string().uuid().optional().nullable(),
  value: moneyString,
  retentionPct: percent.optional().nullable(),
  advanceAmount: moneyString.optional().nullable(),
  startDate: dateString.optional().nullable(),
  endDate: dateString.optional().nullable(),
});

const contractUpdate = z.object({
  title: z.string().min(2).max(200).optional(),
  type: z.enum(['LUMPSUM', 'UNIT_RATE', 'COST_PLUS', 'OTHER']).optional(),
  value: moneyString.optional(),
  retentionPct: percent.optional().nullable(),
  advanceAmount: moneyString.optional().nullable(),
  startDate: dateString.optional().nullable(),
  endDate: dateString.optional().nullable(),
});

const variationInput = z.object({
  contractId: z.string().uuid(),
  description: z.string().min(3).max(500),
  amount: moneyString,
});

const decisionInput = z.object({
  id: z.string().uuid(),
  approve: z.boolean(),
});

const certificateInput = z.object({
  contractId: z.string().uuid(),
  periodStart: dateString,
  periodEnd: dateString,
  advanceRecovery: moneyString.optional().nullable(),
  lines: z
    .array(
      z.object({
        description: z.string().min(1).max(500),
        quantity: moneyString.optional().nullable(),
        rate: moneyString.optional().nullable(),
        amount: moneyString,
      })
    )
    .min(1)
    .max(200),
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

const approvedVariations = (variations: { status: string; amount: any }[]) =>
  variations
    .filter((v) => v.status === 'APPROVED')
    .reduce((s, v) => s.add(v.amount), toDecimal(0));

export const contractResolvers = {
  Query: {
    contracts: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.contract.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.status ? { status: args.status } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    contract: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const { id } = parseInput(idInput, args);
      return ctx.prisma.contract.findFirst({ where: { id, companyId: user.companyId } });
    },

    contractCertificates: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.contractCertificate.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.contractId ? { contractId: args.contractId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createContract: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(contractInput, input);

      const client = await ctx.prisma.client.findFirst({
        where: { id: data.clientId, companyId: user.companyId },
      });
      if (!client) throw new GraphQLError('Client not found');
      if (data.projectId) {
        const project = await ctx.prisma.project.findFirst({
          where: { id: data.projectId, companyId: user.companyId },
        });
        if (!project) throw new GraphQLError('Project not found');
      }

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'CONTRACT',
          new Date().getFullYear(),
          'CT-'
        );
        return tx.contract.create({
          data: {
            companyId: user.companyId,
            clientId: client.id,
            projectId: data.projectId ?? null,
            number,
            title: data.title,
            type: (data.type as any) ?? 'LUMPSUM',
            currencyId: data.currencyId ?? null,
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

    updateContract: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(contractUpdate, input);
      const contract = await ctx.prisma.contract.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!contract) throw new GraphQLError('Contract not found');
      if (contract.status !== 'DRAFT') {
        throw new GraphQLError('Only a draft contract can be edited');
      }
      return ctx.prisma.contract.update({
        where: { id },
        data: {
          ...(data.title ? { title: data.title } : {}),
          ...(data.type ? { type: data.type } : {}),
          ...(data.value ? { value: toDecimal(data.value) } : {}),
          ...(data.retentionPct !== undefined
            ? { retentionPct: data.retentionPct ? toDecimal(data.retentionPct) : toDecimal(0) }
            : {}),
          ...(data.advanceAmount !== undefined
            ? { advanceAmount: data.advanceAmount ? toDecimal(data.advanceAmount) : toDecimal(0) }
            : {}),
          ...(data.startDate !== undefined
            ? { startDate: data.startDate ? new Date(data.startDate) : null }
            : {}),
          ...(data.endDate !== undefined
            ? { endDate: data.endDate ? new Date(data.endDate) : null }
            : {}),
        },
      });
    },

    activateContract: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const contract = await ctx.prisma.contract.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!contract) throw new GraphQLError('Contract not found');
      if (contract.status !== 'DRAFT') throw new GraphQLError('This contract is not a draft');
      return ctx.prisma.contract.update({
        where: { id },
        data: { status: 'ACTIVE', signedAt: new Date() },
      });
    },

    addContractVariation: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(variationInput, input);
      const contract = await ctx.prisma.contract.findFirst({
        where: { id: data.contractId, companyId: user.companyId },
      });
      if (!contract) throw new GraphQLError('Contract not found');
      if (contract.status === 'TERMINATED') throw new GraphQLError('The contract is terminated');

      const count = await ctx.prisma.contractVariation.count({
        where: { contractId: contract.id },
      });
      return ctx.prisma.contractVariation.create({
        data: {
          companyId: user.companyId,
          contractId: contract.id,
          number: `V-${count + 1}`,
          description: data.description,
          amount: toDecimal(data.amount),
        },
      });
    },

    approveContractVariation: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(decisionInput, args);
      const variation = await ctx.prisma.contractVariation.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!variation) throw new GraphQLError('Variation not found');
      if (variation.status !== 'DRAFT') throw new GraphQLError('This variation was already decided');
      return ctx.prisma.contractVariation.update({
        where: { id: variation.id },
        data: {
          status: data.approve ? 'APPROVED' : 'REJECTED',
          approvedById: user.userId,
          approvedAt: new Date(),
        },
      });
    },

    createCertificate: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(certificateInput, input);

      const contract = await ctx.prisma.contract.findFirst({
        where: { id: data.contractId, companyId: user.companyId },
        include: { variations: true, certificates: true },
      });
      if (!contract) throw new GraphQLError('Contract not found');
      if (contract.status !== 'ACTIVE') throw new GraphQLError('The contract is not active');
      if (new Date(data.periodEnd) < new Date(data.periodStart)) {
        throw new GraphQLError('The period end is before its start');
      }

      const gross = data.lines.reduce((s, l) => s.add(toDecimal(l.amount)), toDecimal(0));
      if (gross.lte(0)) throw new GraphQLError('The certificate is empty');

      // Drafts count too: two drafts must not together exceed the contract.
      const certified = contract.certificates.reduce(
        (s, c) => s.add(c.grossAmount),
        toDecimal(0)
      );
      const ceiling = contract.value.add(approvedVariations(contract.variations));
      if (certified.add(gross).gt(ceiling)) {
        throw new GraphQLError('This certificate is more than the contract value and approved variations');
      }

      const retention = gross.mul(contract.retentionPct).div(100).toDecimalPlaces(4);
      const advance = toDecimal(data.advanceRecovery ?? '0');
      if (advance.gt(contract.advanceAmount)) {
        throw new GraphQLError('The advance recovery is more than the advance');
      }
      const net = gross.sub(retention).sub(advance);

      return withTx(ctx, async (tx) => {
        const number = await nextNumber(
          tx,
          user.companyId,
          'CERTIFICATE',
          new Date().getFullYear(),
          'CERT-'
        );
        return tx.contractCertificate.create({
          data: {
            companyId: user.companyId,
            contractId: contract.id,
            projectId: contract.projectId,
            number,
            periodStart: new Date(data.periodStart),
            periodEnd: new Date(data.periodEnd),
            grossAmount: gross,
            retentionAmount: retention,
            advanceRecovery: advance,
            netAmount: net,
            createdById: user.userId,
            lines: {
              create: data.lines.map((l) => ({
                companyId: user.companyId,
                description: l.description,
                quantity: l.quantity ? toDecimal(l.quantity) : null,
                rate: l.rate ? toDecimal(l.rate) : null,
                amount: toDecimal(l.amount),
              })),
            },
          },
        });
      });
    },

    submitCertificate: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const cert = await ctx.prisma.contractCertificate.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!cert) throw new GraphQLError('Certificate not found');
      if (cert.status !== 'DRAFT') throw new GraphQLError('This certificate is not a draft');
      return ctx.prisma.contractCertificate.update({
        where: { id },
        data: { status: 'SUBMITTED' },
      });
    },

    approveCertificate: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const cert = await ctx.prisma.contractCertificate.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!cert) throw new GraphQLError('Certificate not found');
      if (cert.status !== 'SUBMITTED') {
        throw new GraphQLError('Only a submitted certificate can be approved');
      }
      return ctx.prisma.contractCertificate.update({
        where: { id },
        data: { status: 'APPROVED', approvedById: user.userId, approvedAt: new Date() },
      });
    },

    // Turns an approved certificate into a draft customer invoice.
    invoiceCertificate: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);

      const cert = await ctx.prisma.contractCertificate.findFirst({
        where: { id, companyId: user.companyId },
        include: { contract: true },
      });
      if (!cert) throw new GraphQLError('Certificate not found');
      if (cert.status !== 'APPROVED') {
        throw new GraphQLError('Approve the certificate before invoicing it');
      }

      return withTx(ctx, async (tx) => {
        await ensureChart(tx, user.companyId);
        const revenue = await tx.account.findFirst({
          where: { companyId: user.companyId, code: '4000' },
        });
        if (!revenue) throw new GraphQLError('The revenue account is missing');

        const legal = await tx.legalEntity.findFirst({
          where: { companyId: user.companyId },
          orderBy: { createdAt: 'asc' },
        });
        if (!legal) throw new GraphQLError('Create a legal entity first');

        const number = await nextNumber(
          tx,
          user.companyId,
          'INVOICE',
          new Date().getFullYear(),
          'INV-'
        );
        const invoice = await tx.customerInvoice.create({
          data: {
            companyId: user.companyId,
            legalEntityId: legal.id,
            clientId: cert.contract.clientId,
            projectId: cert.projectId,
            number,
            description: `Certificate ${cert.number} of contract ${cert.contract.number}`,
            invoiceDate: new Date(),
            currencyId: cert.contract.currencyId,
            subtotal: cert.grossAmount,
            taxAmount: toDecimal(0),
            retentionAmount: cert.retentionAmount,
            advanceRecovery: cert.advanceRecovery,
            total: cert.netAmount,
            createdById: user.userId,
            lines: {
              create: {
                companyId: user.companyId,
                accountId: revenue.id,
                description: `Work certified ${cert.number}`,
                quantity: toDecimal(1),
                unitPrice: cert.grossAmount,
                amount: cert.grossAmount,
              },
            },
          },
        });

        await tx.contractCertificate.update({
          where: { id: cert.id },
          data: { status: 'INVOICED', invoiceId: invoice.id },
        });
        return invoice;
      });
    },
  },

  Contract: {
    value: (c: any) => c.value.toString(),
    retentionPct: (c: any) => c.retentionPct.toString(),
    advanceAmount: (c: any) => c.advanceAmount.toString(),
    startDate: (c: any) => isoDate(c.startDate),
    endDate: (c: any) => isoDate(c.endDate),
    signedAt: (c: any) => c.signedAt?.toISOString() ?? null,
    createdAt: (c: any) => c.createdAt.toISOString(),
    client: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.client.findUniqueOrThrow({ where: { id: c.clientId } }),
    project: (c: any, _: unknown, ctx: Context) =>
      c.projectId ? ctx.prisma.project.findUnique({ where: { id: c.projectId } }) : null,
    variations: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.contractVariation.findMany({ where: { contractId: c.id } }),
    certificates: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.contractCertificate.findMany({ where: { contractId: c.id }, orderBy: { createdAt: 'desc' } }),
  },

  ContractVariation: {
    amount: (v: any) => v.amount.toString(),
    approvedAt: (v: any) => v.approvedAt?.toISOString() ?? null,
    createdAt: (v: any) => v.createdAt.toISOString(),
  },

  ContractCertificate: {
    periodStart: (c: any) => isoDate(c.periodStart),
    periodEnd: (c: any) => isoDate(c.periodEnd),
    grossAmount: (c: any) => c.grossAmount.toString(),
    retentionAmount: (c: any) => c.retentionAmount.toString(),
    advanceRecovery: (c: any) => c.advanceRecovery.toString(),
    netAmount: (c: any) => c.netAmount.toString(),
    approvedAt: (c: any) => c.approvedAt?.toISOString() ?? null,
    createdAt: (c: any) => c.createdAt.toISOString(),
    lines: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.contractCertificateLine.findMany({ where: { certificateId: c.id } }),
  },

  ContractCertificateLine: {
    quantity: (l: any) => l.quantity?.toString() ?? null,
    rate: (l: any) => l.rate?.toString() ?? null,
    amount: (l: any) => l.amount.toString(),
  },
};
