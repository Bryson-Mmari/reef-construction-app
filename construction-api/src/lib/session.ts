import { PrismaClient } from '@prisma/client';
import {
  signToken,
  newRefreshToken,
  hashRefreshToken,
  REFRESH_DAYS,
} from './auth.js';

type SessionUser = {
  id: string;
  companyId: string;
  role: string;
  companyWideAccess: boolean;
};

// Every login method uses this helper so a user gets one access token and one
// refresh token per device. Older refresh tokens for the same device are
// retired, which keeps a lost phone easy to revoke.
export const issueSession = async (
  prisma: PrismaClient,
  user: SessionUser,
  device: { deviceId: string; deviceName?: string | null }
) => {
  const refreshToken = newRefreshToken();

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
