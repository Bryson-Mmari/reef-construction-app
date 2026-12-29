import { prisma } from './lib/prisma.js';
import { verifyToken, verifySuperToken } from './lib/auth.js';
import { parseCookies, ACCESS_COOKIE } from './lib/cookies.js';
import { setTenant } from './lib/tenant.js';
import { mfaPendingFor } from './lib/mfa.js';
import { defineAbilityFor, AppAbility } from './abilities/defineAbility.js';

type ContextUser = {
  userId: string;
  companyId: string;
  role: string;
  companyWide: boolean;
  projectIds: string[];
  clientIds: string[];
  assignments: {
    role: string;
    scopeType: 'COMPANY' | 'BRANCH' | 'DEPARTMENT' | 'PROJECT';
    scopeId: string;
    permissions: { action: string; subject: string }[];
    projectIds?: string[];
  }[];
};

export type Context = {
  prisma: typeof prisma;
  user: ContextUser | null;
  ability: AppAbility | null;
  superAdmin: { id: string } | null;
  requestInfo: { ip: string | null; userAgent: string | null; idempotencyKey: string | null };
  res: any | null;
  cookies: Record<string, string>;
  inTransaction: boolean;
  mfaPending: boolean;
};

type TokenPayload = { userId: string; companyId: string };

// Reads the person and builds their permissions. Works on the plain client
// or on a request transaction.
const loadUser = async (
  db: any,
  payload: TokenPayload
): Promise<{ user: ContextUser; ability: AppAbility; mfaPending: boolean } | null> => {
  const dbUser = await db.user.findFirst({
    where: {
      id: payload.userId,
      companyId: payload.companyId,
      isActive: true,
    },
    include: {
      company: { select: { isActive: true } },
      projectMembers: { select: { projectId: true } },
      clientLinks: { where: { isActive: true }, select: { clientId: true } },
      roleAssignments: {
        where: {
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: new Date() } }] },
            { OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] },
          ],
        },
        include: {
          role: {
            select: {
              code: true,
              permissions: { select: { action: true, subject: true } },
            },
          },
        },
      },
    },
  });
  if (!dbUser || !dbUser.company.isActive) return null;

  // Client links are read from the database on every request, so removing a
  // link takes effect immediately.
  const clientIds = dbUser.clientLinks.map((l: any) => l.clientId);

  let projectIds = dbUser.projectMembers.map((m: any) => m.projectId);
  if (dbUser.role === 'CLIENT' && clientIds.length > 0) {
    const clientProjects = await db.project.findMany({
      where: { companyId: dbUser.companyId, clientId: { in: clientIds } },
      select: { id: true },
    });
    projectIds = [
      ...new Set([...projectIds, ...clientProjects.map((p: any) => p.id)]),
    ];
  }

  // Projects inside the branches/departments a person is assigned to.
  const branchIds = dbUser.roleAssignments
    .filter((a: any) => a.scopeType === 'BRANCH')
    .map((a: any) => a.scopeId);
  const departmentIds = dbUser.roleAssignments
    .filter((a: any) => a.scopeType === 'DEPARTMENT')
    .map((a: any) => a.scopeId);
  const scopedProjects =
    branchIds.length || departmentIds.length
      ? await db.project.findMany({
          where: {
            companyId: dbUser.companyId,
            OR: [
              ...(branchIds.length ? [{ branchId: { in: branchIds } }] : []),
              ...(departmentIds.length
                ? [{ departmentId: { in: departmentIds } }]
                : []),
            ],
          },
          select: { id: true, branchId: true, departmentId: true },
        })
      : [];

  const user: ContextUser = {
    userId: dbUser.id,
    companyId: dbUser.companyId,
    role: dbUser.role,
    companyWide: dbUser.companyWideAccess,
    projectIds,
    clientIds,
    assignments: dbUser.roleAssignments.map((a: any) => ({
      role: a.role.code,
      scopeType: a.scopeType,
      scopeId: a.scopeId,
      permissions: a.role.permissions,
      // Branch/department scopes become the projects they contain.
      projectIds:
        a.scopeType === 'PROJECT'
          ? [a.scopeId]
          : a.scopeType === 'BRANCH'
            ? scopedProjects
                .filter((p: any) => p.branchId === a.scopeId)
                .map((p: any) => p.id)
            : a.scopeType === 'DEPARTMENT'
              ? scopedProjects
                  .filter((p: any) => p.departmentId === a.scopeId)
                  .map((p: any) => p.id)
              : undefined,
    })),
  };

  return {
    user,
    ability: defineAbilityFor(user),
    mfaPending: mfaPendingFor(dbUser.role, dbUser.mfaEnabledAt),
  };
};

