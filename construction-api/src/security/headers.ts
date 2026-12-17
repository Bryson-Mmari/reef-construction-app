import helmet from 'helmet';
import cors from 'cors';

const origins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const securityHeaders = helmet({
  // The API serves data, not web pages, so a strict policy is safe
  contentSecurityPolicy: {
    directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  },
  crossOriginResourcePolicy: { policy: 'same-site' },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: { maxAge: 31536000, includeSubDomains: true },
});

// Mobile apps send no Origin header, so requests without one are allowed.
// Browsers must come from a listed website.
export const corsPolicy = cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (origins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed'));
  },
  // Cookie sessions need credentials, and an exact origin (never '*').
  credentials: true,
  methods: ['GET', 'POST'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Super-Authorization',
    'X-CSRF-Token',
  ],
  maxAge: 600,
});
