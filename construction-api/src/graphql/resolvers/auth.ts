import { GraphQLError } from 'graphql';
import crypto from 'crypto';
import { subject } from '@casl/ability';
import { z } from 'zod';
import { Context } from '../../context.js';
import {
  hashPassword,
  checkPassword,
  hashRefreshToken,
  isCommonPassword,
  passwordNeedsRehash,
} from '../../lib/auth.js';
import { normalizePhone, phoneVariants } from '../../lib/phone.js';
import { withTx } from '../../lib/tenant.js';
import { parseInput } from '../../lib/validate.js';
import { generateTotpSecret, verifyTotp, otpauthUrl } from '../../lib/totp.js';
import { appendCookies, authCookies, clearAuthCookies } from '../../lib/cookies.js';
import { checkOperationLimit } from '../../security/operationLimit.js';
import { issueSession } from '../../lib/session.js';
import { generateCode, hashCode } from '../../lib/invite.js';
import { verifyGoogleToken } from '../../lib/google.js';
import { requireUser, requireUserBase, forbid } from '../../abilities/guard.js';
import { notifyLater } from '../../notifications/notify.js';
import { sendMail } from '../../lib/mail.js';

const fail = (message: string, code = 'BAD_REQUEST') =>
  new GraphQLError(message, { extensions: { code } });

const deviceSchema = z.object({
  deviceId: z.string().min(1).max(200),
  deviceName: z.string().max(200).optional().nullable(),
});
const refreshInput = z.object({
  refreshToken: z.string().min(20).max(200).optional().nullable(),
  device: deviceSchema,
});
const logoutInput = z.object({
  refreshToken: z.string().min(20).max(200).optional().nullable(),
});
const mfaCodeInput = z.object({ code: z.string().regex(/^\d{6}$/, 'enter the six-digit code') });
const mfaDisableInput = z.object({
  password: z.string().min(1).max(200),
  code: z.string().regex(/^\d{6}$/, 'enter the six-digit code').optional().nullable(),
});
const idInput = z.object({ id: z.string().uuid() });
const wideInput = z.object({ userId: z.string().uuid(), enabled: z.boolean() });
const unlinkInput = z.object({ userId: z.string().uuid(), clientId: z.string().uuid() });
const inviteInput = z.object({
  role: z.enum(['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT', 'WORKER', 'CLIENT']),
  projectId: z.string().uuid().optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  maxUses: z.number().int().min(1).max(10).optional(),
  daysValid: z.number().int().min(1).max(14).optional(),
});
const acceptInput = z.object({ code: z.string().min(4).max(32) });
const resetRequestInput = z.object({ identifier: z.string().min(3).max(200) });
const resetInput = z.object({
  code: z.string().regex(/^\d{6}$/, 'enter the six-digit code'),
  newPassword: z.string().min(8).max(200),
});
const verifyEmailInput = z.object({
  code: z.string().regex(/^\d{6}$/, 'enter the six-digit code'),
});

const resetCode = () => String(crypto.randomInt(100000, 1000000));