export const buildContext = async ({
  req,
  res,
}: {
  req: any;
  res?: any;
}): Promise<Context> => {
  const cookies = parseCookies(req.headers.cookie);
  const forwarded = req.headers['x-forwarded-for'];
  const requestInfo = {
    ip:
      (Array.isArray(forwarded) ? forwarded[0] : forwarded) ||
      req.socket?.remoteAddress ||
      null,
    userAgent: (req.headers['user-agent'] as string | undefined) || null,
    idempotencyKey:
      (req.headers['idempotency-key'] as string | undefined)?.trim() || null,
  };

  // Super admins travel in their own header with their own secret. A normal
  // token can never reach super admin queries and the reverse.
  const superHeader =
    req.headers['x-super-authorization'] ||
    (cookies.super_access ? `Bearer ${cookies.super_access}` : '');
  const superToken = String(superHeader).replace('Bearer ', '');
  const superPayload = superToken ? verifySuperToken(superToken) : null;

  const allowed = (process.env.SUPER_ALLOWED_IPS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const ip = (requestInfo.ip || '').split(',')[0].trim();
  const ipOk = allowed.length === 0 || allowed.includes(ip);

  let superAdmin: { id: string } | null = null;
  if (superPayload && ipOk) {
    const sa = await prisma.superAdmin.findFirst({
      where: { id: superPayload.superAdminId, isActive: true },
    });
    if (sa) superAdmin = { id: sa.id };
  }

  // Bearer (mobile, scripts) wins over the web session cookie.
  const header = req.headers.authorization || '';
  const bearer = header.replace('Bearer ', '');
  const token = bearer || cookies[ACCESS_COOKIE] || '';
  const payload = token ? verifyToken(token) : null;

  const base = {
    superAdmin,
    requestInfo,
    res: res ?? null,
    cookies,
    inTransaction: false,
    mfaPending: false,
  };

  if (!payload) {
    return { prisma, user: null, ability: null, ...base };
  }

  // Without an HTTP response (tests, scripts) or with RLS off, use the plain
  // client. The request-scoped transaction needs a response to know when to
  // commit.
  if (process.env.RLS_ENABLED !== 'true' || !res) {
    const loaded = await loadUser(prisma, payload);
    return {
      prisma,
      user: loaded?.user ?? null,
      ability: loaded?.ability ?? null,
      ...base,
      mfaPending: loaded?.mfaPending ?? false,
    };
  }

  // One transaction per request: the tenant is set, the role is restricted,
  // and the transaction commits when the response finishes.
  let ready!: (ctx: Context) => void;
  const readyPromise = new Promise<Context>((resolve) => (ready = resolve));

  void prisma
    .$transaction(
      async (tx) => {
        await setTenant(tx, payload.companyId, payload.userId);
        const loaded = await loadUser(tx, payload);
        ready({
          prisma: tx as unknown as typeof prisma,
          user: loaded?.user ?? null,
          ability: loaded?.ability ?? null,
          superAdmin,
          requestInfo,
          res,
          cookies,
          inTransaction: true,
          mfaPending: loaded?.mfaPending ?? false,
        });

        // Nothing else to do for an unknown user; the transaction can end.
        if (!loaded) return;

        await new Promise<void>((resolve) => {
          if (res.writableEnded) return resolve();
          res.on('finish', resolve);
          res.on('close', resolve);
        });
      },
      { timeout: 120_000, maxWait: 20_000 }
    )
    .catch((err) => {
      console.error('tenant transaction failed:', err);
      // Fail closed: no user and no ability, never a privileged fallback.
      ready({
        prisma,
        user: null,
        ability: null,
        superAdmin,
        requestInfo,
        res,
        cookies,
        inTransaction: false,
        mfaPending: false,
      });
    });

  return readyPromise;
};
