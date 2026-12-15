import { GraphQLError } from 'graphql';
import { subject } from '@casl/ability';
import { z } from 'zod';
import { Context } from '../../context.js';
import {
  hashPassword,
  checkPassword,
  hashRefreshToken,
  isCommonPassword,
} from '../../lib/auth.js';
import { checkOperationLimit } from '../../security/operationLimit.js';
import { issueSession } from '../../lib/session.js';
import { generateCode, hashCode } from '../../lib/invite.js';
import { verifyGoogleToken } from '../../lib/google.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { notifyLater } from '../../notifications/notify.js';

const fail = (message: string, code = 'BAD_REQUEST') =>
  new GraphQLError(message, { extensions: { code } });

const registerSchema = z.object({
  companyName: z.string().min(2),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().min(9),
  email: z.string().email().optional().nullable(),
  password: z.string().min(8),
});

export const authResolvers = {
  Query: {
    // Active device sessions, so a user can remove a lost phone.
    mySessions: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      const sessions = await ctx.prisma.refreshToken.findMany({
        where: {
          userId: user.userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      });
      return sessions.map((s) => ({
        id: s.id,
        deviceName: s.deviceName,
        lastUsedAt: s.lastUsedAt ? s.lastUsedAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      }));
    },
  },

  Mutation: {
    // 1. First user creates a company and becomes OWNER
    registerCompany: async (_: unknown, { input, device }: any, ctx: Context) => {
      checkOperationLimit('registerCompany', ctx.requestInfo.ip);
      const data = registerSchema.parse(input);
      if (isCommonPassword(data.password)) {
        throw fail('Choose a stronger password');
      }

      const existing = await ctx.prisma.user.findFirst({
        where: { phone: data.phone },
      });
      if (existing) throw fail('This phone is already registered');

      const passwordHash = await hashPassword(data.password);

      const user = await ctx.prisma.$transaction(async (tx) => {
        const company = await tx.company.create({
          data: { name: data.companyName, phone: data.phone, email: data.email },
        });
        return tx.user.create({
          data: {
            companyId: company.id,
            firstName: data.firstName,
            lastName: data.lastName,
            phone: data.phone,
            email: data.email,
            passwordHash,
            role: 'OWNER',
          },
        });
      });

      const session = await issueSession(ctx.prisma, user, device);
      return { token: session.token, refreshToken: session.refreshToken, user };
    },

    // 2. Phone and password login
    login: async (_: unknown, { phone, password, device }: any, ctx: Context) => {
      checkOperationLimit('login', ctx.requestInfo.ip);
      const user = await ctx.prisma.user.findFirst({
        where: { phone },
        include: { company: { select: { isActive: true } } },
      });
      if (!user || !user.passwordHash || !user.isActive) {
        throw fail('Wrong phone or password', 'UNAUTHENTICATED');
      }
      if (!user.company.isActive) {
        throw fail('This company is suspended', 'FORBIDDEN');
      }
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        throw fail(
          'Too many wrong passwords. Try again in 15 minutes.',
          'FORBIDDEN'
        );
      }

      const ok = await checkPassword(password, user.passwordHash);
      if (!ok) {
        // Lock the account, not just the address, so a changed IP does not help
        const failed = user.failedLogins + 1;
        await ctx.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLogins: failed,
            lockedUntil:
              failed >= 10 ? new Date(Date.now() + 15 * 60_000) : null,
          },
        });
        throw fail('Wrong phone or password', 'UNAUTHENTICATED');
      }
      if (user.failedLogins > 0 || user.lockedUntil) {
        await ctx.prisma.user.update({
          where: { id: user.id },
          data: { failedLogins: 0, lockedUntil: null },
        });
      }
      const session = await issueSession(ctx.prisma, user, device);
      return { token: session.token, refreshToken: session.refreshToken, user };
    },

    // 3. Google login for people who already joined
    loginWithGoogle: async (_: unknown, { idToken, device }: any, ctx: Context) => {
      checkOperationLimit('loginWithGoogle', ctx.requestInfo.ip);
      const g = await verifyGoogleToken(idToken);
      const user = await ctx.prisma.user.findUnique({
        where: { googleId: g.googleId },
        include: { company: { select: { isActive: true } } },
      });
      if (!user || !user.isActive) {
        throw fail(
          'No account found. Ask your company for an invitation code.',
          'UNAUTHENTICATED'
        );
      }
      if (!user.company.isActive) {
        throw fail('This company is suspended', 'FORBIDDEN');
      }
      const session = await issueSession(ctx.prisma, user, device);
      return { token: session.token, refreshToken: session.refreshToken, user };
    },

    // 4. Admin creates an invitation
    createInvitation: async (_: unknown, { input }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      if (
        !ability.can(
          'create',
          subject('Invitation', { companyId: user.companyId } as any)
        )
      ) {
        throw forbid();
      }

      const OWNER_CAN_INVITE = ['ENGINEER', 'SUPERVISOR', 'ACCOUNTANT', 'WORKER', 'CLIENT'];
      const ENGINEER_CAN_INVITE = ['SUPERVISOR', 'WORKER', 'CLIENT'];
      if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
      const allowed = user.role === 'OWNER' ? OWNER_CAN_INVITE : ENGINEER_CAN_INVITE;
      if (!allowed.includes(input.role)) throw forbid();

      if (input.projectId) {
        const project = await ctx.prisma.project.findFirst({
          where: { id: input.projectId, companyId: user.companyId },
        });
        if (!project) throw fail('Project not found', 'NOT_FOUND');
      }

      // A client invitation must name the client record the person represents.
      if (input.role === 'CLIENT') {
        if (!input.clientId) throw fail('Choose the client for this invitation');
        const client = await ctx.prisma.client.findFirst({
          where: { id: input.clientId, companyId: user.companyId },
        });
        if (!client) throw fail('Client not found', 'NOT_FOUND');
      }

      // Engineers may only invite into projects they are assigned to.
      if (user.role === 'ENGINEER') {
        if (!input.projectId || !user.projectIds.includes(input.projectId)) {
          throw fail('Choose one of your own projects for this invitation');
        }
      }

      const days = Math.min(Math.max(input.daysValid ?? 3, 1), 14);
      const uses = Math.min(Math.max(input.maxUses ?? 1, 1), 10);

      const code = generateCode();
      const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

      const invite = await ctx.prisma.invitation.create({
        data: {
          companyId: user.companyId,
          projectId: input.projectId ?? null,
          clientId: input.role === 'CLIENT' ? input.clientId : null,
          role: input.role,
          codeHash: hashCode(code),
          maxUses: uses,
          expiresAt,
          createdById: user.userId,
        },
      });

      // The plain code is shown only now. It is never stored.
      return {
        id: invite.id,
        code,
        role: invite.role,
        expiresAt: invite.expiresAt.toISOString(),
      };
    },

    cancelInvitation: async (_: unknown, { id }: any, ctx: Context) => {
      const { user, ability } = requireUser(ctx);
      if (
        !ability.can(
          'update',
          subject('Invitation', { companyId: user.companyId } as any)
        )
      ) {
        throw forbid();
      }
      const result = await ctx.prisma.invitation.updateMany({
        where: { id, companyId: user.companyId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      return result.count > 0;
    },

    // 6. Owner gives an accountant access to every company project
    setCompanyWideAccess: async (_: unknown, { userId, enabled }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (user.role !== 'OWNER') throw forbid();

      const target = await ctx.prisma.user.findFirst({
        where: { id: userId, companyId: user.companyId, role: 'ACCOUNTANT' },
      });
      if (!target) throw new GraphQLError('Accountant not found');

      return ctx.prisma.user.update({
        where: { id: userId },
        data: { companyWideAccess: enabled },
      });
    },

    // 5. New person joins with a code, by password or by Google
    joinWithCode: async (_: unknown, { input }: any, ctx: Context) => {
      checkOperationLimit('joinWithCode', ctx.requestInfo.ip);
      const invite = await ctx.prisma.invitation.findUnique({
        where: { codeHash: hashCode(input.code) },
      });

      if (
        !invite ||
        invite.status !== 'PENDING' ||
        invite.expiresAt < new Date() ||
        invite.usedCount >= invite.maxUses
      ) {
        throw fail('This code is invalid or has expired');
      }

      const company = await ctx.prisma.company.findUnique({
        where: { id: invite.companyId },
      });
      if (!company?.isActive) {
        throw fail('This company is suspended', 'FORBIDDEN');
      }

      let googleId: string | null = null;
      let email: string | null = input.email ?? null;
      let passwordHash: string | null = null;

      if (input.googleIdToken) {
        const g = await verifyGoogleToken(input.googleIdToken);
        googleId = g.googleId;
        email = g.email ?? email;
        const taken = await ctx.prisma.user.findUnique({ where: { googleId } });
        if (taken) {
          if (invite.role === 'CLIENT') {
            throw fail(
              'This Google account is already registered. Log in and accept the invitation instead.'
            );
          }
          throw fail('This Google account is already registered');
        }
      } else {
        if (!input.phone || !input.password || input.password.length < 8) {
          throw fail('Phone and a password of 8 or more characters are required');
        }
        if (isCommonPassword(input.password)) {
          throw fail('Choose a stronger password');
        }
        const taken = await ctx.prisma.user.findFirst({
          where: { phone: input.phone },
        });
        if (taken) {
          if (invite.role === 'CLIENT') {
            throw fail(
              'This phone is already registered. Log in and accept the invitation instead.'
            );
          }
          throw fail('This phone is already registered');
        }
        passwordHash = await hashPassword(input.password);
      }

      if (!input.firstName?.trim() || !input.lastName?.trim()) {
        throw fail('First name and last name are required');
      }

      const user = await ctx.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            companyId: invite.companyId,
            firstName: input.firstName.trim(),
            lastName: input.lastName.trim(),
            phone: input.phone ?? null,
            email,
            passwordHash,
            googleId,
            role: invite.role,
          },
        });

        // If the invite is tied to one project, add the person to it only
        if (invite.projectId) {
          await tx.projectMember.create({
            data: {
              projectId: invite.projectId,
              userId: created.id,
              role: invite.role,
            },
          });
        }

        // A client invitation also links the new login to the client record.
        if (invite.role === 'CLIENT' && invite.clientId) {
          await tx.clientUser.create({
            data: {
              companyId: invite.companyId,
              userId: created.id,
              clientId: invite.clientId,
            },
          });
        }

        const used = invite.usedCount + 1;
        await tx.invitation.update({
          where: { id: invite.id },
          data: {
            usedCount: used,
            status: used >= invite.maxUses ? 'USED' : 'PENDING',
          },
        });

        return created;
      });

      notifyLater({
        companyId: invite.companyId,
        userIds: [invite.createdById],
        type: 'INVITE_ACCEPTED',
        title: 'Invitation accepted',
        body: `${user.firstName} joined as ${invite.role.toLowerCase()}`,
        projectId: invite.projectId ?? undefined,
      });

      const session = await issueSession(ctx.prisma, user, input.device);
      return { token: session.token, refreshToken: session.refreshToken, user };
    },

    // A logged-in person accepts a second CLIENT code, for example after
    // joining an office and later receiving a code for their own home.
    acceptInvitation: async (_: unknown, { code }: any, ctx: Context) => {
      checkOperationLimit('acceptInvitation', ctx.requestInfo.ip);
      const { user } = requireUser(ctx);

      const invite = await ctx.prisma.invitation.findUnique({
        where: { codeHash: hashCode(code) },
      });
      if (
        !invite ||
        invite.status !== 'PENDING' ||
        invite.expiresAt < new Date() ||
        invite.usedCount >= invite.maxUses ||
        invite.companyId !== user.companyId ||
        invite.role !== 'CLIENT' ||
        !invite.clientId
      ) {
        throw fail('This code is invalid, expired, or not for your account');
      }

      await ctx.prisma.$transaction(async (tx) => {
        await tx.clientUser.upsert({
          where: {
            userId_clientId: { userId: user.userId, clientId: invite.clientId! },
          },
          update: { isActive: true },
          create: {
            companyId: user.companyId,
            userId: user.userId,
            clientId: invite.clientId!,
          },
        });
        const used = invite.usedCount + 1;
        await tx.invitation.update({
          where: { id: invite.id },
          data: {
            usedCount: used,
            status: used >= invite.maxUses ? 'USED' : 'PENDING',
          },
        });
      });

      const accepted = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: user.userId },
      });
      notifyLater({
        companyId: invite.companyId,
        userIds: [invite.createdById],
        type: 'INVITE_ACCEPTED',
        title: 'Invitation accepted',
        body: `${accepted.firstName} joined as ${invite.role.toLowerCase()}`,
        projectId: invite.projectId ?? undefined,
      });
      return accepted;
    },

    // Remove one client link without touching the person's other clients.
    unlinkClientUser: async (_: unknown, { userId, clientId }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();

      const result = await ctx.prisma.clientUser.updateMany({
        where: { userId, clientId, companyId: user.companyId },
        data: { isActive: false },
      });
      return result.count > 0;
    },

    // Exchange a refresh token for a new pair. Refresh tokens rotate, and a
    // retired token used again revokes the whole device session.
    refreshSession: async (
      _: unknown,
      { refreshToken, device }: any,
      ctx: Context
    ) => {
      checkOperationLimit('refreshSession', ctx.requestInfo.ip);
      const stored = await ctx.prisma.refreshToken.findUnique({
        where: { tokenHash: hashRefreshToken(refreshToken) },
        include: { user: true },
      });

      if (!stored) throw fail('Please log in again', 'UNAUTHENTICATED');

      if (stored.revokedAt) {
        await ctx.prisma.refreshToken.updateMany({
          where: {
            userId: stored.userId,
            deviceId: stored.deviceId,
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });
        throw fail('Please log in again', 'UNAUTHENTICATED');
      }

      if (stored.expiresAt < new Date() || !stored.user.isActive) {
        throw fail('Please log in again', 'UNAUTHENTICATED');
      }

      if (stored.deviceId !== device.deviceId) {
        throw fail('Please log in again', 'UNAUTHENTICATED');
      }

      const company = await ctx.prisma.company.findUnique({
        where: { id: stored.user.companyId },
      });
      if (!company?.isActive) {
        throw fail('This company is suspended', 'FORBIDDEN');
      }

      await ctx.prisma.refreshToken.update({
        where: { id: stored.id },
        data: { lastUsedAt: new Date() },
      });

      const session = await issueSession(ctx.prisma, stored.user, device);
      return {
        token: session.token,
        refreshToken: session.refreshToken,
        user: stored.user,
      };
    },

    logout: async (_: unknown, { refreshToken }: any, ctx: Context) => {
      const stored = await ctx.prisma.refreshToken.findUnique({
        where: { tokenHash: hashRefreshToken(refreshToken) },
      });
      const result = await ctx.prisma.refreshToken.updateMany({
        where: { tokenHash: hashRefreshToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
      // The device is gone, so stop pushing to it.
      if (stored && result.count > 0) {
        await ctx.prisma.deviceToken.deleteMany({
          where: { userId: stored.userId, deviceId: stored.deviceId },
        });
      }
      return result.count > 0;
    },

    revokeSession: async (_: unknown, { id }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const result = await ctx.prisma.refreshToken.updateMany({
        where: { id, userId: user.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return result.count > 0;
    },

    logoutAllDevices: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      await ctx.prisma.refreshToken.updateMany({
        where: { userId: user.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await ctx.prisma.deviceToken.deleteMany({
        where: { userId: user.userId },
      });
      return true;
    },
  },
};
