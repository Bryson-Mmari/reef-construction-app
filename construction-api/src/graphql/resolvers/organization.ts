import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput } from '../../lib/validate.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER'];

const legalEntityInput = z.object({
  name: z.string().min(2).max(200),
  code: z.string().min(1).max(20).optional(),
  tin: z.string().max(50).optional().nullable(),
  vrn: z.string().max(50).optional().nullable(),
  currency: z.string().length(3).optional(),
  isActive: z.boolean().optional(),
});

const branchInput = z.object({
  legalEntityId: z.string().uuid(),
  name: z.string().min(2).max(200),
  code: z.string().min(1).max(20),
  address: z.string().max(300).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
});

const branchUpdate = branchInput.omit({ legalEntityId: true }).partial();

const departmentInput = z.object({
  branchId: z.string().uuid().optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(200),
  code: z.string().min(1).max(20),
});

const departmentUpdate = z.object({
  branchId: z.string().uuid().optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(200).optional(),
  code: z.string().min(1).max(20).optional(),
  isActive: z.boolean().optional(),
});

const costCenterInput = z.object({
  branchId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(200),
  code: z.string().min(1).max(20),
});

const costCenterUpdate = z.object({
  branchId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(200).optional(),
  code: z.string().min(1).max(20).optional(),
  isActive: z.boolean().optional(),
});

// Turns a database unique violation into a short, stable message.
const save = async <T>(fn: () => Promise<T>, duplicate: string): Promise<T> => {
  try {
    return await fn();
  } catch (e: any) {
    if (e?.code === 'P2002') {
      throw new GraphQLError(duplicate, { extensions: { code: 'CONFLICT' } });
    }
    throw e;
  }
};

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

// Writes to the company structure are owner-only until the scoped role model
// replaces the single role enum.
const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (user.role !== 'OWNER') throw forbid();
  return user;
};

