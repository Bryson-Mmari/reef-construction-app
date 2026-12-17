import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput } from '../../lib/validate.js';
import { page } from '../../lib/pagination.js';

const activeInput = z.object({
  userId: z.string().uuid(),
  active: z.boolean(),
});

const MANAGERS = ['OWNER', 'ENGINEER'];

const nameOf = (u: { firstName: string; lastName: string }) =>
  [u.firstName, u.lastName].filter(Boolean).join(' ');

export const teamResolvers = {
  Query: {
    team: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const isOwner = user.role === 'OWNER';

      const users = await ctx.prisma.user.findMany({
        where: { companyId: user.companyId, ...(isOwner ? {} : { isActive: true }) },
        orderBy: [{ role: 'asc' }, { firstName: 'asc' }, { lastName: 'asc' }],
        ...page(args),
        include: {
          projectMembers: {
            include: { project: { select: { id: true, name: true } } },
          },
        },
      });

      return users.map((u) => {
        const shared = u.projectMembers.filter((m) => user.projectIds.includes(m.projectId));
        // An engineer sees contact details only for people on a shared project.
        const visible = isOwner || shared.length > 0 || u.id === user.userId;
        const projects = (isOwner ? u.projectMembers : shared).map((m) => m.project);
        return {
          id: u.id,
          fullName: nameOf(u),
          role: u.role,
          phone: visible ? u.phone : null,
          email: visible ? u.email : null,
          isActive: u.isActive,
          companyWideAccess: u.companyWideAccess,
          projects,
        };
      });
    },

    invitations: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();

      const rows = await ctx.prisma.invitation.findMany({
        where: {
          companyId: user.companyId,
          // An engineer sees only the invitations they made.
          ...(user.role === 'OWNER' ? {} : { createdById: user.userId }),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
        include: { project: { select: { name: true } } },
      });

      const clientIds = [
        ...new Set(rows.map((r: any) => r.clientId).filter(Boolean)),
      ] as string[];
      const clients = await ctx.prisma.client.findMany({
        where: { id: { in: clientIds }, companyId: user.companyId },
        select: { id: true, name: true },
      });
      const clientNames = new Map(clients.map((c) => [c.id, c.name]));

      const now = new Date();
      return rows.map((r: any) => ({
        id: r.id,
        role: r.role,
        status: r.status === 'PENDING' && r.expiresAt < now ? 'EXPIRED' : r.status,
        maxUses: r.maxUses,
        usedCount: r.usedCount,
        expiresAt: r.expiresAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
        projectName: r.project?.name ?? null,
        clientName: r.clientId ? clientNames.get(r.clientId) ?? null : null,
      }));
    },
  },

  Mutation: {
    // Owner only. A deactivated person is cut off on their very next request.
    setUserActive: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { userId, active } = parseInput(activeInput, args);
      if (user.role !== 'OWNER') throw forbid();
      if (userId === user.userId) throw new GraphQLError('You cannot deactivate yourself');

      const target = await ctx.prisma.user.findFirst({
        where: { id: userId, companyId: user.companyId },
      });
      if (!target) throw new GraphQLError('Person not found');

      // A company must always keep at least one active owner.
      if (target.role === 'OWNER' && !active) {
        const others = await ctx.prisma.user.count({
          where: { companyId: user.companyId, role: 'OWNER', isActive: true, id: { not: userId } },
        });
        if (others === 0) throw new GraphQLError('The company needs at least one active owner');
      }

      await ctx.prisma.user.update({ where: { id: userId }, data: { isActive: active } });

      if (!active) {
        // Sign them out of every phone and stop push messages to those phones.
        await ctx.prisma.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await ctx.prisma.deviceToken.deleteMany({ where: { userId } });
      }
      return true;
    },
  },
};
