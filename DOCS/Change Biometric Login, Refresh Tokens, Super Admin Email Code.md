# Change: Biometric Login, Refresh Tokens and Super Admin Email Verification

This file adds three things. First, short-lived access tokens with refresh tokens kept per device. Second, fingerprint, face or phone PIN login in the Flutter app for all users. Third, an emailed verification code every time the super admin logs in. Earlier documents are unchanged except where stated.

## 1. How it works

- A normal login returns a short-lived access token, about 15 minutes, and a long-lived refresh token, about 30 days.
- The server stores only a hash of each refresh token, one row per device, so a lost phone can be revoked.
- Each time the app refreshes, the server issues a new refresh token and retires the old one. If an old one is used again, the server treats it as theft and revokes that whole device session.
- In Flutter, the refresh token is kept in the phone's secure storage. When the user turns on biometric login, the app asks the phone to verify the fingerprint, face or phone PIN before it reads that token and refreshes the session.
- The server never sees the fingerprint or face. The phone does that check, and the server only sees a valid refresh token.
- For the super admin, the password is step one, and an emailed six-digit code is step two.

## 2. Schema changes

```prisma
model RefreshToken {
  id         String    @id @default(uuid())
  userId     String
  companyId  String
  tokenHash  String    @unique
  deviceId   String    // random ID created by the app on first run
  deviceName String?   // for example: Tecno Spark 10
  expiresAt  DateTime
  revokedAt  DateTime?
  replacedBy String?
  createdAt  DateTime  @default(now())
  lastUsedAt DateTime?

  user       User      @relation(fields: [userId], references: [id])

  @@index([userId])
  @@index([userId, deviceId])
}

model SuperLoginCode {
  id           String     @id @default(uuid())
  superAdminId String
  codeHash     String
  expiresAt    DateTime
  attempts     Int        @default(0)
  usedAt       DateTime?
  createdAt    DateTime   @default(now())

  superAdmin   SuperAdmin @relation(fields: [superAdminId], references: [id])

  @@index([superAdminId, createdAt])
}
```

Add the matching relation lines.

```prisma
model User {
  // existing fields stay the same
  refreshTokens RefreshToken[]
}

model SuperAdmin {
  // existing fields stay the same
  loginCodes SuperLoginCode[]
}
```

Run the migration.

```bash
npx prisma migrate dev --name refresh_tokens_and_super_codes
```

## 3. Packages and environment

For sending email, use Nodemailer with any SMTP service, such as your hosting provider's mail, Brevo, or Gmail with an app password during testing.

```bash
npm install nodemailer
npm install -D @types/nodemailer
```

Add these to `.env`.

```bash
SMTP_HOST="smtp.example.com"
SMTP_PORT=587
SMTP_USER="your-smtp-user"
SMTP_PASS="your-smtp-password"
MAIL_FROM="Construction App <no-reply@yourdomain.com>"
```

## 4. Token helpers

In `src/lib/auth.ts`, shorten the access token life, and add refresh token helpers.

```ts
import crypto from 'crypto';

export const signToken = (payload: TokenPayload) =>
  jwt.sign(payload, secret, { expiresIn: '15m' });

export const newRefreshToken = () => crypto.randomBytes(48).toString('hex');

export const hashRefreshToken = (token: string) =>
  crypto.createHash('sha256').update(token).digest('hex');

export const REFRESH_DAYS = 30;
```

## 5. Issue token pairs

Create `src/lib/session.ts`. This one function is used by every login method.

