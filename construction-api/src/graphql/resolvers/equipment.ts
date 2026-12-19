import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

const equipmentInput = z.object({
  code: z.string().min(1).max(30),
  name: z.string().min(2).max(200),
  category: z.string().max(100).optional().nullable(),
  ownership: z.enum(['OWNED', 'RENTED']).optional(),
  registrationNo: z.string().max(50).optional().nullable(),
  purchaseDate: dateString.optional().nullable(),
  purchaseCost: moneyString.optional().nullable(),
});

const equipmentUpdate = z.object({
  name: z.string().min(2).max(200).optional(),
  category: z.string().max(100).optional().nullable(),
  registrationNo: z.string().max(50).optional().nullable(),
});

const allocationInput = z.object({
  equipmentId: z.string().uuid(),
  projectId: z.string().uuid(),
  fromDate: dateString,
  toDate: dateString.optional().nullable(),
});

const usageInput = z.object({
  equipmentId: z.string().uuid(),
  projectId: z.string().uuid().optional().nullable(),
  date: dateString,
  hours: moneyString,
  km: moneyString.optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

const maintenanceInput = z.object({
  equipmentId: z.string().uuid(),
  description: z.string().min(3).max(500),
  dueAt: dateString.optional().nullable(),
});

const completeInput = z.object({
  id: z.string().uuid(),
  cost: moneyString.optional().nullable(),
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

export const equipmentResolvers = {
  Query: {
    equipmentList: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const search = args?.search as string | undefined;
      return ctx.prisma.equipment.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.status ? { status: args.status } : {}),
          ...(search
            ? {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { code: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { name: 'asc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    createEquipment: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(equipmentInput, input);
      try {
        return await ctx.prisma.equipment.create({
          data: {
            companyId: user.companyId,
            code: data.code,
            name: data.name,
            category: data.category ?? null,
            ownership: data.ownership ?? 'OWNED',
            registrationNo: data.registrationNo ?? null,
            purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null,
            purchaseCost: data.purchaseCost ? toDecimal(data.purchaseCost) : null,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This equipment code already exists', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    updateEquipment: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(equipmentUpdate, input);
      const row = await ctx.prisma.equipment.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Equipment not found');
      return ctx.prisma.equipment.update({ where: { id }, data });
    },

    allocateEquipment: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(allocationInput, input);
      const project = await loadProject(ctx, data.projectId);
      const equipment = await ctx.prisma.equipment.findFirst({
        where: { id: data.equipmentId, companyId: user.companyId },
      });
      if (!equipment) throw new GraphQLError('Equipment not found');
      if (equipment.status === 'RETIRED') throw new GraphQLError('This equipment is retired');

      const open = await ctx.prisma.equipmentAllocation.findFirst({
        where: { equipmentId: equipment.id, toDate: null },
      });
      if (open) throw new GraphQLError('This equipment is already allocated');

      if (data.toDate && new Date(data.toDate) < new Date(data.fromDate)) {
        throw new GraphQLError('The end date is before the start date');
      }

      return ctx.prisma.$transaction(async (tx) => {
        const allocation = await tx.equipmentAllocation.create({
          data: {
            companyId: user.companyId,
            equipmentId: equipment.id,
            projectId: project.id,
            fromDate: new Date(data.fromDate),
            toDate: data.toDate ? new Date(data.toDate) : null,
          },
        });
        await tx.equipment.update({
          where: { id: equipment.id },
          data: { status: 'ALLOCATED' },
        });
        return allocation;
      });
    },

    releaseEquipment: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const allocation = await ctx.prisma.equipmentAllocation.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!allocation) throw new GraphQLError('Allocation not found');
      if (allocation.toDate) throw new GraphQLError('This allocation already ended');

      return ctx.prisma.$transaction(async (tx) => {
        const updated = await tx.equipmentAllocation.update({
          where: { id },
          data: { toDate: new Date() },
        });
        await tx.equipment.update({
          where: { id: allocation.equipmentId },
          data: { status: 'AVAILABLE' },
        });
        return updated;
      });
    },

    logEquipmentUsage: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(usageInput, input);
      const equipment = await ctx.prisma.equipment.findFirst({
        where: { id: data.equipmentId, companyId: user.companyId },
      });
      if (!equipment) throw new GraphQLError('Equipment not found');
      if (data.projectId) await loadProject(ctx, data.projectId);
      const hours = toDecimal(data.hours);
      if (hours.lte(0)) throw new GraphQLError('The hours must be above zero');

      return ctx.prisma.equipmentUsageLog.create({
        data: {
          companyId: user.companyId,
          equipmentId: equipment.id,
          projectId: data.projectId ?? null,
          date: new Date(data.date),
          hours,
          km: data.km ? toDecimal(data.km) : null,
          note: data.note ?? null,
          recordedById: user.userId,
        },
      });
    },

    scheduleMaintenance: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(maintenanceInput, input);
      const equipment = await ctx.prisma.equipment.findFirst({
        where: { id: data.equipmentId, companyId: user.companyId },
      });
      if (!equipment) throw new GraphQLError('Equipment not found');

      return ctx.prisma.$transaction(async (tx) => {
        const row = await tx.equipmentMaintenance.create({
          data: {
            companyId: user.companyId,
            equipmentId: equipment.id,
            description: data.description,
            dueAt: data.dueAt ? new Date(data.dueAt) : null,
          },
        });
        if (equipment.status !== 'RETIRED') {
          await tx.equipment.update({
            where: { id: equipment.id },
            data: { status: 'MAINTENANCE' },
          });
        }
        return row;
      });
    },

    completeMaintenance: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(completeInput, input);
      const row = await ctx.prisma.equipmentMaintenance.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Maintenance not found');
      if (row.status !== 'SCHEDULED') throw new GraphQLError('This maintenance is already closed');

      return ctx.prisma.$transaction(async (tx) => {
        const updated = await tx.equipmentMaintenance.update({
          where: { id: row.id },
          data: {
            status: 'DONE',
            completedAt: new Date(),
            cost: data.cost ? toDecimal(data.cost) : null,
          },
        });
        const open = await tx.equipmentMaintenance.count({
          where: { equipmentId: row.equipmentId, status: 'SCHEDULED' },
        });
        if (open === 0) {
          await tx.equipment.update({
            where: { id: row.equipmentId },
            data: { status: 'AVAILABLE' },
          });
        }
        return updated;
      });
    },
  },

  Equipment: {
    purchaseDate: (e: any) => isoDate(e.purchaseDate),
    purchaseCost: (e: any) => e.purchaseCost?.toString() ?? null,
    createdAt: (e: any) => e.createdAt.toISOString(),
    allocations: (e: any, _: unknown, ctx: Context) =>
      ctx.prisma.equipmentAllocation.findMany({
        where: { equipmentId: e.id },
        orderBy: { fromDate: 'desc' },
      }),
    usageLogs: (e: any, _: unknown, ctx: Context) =>
      ctx.prisma.equipmentUsageLog.findMany({
        where: { equipmentId: e.id },
        orderBy: { date: 'desc' },
        take: 50,
      }),
    maintenance: (e: any, _: unknown, ctx: Context) =>
      ctx.prisma.equipmentMaintenance.findMany({
        where: { equipmentId: e.id },
        orderBy: { createdAt: 'desc' },
      }),
  },

  EquipmentAllocation: {
    fromDate: (a: any) => isoDate(a.fromDate),
    toDate: (a: any) => isoDate(a.toDate),
    createdAt: (a: any) => a.createdAt.toISOString(),
    project: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.findUniqueOrThrow({ where: { id: a.projectId } }),
  },

  EquipmentUsageLog: {
    date: (l: any) => isoDate(l.date),
    hours: (l: any) => l.hours.toString(),
    km: (l: any) => l.km?.toString() ?? null,
    createdAt: (l: any) => l.createdAt.toISOString(),
    project: (l: any, _: unknown, ctx: Context) =>
      l.projectId ? ctx.prisma.project.findUnique({ where: { id: l.projectId } }) : null,
  },

  EquipmentMaintenance: {
    dueAt: (m: any) => m.dueAt?.toISOString() ?? null,
    completedAt: (m: any) => m.completedAt?.toISOString() ?? null,
    cost: (m: any) => m.cost?.toString() ?? null,
    createdAt: (m: any) => m.createdAt.toISOString(),
  },
};
