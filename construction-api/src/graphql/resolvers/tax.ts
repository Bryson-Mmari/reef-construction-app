import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { requireSuperAdmin } from '../../lib/audit.js';
import { withTx } from '../../lib/tenant.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];

const packInput = z.object({
  jurisdiction: z.string().min(2).max(30),
  code: z.string().min(2).max(30),
  name: z.string().min(2).max(200),
  effectiveFrom: dateString,
  effectiveTo: dateString.optional().nullable(),
  sourceLegislation: z.string().max(300).optional().nullable(),
  sourceUrl: z.string().url().max(500).optional().nullable(),
});

const codeVersionInput = z.object({
  packId: z.string().uuid(),
  code: z.string().min(2).max(30),
  name: z.string().min(2).max(200),
  category: z.enum(['VAT_OUTPUT', 'VAT_INPUT', 'WHT', 'PAYROLL', 'OTHER']),
  rate: moneyString,
  effectiveFrom: dateString,
  effectiveTo: dateString.optional().nullable(),
  legalReference: z.string().max(300).optional().nullable(),
  amendmentNote: z.string().max(500).optional().nullable(),
});

const profileInput = z.object({
  legalEntityId: z.string().uuid(),
  jurisdiction: z.string().min(2).max(30),
  packId: z.string().uuid().optional().nullable(),
  taxpayerType: z.string().max(50).optional().nullable(),
  vatRegistered: z.boolean().optional(),
  elections: z.string().max(5000).optional().nullable(),
  effectiveFrom: dateString,
});

const registrationInput = z.object({
  legalEntityId: z.string().uuid(),
  kind: z.string().min(2).max(30),
  number: z.string().min(2).max(100),
  effectiveFrom: dateString.optional().nullable(),
  effectiveTo: dateString.optional().nullable(),
  isPrimary: z.boolean().optional(),
});

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

const owner = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (user.role !== 'OWNER') throw forbid();
  return user;
};

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

