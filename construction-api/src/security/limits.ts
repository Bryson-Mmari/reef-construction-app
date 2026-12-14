import rateLimit from 'express-rate-limit';

const tooMany = (message: string) => ({
  errors: [{ message, extensions: { code: 'RATE_LIMITED' } }],
});

// Tests run many requests from one address, so the limits are off in test mode.
const isTest = () => process.env.NODE_ENV === 'test';

const make = (windowMinutes: number, max: number, message: string) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: isTest,
    message: tooMany(message),
  });

// Everything: a generous ceiling per address
export const generalLimit = make(
  1,
  300,
  'Too many requests. Please slow down.'
);

// Login, join and code checks: very strict, because these can be guessed
export const authLimit = make(
  15,
  10,
  'Too many attempts. Try again in 15 minutes.'
);

// File uploads: protects disk space
export const uploadLimit = make(
  10,
  60,
  'Too many uploads. Try again later.'
);

// Super admin login: the strictest of all
export const superAuthLimit = make(
  30,
  5,
  'Too many attempts. Try again later.'
);
