import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';
import {
  base32Decode,
  base32Encode,
  hotp,
  totp,
  verifyTotp,
} from '../src/lib/totp.js';
import {
  authCookies,
  clearAuthCookies,
  parseCookies,
  appendCookies,
} from '../src/lib/cookies.js';
import { mfaPendingFor } from '../src/lib/mfa.js';
import { requireUser } from '../src/abilities/guard.js';

describe('TOTP', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890"

  it('matches the RFC 4226 HOTP vectors', () => {
    expect(base32Decode(secret).toString()).toBe('12345678901234567890');
    expect(hotp(secret, 0)).toBe('755224');
    expect(hotp(secret, 1)).toBe('287082');
    expect(hotp(secret, 2)).toBe('359152');
    expect(hotp(secret, 3)).toBe('969429');
  });

  it('round-trips base32', () => {
    const raw = Buffer.from('hello world');
    expect(base32Decode(base32Encode(raw)).toString()).toBe('hello world');
  });

  it('accepts the current code and rejects a wrong one', () => {
    const at = Date.now();
    expect(verifyTotp(totp(secret, at), secret, at)).toBe(true);
    expect(verifyTotp('000000', secret, at)).toBe(false);
    expect(verifyTotp('123', secret, at)).toBe(false);
  });
});

describe('session cookies', () => {
  it('parses a Cookie header', () => {
    expect(parseCookies('a=1; b=hello%20x; c=')).toEqual({
      a: '1',
      b: 'hello x',
      c: '',
    });
  });

  it('marks the tokens HttpOnly and leaves the CSRF cookie readable', () => {
    const [access, refresh, csrf] = authCookies({ token: 'a', refreshToken: 'b' });
    expect(access).toContain('reef_access=a');
    expect(access).toContain('HttpOnly');
    expect(refresh).toContain('reef_refresh=b');
    expect(refresh).toContain('HttpOnly');
    expect(csrf).toContain('csrf=');
    expect(csrf).not.toContain('HttpOnly');
    expect(csrf).toContain('SameSite=Lax');
  });

  it('expires every cookie on logout', () => {
    for (const c of clearAuthCookies()) expect(c).toContain('Max-Age=0');
  });

  it('appends to an existing Set-Cookie header', () => {
    const res = {
      headers: {} as Record<string, any>,
      getHeader(k: string) {
        return this.headers[k];
      },
      setHeader(k: string, v: any) {
        this.headers[k] = v;
      },
    };
    appendCookies(res, ['a=1']);
    appendCookies(res, ['b=2']);
    expect(res.headers['Set-Cookie']).toEqual(['a=1', 'b=2']);
  });
});

describe('MFA login', () => {
  let ctx: any;

  beforeAll(async () => {
    const company = await makeCompany('MFA Co');
    const owner = await makeUser(company.id, 'OWNER');
    ctx = { company, owner };
  });

  const device = { deviceId: 'mfa-test-device', deviceName: 'Test' };
  const login = (mfaCode?: string) =>
    gql(
      `mutation($phone: String!, $password: String!, $device: DeviceInput!, $mfaCode: String) {
        login(phone: $phone, password: $password, device: $device, mfaCode: $mfaCode) {
          token user { id }
        }
      }`,
      { phone: ctx.owner.user.phone, password: 'password123', device, mfaCode: mfaCode ?? null }
    );

  it('enables, enforces and disables the authenticator', async () => {
    expect((await login()).errors).toBeUndefined();

    const setup = await gql(
      `mutation { mfaSetup { secret otpauthUrl } }`,
      {},
      ctx.owner
    );
    expect(setup.errors).toBeUndefined();
    expect(setup.data!.mfaSetup.otpauthUrl).toContain('otpauth://totp/');
    const secret = setup.data!.mfaSetup.secret;

    const badEnable = await gql(
      `mutation($code: String!) { mfaEnable(code: $code) }`,
      { code: '000000' },
      ctx.owner
    );
    expect(badEnable.errors).toBeDefined();

    const enable = await gql(
      `mutation($code: String!) { mfaEnable(code: $code) }`,
      { code: totp(secret) },
      ctx.owner
    );
    expect(enable.errors).toBeUndefined();
    expect(enable.data!.mfaEnable).toBe(true);

    const noCode = await login();
    expect(noCode.errors?.[0].code).toBe('MFA_REQUIRED');

    const wrong = await login('000000');
    expect(wrong.errors?.[0].code).toBe('UNAUTHENTICATED');

    const ok = await login(totp(secret));
    expect(ok.errors).toBeUndefined();
    expect(ok.data!.login.token).toBeTruthy();

    const noCodeDisable = await gql(
      `mutation($password: String!) { mfaDisable(password: $password) }`,
      { password: 'password123' },
      ctx.owner
    );
    expect(noCodeDisable.errors).toBeDefined();

    const disable = await gql(
      `mutation($password: String!, $code: String!) { mfaDisable(password: $password, code: $code) }`,
      { password: 'password123', code: totp(secret) },
      ctx.owner
    );
    expect(disable.errors).toBeUndefined();
    expect(disable.data!.mfaDisable).toBe(true);

    const after = await login();
    expect(after.errors).toBeUndefined();
  });
});

describe('privileged MFA enforcement', () => {
  it('pends only for required roles without MFA when enforcement is on', () => {
    const old = process.env.MFA_ENFORCE_PRIVILEGED;
    process.env.MFA_ENFORCE_PRIVILEGED = 'true';
    expect(mfaPendingFor('OWNER', null)).toBe(true);
    expect(mfaPendingFor('ACCOUNTANT', null)).toBe(true);
    expect(mfaPendingFor('OWNER', new Date())).toBe(false);
    expect(mfaPendingFor('WORKER', null)).toBe(false);
    process.env.MFA_ENFORCE_PRIVILEGED = 'false';
    expect(mfaPendingFor('OWNER', null)).toBe(false);
    process.env.MFA_ENFORCE_PRIVILEGED = old;
  });

  it('blocks a pending session in requireUser', () => {
    const fake = { user: { userId: 'u' }, ability: {}, mfaPending: true } as any;
    expect(() => requireUser(fake)).toThrowError(/two-factor/i);
  });
});