export const taxResolvers = {
  Query: {
    // Platform content: super admins only.
    taxRulePacks: async (_: unknown, { jurisdiction }: any, ctx: Context) => {
      requireSuperAdmin(ctx);
      return ctx.prisma.taxRulePack.findMany({
        where: jurisdiction ? { jurisdiction } : undefined,
        orderBy: [{ jurisdiction: 'asc' }, { code: 'asc' }, { version: 'desc' }],
      });
    },

    // The code version valid on a date, for the company's tax profile.
    applicableTaxCodes: async (
      _: unknown,
      { jurisdiction, onDate }: any,
      ctx: Context
    ) => {
      reader(ctx);
      const date = new Date(onDate);
      if (Number.isNaN(date.getTime())) throw new GraphQLError('Invalid date');

      const packs = await ctx.prisma.taxRulePack.findMany({
        where: {
          jurisdiction,
          reviewStatus: 'PUBLISHED',
          effectiveFrom: { lte: date },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
        },
        include: {
          codes: {
            where: { isActive: true },
            include: {
              versions: {
                where: {
                  effectiveFrom: { lte: date },
                  OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
                },
                orderBy: { effectiveFrom: 'desc' },
                take: 1,
              },
            },
          },
        },
      });

      return packs.flatMap((p) =>
        p.codes
          .filter((c) => c.versions.length > 0)
          .map((c) => ({
            ...c.versions[0],
            code: c.code,
            name: c.name,
            category: c.category,
            pack: p,
          }))
      );
    },

    taxProfiles: async (_: unknown, __: unknown, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.taxProfile.findMany({
        where: { companyId: user.companyId },
        orderBy: { createdAt: 'asc' },
      });
    },

    taxRegistrations: async (_: unknown, { legalEntityId }: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.taxRegistration.findMany({
        where: {
          companyId: user.companyId,
          ...(legalEntityId ? { legalEntityId } : {}),
        },
        orderBy: { kind: 'asc' },
      });
    },
  },

  Mutation: {
    createTaxRulePack: async (_: unknown, { input }: any, ctx: Context) => {
      requireSuperAdmin(ctx);
      const data = parseInput(packInput, input);
      const max = await ctx.prisma.taxRulePack.aggregate({
        where: { jurisdiction: data.jurisdiction, code: data.code },
        _max: { version: true },
      });
      return ctx.prisma.taxRulePack.create({
        data: {
          jurisdiction: data.jurisdiction,
          code: data.code,
          name: data.name,
          version: (max._max.version ?? 0) + 1,
          effectiveFrom: new Date(data.effectiveFrom),
          effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
          sourceLegislation: data.sourceLegislation ?? null,
          sourceUrl: data.sourceUrl ?? null,
        },
      });
    },

    publishTaxRulePack: async (_: unknown, { id }: any, ctx: Context) => {
      requireSuperAdmin(ctx);
      const pack = await ctx.prisma.taxRulePack.findUnique({ where: { id } });
      if (!pack) throw new GraphQLError('Tax rule pack not found');
      const codes = await ctx.prisma.taxCodeVersion.count({
        where: { taxCode: { packId: id } },
      });
      if (codes === 0) {
        throw new GraphQLError('Add at least one tax code version before publishing');
      }
      return withTx(ctx, async (tx) => {
        // One published pack per jurisdiction and code: the new version wins.
        await tx.taxRulePack.updateMany({
          where: {
            jurisdiction: pack.jurisdiction,
            code: pack.code,
            reviewStatus: 'PUBLISHED',
            id: { not: id },
          },
          data: { reviewStatus: 'RETIRED' },
        });
        return tx.taxRulePack.update({
          where: { id },
          data: { reviewStatus: 'PUBLISHED', publishedAt: new Date() },
        });
      });
    },

    addTaxCodeVersion: async (_: unknown, { input }: any, ctx: Context) => {
      requireSuperAdmin(ctx);
      const data = parseInput(codeVersionInput, input);
      const pack = await ctx.prisma.taxRulePack.findUnique({ where: { id: data.packId } });
      if (!pack) throw new GraphQLError('Tax rule pack not found');
      if (pack.reviewStatus === 'RETIRED') {
        throw new GraphQLError('This pack is retired');
      }

      const version = await ctx.prisma
        .$transaction(async (tx) => {
        const code = await tx.taxCode.upsert({
          where: { packId_code: { packId: pack.id, code: data.code } },
          update: { name: data.name, category: data.category },
          create: {
            packId: pack.id,
            code: data.code,
            name: data.name,
            category: data.category,
          },
        });
        const created = await tx.taxCodeVersion.create({
          data: {
            taxCodeId: code.id,
            rate: data.rate,
            effectiveFrom: new Date(data.effectiveFrom),
            effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
            legalReference: data.legalReference ?? null,
            amendmentNote: data.amendmentNote ?? null,
          },
        });
        return {
          ...created,
          code: code.code,
          name: code.name,
          category: code.category,
          pack,
        };
        })
        .catch((e: any) => {
          if (e?.code === 'P2002') {
            throw new GraphQLError('A version on this date already exists', {
              extensions: { code: 'CONFLICT' },
            });
          }
          throw e;
        });
      return version;
    },

    upsertTaxProfile: async (_: unknown, { input }: any, ctx: Context) => {
      const user = owner(ctx);
      const data = parseInput(profileInput, input);
      const entity = await ctx.prisma.legalEntity.findFirst({
        where: { id: data.legalEntityId, companyId: user.companyId },
      });
      if (!entity) throw new GraphQLError('Legal entity not found');

      if (data.packId) {
        const pack = await ctx.prisma.taxRulePack.findUnique({
          where: { id: data.packId },
        });
        if (
          !pack ||
          pack.jurisdiction !== data.jurisdiction ||
          pack.reviewStatus !== 'PUBLISHED'
        ) {
          throw new GraphQLError('Choose a published pack for this jurisdiction');
        }
      }

      let elections: unknown = undefined;
      if (data.elections) {
        try {
          elections = JSON.parse(data.elections);
        } catch {
          throw new GraphQLError('elections must be valid JSON');
        }
      }

      return ctx.prisma.taxProfile.upsert({
        where: {
          legalEntityId_jurisdiction: {
            legalEntityId: data.legalEntityId,
            jurisdiction: data.jurisdiction,
          },
        },
        update: {
          packId: data.packId ?? null,
          taxpayerType: data.taxpayerType ?? null,
          ...(data.vatRegistered !== undefined
            ? { vatRegistered: data.vatRegistered }
            : {}),
          ...(elections !== undefined ? { elections: elections as any } : {}),
          effectiveFrom: new Date(data.effectiveFrom),
        },
        create: {
          companyId: user.companyId,
          legalEntityId: data.legalEntityId,
          jurisdiction: data.jurisdiction,
          packId: data.packId ?? null,
          taxpayerType: data.taxpayerType ?? null,
          vatRegistered: data.vatRegistered ?? false,
          elections: elections as any,
          effectiveFrom: new Date(data.effectiveFrom),
        },
      });
    },

    addTaxRegistration: async (_: unknown, { input }: any, ctx: Context) => {
      const user = owner(ctx);
      const data = parseInput(registrationInput, input);
      const entity = await ctx.prisma.legalEntity.findFirst({
        where: { id: data.legalEntityId, companyId: user.companyId },
      });
      if (!entity) throw new GraphQLError('Legal entity not found');

      const profile = await ctx.prisma.taxProfile.findFirst({
        where: { legalEntityId: data.legalEntityId, companyId: user.companyId },
        orderBy: { createdAt: 'asc' },
      });

      try {
        return await ctx.prisma.taxRegistration.create({
          data: {
            companyId: user.companyId,
            legalEntityId: data.legalEntityId,
            taxProfileId: profile?.id ?? null,
            kind: data.kind.toUpperCase(),
            number: data.number,
            effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : null,
            effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
            isPrimary: data.isPrimary ?? false,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('A registration of this kind already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    removeTaxRegistration: async (_: unknown, { id }: any, ctx: Context) => {
      const user = owner(ctx);
      const res = await ctx.prisma.taxRegistration.deleteMany({
        where: { id, companyId: user.companyId },
      });
      return res.count > 0;
    },
  },

  TaxRulePack: {
    effectiveFrom: (p: any) => isoDate(p.effectiveFrom),
    effectiveTo: (p: any) => (p.effectiveTo ? isoDate(p.effectiveTo) : null),
    publishedAt: (p: any) => p.publishedAt?.toISOString() ?? null,
  },

  TaxCodeVersion: {
    rate: (v: any) => v.rate.toString(),
    effectiveFrom: (v: any) => isoDate(v.effectiveFrom),
    effectiveTo: (v: any) => (v.effectiveTo ? isoDate(v.effectiveTo) : null),
    code: (v: any) => v.code ?? null,
    name: (v: any) => v.name ?? null,
    category: (v: any) => v.category ?? null,
    pack: async (v: any, _: unknown, ctx: Context) => {
      if (v.pack) return v.pack;
      const code = await ctx.prisma.taxCode.findUniqueOrThrow({
        where: { id: v.taxCodeId },
      });
      return ctx.prisma.taxRulePack.findUniqueOrThrow({
        where: { id: code.packId },
      });
    },
  },

  TaxProfile: {
    effectiveFrom: (p: any) => isoDate(p.effectiveFrom),
    elections: (p: any) => (p.elections ? JSON.stringify(p.elections) : null),
    legalEntity: (p: any, _: unknown, ctx: Context) =>
      ctx.prisma.legalEntity.findUniqueOrThrow({ where: { id: p.legalEntityId } }),
    pack: (p: any, _: unknown, ctx: Context) =>
      p.packId ? ctx.prisma.taxRulePack.findUnique({ where: { id: p.packId } }) : null,
    registrations: (p: any, _: unknown, ctx: Context) =>
      ctx.prisma.taxRegistration.findMany({ where: { taxProfileId: p.id } }),
  },

  TaxRegistration: {
    effectiveFrom: (r: any) => (r.effectiveFrom ? isoDate(r.effectiveFrom) : null),
    effectiveTo: (r: any) => (r.effectiveTo ? isoDate(r.effectiveTo) : null),
  },
};