export const organizationResolvers = {
  Query: {
    legalEntities: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.legalEntity.findMany({
        where: { companyId: user.companyId },
        orderBy: { createdAt: 'asc' },
        ...page(args),
      });
    },

    branches: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.branch.findMany({
        where: { companyId: user.companyId },
        orderBy: { name: 'asc' },
        ...page(args),
      });
    },

    departments: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.department.findMany({
        where: { companyId: user.companyId },
        orderBy: { name: 'asc' },
        ...page(args),
      });
    },

    costCenters: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      return ctx.prisma.costCenter.findMany({
        where: { companyId: user.companyId },
        orderBy: { name: 'asc' },
        ...page(args),
      });
    },
  },

  Mutation: {
    updateLegalEntity: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(legalEntityInput, input);
      const existing = await ctx.prisma.legalEntity.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Legal entity not found');
      return save(
        () =>
          ctx.prisma.legalEntity.update({
            where: { id },
            data: {
              ...(data.name ? { name: data.name } : {}),
              ...(data.code ? { code: data.code } : {}),
              ...(data.tin !== undefined ? { tin: data.tin } : {}),
              ...(data.vrn !== undefined ? { vrn: data.vrn } : {}),
              ...(data.currency ? { currency: data.currency } : {}),
              ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
            },
          }),
        'Another legal entity already uses this code'
      );
    },

    createBranch: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(branchInput, input);
      const legal = await ctx.prisma.legalEntity.findFirst({
        where: { id: data.legalEntityId, companyId: user.companyId },
      });
      if (!legal) throw new GraphQLError('Legal entity not found');
      return save(
        () =>
          ctx.prisma.branch.create({
            data: {
              companyId: user.companyId,
              legalEntityId: legal.id,
              name: data.name,
              code: data.code,
              address: data.address ?? null,
              phone: data.phone ?? null,
            },
          }),
        'A branch with this code already exists'
      );
    },

    updateBranch: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(branchUpdate, input);
      const existing = await ctx.prisma.branch.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Branch not found');
      return save(
        () => ctx.prisma.branch.update({ where: { id }, data }),
        'A branch with this code already exists'
      );
    },

    createDepartment: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(departmentInput, input);
      if (data.branchId) {
        const branch = await ctx.prisma.branch.findFirst({
          where: { id: data.branchId, companyId: user.companyId },
        });
        if (!branch) throw new GraphQLError('Branch not found');
      }
      if (data.parentId) {
        const parent = await ctx.prisma.department.findFirst({
          where: { id: data.parentId, companyId: user.companyId },
        });
        if (!parent) throw new GraphQLError('Parent department not found');
      }
      return save(
        () =>
          ctx.prisma.department.create({
            data: {
              companyId: user.companyId,
              branchId: data.branchId ?? null,
              parentId: data.parentId ?? null,
              name: data.name,
              code: data.code,
            },
          }),
        'A department with this code already exists'
      );
    },

    updateDepartment: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(departmentUpdate, input);
      const existing = await ctx.prisma.department.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Department not found');
      if (data.parentId === id) {
        throw new GraphQLError('A department cannot be its own parent');
      }
      if (data.branchId) {
        const branch = await ctx.prisma.branch.findFirst({
          where: { id: data.branchId, companyId: user.companyId },
        });
        if (!branch) throw new GraphQLError('Branch not found');
      }
      if (data.parentId) {
        const parent = await ctx.prisma.department.findFirst({
          where: { id: data.parentId, companyId: user.companyId },
        });
        if (!parent) throw new GraphQLError('Parent department not found');
      }
      return save(
        () => ctx.prisma.department.update({ where: { id }, data }),
        'A department with this code already exists'
      );
    },

    createCostCenter: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(costCenterInput, input);
      if (data.branchId) {
        const branch = await ctx.prisma.branch.findFirst({
          where: { id: data.branchId, companyId: user.companyId },
        });
        if (!branch) throw new GraphQLError('Branch not found');
      }
      if (data.departmentId) {
        const department = await ctx.prisma.department.findFirst({
          where: { id: data.departmentId, companyId: user.companyId },
        });
        if (!department) throw new GraphQLError('Department not found');
      }
      return save(
        () =>
          ctx.prisma.costCenter.create({
            data: {
              companyId: user.companyId,
              branchId: data.branchId ?? null,
              departmentId: data.departmentId ?? null,
              name: data.name,
              code: data.code,
            },
          }),
        'A cost center with this code already exists'
      );
    },

    updateCostCenter: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(costCenterUpdate, input);
      const existing = await ctx.prisma.costCenter.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Cost center not found');
      if (data.branchId) {
        const branch = await ctx.prisma.branch.findFirst({
          where: { id: data.branchId, companyId: user.companyId },
        });
        if (!branch) throw new GraphQLError('Branch not found');
      }
      if (data.departmentId) {
        const department = await ctx.prisma.department.findFirst({
          where: { id: data.departmentId, companyId: user.companyId },
        });
        if (!department) throw new GraphQLError('Department not found');
      }
      return save(
        () => ctx.prisma.costCenter.update({ where: { id }, data }),
        'A cost center with this code already exists'
      );
    },
  },

  Branch: {
    legalEntity: (b: any, _: unknown, ctx: Context) =>
      ctx.prisma.legalEntity.findUniqueOrThrow({ where: { id: b.legalEntityId } }),
    createdAt: (b: any) => b.createdAt.toISOString(),
  },

  Department: {
    branch: (d: any, _: unknown, ctx: Context) =>
      d.branchId ? ctx.prisma.branch.findUnique({ where: { id: d.branchId } }) : null,
    parent: (d: any, _: unknown, ctx: Context) =>
      d.parentId ? ctx.prisma.department.findUnique({ where: { id: d.parentId } }) : null,
    createdAt: (d: any) => d.createdAt.toISOString(),
  },

  CostCenter: {
    branch: (c: any, _: unknown, ctx: Context) =>
      c.branchId ? ctx.prisma.branch.findUnique({ where: { id: c.branchId } }) : null,
    department: (c: any, _: unknown, ctx: Context) =>
      c.departmentId
        ? ctx.prisma.department.findUnique({ where: { id: c.departmentId } })
        : null,
    createdAt: (c: any) => c.createdAt.toISOString(),
  },

  LegalEntity: {
    createdAt: (l: any) => l.createdAt.toISOString(),
  },
};
