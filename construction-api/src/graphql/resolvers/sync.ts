import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput } from '../../lib/validate.js';

const pullInput = z.object({
  after: z.string().regex(/^\d+$/).optional().nullable(),
  deviceId: z.string().min(1).max(200),
  deviceName: z.string().max(200).optional().nullable(),
  appVersion: z.string().max(60).optional().nullable(),
  take: z.number().int().min(1).max(500).optional().default(100),
});

const ackInput = z.object({
  deviceId: z.string().min(1).max(200),
  sequence: z.string().regex(/^\d+$/),
});

const ensureMobileRole = (ctx: Context) => {
  const result = requireUser(ctx);
  if (!['OWNER', 'ENGINEER', 'SUPERVISOR', 'WORKER', 'ACCOUNTANT', 'CLIENT'].includes(result.user.role)) {
    throw forbid();
  }
  return result;
};

export const syncResolvers = {
  Query: {
    mobileSyncDevices: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = ensureMobileRole(ctx);
      if (user.role !== 'OWNER') throw forbid();
      const devices = await ctx.prisma.syncDevice.findMany({
        where: { companyId: user.companyId },
        include: { user: { select: { firstName: true, lastName: true } } },
        orderBy: { lastSeenAt: 'desc' },
        take: 500,
      });
      return devices.map((device) => ({
        deviceId: device.deviceId,
        deviceName: device.deviceName,
        appVersion: device.appVersion,
        userName: `${device.user.firstName} ${device.user.lastName}`.trim(),
        lastSeenAt: device.lastSeenAt.toISOString(),
        lastSequence: device.lastSequence.toString(),
      }));
    },
    syncPull: async (_: unknown, args: any, ctx: Context) => {
      const { user, ability } = ensureMobileRole(ctx);
      const input = parseInput(pullInput, args);
      const after = BigInt(input.after ?? '0');
      const visibleProjects = await ctx.prisma.project.findMany({
        where: accessibleBy(ability, 'read').Project,
        select: { id: true },
        take: 5000,
      });
      const projectIds = visibleProjects.map((project) => project.id);

      await ctx.prisma.syncDevice.upsert({
        where: { userId_deviceId: { userId: user.userId, deviceId: input.deviceId } },
        create: {
          companyId: user.companyId,
          userId: user.userId,
          deviceId: input.deviceId,
          deviceName: input.deviceName ?? null,
          appVersion: input.appVersion ?? null,
          lastSequence: after,
        },
        update: {
          deviceName: input.deviceName ?? undefined,
          appVersion: input.appVersion ?? undefined,
          lastSeenAt: new Date(),
        },
      });

      const projectConditions = [
        { entityType: 'Project', entityId: { in: projectIds } },
        { entityType: { in: ['Stage', 'Task'] }, projectId: { in: projectIds } },
        { entityType: 'Project', operation: 'DELETE' },
      ];
      const events = await ctx.prisma.syncChange.findMany({
        where: { companyId: user.companyId, sequence: { gt: after }, OR: projectConditions },
        orderBy: { sequence: 'asc' },
        take: input.take + 1,
      });
      const page = events.slice(0, input.take);
      const projectRows = page.filter((event) => event.entityType === 'Project' && event.operation === 'UPSERT');
      const projectPayloads = projectRows.length
        ? await ctx.prisma.project.findMany({
            where: {
              companyId: user.companyId,
              AND: [
                accessibleBy(ability, 'read').Project,
                { id: { in: projectRows.map((event) => event.entityId) } },
              ],
            },
            include: { client: { select: { name: true } }, tasks: { select: { progressPercent: true } } },
          })
        : [];
      const projectById = new Map(projectPayloads.map((project) => [project.id, project]));
      const changes = page.map((event) => {
        let payload = event.payload as Record<string, any> | null;
        if (event.entityType === 'Project' && event.operation === 'UPSERT') {
          const project = projectById.get(event.entityId);
          payload = project
            ? {
                id: project.id,
                name: project.name,
                type: project.type,
                phase: project.phase,
                clientName: project.client.name,
                progressPercent: project.tasks.length
                  ? project.tasks.reduce((sum, task) => sum + task.progressPercent, 0) / project.tasks.length
                  : 0,
              }
            : null;
        }
        return {
          sequence: event.sequence.toString(),
          entityType: event.entityType,
          entityId: event.entityId,
          operation: payload ? event.operation : 'DELETE',
          payload: payload ? JSON.stringify(payload) : null,
        };
      });
      return {
        changes,
        nextSequence: page.at(-1)?.sequence.toString() ?? after.toString(),
        hasMore: events.length > input.take,
      };
    },
  },
  Mutation: {
    acknowledgeSync: async (_: unknown, args: any, ctx: Context) => {
      const { user } = ensureMobileRole(ctx);
      const input = parseInput(ackInput, args);
      const sequence = BigInt(input.sequence);
      const device = await ctx.prisma.syncDevice.findUnique({
        where: { userId_deviceId: { userId: user.userId, deviceId: input.deviceId } },
        select: { id: true, lastSequence: true },
      });
      if (!device) throw new GraphQLError('Sync device was not registered');
      const latest = await ctx.prisma.syncChange.aggregate({
        where: { companyId: user.companyId },
        _max: { sequence: true },
      });
      if (sequence > (latest._max.sequence ?? 0n)) {
        throw new GraphQLError('Cannot acknowledge a sequence that has not been pulled');
      }
      const result = await ctx.prisma.syncDevice.updateMany({
        where: {
          companyId: user.companyId,
          userId: user.userId,
          deviceId: input.deviceId,
          lastSequence: { lt: sequence },
        },
        data: { lastSequence: sequence, lastSeenAt: new Date() },
      });
      if (result.count) return true;
      await ctx.prisma.syncDevice.update({
        where: { id: device.id },
        data: { lastSeenAt: new Date() },
      });
      return true;
    },
  },
};
