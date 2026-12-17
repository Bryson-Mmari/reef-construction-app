import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import crypto from 'crypto';

const secret = process.env.JWT_SECRET as string;

export type TokenPayload = {
  userId: string;
  companyId: string;
  role: string;
  companyWide?: boolean;
};

// Access tokens are short-lived. The app refreshes them with a long-lived
// refresh token stored per device.
export const signToken = (payload: TokenPayload) =>
  jwt.sign(payload, secret, { expiresIn: '15m' });

export const newRefreshToken = () => crypto.randomBytes(48).toString('hex');

export const hashRefreshToken = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');

export const REFRESH_DAYS = 30;

export const verifyToken = (token: string): TokenPayload | null => {
  try {
    return jwt.verify(token, secret) as TokenPayload;
  } catch {
    return null;
  }
};

export const hashPassword = (password: string) => bcrypt.hash(password, 12);
export const checkPassword = (password: string, hash: string) =>
  bcrypt.compare(password, hash);

// Hashes made with a lower cost are upgraded after a successful login.
export const passwordNeedsRehash = (hash: string) => bcrypt.getRounds(hash) < 12;

// The 8 character minimum is only a floor. These are the first guesses an
// attacker tries, so they are refused even though they are long enough.
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password12',
  'password123',
  'password1234',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'iloveyou',
  'admin123',
  'letmein123',
  'welcome123',
  'abc12345',
  '11111111',
  '00000000',
]);

export const isCommonPassword = (password: string) =>
  COMMON_PASSWORDS.has(password.toLowerCase());

// Super admin tokens are signed with a different secret and short life, so a
// normal token can never reach super admin queries and the reverse.
export type SuperTokenPayload = {
  superAdminId: string;
  kind: 'super';
};

const superSecret = process.env.SUPER_JWT_SECRET as string;

export const SUPER_TOKEN_SECONDS = 2 * 60 * 60;

export const signSuperToken = (payload: SuperTokenPayload) =>
  jwt.sign(payload, superSecret, { expiresIn: SUPER_TOKEN_SECONDS });

export const verifySuperToken = (token: string): SuperTokenPayload | null => {
  try {
    const p = jwt.verify(token, superSecret) as SuperTokenPayload;
    return p.kind === 'super' ? p : null;
  } catch {
    return null;
  }
};
