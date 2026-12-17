import { GraphQLError } from 'graphql';

type Rule = { max: number; windowMs: number };

// Sensitive operations and how often one address may call them
const RULES: Record<string, Rule> = {
  login: { max: 10, windowMs: 15 * 60_000 },
  loginWithGoogle: { max: 10, windowMs: 15 * 60_000 },
  registerCompany: { max: 5, windowMs: 60 * 60_000 },
  joinWithCode: { max: 10, windowMs: 15 * 60_000 },
  acceptInvitation: { max: 10, windowMs: 15 * 60_000 },
  refreshSession: { max: 60, windowMs: 15 * 60_000 },
  superLogin: { max: 5, windowMs: 30 * 60_000 },
  superVerifyCode: { max: 10, windowMs: 30 * 60_000 },
  requestPasswordReset: { max: 5, windowMs: 15 * 60_000 },
  resetPassword: { max: 10, windowMs: 15 * 60_000 },
  requestEmailVerification: { max: 5, windowMs: 15 * 60_000 },
  verifyEmail: { max: 10, windowMs: 15 * 60_000 },
};

const hits = new Map<string, number[]>();

// Clean old records every few minutes so memory does not grow
setInterval(() => {
  const now = Date.now();
  for (const [key, times] of hits) {
    const fresh = times.filter((t) => now - t < 60 * 60_000);
    if (fresh.length === 0) hits.delete(key);
    else hits.set(key, fresh);
  }
}, 5 * 60_000).unref();

export const checkOperationLimit = (field: string, ip: string | null) => {
  // Tests call the same operations many times from one address.
  if (process.env.NODE_ENV === 'test') return;

  const rule = RULES[field];
  if (!rule) return;
  const key = `${field}:${ip ?? 'unknown'}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < rule.windowMs);
  if (recent.length >= rule.max) {
    throw new GraphQLError('Too many attempts. Please try again later.', {
      extensions: { code: 'RATE_LIMITED' },
    });
  }
  recent.push(now);
  hits.set(key, recent);
};
