import { GraphQLError } from 'graphql';
import { z } from 'zod';

// One short, stable error for every invalid input.
export const parseInput = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const first = result.error.issues[0];
  const field = first.path.join('.') || 'input';
  throw new GraphQLError(`${field}: ${first.message}`, {
    extensions: { code: 'BAD_REQUEST' },
  });
};

// Positive money string: 2500000 or 2500000.50
export const moneyString = z
  .string()
  .regex(/^\d+(\.\d{1,4})?$/, 'enter a valid amount');

// Any string Date can parse (ISO date or date-time).
export const dateString = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), 'enter a valid date');
