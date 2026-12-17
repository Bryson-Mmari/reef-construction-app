import { describe, it, expect, beforeAll, vi } from 'vitest';

const sent = vi.hoisted(() => [] as { to: string; text: string }[]);

vi.mock('../src/lib/mail.js', () => ({
  sendMail: async (to: string, _subject: string, text: string) => {
    sent.push({ to, text });
  },
}));

import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;

const lastCode = () => {
  const text = sent[sent.length - 1]?.text ?? '';
  return text.match(/\d{6}/)?.[0] ?? '';
};

beforeAll(async () => {
  const company = await makeCompany('Recovery Co');
  const user = await makeUser(company.id, 'OWNER');
  const email = `recovery-${Date.now()}@example.com`;
  await prisma.user.update({
    where: { id: user.user.id },
    data: { email },
  });
  ctx = { company, user, email };
});

const resetRequest = (identifier: string) =>
  gql(
    `mutation($id: String!) { requestPasswordReset(identifier: $id) { sent message } }`,
    { id: identifier },
    {}
  );

const reset = (code: string, newPassword: string) =>
  gql(
    `mutation($code: String!, $newPassword: String!) { resetPassword(code: $code, newPassword: $newPassword) }`,
    { code, newPassword },
    {}
  );

const login = (password: string) =>
  gql(
    `mutation($phone: String!, $password: String!, $device: DeviceInput!) {
      login(phone: $phone, password: $password, device: $device) { token }
    }`,
    { phone: ctx.user.user.phone, password, device: { deviceId: 'recovery-device' } },
    {}
  );

describe('password reset', () => {
  it('says when no account matches and sends nothing', async () => {
    const before = sent.length;
    const res = await resetRequest('nobody@example.com');
    expect(res.errors).toBeUndefined();
    expect(res.data!.requestPasswordReset.sent).toBe(false);
    expect(res.data!.requestPasswordReset.message).toContain('No account');
    expect(sent.length).toBe(before);
  });

  it('stores only a hash of the code and resets the password', async () => {
    const req = await resetRequest(ctx.email);
    expect(req.data!.requestPasswordReset.sent).toBe(true);
    // The message names what the person entered.
    expect(req.data!.requestPasswordReset.message).toContain(ctx.email);
    const code = lastCode();
    expect(code).toMatch(/^\d{6}$/);

    const rows = await prisma.resetCode.findMany({
      where: { userId: ctx.user.user.id, kind: 'PASSWORD_RESET' },
      orderBy: { createdAt: 'desc' },
    });
    expect(rows[0].codeHash).not.toBe(code);
    expect(rows[0].codeHash).toHaveLength(64);

    expect((await reset('000000', 'newpassword123')).errors).toBeDefined();

    const ok = await reset(code, 'newpassword123');
    expect(ok.errors).toBeUndefined();
    expect(ok.data!.resetPassword).toBe(true);

    expect((await login('password123')).errors).toBeDefined();
    expect((await login('newpassword123')).errors).toBeUndefined();

    // The same code cannot be used twice.
    expect((await reset(code, 'anotherpass123')).errors).toBeDefined();
  });

  it('names the entered phone without claiming the code went to it', async () => {
    const res = await resetRequest(ctx.user.user.phone);
    expect(res.data!.requestPasswordReset.sent).toBe(true);
    const msg = res.data!.requestPasswordReset.message;
    expect(msg).toContain(ctx.user.user.phone);
    expect(msg).not.toContain(ctx.email);
    expect(msg).toContain('email address on file');
  });

  it('refuses an expired code', async () => {
    await resetRequest(ctx.email);
    const code = lastCode();
    await prisma.resetCode.updateMany({
      where: { userId: ctx.user.user.id, kind: 'PASSWORD_RESET', usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await reset(code, 'anotherpass123')).errors).toBeDefined();
  });
});

describe('email verification', () => {
  it('verifies the email once', async () => {
    const req = await gql(`mutation { requestEmailVerification }`, {}, ctx.user);
    expect(req.errors).toBeUndefined();
    const code = lastCode();

    const bad = await gql(
      `mutation($code: String!) { verifyEmail(code: $code) }`,
      { code: '000000' },
      ctx.user
    );
    expect(bad.errors).toBeDefined();

    const ok = await gql(
      `mutation($code: String!) { verifyEmail(code: $code) }`,
      { code },
      ctx.user
    );
    expect(ok.errors).toBeUndefined();
    expect(ok.data!.verifyEmail).toBe(true);

    const me = await gql(`query { me { emailVerified } }`, {}, ctx.user);
    expect(me.data!.me.emailVerified).toBe(true);

    const again = await gql(
      `mutation($code: String!) { verifyEmail(code: $code) }`,
      { code },
      ctx.user
    );
    expect(again.errors).toBeDefined();
  });
});
