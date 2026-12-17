import { describe, it, expect, vi } from 'vitest';

const sent = vi.hoisted(() => [] as { to: string; text: string }[]);

vi.mock('../src/lib/mail.js', () => ({
  sendMail: async (to: string, _subject: string, text: string) => {
    sent.push({ to, text });
  },
}));

import { gql } from './helpers/server.js';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/auth.js';

const makeRes = () => ({
  headers: {} as Record<string, any>,
  getHeader(k: string) {
    return this.headers[k];
  },
  setHeader(k: string, v: any) {
    this.headers[k] = v;
  },
});

describe('super admin cookie session', () => {
  it('sets an HttpOnly super cookie on verify and clears it on logout', async () => {
    const sa = await prisma.superAdmin.create({
      data: {
        firstName: 'Cookie',
        lastName: 'Admin',
        email: `cookie-admin-${Date.now()}@example.com`,
        passwordHash: await hashPassword('SuperAdmin123!'),
      },
    });

    const step = await gql(
      `mutation($email: String!, $password: String!) {
        superLogin(email: $email, password: $password) { loginId }
      }`,
      { email: sa.email, password: 'SuperAdmin123!' }
    );
    expect(step.errors).toBeUndefined();
    const code = (sent[sent.length - 1]?.text ?? '').match(/\d{6}/)?.[0] ?? '';

    const res = makeRes();
    const verified = await gql(
      `mutation($id: ID!, $code: String!) {
        superVerifyCode(loginId: $id, code: $code) { token expiresAt }
      }`,
      { id: step.data!.superLogin.loginId, code },
      { res }
    );
    expect(verified.errors).toBeUndefined();
    expect(verified.data!.superVerifyCode.expiresAt).toBeTruthy();

    const cookies = res.headers['Set-Cookie'] as string[];
    const superCookie = cookies.find((c) => c.startsWith('super_access='));
    expect(superCookie).toContain('HttpOnly');
    expect(superCookie).toContain('SameSite=Lax');
    expect(cookies.some((c) => c.startsWith('csrf='))).toBe(true);

    const outRes = makeRes();
    const out = await gql(`mutation { superLogout }`, {}, { res: outRes });
    expect(out.errors).toBeUndefined();
    const cleared = (outRes.headers['Set-Cookie'] as string[]).find((c) =>
      c.startsWith('super_access=')
    );
    expect(cleared).toContain('Max-Age=0');
  });
});
