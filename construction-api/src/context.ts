import { prisma } from './lib/prisma.js';
import { verifyToken, TokenPayload } from './lib/auth.js';

export type Context = {
  prisma: typeof prisma;
  user: TokenPayload | null;
};

export const buildContext = async ({ req }: { req: any }): Promise<Context> => {
  const header = req.headers.authorization || '';
  const token = header.replace('Bearer ', '');
  const user = token ? verifyToken(token) : null;
  return { prisma, user };
};
