import { GraphQLError } from 'graphql';
import crypto from 'crypto';
import { Context } from '../../context.js';
import { checkPassword, signSuperToken } from '../../lib/auth.js';
import { requireSuperAdmin, writeAudit } from '../../lib/audit.js';
import { sendMail } from '../../lib/mail.js';
import { checkOperationLimit } from '../../security/operationLimit.js';

const SESSION_MINUTES = 60;

const hashLoginCode = (code: string) =>
  crypto.createHash('sha256').update(code).digest('hex');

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
        recentActivity: recent.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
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
      return list.map((c) => ({
        id: c.id,
        name: c.name,
        isActive: c.isActive,
        userCount: c._count.users,
        projectCount: c._count.projects,
        lastActivityAt: null,
      }));
    },

    // Drill-down: opens a short support session for one company.
    companyDetail: async (
      _: unknown,
      { companyId, reason }: any,
      ctx: Context
    ) => {
      const sa = requireSuperAdmin(ctx);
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
      };
    },

    auditLogs: async (
      _: unknown,
      { companyId, skip = 0, take = 50 }: any,
      ctx: Context
    ) => {
      requireSuperAdmin(ctx);
      const logs = await ctx.prisma.auditLog.findMany({
        where: companyId ? { companyId } : undefined,
        orderBy: { createdAt: 'desc' },
        skip,
        take: Math.min(take, 100),
      });
      return logs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }));
    },
  },

  Mutation: {
    superLogin: async (_: unknown, { email, password }: any, ctx: Context) => {
      checkOperationLimit('superLogin', ctx.requestInfo.ip);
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

    superVerifyCode: async (_: unknown, { loginId, code }: any, ctx: Context) => {
      checkOperationLimit('superVerifyCode', ctx.requestInfo.ip);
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

      return {
        token: signSuperToken({ superAdminId: row.superAdminId, kind: 'super' }),
        firstName: row.superAdmin.firstName,
        lastName: row.superAdmin.lastName,
      };
    },

    // Example change action: suspend or reactivate a company.
    setCompanyActive: async (
      _: unknown,
      { companyId, active, reason }: any,
      ctx: Context
    ) => {
      requireSuperAdmin(ctx);
      if (!reason?.trim()) throw new GraphQLError('A reason is required');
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
        targetType: 'Company',
        targetId: companyId,
        details: { reason, before: before.isActive, after: after.isActive },
      });
      return after;
    },
  },
};
