import { prisma } from './lib/prisma.js';
import { verifyToken, verifySuperToken } from './lib/auth.js';
import { parseCookies, ACCESS_COOKIE } from './lib/cookies.js';
import { defineAbilityFor, AppAbility } from './abilities/defineAbility.js';

export type Context = {
  prisma: typeof prisma;
  user: {
    userId: string;
    companyId: string;
    role: string;
    companyWide: boolean;
    projectIds: string[];
    clientIds: string[];
  } | null;
  ability: AppAbility | null;
  superAdmin: { id: string } | null;
  requestInfo: { ip: string | null; userAgent: string | null };
  res: any | null;
  cookies: Record<string, string>;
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
  if (!payload) {
    return { prisma, user: null, ability: null, superAdmin, requestInfo, res: res ?? null, cookies };
  }

  const dbUser = await prisma.user.findFirst({
    where: { id: payload.userId, companyId: payload.companyId, isActive: true },
    include: {
      company: { select: { isActive: true } },
      projectMembers: { select: { projectId: true } },
      clientLinks: { where: { isActive: true }, select: { clientId: true } },
    },
  });
  if (!dbUser || !dbUser.company.isActive) {
    return { prisma, user: null, ability: null, superAdmin, requestInfo, res: res ?? null, cookies };
  }

  // Client links are read from the database on every request, so removing a
  // link takes effect immediately.
  const clientIds = dbUser.clientLinks.map((l) => l.clientId);

  let projectIds = dbUser.projectMembers.map((m) => m.projectId);
  if (dbUser.role === 'CLIENT' && clientIds.length > 0) {
    const clientProjects = await prisma.project.findMany({
      where: { companyId: dbUser.companyId, clientId: { in: clientIds } },
      select: { id: true },
    });
    projectIds = [
      ...new Set([...projectIds, ...clientProjects.map((p) => p.id)]),
    ];
  }

  const user = {
    userId: dbUser.id,
    companyId: dbUser.companyId,
    role: dbUser.role,
    companyWide: dbUser.companyWideAccess,
    projectIds,
    clientIds,
  };

  const ability = defineAbilityFor(user);
  return { prisma, user, ability, superAdmin, requestInfo, res: res ?? null, cookies };
};