```ts
import { PrismaClient } from '@prisma/client';
import { signToken, newRefreshToken, hashRefreshToken, REFRESH_DAYS } from './auth.js';

type SessionUser = {
  id: string;
  companyId: string;
  role: string;
  companyWideAccess: boolean;
};

export const issueSession = async (
  prisma: PrismaClient,
  user: SessionUser,
  device: { deviceId: string; deviceName?: string | null }
) => {
  const refreshToken = newRefreshToken();

  // One active refresh token per device: retire older ones for this device
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, deviceId: device.deviceId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      companyId: user.companyId,
      tokenHash: hashRefreshToken(refreshToken),
      deviceId: device.deviceId,
      deviceName: device.deviceName ?? null,
      expiresAt: new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000),
    },
  });

  const token = signToken({
    userId: user.id,
    companyId: user.companyId,
    role: user.role,
    companyWide: user.companyWideAccess,
  });

  return { token, refreshToken };
};
```

## 6. GraphQL changes

Update the auth payload and add the new inputs and mutations.

```ts
type AuthPayload {
  token: String!
  refreshToken: String!
  user: User!
}

input DeviceInput {
  deviceId: String!
  deviceName: String
}

type DeviceSession {
  id: ID!
  deviceName: String
  lastUsedAt: String
  createdAt: String!
}

extend type Query {
  mySessions: [DeviceSession!]!
}

extend type Mutation {
  refreshSession(refreshToken: String!, device: DeviceInput!): AuthPayload!
  logout(refreshToken: String!): Boolean!
  revokeSession(id: ID!): Boolean!
  logoutAllDevices: Boolean!
}
```

Add a `device: DeviceInput!` argument to `login`, `loginWithGoogle`, `registerCompany` and `joinWithCode` (inside its input), and in each resolver replace the `tokenFor(user)` line with the session helper.

```ts
const session = await issueSession(ctx.prisma, user, device);
return { token: session.token, refreshToken: session.refreshToken, user };
```

## 7. Refresh, logout and device list

Add these to `src/graphql/resolvers/auth.ts`.

```ts
refreshSession: async (_: unknown, { refreshToken, device }: any, ctx: Context) => {
  const stored = await ctx.prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(refreshToken) },
    include: { user: true },
  });

  if (!stored) throw fail('Please log in again', 'UNAUTHENTICATED');

  // Reuse of a retired token means it may have been stolen
  if (stored.revokedAt) {
    await ctx.prisma.refreshToken.updateMany({
      where: { userId: stored.userId, deviceId: stored.deviceId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw fail('Please log in again', 'UNAUTHENTICATED');
  }

  if (stored.expiresAt < new Date() || !stored.user.isActive) {
    throw fail('Please log in again', 'UNAUTHENTICATED');
  }

  if (stored.deviceId !== device.deviceId) {
    throw fail('Please log in again', 'UNAUTHENTICATED');
  }

  const company = await ctx.prisma.company.findUnique({
    where: { id: stored.user.companyId },
  });
  if (!company?.isActive) throw fail('This company is suspended', 'FORBIDDEN');

  await ctx.prisma.refreshToken.update({
    where: { id: stored.id },
    data: { lastUsedAt: new Date() },
  });

  const session = await issueSession(ctx.prisma, stored.user, device);
  return { token: session.token, refreshToken: session.refreshToken, user: stored.user };
},

logout: async (_: unknown, { refreshToken }: any, ctx: Context) => {
  const result = await ctx.prisma.refreshToken.updateMany({
    where: { tokenHash: hashRefreshToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count > 0;
},

revokeSession: async (_: unknown, { id }: any, ctx: Context) => {
  const { user } = requireUser(ctx);
  const result = await ctx.prisma.refreshToken.updateMany({
    where: { id, userId: user.userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count > 0;
},

logoutAllDevices: async (_: unknown, __: unknown, ctx: Context) => {
  const { user } = requireUser(ctx);
  await ctx.prisma.refreshToken.updateMany({
    where: { userId: user.userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return true;
},
```

Add `mySessions` as a query that lists the caller's active refresh tokens, so a user can see their devices and remove a lost phone. Revoke every session when a user is deactivated or changes their password.

## 8. Super admin email verification

Create `src/lib/mail.ts`.

```ts
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

export const sendMail = (to: string, subject: string, text: string) =>
  transporter.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
```

