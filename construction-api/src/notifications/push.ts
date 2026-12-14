import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { prisma } from '../lib/prisma.js';

let ready = false;

const init = () => {
  if (ready) return true;
  if (process.env.PUSH_ENABLED !== 'true') return false;

  // Hosts without secret files can pass the whole JSON as an env variable.
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const path = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw && (!path || !fs.existsSync(path))) {
    console.warn('Push disabled: Firebase service account not configured');
    return false;
  }

  initializeApp({
    credential: cert(
      raw
        ? JSON.parse(raw)
        : JSON.parse(fs.readFileSync(path as string, 'utf8'))
    ),
  });
  ready = true;
  return true;
};

export type PushMessage = {
  title: string;
  body: string;
  data: Record<string, string>; // all values must be strings
};

// Sends to all of the user's devices and removes dead tokens
export const sendPush = async (userIds: string[], msg: PushMessage) => {
  if (userIds.length === 0 || !init()) return;

  const devices = await prisma.deviceToken.findMany({
    where: { userId: { in: userIds } },
    select: { id: true, token: true },
  });
  if (devices.length === 0) return;

  // Firebase accepts up to 500 tokens per call
  for (let i = 0; i < devices.length; i += 500) {
    const batch = devices.slice(i, i + 500);
    const res = await getMessaging().sendEachForMulticast({
      tokens: batch.map((d) => d.token),
      notification: { title: msg.title, body: msg.body },
      data: msg.data,
      android: { priority: 'high' },
    });

    const dead: string[] = [];
    res.responses.forEach((r, idx) => {
      const code = r.error?.code;
      if (
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token'
      ) {
        dead.push(batch[idx].id);
      }
    });
    if (dead.length > 0) {
      await prisma.deviceToken.deleteMany({ where: { id: { in: dead } } });
    }
  }
};
