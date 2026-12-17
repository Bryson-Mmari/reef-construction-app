import { z } from 'zod';

// The API refuses to start with a missing or weak configuration instead of
// failing later with a 500.
const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    SUPER_JWT_SECRET: z
      .string()
      .min(32, 'SUPER_JWT_SECRET must be at least 32 characters'),
    PORT: z.string().regex(/^\d+$/, 'PORT must be a number').optional(),
  })
  .refine((e) => e.JWT_SECRET !== e.SUPER_JWT_SECRET, {
    message: 'JWT_SECRET and SUPER_JWT_SECRET must be different',
  });

export const checkEnv = () => {
  const result = envSchema.safeParse(process.env);
  if (result.success) return;
  for (const issue of result.error.issues) {
    console.error(`env ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
};
