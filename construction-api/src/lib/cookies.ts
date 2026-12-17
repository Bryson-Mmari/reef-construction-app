import crypto from 'crypto';

export const ACCESS_COOKIE = 'reef_access';
export const REFRESH_COOKIE = 'reef_refresh';
export const CSRF_COOKIE = 'csrf';
export const SUPER_COOKIE = 'super_access';

const isProd = () => process.env.NODE_ENV === 'production';

export const parseCookies = (header?: string | null): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const part of String(header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const name = part.slice(0, i).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[name] = part.slice(i + 1).trim();
    }
  }
  return out;
};

const cookie = (
  name: string,
  value: string,
  opts: { maxAge: number; httpOnly: boolean }
) => {
  const bits = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${opts.maxAge}`,
    'SameSite=Lax',
  ];
  if (opts.httpOnly) bits.push('HttpOnly');
  if (isProd()) bits.push('Secure');
  return bits.join('; ');
};

// Readable by the app so it can echo it in a header (double submit).
export const csrfCookie = () =>
  cookie(CSRF_COOKIE, crypto.randomBytes(24).toString('hex'), {
    maxAge: 30 * 24 * 60 * 60,
    httpOnly: false,
  });

// The web session lives only in HttpOnly cookies.
export const authCookies = (tokens: { token: string; refreshToken: string }) => [
  cookie(ACCESS_COOKIE, tokens.token, { maxAge: 15 * 60, httpOnly: true }),
  cookie(REFRESH_COOKIE, tokens.refreshToken, {
    maxAge: 30 * 24 * 60 * 60,
    httpOnly: true,
  }),
  csrfCookie(),
];

// The super admin has its own short-lived cookie, never the company one.
export const superCookie = (token: string, maxAge: number) =>
  cookie(SUPER_COOKIE, token, { maxAge, httpOnly: true });

export const clearSuperCookie = () =>
  cookie(SUPER_COOKIE, '', { maxAge: 0, httpOnly: true });

export const clearAuthCookies = () => [
  cookie(ACCESS_COOKIE, '', { maxAge: 0, httpOnly: true }),
  cookie(REFRESH_COOKIE, '', { maxAge: 0, httpOnly: true }),
  cookie(CSRF_COOKIE, '', { maxAge: 0, httpOnly: false }),
];

export const appendCookies = (res: any, cookies: string[]) => {
  if (!res?.setHeader) return;
  const existing = res.getHeader?.('Set-Cookie');
  const list = existing
    ? Array.isArray(existing)
      ? existing
      : [String(existing)]
    : [];
  res.setHeader('Set-Cookie', [...list, ...cookies]);
};