In the GraphQL types, change the super admin login into two steps.

```ts
type SuperLoginStep {
  loginId: ID!
  message: String!
}

extend type Mutation {
  superLogin(email: String!, password: String!): SuperLoginStep!
  superVerifyCode(loginId: ID!, code: String!): SuperAuthPayload!
}
```

Replace the `superLogin` resolver in `src/graphql/resolvers/superAdmin.ts`, and add the verify step.

```ts
import crypto from 'crypto';
import { sendMail } from '../../lib/mail.js';

const hashLoginCode = (code: string) =>
  crypto.createHash('sha256').update(code).digest('hex');

superLogin: async (_: unknown, { email, password }: any, ctx: Context) => {
  const sa = await ctx.prisma.superAdmin.findUnique({ where: { email } });
  const ok = sa && sa.isActive && (await checkPassword(password, sa.passwordHash));
  if (!sa || !ok) {
    throw new GraphQLError('Wrong email or password', { extensions: { code: 'UNAUTHENTICATED' } });
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const row = await ctx.prisma.superLoginCode.create({
    data: {
      superAdminId: sa.id,
      codeHash: hashLoginCode(code),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  await sendMail(
    sa.email,
    'Your super admin login code',
    `Your verification code is ${code}. It expires in 10 minutes. If this was not you, change your password now.`
  );

  await ctx.prisma.auditLog.create({
    data: {
      superAdminId: sa.id, action: 'SUPER_LOGIN_CODE_SENT',
      ipAddress: ctx.requestInfo.ip, userAgent: ctx.requestInfo.userAgent,
    },
  });

  return { loginId: row.id, message: 'A verification code was sent to your email' };
},

superVerifyCode: async (_: unknown, { loginId, code }: any, ctx: Context) => {
  const row = await ctx.prisma.superLoginCode.findUnique({
    where: { id: loginId },
    include: { superAdmin: true },
  });

  const invalid = () =>
    new GraphQLError('Invalid or expired code', { extensions: { code: 'UNAUTHENTICATED' } });

  if (!row || row.usedAt || row.expiresAt < new Date() || row.attempts >= 5) throw invalid();

  if (row.codeHash !== hashLoginCode(String(code).trim())) {
    await ctx.prisma.superLoginCode.update({
      where: { id: row.id }, data: { attempts: { increment: 1 } },
    });
    throw invalid();
  }

  await ctx.prisma.superLoginCode.update({
    where: { id: row.id }, data: { usedAt: new Date() },
  });

  await ctx.prisma.auditLog.create({
    data: {
      superAdminId: row.superAdminId, action: 'SUPER_LOGIN',
      ipAddress: ctx.requestInfo.ip, userAgent: ctx.requestInfo.userAgent,
    },
  });

  return {
    token: signSuperToken({ superAdminId: row.superAdminId, kind: 'super' }),
    firstName: row.superAdmin.firstName,
    lastName: row.superAdmin.lastName,
  };
},
```

The super admin token lasts two hours. When it expires, he repeats both steps and receives a fresh email code. Later, a phone number step through a bulk SMS provider can be added beside the email, using the same table and the same verify mutation.

## 9. Flutter: biometric login

Add these packages to `pubspec.yaml`.

```yaml
dependencies:
  local_auth: ^2.3.0
  flutter_secure_storage: ^9.2.2
  device_info_plus: ^10.1.0
  uuid: ^4.4.0
```

Android needs two settings. In `android/app/src/main/AndroidManifest.xml`, add the permission.

```xml
<uses-permission android:name="android.permission.USE_BIOMETRIC"/>
```

In `MainActivity`, extend `FlutterFragmentActivity` instead of `FlutterActivity`, as the local\_auth package requires. For iOS, add `NSFaceIDUsageDescription` to `Info.plist` with a short reason, such as "Use Face ID to open the app".

Create a small service, `lib/services/biometric_login.dart`.

