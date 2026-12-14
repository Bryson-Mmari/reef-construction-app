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
    include: { projectMembers: { select: { projectId: true } } },
  });
  if (!dbUser) return { prisma, user: null, ability: null };

  const user = {
    userId: dbUser.id,
    companyId: dbUser.companyId,
    role: dbUser.role,
    companyWide: dbUser.companyWideAccess,
    projectIds: dbUser.projectMembers.map((m) => m.projectId),
  };

  const ability = defineAbilityFor({ ...user, clientId: dbUser.clientId });
  return { prisma, user, ability };
};
