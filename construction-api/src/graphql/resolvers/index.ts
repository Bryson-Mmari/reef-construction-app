import { Context } from '../../context.js';
import { healthResolvers } from './health.js';

export const resolvers = {
  ...healthResolvers,
  Query: {
    ...healthResolvers.Query,
    me: (_: unknown, __: unknown, ctx: Context) => {
      if (!ctx.user) return null;
      return {
        id: ctx.user.userId,
        companyId: ctx.user.companyId,
        role: ctx.user.role,
      };
    },
  },
};
