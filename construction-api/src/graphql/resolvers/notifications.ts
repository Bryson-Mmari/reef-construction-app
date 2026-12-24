import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser } from '../../abilities/guard.js';
import { parseInput } from '../../lib/validate.js';

const ALL_TYPES = [
  'TASK_ASSIGNED',
  'REPORT_SUBMITTED',
  'REPORT_UNVERIFIED',
  'REPORT_REVIEWED',
  'DOCUMENT_SENT',
  'DOCUMENT_SIGNED',
  'DOCUMENT_REJECTED',
  'PHASE_CHANGED',
  'TASK_OVERDUE',
  'INVITE_ACCEPTED',
  'BUDGET_EXCEEDED',
  'COMMENT_MENTION',
  'HSE_INCIDENT_REPORTED',
  'COMPLIANCE_EVIDENCE_EXPIRING',
] as const;

const deviceInput = z.object({
  deviceId: z.string().min(1).max(200),
  token: z.string().min(1).max(1000),
  platform: z.enum(['android', 'ios']),
});
const deviceIdInput = z.object({ deviceId: z.string().min(1).max(200) });
const readInput = z.object({ id: z.string().uuid() });
const settingInput = z.object({ type: z.enum(ALL_TYPES), push: z.boolean() });

const shape = (n: any) => ({
  ...n,
  readAt: n.readAt?.toISOString() ?? null,
  createdAt: n.createdAt.toISOString(),
});

export const notificationResolvers = {
  Query: {
    notifications: async (
      _: unknown,
      { unreadOnly, skip = 0, take = 30 }: any,
      ctx: Context
    ) => {
      const { user } = requireUser(ctx);
      const where = {
        userId: user.userId,
        companyId: user.companyId,
        ...(unreadOnly ? { readAt: null } : {}),
      };
      const [items, unreadCount] = await Promise.all([
        ctx.prisma.notification.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: Math.min(take, 100),
        }),
        ctx.prisma.notification.count({
          where: {
            userId: user.userId,
            companyId: user.companyId,
            readAt: null,
          },
        }),
      ]);
      return { items: items.map(shape), unreadCount };
    },

    unreadCount: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      return ctx.prisma.notification.count({
        where: {
          userId: user.userId,
          companyId: user.companyId,
          readAt: null,
        },
      });
    },

    notificationSettings: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      const saved = await ctx.prisma.notificationPreference.findMany({
        where: { userId: user.userId },
      });
      const map = new Map(saved.map((s) => [s.type, s.push]));
      return ALL_TYPES.map((type) => ({ type, push: map.get(type) ?? true }));
    },
  },

  Mutation: {
    registerDevice: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const { user } = requireUser(ctx);
      const { deviceId, token, platform } = parseInput(deviceInput, args);
      // A token belongs to one device. If it moved to another user, take it over.
      await ctx.prisma.deviceToken.deleteMany({ where: { token } });
      await ctx.prisma.deviceToken.upsert({
        where: { userId_deviceId: { userId: user.userId, deviceId } },
        update: { token, platform, lastSeenAt: new Date() },
        create: {
          userId: user.userId,
          companyId: user.companyId,
          deviceId,
          token,
          platform,
        },
      });
      return true;
    },

    unregisterDevice: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { deviceId } = parseInput(deviceIdInput, args);
      await ctx.prisma.deviceToken.deleteMany({
        where: { userId: user.userId, deviceId },
      });
      return true;
    },

    markNotificationRead: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { id } = parseInput(readInput, args);
      const r = await ctx.prisma.notification.updateMany({
        where: { id, userId: user.userId, readAt: null },
        data: { readAt: new Date() },
      });
      return r.count > 0;
    },

    markAllNotificationsRead: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      await ctx.prisma.notification.updateMany({
        where: { userId: user.userId, readAt: null },
        data: { readAt: new Date() },
      });
      return true;
    },

    setNotificationSetting: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const { user } = requireUser(ctx);
      const { type, push } = parseInput(settingInput, args);
      const row = await ctx.prisma.notificationPreference.upsert({
        where: { userId_type: { userId: user.userId, type } },
        update: { push },
        create: { userId: user.userId, type, push },
      });
      return { type: row.type, push: row.push };
    },
  },
};
