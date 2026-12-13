import crypto from 'crypto';

// No 0, O, 1, I, so codes are easy to read and type
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const generateCode = (length = 8) => {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return code;
};

export const hashCode = (code: string) =>
  crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
