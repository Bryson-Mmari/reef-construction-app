import { GraphQLError } from 'graphql';
import crypto from 'crypto';
import { z } from 'zod';
import { Context } from '../../context.js';
import { checkPassword, signSuperToken, SUPER_TOKEN_SECONDS } from '../../lib/auth.js';
import { requireSuperAdmin, writeAudit } from '../../lib/audit.js';
import { sendMail } from '../../lib/mail.js';
import { checkOperationLimit } from '../../security/operationLimit.js';
import { parseInput } from '../../lib/validate.js';
import {
  appendCookies,
  superCookie,
  csrfCookie,
  clearSuperCookie,
} from '../../lib/cookies.js';

const loginInput = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});
const codeInput = z.object({
  loginId: z.string().uuid(),
  code: z.string().regex(/^\d{6}$/, 'enter the six-digit code'),
});
const detailInput = z.object({
  companyId: z.string().uuid(),
  reason: z.string().max(500).optional().nullable(),
});
const auditInput = z.object({
  companyId: z.string().uuid().optional().nullable(),
  action: z.string().max(100).optional().nullable(),
  hideRoutine: z.boolean().optional().nullable(),
  skip: z.number().int().min(0).optional(),
  take: z.number().int().min(1).max(100).optional(),
});
const statusInput = z.object({
  companyId: z.string().uuid(),
  sessionId: z.string().uuid(),
  active: z.boolean(),
  reason: z.string().min(3).max(500),
});
const sessionInput = z.object({ sessionId: z.string().uuid() });

const SESSION_MINUTES = 60;

const hashLoginCode = (code: string) =>
  crypto.createHash('sha256').update(code).digest('hex');

