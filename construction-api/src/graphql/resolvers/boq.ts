import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, moneyString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';

const READERS = ['OWNER', 'ENGINEER', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER'];

const sectionInput = z.object({
  boqId: z.string().uuid(),
  parentId: z.string().uuid().optional().nullable(),
  code: z.string().min(1).max(30),
  title: z.string().min(2).max(200),
  position: z.number().int().min(1).max(1000).optional(),
});

const itemInput = z.object({
  boqId: z.string().uuid(),
  sectionId: z.string().uuid().optional().nullable(),
  code: z.string().min(1).max(30),
  description: z.string().min(2).max(500),
  uom: z.string().max(20).optional(),
  quantity: moneyString,
  rate: moneyString,
  costCode: z.string().max(50).optional().nullable(),
});

const itemUpdate = z.object({
  sectionId: z.string().uuid().optional().nullable(),
  description: z.string().min(2).max(500).optional(),
  quantity: moneyString.optional(),
  rate: moneyString.optional(),
  costCode: z.string().max(50).optional().nullable(),
});

const idInput = z.object({ id: z.string().uuid() });
const projectInput = z.object({ projectId: z.string().uuid() });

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

const draftOnly = (boq: any) => {
  if (boq.status !== 'DRAFT') throw new GraphQLError('Only a draft BOQ can be changed');
};

// One place to keep the header total equal to its items.
const recalc = async (tx: any, boqId: string) => {
  const sum = await tx.boqItem.aggregate({
    where: { boqId },
    _sum: { amount: true },
  });
  await tx.boq.update({
    where: { id: boqId },
    data: { total: sum._sum.amount ?? toDecimal(0) },
  });
};

const loadBoq = async (ctx: Context, id: string) => {
  const user = reader(ctx);
  const boq = await ctx.prisma.boq.findFirst({ where: { id, companyId: user.companyId } });
  if (!boq) throw new GraphQLError('BOQ not found');
  await loadProject(ctx, boq.projectId);
  return { boq, user };
};

export const boqResolvers = {
  Query: {
    boqs: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { projectId } = parseInput(projectInput, args);
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.boq.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { version: 'desc' },
      });
    },

    boq: async (_: unknown, args: any, ctx: Context) => {
      const { id } = parseInput(idInput, args);
      return (await loadBoq(ctx, id)).boq;
    },

    // BOQ quantity vs what the site consumed (and wasted) from stock issues.
    boqMaterialVariance: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { projectId } = parseInput(projectInput, args);
      const project = await loadProject(ctx, projectId);

      const approved = await ctx.prisma.boq.findFirst({
        where: { projectId: project.id, status: 'APPROVED' },
      });
      const boq =
        approved ??
        (await ctx.prisma.boq.findFirst({
          where: { projectId: project.id },
          orderBy: { version: 'desc' },
        }));
      if (!boq) {
        return { rows: [], totalVarianceValue: '0', totalIssuedValue: '0' };
      }

      const items = await ctx.prisma.boqItem.findMany({
        where: { boqId: boq.id },
        orderBy: { code: 'asc' },
        take: 500,
      });
      const sums = await ctx.prisma.stockMovement.groupBy({
        by: ['boqItemId'],
        where: {
          companyId: project.companyId,
          projectId: project.id,
          boqItemId: { not: null },
        },
        _sum: { value: true },
      });
      const issued = new Map(
        sums.map((x) => [x.boqItemId, (x._sum.value ?? toDecimal(0)).abs()])
      );

      let totalVariance = toDecimal(0);
      let totalIssued = toDecimal(0);
      const rows = items.map((i) => {
        const varianceQty = i.consumedQty.add(i.wastedQty).sub(i.quantity);
        const varianceValue = varianceQty.mul(i.rate);
        const issuedValue = issued.get(i.id) ?? toDecimal(0);
        totalVariance = totalVariance.add(varianceValue);
        totalIssued = totalIssued.add(issuedValue);
        return {
          boqItem: i,
          boqQty: i.quantity.toString(),
          consumed: i.consumedQty.toString(),
          wasted: i.wastedQty.toString(),
          varianceQty: varianceQty.toString(),
          rate: i.rate.toString(),
          varianceValue: varianceValue.toString(),
          issuedValue: issuedValue.toString(),
        };
      });

      return {
        rows,
        totalVarianceValue: totalVariance.toString(),
        totalIssuedValue: totalIssued.toString(),
      };
    },
  },

  Mutation: {
    createBoq: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { projectId } = parseInput(projectInput, args);
      const project = await loadProject(ctx, projectId);
      const max = await ctx.prisma.boq.aggregate({
        where: { projectId: project.id },
        _max: { version: true },
      });
      return ctx.prisma.boq.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          version: (max._max.version ?? 0) + 1,
        },
      });
    },

    addBoqSection: async (_: unknown, { input }: any, ctx: Context) => {
      writer(ctx);
      const data = parseInput(sectionInput, input);
      const { boq } = await loadBoq(ctx, data.boqId);
      draftOnly(boq);
      if (data.parentId) {
        const parent = await ctx.prisma.boqSection.findFirst({
          where: { id: data.parentId, boqId: boq.id },
        });
        if (!parent) throw new GraphQLError('Parent section not found');
      }
      try {
        return await ctx.prisma.boqSection.create({
          data: {
            companyId: boq.companyId,
            boqId: boq.id,
            parentId: data.parentId ?? null,
            code: data.code,
            title: data.title,
            position: data.position ?? 1,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This section code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    addBoqItem: async (_: unknown, { input }: any, ctx: Context) => {
      writer(ctx);
      const data = parseInput(itemInput, input);
      const { boq } = await loadBoq(ctx, data.boqId);
      draftOnly(boq);
      if (data.sectionId) {
        const section = await ctx.prisma.boqSection.findFirst({
          where: { id: data.sectionId, boqId: boq.id },
        });
        if (!section) throw new GraphQLError('Section not found');
      }
      const quantity = toDecimal(data.quantity);
      const rate = toDecimal(data.rate);

      return withTx(ctx, async (tx) => {
        try {
          const item = await tx.boqItem.create({
            data: {
              companyId: boq.companyId,
              boqId: boq.id,
              sectionId: data.sectionId ?? null,
              code: data.code,
              description: data.description,
              uom: data.uom ?? 'unit',
              quantity,
              rate,
              amount: quantity.mul(rate),
              costCode: data.costCode ?? null,
            },
          });
          await recalc(tx, boq.id);
          return item;
        } catch (e: any) {
          if (e?.code === 'P2002') {
            throw new GraphQLError('This item code already exists', {
              extensions: { code: 'CONFLICT' },
            });
          }
          throw e;
        }
      });
    },

    updateBoqItem: async (_: unknown, { id, input }: any, ctx: Context) => {
      writer(ctx);
      const data = parseInput(itemUpdate, input);
      const item = await ctx.prisma.boqItem.findFirst({
        where: { id, companyId: ctx.user!.companyId },
      });
      if (!item) throw new GraphQLError('Item not found');
      const { boq } = await loadBoq(ctx, item.boqId);
      draftOnly(boq);
      if (data.sectionId) {
        const section = await ctx.prisma.boqSection.findFirst({
          where: { id: data.sectionId, boqId: boq.id },
        });
        if (!section) throw new GraphQLError('Section not found');
      }

      const quantity = data.quantity ? toDecimal(data.quantity) : item.quantity;
      const rate = data.rate ? toDecimal(data.rate) : item.rate;

      return withTx(ctx, async (tx) => {
        const updated = await tx.boqItem.update({
          where: { id: item.id },
          data: {
            ...(data.sectionId !== undefined ? { sectionId: data.sectionId } : {}),
            ...(data.description ? { description: data.description } : {}),
            ...(data.costCode !== undefined ? { costCode: data.costCode } : {}),
            quantity,
            rate,
            amount: quantity.mul(rate),
          },
        });
        await recalc(tx, boq.id);
        return updated;
      });
    },

    deleteBoqItem: async (_: unknown, args: any, ctx: Context) => {
      writer(ctx);
      const { id } = parseInput(idInput, args);
      const item = await ctx.prisma.boqItem.findFirst({
        where: { id, companyId: ctx.user!.companyId },
      });
      if (!item) return false;
      const { boq } = await loadBoq(ctx, item.boqId);
      draftOnly(boq);
      await withTx(ctx, async (tx) => {
        await tx.boqItem.delete({ where: { id: item.id } });
        await recalc(tx, boq.id);
      });
      return true;
    },

    approveBoq: async (_: unknown, args: any, ctx: Context) => {
      writer(ctx);
      const { id } = parseInput(idInput, args);
      const { boq } = await loadBoq(ctx, id);
      draftOnly(boq);
      const count = await ctx.prisma.boqItem.count({ where: { boqId: boq.id } });
      if (count === 0) throw new GraphQLError('Add at least one item before approving');

      return withTx(ctx, async (tx) => {
        await tx.boq.updateMany({
          where: { projectId: boq.projectId, status: 'APPROVED' },
          data: { status: 'SUPERSEDED' },
        });
        return tx.boq.update({
          where: { id: boq.id },
          data: { status: 'APPROVED', approvedAt: new Date(), approvedById: ctx.user!.userId },
        });
      });
    },
  },

  Boq: {
    total: (b: any) => b.total.toString(),
    approvedAt: (b: any) => b.approvedAt?.toISOString() ?? null,
    createdAt: (b: any) => b.createdAt.toISOString(),
    sections: (b: any, _: unknown, ctx: Context) =>
      ctx.prisma.boqSection.findMany({
        where: { boqId: b.id },
        orderBy: [{ position: 'asc' }, { code: 'asc' }],
      }),
    items: (b: any, _: unknown, ctx: Context) =>
      ctx.prisma.boqItem.findMany({ where: { boqId: b.id }, orderBy: { code: 'asc' } }),
  },

  BoqSection: {
    parent: (s: any, _: unknown, ctx: Context) =>
      s.parentId ? ctx.prisma.boqSection.findUnique({ where: { id: s.parentId } }) : null,
    children: (s: any, _: unknown, ctx: Context) =>
      ctx.prisma.boqSection.findMany({ where: { parentId: s.id }, orderBy: { code: 'asc' } }),
    items: (s: any, _: unknown, ctx: Context) =>
      ctx.prisma.boqItem.findMany({ where: { sectionId: s.id }, orderBy: { code: 'asc' } }),
  },

  BoqItem: {
    quantity: (i: any) => i.quantity.toString(),
    consumedQty: (i: any) => i.consumedQty.toString(),
    wastedQty: (i: any) => i.wastedQty.toString(),
    rate: (i: any) => i.rate.toString(),
    amount: (i: any) => i.amount.toString(),
    measuredQty: (i: any) => i.measuredQty.toString(),
    certifiedQty: (i: any) => i.certifiedQty.toString(),
    section: (i: any, _: unknown, ctx: Context) =>
      i.sectionId ? ctx.prisma.boqSection.findUnique({ where: { id: i.sectionId } }) : null,
  },
};
