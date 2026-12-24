import { NotificationType } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { enqueueLater } from '../lib/outbox.js';
import { sendPush } from './push.js';

export type NotifyInput = {
  companyId: string;
  userIds: string[]; // who to tell
  excludeUserId?: string; // usually the person who did the action
  type: NotificationType;
  title: string;
  body: string;
  projectId?: string;
  targetType?: 'Task' | 'Report' | 'Document' | 'Project' | 'Budget' | 'HseIncident' | 'ComplianceEvidence';
  targetId?: string;
};

export const notify = async (input: NotifyInput) => {
  try {
    const ids = [...new Set(input.userIds)].filter(
      (id) => id !== input.excludeUserId
    );
    if (ids.length === 0) return;

    // Only active users from the same company, never anyone else
    const users = await prisma.user.findMany({
      where: { id: { in: ids }, companyId: input.companyId, isActive: true },
      select: { id: true },
    });
    const valid = users.map((u) => u.id);
    if (valid.length === 0) return;

    await prisma.notification.createMany({
      data: valid.map((userId) => ({
        companyId: input.companyId,
        userId,
        type: input.type,
        title: input.title,
        body: input.body,
        projectId: input.projectId ?? null,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
      })),
    });

    // Skip push for people who muted this type
    const muted = await prisma.notificationPreference.findMany({
      where: { userId: { in: valid }, type: input.type, push: false },
      select: { userId: true },
    });
    const mutedIds = new Set(muted.map((m) => m.userId));
    const pushTo = valid.filter((id) => !mutedIds.has(id));

    await sendPush(pushTo, {
      title: input.title,
      body: input.body,
      data: {
        type: input.type,
        projectId: input.projectId ?? '',
        targetType: input.targetType ?? '',
        targetId: input.targetId ?? '',
      },
    });
  } catch (err) {
    // A notification problem must never break the main action
    console.error('notify failed:', err);
  }
};

// Queues the notification in the outbox; the worker delivers it, so a
// failed push is retried and several API instances do not duplicate it.
export const notifyLater = (input: NotifyInput) => {
  enqueueLater('NOTIFY', input, input.companyId);
};