// The web session is kept in HttpOnly cookies; the response body still
// carries the tokens for mobile and API clients.
const startWebSession = (
  ctx: Context,
  session: { token: string; refreshToken: string }
) => {
  if (ctx.res) appendCookies(ctx.res, authCookies(session));
  return session;
};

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
      const data = parseInput(registerSchema, input);
      if (isCommonPassword(data.password)) {
        throw fail('Choose a stronger password');
      }

      const phone = normalizePhone(data.phone);
      const passwordHash = await hashPassword(data.password);

      // A company is a new tenant, so its per-company phone unique index cannot
      // clash. The same phone may belong to people in different companies and
      // login tells them apart by password.
      const user = await withTx(ctx, async (tx) => {
        const company = await tx.company.create({
          data: { name: data.companyName, phone, email: data.email },
        });
        // Every tenant starts with one legal entity and a head office, so the
        // structure pages have a valid root from day one.
        const legal = await tx.legalEntity.create({
          data: { companyId: company.id, name: data.companyName, code: 'HQ' },
        });
        await tx.branch.create({
          data: {
            companyId: company.id,
            legalEntityId: legal.id,
            name: 'Head office',
            code: 'HQ',
          },
        });
        await tx.currency.create({
          data: {
            companyId: company.id,
            code: 'TZS',
            name: 'Tanzanian Shilling',
            symbol: 'TSh',
            isBase: true,
          },
        });
        return tx.user.create({
          data: {
            companyId: company.id,
            firstName: data.firstName,
            lastName: data.lastName,
            phone,
            email: data.email,
            passwordHash,
            role: 'OWNER',
          },
        });
      });

      const session = startWebSession(ctx, await issueSession(ctx.prisma, user, device));
      return { token: session.token, refreshToken: session.refreshToken, user };
    },

    // 2. Phone and password login
    login: async (
      _: unknown,
      { phone, password, device, mfaCode }: any,
      ctx: Context
    ) => {
      checkOperationLimit('login', ctx.requestInfo.ip);
      if (!phone || !password) throw fail('Phone and password are required');

      // The same phone may exist in more than one company. Compare the
      // password with each candidate (usually one) and pick the match.
      const candidates = await ctx.prisma.user.findMany({
        where: { phone: { in: phoneVariants(String(phone)) } },
        include: { company: { select: { isActive: true } } },
        take: 10,
      });

      let user: (typeof candidates)[number] | null = null;
      for (const c of candidates) {
        if (!c.passwordHash || !c.isActive) continue;
        if (!(await checkPassword(password, c.passwordHash))) continue;
        if (c.lockedUntil && c.lockedUntil > new Date()) {
          throw fail(
            'Too many wrong passwords. Try again in 15 minutes.',
            'FORBIDDEN'
          );
        }
        user = c;
        break;
      }

      if (!user) {
        // Lock the account when the phone identifies exactly one person.
        const only = candidates.length === 1 ? candidates[0] : null;
        if (only) {
          const failed = only.failedLogins + 1;
          await ctx.prisma.user.update({
            where: { id: only.id },
            data: {
              failedLogins: failed,
              lockedUntil:
                failed >= 10 ? new Date(Date.now() + 15 * 60_000) : null,
            },
          });
        }
        throw fail('Wrong phone or password', 'UNAUTHENTICATED');
      }

      if (!user.company.isActive) {
        throw fail('This company is suspended', 'FORBIDDEN');
      }
      if (user.mfaEnabledAt) {
        if (!mfaCode) {
          throw new GraphQLError('Enter the code from your authenticator app', {
            extensions: { code: 'MFA_REQUIRED' },
          });
        }
        if (!user.mfaSecret || !verifyTotp(mfaCode, user.mfaSecret)) {
          throw fail('Wrong code', 'UNAUTHENTICATED');
        }
      }
      if (user.failedLogins > 0 || user.lockedUntil) {
        await ctx.prisma.user.update({
          where: { id: user.id },
          data: { failedLogins: 0, lockedUntil: null },
        });
      }
      if (user.passwordHash && passwordNeedsRehash(user.passwordHash)) {
        await ctx.prisma.user.update({
          where: { id: user.id },
          data: { passwordHash: await hashPassword(password) },
        });
      }
      const session = startWebSession(ctx, await issueSession(ctx.prisma, user, device));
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
      parseInput(inviteInput, input);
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
    setCompanyWideAccess: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { userId, enabled } = parseInput(wideInput, args);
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
      if (!input?.code || !input?.device?.deviceId) {
        throw fail('The invitation code and device are required');
      }
      const phone = input.phone ? normalizePhone(String(input.phone)) : null;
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
        // Only within this company: the same phone may exist elsewhere.
        const taken = await ctx.prisma.user.findFirst({
          where: {
            companyId: invite.companyId,
            phone: { in: phoneVariants(String(input.phone)) },
          },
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

      const user = await withTx(ctx, async (tx) => {
        // Claim one use first. Two people cannot spend the last use together.
        const claimed = await tx.invitation.updateMany({
          where: {
            id: invite.id,
            status: 'PENDING',
            expiresAt: { gt: new Date() },
            usedCount: { lt: invite.maxUses },
          },
          data: { usedCount: { increment: 1 } },
        });
        if (claimed.count === 0) throw fail('This code is invalid or has expired');

        const created = await tx.user.create({
          data: {
            companyId: invite.companyId,
            firstName: input.firstName.trim(),
            lastName: input.lastName.trim(),
            phone,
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

        const fresh = await tx.invitation.findUniqueOrThrow({
          where: { id: invite.id },
        });
        if (fresh.usedCount >= fresh.maxUses) {
          await tx.invitation.update({
            where: { id: invite.id },
            data: { status: 'USED' },
          });
        }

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

      const session = startWebSession(ctx, await issueSession(ctx.prisma, user, input.device));
      return { token: session.token, refreshToken: session.refreshToken, user };
    },

    // A logged-in person accepts a second CLIENT code, for example after
    // joining an office and later receiving a code for their own home.
    acceptInvitation: async (_: unknown, { code }: any, ctx: Context) => {
      checkOperationLimit('acceptInvitation', ctx.requestInfo.ip);
      parseInput(acceptInput, { code });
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

      await withTx(ctx, async (tx) => {
        const claimed = await tx.invitation.updateMany({
          where: {
            id: invite.id,
            status: 'PENDING',
            expiresAt: { gt: new Date() },
            usedCount: { lt: invite.maxUses },
          },
          data: { usedCount: { increment: 1 } },
        });
        if (claimed.count === 0) {
          throw fail('This code is invalid, expired, or not for your account');
        }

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
        const fresh = await tx.invitation.findUniqueOrThrow({
          where: { id: invite.id },
        });
        if (fresh.usedCount >= fresh.maxUses) {
          await tx.invitation.update({
            where: { id: invite.id },
            data: { status: 'USED' },
          });
        }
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
    unlinkClientUser: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { userId, clientId } = parseInput(unlinkInput, args);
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
      args: any,
      ctx: Context
    ) => {
      checkOperationLimit('refreshSession', ctx.requestInfo.ip);
      const { refreshToken: given, device } = parseInput(refreshInput, args);
      // The web sends no token: it comes from the HttpOnly cookie.
      const refreshToken = given ?? ctx.cookies.reef_refresh;
      if (!refreshToken) throw fail('Please log in again', 'UNAUTHENTICATED');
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

      const session = startWebSession(ctx, await issueSession(ctx.prisma, stored.user, device));
      return {
        token: session.token,
        refreshToken: session.refreshToken,
        user: stored.user,
      };
    },

    logout: async (_: unknown, args: any, ctx: Context) => {
      const { refreshToken: given } = parseInput(logoutInput, args);
      const refreshToken = given ?? ctx.cookies.reef_refresh;
      const stored = refreshToken
        ? await ctx.prisma.refreshToken.findUnique({
            where: { tokenHash: hashRefreshToken(refreshToken) },
          })
        : null;
      const result = refreshToken
        ? await ctx.prisma.refreshToken.updateMany({
            where: { tokenHash: hashRefreshToken(refreshToken), revokedAt: null },
            data: { revokedAt: new Date() },
          })
        : { count: 0 };
      // The device is gone, so stop pushing to it.
      if (stored && result.count > 0) {
        await ctx.prisma.deviceToken.deleteMany({
          where: { userId: stored.userId, deviceId: stored.deviceId },
        });
      }
      if (ctx.res) appendCookies(ctx.res, clearAuthCookies());
      return result.count > 0;
    },

    revokeSession: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const { id } = parseInput(idInput, args);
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

    // ---------- Two-factor authentication (TOTP) ----------
    mfaSetup: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUserBase(ctx);
      const me = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: user.userId },
      });
      if (me.mfaEnabledAt) {
        throw new GraphQLError(
          'Turn off the current authenticator before setting up a new one'
        );
      }
      const secret = generateTotpSecret();
      await ctx.prisma.user.update({
        where: { id: me.id },
        data: { mfaSecret: secret },
      });
      const account = me.email || me.phone || me.id;
      return { secret, otpauthUrl: otpauthUrl(account, secret) };
    },

    mfaEnable: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUserBase(ctx);
      const { code } = parseInput(mfaCodeInput, args);
      const me = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: user.userId },
      });
      if (!me.mfaSecret) throw new GraphQLError('Start the setup first');
      if (!verifyTotp(code, me.mfaSecret)) throw new GraphQLError('Wrong code');
      await ctx.prisma.user.update({
        where: { id: me.id },
        data: { mfaEnabledAt: new Date() },
      });
      return true;
    },

    mfaDisable: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = parseInput(mfaDisableInput, args);
      const me = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: user.userId },
      });
      if (!me.passwordHash || !(await checkPassword(data.password, me.passwordHash))) {
        throw fail('Wrong password', 'UNAUTHENTICATED');
      }
      if (me.mfaEnabledAt) {
        if (!data.code || !me.mfaSecret || !verifyTotp(data.code, me.mfaSecret)) {
          throw new GraphQLError('Enter a valid code from your authenticator');
        }
      }
      await ctx.prisma.user.update({
        where: { id: me.id },
        data: { mfaEnabledAt: null, mfaSecret: null },
      });
      return true;
    },

    // ---------- Password reset and email verification ----------
    requestPasswordReset: async (_: unknown, args: any, ctx: Context) => {
      checkOperationLimit('requestPasswordReset', ctx.requestInfo.ip);
      const { identifier } = parseInput(resetRequestInput, args);
      const user = await ctx.prisma.user.findFirst({
        where: {
          isActive: true,
          OR: [
            { email: { equals: identifier, mode: 'insensitive' } },
            { phone: { in: phoneVariants(identifier) } },
          ],
        },
      });
      // The product owner chose to say when nothing matches, so people are
      // not left waiting for a code. The operation is rate limited.
      if (!user) {
        return {
          sent: false,
          message: 'No account uses that email or phone number.',
        };
      }
      if (!user.email) {
        return {
          sent: false,
          message:
            'That account has no email address. Ask your company owner to reset it for you.',
        };
      }

      const code = resetCode();
      await ctx.prisma.resetCode.create({
        data: {
          companyId: user.companyId,
          userId: user.id,
          kind: 'PASSWORD_RESET',
          codeHash: hashCode(code),
          expiresAt: new Date(Date.now() + 15 * 60_000),
        },
      });
      await sendMail(
        user.email,
        'Reset your Construction password',
        `Your reset code is ${code}. It expires in 15 minutes. If this was not you, ignore this email.`
      );
      // Mention what the person entered. A phone match still delivers by
      // email, so never claim the code went to the phone.
      const entered = identifier.trim();
      const byEmail = user.email.toLowerCase() === entered.toLowerCase();
      return {
        sent: true,
        message: byEmail
          ? `A code was sent to ${entered}. It lasts 15 minutes.`
          : `A code was sent to the email address on file for ${entered}. It lasts 15 minutes.`,
      };
    },

    resetPassword: async (_: unknown, args: any, ctx: Context) => {
      checkOperationLimit('resetPassword', ctx.requestInfo.ip);
      const data = parseInput(resetInput, args);
      if (isCommonPassword(data.newPassword)) {
        throw fail('Choose a stronger password');
      }
      const row = await ctx.prisma.resetCode.findFirst({
        where: {
          codeHash: hashCode(data.code),
          kind: 'PASSWORD_RESET',
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        include: { user: true },
      });
      if (!row || !row.user.isActive) {
        throw fail('This code is invalid or has expired');
      }
      const passwordHash = await hashPassword(data.newPassword);

      await withTx(ctx, async (tx) => {
        const claimed = await tx.resetCode.updateMany({
          where: { id: row.id, usedAt: null },
          data: { usedAt: new Date() },
        });
        if (claimed.count === 0) throw fail('This code was already used');
        await tx.user.update({
          where: { id: row.userId },
          data: { passwordHash, failedLogins: 0, lockedUntil: null },
        });
        // A reset signs the person out everywhere.
        await tx.refreshToken.updateMany({
          where: { userId: row.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.deviceToken.deleteMany({ where: { userId: row.userId } });
      });
      return true;
    },

    requestEmailVerification: async (_: unknown, __: unknown, ctx: Context) => {
      checkOperationLimit('requestEmailVerification', ctx.requestInfo.ip);
      const { user } = requireUser(ctx);
      const me = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: user.userId },
      });
      if (!me.email) throw new GraphQLError('Add an email to your account first');
      if (me.emailVerifiedAt) return true;

      const code = resetCode();
      await ctx.prisma.resetCode.create({
        data: {
          companyId: me.companyId,
          userId: me.id,
          kind: 'EMAIL_VERIFY',
          codeHash: hashCode(code),
          expiresAt: new Date(Date.now() + 15 * 60_000),
        },
      });
      await sendMail(
        me.email,
        'Verify your Construction email',
        `Your verification code is ${code}. It expires in 15 minutes.`
      );
      return true;
    },

    verifyEmail: async (_: unknown, args: any, ctx: Context) => {
      checkOperationLimit('verifyEmail', ctx.requestInfo.ip);
      const { user } = requireUser(ctx);
      const { code } = parseInput(verifyEmailInput, args);
      const row = await ctx.prisma.resetCode.findFirst({
        where: {
          userId: user.userId,
          codeHash: hashCode(code),
          kind: 'EMAIL_VERIFY',
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (!row) throw fail('This code is invalid or has expired');

      await withTx(ctx, async (tx) => {
        const claimed = await tx.resetCode.updateMany({
          where: { id: row.id, usedAt: null },
          data: { usedAt: new Date() },
        });
        if (claimed.count === 0) throw fail('This code was already used');
        await tx.user.update({
          where: { id: user.userId },
          data: { emailVerifiedAt: new Date() },
        });
      });
      return true;
    },
  },

  User: {
    mfaEnabled: (u: any) => Boolean(u.mfaEnabledAt),
    emailVerified: (u: any) => Boolean(u.emailVerifiedAt),
  },
};
