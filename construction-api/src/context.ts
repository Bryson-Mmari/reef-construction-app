import { prisma } from './lib/prisma.js';
import { verifyToken } from './lib/auth.js';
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
};

export const buildContext = async ({ req }: { req: any }): Promise<Context> => {
  const header = req.headers.authorization || '';
  const token = header.replace('Bearer ', '');
  const payload = token ? verifyToken(token) : null;
  if (!payload) return { prisma, user: null, ability: null };

  const dbUser = await prisma.user.findFirst({
    where: { id: payload.userId, companyId: payload.companyId, isActive: true },
    include: {
      projectMembers: { select: { projectId: true } },
      clientLinks: { where: { isActive: true }, select: { clientId: true } },
    },
  });
  if (!dbUser) return { prisma, user: null, ability: null };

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
  return { prisma, user, ability };
};