```dart
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';
import 'package:uuid/uuid.dart';

class BiometricLogin {
  final _auth = LocalAuthentication();
  final _storage = const FlutterSecureStorage();

  static const _refreshKey = 'refresh_token';
  static const _deviceKey = 'device_id';
  static const _enabledKey = 'biometric_enabled';

  // A random ID created once per installation
  Future<String> deviceId() async {
    var id = await _storage.read(key: _deviceKey);
    if (id == null) {
      id = const Uuid().v4();
      await _storage.write(key: _deviceKey, value: id);
    }
    return id;
  }

  Future<bool> isAvailable() async {
    final supported = await _auth.isDeviceSupported();
    final canCheck = await _auth.canCheckBiometrics;
    return supported || canCheck;
  }

  Future<bool> isEnabled() async =>
      (await _storage.read(key: _enabledKey)) == 'true';

  // Called after a normal login, if the user agrees to turn it on
  Future<void> enable(String refreshToken) async {
    await _storage.write(key: _refreshKey, value: refreshToken);
    await _storage.write(key: _enabledKey, value: 'true');
  }

  // Called after every successful refresh, because the token rotates
  Future<void> saveRefreshToken(String refreshToken) async {
    await _storage.write(key: _refreshKey, value: refreshToken);
  }

  // Shows the phone's fingerprint, face or PIN screen,
  // and returns the stored token only if it passes
  Future<String?> unlock() async {
    final ok = await _auth.authenticate(
      localizedReason: 'Open the app',
      options: const AuthenticationOptions(
        biometricOnly: false, // false allows the phone PIN or pattern too
        stickyAuth: true,
      ),
    );
    if (!ok) return null;
    return _storage.read(key: _refreshKey);
  }

  Future<void> disable() async {
    await _storage.delete(key: _refreshKey);
    await _storage.write(key: _enabledKey, value: 'false');
  }
}
```

The screen flow is simple.

1. On launch, if biometric login is enabled, call `unlock()`.
2. If it returns a token, call the `refreshSession` mutation with it and this device's ID. Save the new refresh token with `saveRefreshToken`, keep the new access token in memory, and open the app.
3. If the user cancels, or the server says to log in again, show the normal password screen and call `disable()` if the server rejected the token.
4. After a successful password or Google login, if the phone supports it and biometric login is off, ask: "Use fingerprint or face to open the app next time?" If yes, call `enable()`.
5. In settings, add a switch to turn biometric login on or off, and a Devices screen that lists `mySessions` with a remove button.
6. On logout, call the `logout` mutation, then `disable()`.

Send the access token in the `Authorization` header of every GraphQL request. When a request fails with an unauthenticated error, refresh once, then retry the request.

## 10. Safety notes

- Never store the password on the phone. Only the refresh token is stored, and only in secure storage.
- Store only hashes of refresh tokens and email codes on the server.
- Rate limit `login`, `refreshSession`, `superLogin` and `superVerifyCode`.
- Revoke all of a user's sessions when their password changes, their account is deactivated, or the owner removes them.
- Show a notice in the app if the phone's biometrics changed, and ask for the password again. Some phones invalidate secure storage when new fingerprints are added, which is the safe behaviour.
- Use HTTPS everywhere, so tokens are never sent in clear text.

## 11. Test it

1. Log in as a normal user with a device ID. The response holds an access token and a refresh token.
2. Call `refreshSession` with that refresh token. A new pair comes back. Calling it again with the old refresh token fails, and the device session is revoked.
3. Call `mySessions`. The device is listed. Call `revokeSession`, then try `refreshSession`. It fails.
4. Deactivate a user, then try `refreshSession`. It fails.
5. On a real phone, log in, accept the biometric prompt, close the app, reopen it, and use the fingerprint, face or PIN. The app opens without the password.
6. Call `superLogin`. An email with a six-digit code arrives. `superVerifyCode` with the right code returns the token. A wrong code five times locks that code. An expired code fails.
