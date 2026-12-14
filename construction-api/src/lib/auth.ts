import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';

const secret = process.env.JWT_SECRET as string;

export type TokenPayload = {
  userId: string;
  companyId: string;
  role: string;
  companyWide?: boolean;
};

export const signToken = (payload: TokenPayload) =>
  jwt.sign(payload, secret, { expiresIn: '7d' });

export const verifyToken = (token: string): TokenPayload | null => {
  try {
    return jwt.verify(token, secret) as TokenPayload;
  } catch {
    return null;
  }
};

export const hashPassword = (password: string) => bcrypt.hash(password, 10);
export const checkPassword = (password: string, hash: string) =>
  bcrypt.compare(password, hash);