const shapeAudit = async (ctx: Context, rows: any[]) => {
  const adminIds = [...new Set(rows.map((r) => r.superAdminId))];
  const companyIds = [...new Set(rows.map((r) => r.companyId).filter(Boolean))] as string[];

  const [admins, companies] = await Promise.all([
    ctx.prisma.superAdmin.findMany({
      where: { id: { in: adminIds } },
      select: { id: true, firstName: true, lastName: true },
    }),
    companyIds.length
      ? ctx.prisma.company.findMany({
          where: { id: { in: companyIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([] as { id: string; name: string }[]),
  ]);
  const adminNames = new Map(
    admins.map((a) => [a.id, [a.firstName, a.lastName].filter(Boolean).join(' ')])
  );
  const companyNames = new Map(companies.map((c) => [c.id, c.name]));

  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    companyId: r.companyId ?? null,
    companyName: r.companyId ? companyNames.get(r.companyId) ?? null : null,
    superAdminName: adminNames.get(r.superAdminId) ?? 'Unknown',
    targetType: r.targetType ?? null,
    targetId: r.targetId ?? null,
    details: r.details ? JSON.stringify(r.details) : null,
    ipAddress: r.ipAddress ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
};

export const superAdminResolvers = {
  Query: {
    // Dashboard: totals only, no company details.
    platformOverview: async (_: unknown, __: unknown, ctx: Context) => {
      requireSuperAdmin(ctx);
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      const [
        totalCompanies,
        activeCompanies,
        totalUsers,
        totalProjects,
        activeProjects,
        reportsToday,
        newCompaniesThisMonth,
        recent,
      ] = await Promise.all([
        ctx.prisma.company.count(),
        ctx.prisma.company.count({ where: { isActive: true } }),
        ctx.prisma.user.count(),
        ctx.prisma.project.count(),
        ctx.prisma.project.count({ where: { phase: 'CONSTRUCTION' } }),
        ctx.prisma.progressReport.count({
          where: { receivedAt: { gte: startOfDay } },
        }),
        ctx.prisma.company.count({ where: { createdAt: { gte: startOfMonth } } }),
        ctx.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10 }),
      ]);

      await writeAudit(ctx, { action: 'VIEW_OVERVIEW' });

      return {
        totalCompanies,
        activeCompanies,
        totalUsers,
        totalProjects,
        activeProjects,
        reportsToday,
        newCompaniesThisMonth,
        recentActivity: await shapeAudit(ctx, recent),
      };
    },

    // Company list: a small summary per company.
    companies: async (
      _: unknown,
      { search, skip = 0, take = 20 }: any,
      ctx: Context
    ) => {
      requireSuperAdmin(ctx);
      const list = await ctx.prisma.company.findMany({
        where: search
          ? { name: { contains: search, mode: 'insensitive' } }
          : undefined,
        orderBy: { createdAt: 'desc' },
        skip,
        take: Math.min(take, 50),
        include: { _count: { select: { users: true, projects: true } } },
      });
      await writeAudit(ctx, { action: 'LIST_COMPANIES', details: { search } });

      const last = await ctx.prisma.progressReport.groupBy({
        by: ['companyId'],
        where: { companyId: { in: list.map((c) => c.id) } },
        _max: { receivedAt: true },
      });
      const lastMap = new Map(last.map((l) => [l.companyId, l._max.receivedAt]));

      return list.map((c) => ({
        id: c.id,
        name: c.name,
        isActive: c.isActive,
        userCount: c._count.users,
        projectCount: c._count.projects,
        lastActivityAt: lastMap.get(c.id)?.toISOString() ?? null,
      }));
    },

    // Drill-down: opens a short support session for one company.
    companyDetail: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const sa = requireSuperAdmin(ctx);
      const { companyId, reason } = parseInput(detailInput, args);
      const company = await ctx.prisma.company.findUnique({
        where: { id: companyId },
      });
      if (!company) throw new GraphQLError('Company not found');

      const session = await ctx.prisma.supportSession.create({
        data: {
          superAdminId: sa.id,
          companyId,
          reason: reason ?? null,
          expiresAt: new Date(Date.now() + SESSION_MINUTES * 60 * 1000),
        },
      });

      await writeAudit(ctx, {
        action: 'VIEW_COMPANY',
        companyId,
        sessionId: session.id,
        targetType: 'Company',
        targetId: companyId,
        details: { reason },
      });

      const [users, projects] = await Promise.all([
        ctx.prisma.user.findMany({ where: { companyId } }),
        ctx.prisma.project.findMany({
          where: { companyId },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      return {
        id: company.id,
        name: company.name,
        isActive: company.isActive,
        users,
        projects,
        sessionId: session.id,
        sessionExpiresAt: session.expiresAt.toISOString(),
      };
    },

    auditLogs: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      requireSuperAdmin(ctx);
      const { companyId, action, hideRoutine, skip = 0, take = 50 } = parseInput(auditInput, args);
      const logs = await ctx.prisma.auditLog.findMany({
        where: {
          AND: [
            companyId ? { companyId } : {},
            action ? { action } : {},
            hideRoutine ? { action: { notIn: ['VIEW_OVERVIEW', 'LIST_COMPANIES'] } } : {},
          ],
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: Math.min(take, 100),
      });
      return shapeAudit(ctx, logs);
    },
  },

  Mutation: {
    superLogin: async (_: unknown, args: any, ctx: Context) => {
      checkOperationLimit('superLogin', ctx.requestInfo.ip);
      const { email, password } = parseInput(loginInput, args);
      const sa = await ctx.prisma.superAdmin.findUnique({ where: { email } });
      const ok = sa && sa.isActive && (await checkPassword(password, sa.passwordHash));
      if (!sa || !ok) {
        throw new GraphQLError('Wrong email or password', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }

      const code = crypto.randomInt(100000, 1000000).toString();
      const row = await ctx.prisma.superLoginCode.create({
        data: {
          superAdminId: sa.id,
          codeHash: hashLoginCode(code),
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
      });

      await sendMail(
        sa.email,
        'Your super admin login code',
        `Your verification code is ${code}. It expires in 10 minutes. If this was not you, change your password now.`
      );

      await ctx.prisma.auditLog.create({
        data: {
          superAdminId: sa.id,
          action: 'SUPER_LOGIN_CODE_SENT',
          ipAddress: ctx.requestInfo.ip,
          userAgent: ctx.requestInfo.userAgent,
        },
      });

      return {
        loginId: row.id,
        message: 'A verification code was sent to your email',
      };
    },

    superVerifyCode: async (_: unknown, args: any, ctx: Context) => {
      checkOperationLimit('superVerifyCode', ctx.requestInfo.ip);
      const { loginId, code } = parseInput(codeInput, args);
      const row = await ctx.prisma.superLoginCode.findUnique({
        where: { id: loginId },
        include: { superAdmin: true },
      });

      const invalid = () =>
        new GraphQLError('Invalid or expired code', {
          extensions: { code: 'UNAUTHENTICATED' },
        });

      if (
        !row ||
        row.usedAt ||
        row.expiresAt < new Date() ||
        row.attempts >= 5 ||
        !row.superAdmin.isActive
      ) {
        throw invalid();
      }

      if (row.codeHash !== hashLoginCode(String(code).trim())) {
        await ctx.prisma.superLoginCode.update({
          where: { id: row.id },
          data: { attempts: { increment: 1 } },
        });
        throw invalid();
      }

      await ctx.prisma.superLoginCode.update({
        where: { id: row.id },
        data: { usedAt: new Date() },
      });

      await ctx.prisma.auditLog.create({
        data: {
          superAdminId: row.superAdminId,
          action: 'SUPER_LOGIN',
          ipAddress: ctx.requestInfo.ip,
          userAgent: ctx.requestInfo.userAgent,
        },
      });

      const token = signSuperToken({
        superAdminId: row.superAdminId,
        kind: 'super',
      });
      const expiresAt = new Date(
        Date.now() + SUPER_TOKEN_SECONDS * 1000
      ).toISOString();
      // Browsers get an HttpOnly cookie; other clients use the token.
      if (ctx.res) {
        appendCookies(ctx.res, [
          superCookie(token, SUPER_TOKEN_SECONDS),
          csrfCookie(),
        ]);
      }
      return {
        token,
        firstName: row.superAdmin.firstName,
        lastName: row.superAdmin.lastName,
        expiresAt,
      };
    },

    superLogout: async (_: unknown, __: unknown, ctx: Context) => {
      if (ctx.res) appendCookies(ctx.res, [clearSuperCookie()]);
      return true;
    },

    // Example change action: suspend or reactivate a company.
    setCompanyActive: async (
      _: unknown,
      args: any,
      ctx: Context
    ) => {
      const sa = requireSuperAdmin(ctx);
      const { companyId, sessionId, active, reason } = parseInput(statusInput, args);
      if (!reason?.trim()) throw new GraphQLError('A reason is required');

      const session = await ctx.prisma.supportSession.findFirst({
        where: {
          id: sessionId,
          superAdminId: sa.id,
          companyId,
          endedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (!session) {
        throw new GraphQLError(
          'Your support session for this company has ended. Open the company again.'
        );
      }

      const before = await ctx.prisma.company.findUniqueOrThrow({
        where: { id: companyId },
      });
      const after = await ctx.prisma.company.update({
        where: { id: companyId },
        data: { isActive: active },
      });
      await writeAudit(ctx, {
        action: active ? 'ENABLE_COMPANY' : 'DISABLE_COMPANY',
        companyId,
        sessionId,
        targetType: 'Company',
        targetId: companyId,
        details: { reason, before: before.isActive, after: after.isActive },
      });
      return after;
    },

    endSupportSession: async (_: unknown, args: any, ctx: Context) => {
      const sa = requireSuperAdmin(ctx);
      const { sessionId } = parseInput(sessionInput, args);
      const session = await ctx.prisma.supportSession.findFirst({
        where: { id: sessionId, superAdminId: sa.id, endedAt: null },
      });
      if (!session) return false;
      await ctx.prisma.supportSession.update({
        where: { id: sessionId },
        data: { endedAt: new Date() },
      });
      await writeAudit(ctx, {
        action: 'END_SUPPORT_SESSION',
        companyId: session.companyId,
        sessionId,
      });
      return true;
    },
  },
};
