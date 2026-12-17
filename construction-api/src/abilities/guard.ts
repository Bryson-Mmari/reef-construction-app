import { GraphQLError } from 'graphql';
import { Context } from '../context.js';

export const requireUser = (ctx: Context) => {
  const result = requireUserBase(ctx);
  if (ctx.mfaPending) {
    throw new GraphQLError('Set up two-factor authentication to continue', {
      extensions: { code: 'MFA_ENROLLMENT_REQUIRED' },
    });
  }
  return result;
};

// For the few operations allowed before MFA enrollment (setup and enable).
export const requireUserBase = (ctx: Context) => {
  if (!ctx.user || !ctx.ability) {
    throw new GraphQLError('Please log in', { extensions: { code: 'UNAUTHENTICATED' } });
  }
  return { user: ctx.user, ability: ctx.ability };
};

export const forbid = () =>
  new GraphQLError('You do not have permission', { extensions: { code: 'FORBIDDEN' } });
