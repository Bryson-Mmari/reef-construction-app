import { GraphQLError } from 'graphql';
import { Context } from '../context.js';

export const requireUser = (ctx: Context) => {
  if (!ctx.user || !ctx.ability) {
    throw new GraphQLError('Please log in', { extensions: { code: 'UNAUTHENTICATED' } });
  }
  return { user: ctx.user, ability: ctx.ability };
};

export const forbid = () =>
  new GraphQLError('You do not have permission', { extensions: { code: 'FORBIDDEN' } });
