import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput } from '../../lib/validate.js';
import { page } from '../../lib/pagination.js';

const clientSchema = z.object({
  type: z.enum(['PERSON', 'COMPANY']),
  partnerType: z.enum(['CUSTOMER', 'SUPPLIER', 'SUBCONTRACTOR', 'CONSULTANT']).optional(),
  name: z.string().min(2),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  address: z.string().optional().nullable(),
});

const canManageClients = (role: string) => ['OWNER', 'ENGINEER'].includes(role);

export const clientResolvers = {
  Query: {
    clients: async (_: unknown, args: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const { search, partnerType } = args ?? {};
      return ctx.prisma.client.findMany({
        where: {
          AND: [
            accessibleBy(ability, 'read').Client,
            search ? { name: { contains: search, mode: 'insensitive' } } : {},
            partnerType ? { partnerType } : {},
          ],
        },
        orderBy: { name: 'asc' },
        ...page(args),
      });
    },

    client: async (_: unknown, { id }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.client.findFirst({
        where: { AND: [{ id }, accessibleBy(ability, 'read').Client] },
      });
    },
  },

  Mutation: {
    createClient: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!canManageClients(user.role)) throw forbid();
      const data = parseInput(clientSchema, input);
      return ctx.prisma.client.create({
        data: { ...data, companyId: user.companyId },
      });
    },

    updateClient: async (_: unknown, { id, input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!canManageClients(user.role)) throw forbid();
      const data = parseInput(clientSchema, input);
      const existing = await ctx.prisma.client.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Client not found');
      return ctx.prisma.client.update({ where: { id }, data });
    },
  },

  Client: {
    projectCount: (c: any, _: unknown, ctx: Context) =>
      ctx.prisma.project.count({
        where: { clientId: c.id, companyId: c.companyId },
      }),
  },
};
