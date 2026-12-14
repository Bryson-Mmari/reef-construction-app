# Notifications Guide

This guide adds notifications to the API. Each important event creates a saved notification inside the app, and also sends a push message to the person's phones through Firebase Cloud Messaging. SMS and email can be added later through the same sending layer. It builds on the earlier guides.

## 1. How it works

- Something happens, for example a worker submits a report. The code calls one function, `notify`, with the people to inform, a type, a short title and body, and a link target.
- `notify` saves one row per person in the database. This is the in-app list, with an unread count, and it works even when push messages fail.
- Then `notify` sends a push message to each of the person's registered phones. Phones are registered by the app, one token per device.
- Dead tokens, for example after an app is uninstalled, are removed automatically when Firebase reports them as invalid.
- Each user can turn notification types on or off. Muted types are still saved in the in-app list, but no push message is sent.
- Sending runs after the main action has succeeded, and a failure in sending never makes the main action fail.

## 2. Events that create notifications

| Event | Who is told |
| --- | --- |
| A task is assigned to a worker | The worker |
| A report is submitted | Supervisors and engineers of the project |
| An unverified report is submitted | Same people, with a warning in the text |
| A report is approved or rejected | The worker who wrote it |
| A document is sent for signing | The client users of the project |
| A document is signed or rejected | Engineers and owners of the project |
| A project moves to a new phase | All members and the client users |
| A task is overdue | The assignee and the project's supervisors |
| An invitation is accepted | The person who created it |
| A budget line goes over its planned amount | Accountants and engineers of the project |

## 3. Schema changes

```prisma
enum NotificationType {
  TASK_ASSIGNED
  REPORT_SUBMITTED
  REPORT_UNVERIFIED
  REPORT_REVIEWED
  DOCUMENT_SENT
  DOCUMENT_SIGNED
  DOCUMENT_REJECTED
  PHASE_CHANGED
  TASK_OVERDUE
  INVITE_ACCEPTED
  BUDGET_EXCEEDED
}

model Notification {
  id         String           @id @default(uuid())
  companyId  String
  userId     String
  type       NotificationType
  title      String
  body       String
  projectId  String?
  targetType String?          // Task, Report, Document, Project
  targetId   String?
  readAt     DateTime?
  createdAt  DateTime         @default(now())

  user       User             @relation(fields: [userId], references: [id])

  @@index([userId, readAt])
  @@index([userId, createdAt])
  @@index([companyId])
}

model DeviceToken {
  id         String   @id @default(uuid())
  userId     String
  companyId  String
  deviceId   String   // the same device ID used for login sessions
  token      String   @unique // Firebase registration token
  platform   String   // android or ios
  createdAt  DateTime @default(now())
  lastSeenAt DateTime @default(now())

  user       User     @relation(fields: [userId], references: [id])

  @@unique([userId, deviceId])
  @@index([userId])
}

model NotificationPreference {
  id      String           @id @default(uuid())
  userId  String
  type    NotificationType
  push    Boolean          @default(true)

  user    User             @relation(fields: [userId], references: [id])

  @@unique([userId, type])
}
```

Add the relation lines to `User`.

```prisma
model User {
  // existing fields stay the same
  notifications           Notification[]
  deviceTokens            DeviceToken[]
  notificationPreferences NotificationPreference[]
}
```

The task model also needs a marker so the overdue job does not notify twice.

```prisma
model Task {
  // existing fields stay the same
  overdueNotifiedAt DateTime?
}
```

Run the migration.

```bash
npx prisma migrate dev --name notifications
```

## 4. Firebase setup

Push messages to Android and iOS go through Firebase Cloud Messaging, which is free.

1. Create a project in the Firebase console and add your Android app, and your iOS app when ready.
2. In Project settings, open Service accounts, and generate a new private key. A JSON file downloads.
3. Save the file on the server, outside the code folder, for example `secrets/firebase-service-account.json`, and add the folder to `.gitignore`. Never commit this file.

```text
secrets
```

4. Install the admin library.

```bash
npm install firebase-admin
```

5. Add the path to `.env`.

```bash
FIREBASE_SERVICE_ACCOUNT="./secrets/firebase-service-account.json"
PUSH_ENABLED="true"
```

While you are developing without Firebase, set `PUSH_ENABLED` to false. Notifications are still saved in the database and the in-app list works, and the push step is skipped with a short log line.

## 5. The push sender

Create `src/notifications/push.ts`.

```ts
import fs from 'fs';
import admin from 'firebase-admin';
import { prisma } from '../lib/prisma.js';

let ready = false;

const init = () => {
  if (ready) return true;
  if (process.env.PUSH_ENABLED !== 'true') return false;
  const path = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!path || !fs.existsSync(path)) {
    console.warn('Push disabled: Firebase service account file not found');
    return false;
  }
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(fs.readFileSync(path, 'utf8'))),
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
    const res = await admin.messaging().sendEachForMulticast({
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
```

## 6. The notify function

Create `src/notifications/notify.ts`. This is the one function the rest of the code calls.

```ts
import { NotificationType } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { sendPush } from './push.js';

export type NotifyInput = {
  companyId: string;
  userIds: string[];          // who to tell
  excludeUserId?: string;     // usually the person who did the action
  type: NotificationType;
  title: string;
  body: string;
  projectId?: string;
  targetType?: 'Task' | 'Report' | 'Document' | 'Project' | 'Budget';
  targetId?: string;
};

export const notify = async (input: NotifyInput) => {
  try {
    const ids = [...new Set(input.userIds)].filter((id) => id !== input.excludeUserId);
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

// Calls notify without waiting, so the user's request returns faster
export const notifyLater = (input: NotifyInput) => {
  void notify(input);
};
```

## 7. Who to tell: audience helpers

Create `src/notifications/audience.ts`. These functions find the right people for a project.

```ts
import { prisma } from '../lib/prisma.js';

// Members of the project with one of the given roles
export const projectStaff = async (
  projectId: string,
  roles: string[]
): Promise<string[]> => {
  const rows = await prisma.projectMember.findMany({
    where: { projectId, role: { in: roles as any } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
};

// Owners always get project news for their company
export const companyOwners = async (companyId: string): Promise<string[]> => {
  const rows = await prisma.user.findMany({
    where: { companyId, role: 'OWNER', isActive: true },
    select: { id: true },
  });
  return rows.map((r) => r.id);
};

// Company-wide accountants also hear about money events on any project
export const companyWideAccountants = async (companyId: string): Promise<string[]> => {
  const rows = await prisma.user.findMany({
    where: { companyId, role: 'ACCOUNTANT', companyWideAccess: true, isActive: true },
    select: { id: true },
  });
  return rows.map((r) => r.id);
};

// Client users linked to the project's client
export const projectClientUsers = async (
  projectId: string
): Promise<string[]> => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { clientId: true },
  });
  if (!project) return [];
  const links = await prisma.clientUser.findMany({
    where: { clientId: project.clientId, isActive: true },
    select: { userId: true },
  });
  return links.map((l) => l.userId);
};
```

## 8. Add the triggers

Each trigger goes at the end of the existing resolver, after the main work has succeeded. Use `notifyLater`, so the response is not delayed.

### 8.1 Task assigned

In `createTask` and `assignTask`, after saving.

```ts
if (task.assigneeId) {
  notifyLater({
    companyId: project.companyId,
    userIds: [task.assigneeId],
    excludeUserId: user.userId,
    type: 'TASK_ASSIGNED',
    title: 'New task',
    body: `${task.title} in ${project.name}`,
    projectId: project.id,
    targetType: 'Task',
    targetId: task.id,
  });
}
```

In `assignTask`, use the project loaded earlier in the function.

### 8.2 Report submitted

In `submitReport`, after the transaction returns the report.

```ts
const report = await ctx.prisma.$transaction(/* as before */);

const reviewers = [
  ...(await projectStaff(project.id, ['SUPERVISOR', 'ENGINEER'])),
  ...(await companyOwners(project.companyId)),
];
const warn = !report.locationVerified;
notifyLater({
  companyId: project.companyId,
  userIds: reviewers,
  excludeUserId: user.userId,
  type: warn ? 'REPORT_UNVERIFIED' : 'REPORT_SUBMITTED',
  title: warn ? 'Report needs a closer look' : 'New progress report',
  body: warn
    ? `${task.title} in ${project.name}: location could not be verified`
    : `${task.title} in ${project.name}`,
  projectId: project.id,
  targetType: 'Report',
  targetId: report.id,
});

return report;
```

In the duplicate case at the top of `submitReport`, where an earlier report is returned, send nothing, since the first submission already notified.

### 8.3 Report reviewed

In `reviewReport`, after the transaction.

```ts
notifyLater({
  companyId: report.companyId,
  userIds: [report.authorId],
  excludeUserId: user.userId,
  type: 'REPORT_REVIEWED',
  title: approve ? 'Report approved' : 'Report rejected',
  body: note?.trim() ? note.trim().slice(0, 140) : 'Open the report to see details',
  projectId: report.projectId,
  targetType: 'Report',
  targetId: report.id,
});
```

### 8.4 Documents

In `changeDocumentStatus`, after the update, build the message by status.

```ts
if (status === 'SENT') {
  notifyLater({
    companyId: project.companyId,
    userIds: await projectClientUsers(project.id),
    type: 'DOCUMENT_SENT',
    title: 'A document needs your signature',
    body: `${doc.title} for ${project.name}`,
    projectId: project.id,
    targetType: 'Document',
    targetId: doc.id,
  });
}

if (status === 'SIGNED' || status === 'REJECTED') {
  notifyLater({
    companyId: project.companyId,
    userIds: [
      ...(await projectStaff(project.id, ['ENGINEER'])),
      ...(await companyOwners(project.companyId)),
    ],
    excludeUserId: user.userId,
    type: status === 'SIGNED' ? 'DOCUMENT_SIGNED' : 'DOCUMENT_REJECTED',
    title: status === 'SIGNED' ? 'Document signed' : 'Document rejected',
    body: `${doc.title} for ${project.name}`,
    projectId: project.id,
    targetType: 'Document',
    targetId: doc.id,
  });
}
```

### 8.5 Phase changed

In `changeProjectPhase`, after the update.

```ts
const audience = [
  ...(await ctx.prisma.projectMember
    .findMany({ where: { projectId: project.id }, select: { userId: true } })
    .then((rows) => rows.map((r) => r.userId))),
  ...(await projectClientUsers(project.id)),
  ...(await companyOwners(project.companyId)),
];
notifyLater({
  companyId: project.companyId,
  userIds: audience,
  excludeUserId: user.userId,
  type: 'PHASE_CHANGED',
  title: `${project.name} moved to ${phase.toLowerCase()}`,
  body: 'Open the project to see what is next',
  projectId: project.id,
  targetType: 'Project',
  targetId: project.id,
});
```

In that resolver, read `user` from `requireUser(ctx)` as well.

### 8.6 Invitation accepted

In `joinWithCode` and `acceptInvitation`, after the transaction.

```ts
notifyLater({
  companyId: invite.companyId,
  userIds: [invite.createdById],
  type: 'INVITE_ACCEPTED',
  title: 'Invitation accepted',
  body: `${firstName} joined as ${invite.role.toLowerCase()}`,
  projectId: invite.projectId ?? undefined,
});
```

Use the new user's first name, taken from the created user in the transaction.

### 8.7 Budget exceeded

In `addExpense`, after saving, compare the line's spending to its plan.

```ts
if (input.budgetLineId) {
  const line = await ctx.prisma.budgetLine.findUnique({
    where: { id: input.budgetLineId },
    include: { expenses: { select: { amount: true } } },
  });
  if (line) {
    const spent = line.expenses.reduce((s, x) => s.add(x.amount), toDecimal(0));
    const before = spent.sub(e.amount);
    // Notify only at the moment the line crosses its plan, not on every expense after
    if (spent.gt(line.plannedAmount) && before.lte(line.plannedAmount)) {
      notifyLater({
        companyId: project.companyId,
        userIds: [
          ...(await projectStaff(project.id, ['ENGINEER', 'ACCOUNTANT'])),
          ...(await companyOwners(project.companyId)),
          ...(await companyWideAccountants(project.companyId)),
        ],
        excludeUserId: user.userId,
        type: 'BUDGET_EXCEEDED',
        title: 'Budget line is over its plan',
        body: `${line.category} in ${project.name}`,
        projectId: project.id,
        targetType: 'Budget',
        targetId: line.id,
      });
    }
  }
}
```

## 9. Overdue task reminders

A small job runs every hour, finds tasks past their due date that are not done, and notifies the assignee and the supervisors once. Install a scheduler.

```bash
npm install node-cron
npm install -D @types/node-cron
```

Create `src/jobs/overdue.ts`.

```ts
import cron from 'node-cron';
import { prisma } from '../lib/prisma.js';
import { notify } from '../notifications/notify.js';
import { projectStaff } from '../notifications/audience.js';

export const startOverdueJob = () => {
  // At minute 5 of every hour
  cron.schedule('5 * * * *', async () => {
    try {
      const tasks = await prisma.task.findMany({
        where: {
          dueDate: { lt: new Date() },
          status: { in: ['NOT_STARTED', 'IN_PROGRESS'] },
          overdueNotifiedAt: null,
        },
        include: { stage: { include: { project: true } } },
        take: 200,
      });

      for (const t of tasks) {
        const project = t.stage.project;
        const supervisors = await projectStaff(project.id, ['SUPERVISOR']);
        await notify({
          companyId: t.companyId,
          userIds: [...(t.assigneeId ? [t.assigneeId] : []), ...supervisors],
          type: 'TASK_OVERDUE',
          title: 'Task is overdue',
          body: `${t.title} in ${project.name}`,
          projectId: project.id,
          targetType: 'Task',
          targetId: t.id,
        });
        await prisma.task.update({
          where: { id: t.id },
          data: { overdueNotifiedAt: new Date(), status: 'DELAYED' },
        });
      }
    } catch (err) {
      console.error('overdue job failed:', err);
    }
  });
};
```

Start it in `src/index.ts`, after the server starts listening.

```ts
import { startOverdueJob } from './jobs/overdue.js';

app.listen(port, () => {
  console.log(`API ready at http://localhost:${port}/graphql`);
  startOverdueJob();
});
```

If you later run more than one copy of the API, move this job to a single worker process, so each reminder is sent once. The `overdueNotifiedAt` marker already protects against most duplicates.

The job runs on the server's clock. Set the server time zone to Africa/Dar\_es\_Salaam, or store everything in UTC, which is the default for Prisma, and compare in UTC as the code above does.

## 10. GraphQL types and resolvers

Add to the type definitions.

```ts
enum NotificationType {
  TASK_ASSIGNED REPORT_SUBMITTED REPORT_UNVERIFIED REPORT_REVIEWED
  DOCUMENT_SENT DOCUMENT_SIGNED DOCUMENT_REJECTED PHASE_CHANGED
  TASK_OVERDUE INVITE_ACCEPTED BUDGET_EXCEEDED
}

type Notification {
  id: ID!
  type: NotificationType!
  title: String!
  body: String!
  projectId: ID
  targetType: String
  targetId: String
  readAt: String
  createdAt: String!
}

type NotificationPage {
  items: [Notification!]!
  unreadCount: Int!
}

type NotificationSetting {
  type: NotificationType!
  push: Boolean!
}

extend type Query {
  notifications(unreadOnly: Boolean, skip: Int, take: Int): NotificationPage!
  unreadCount: Int!
  notificationSettings: [NotificationSetting!]!
}

extend type Mutation {
  registerDevice(deviceId: String!, token: String!, platform: String!): Boolean!
  unregisterDevice(deviceId: String!): Boolean!
  markNotificationRead(id: ID!): Boolean!
  markAllNotificationsRead: Boolean!
  setNotificationSetting(type: NotificationType!, push: Boolean!): NotificationSetting!
}
```

Create `src/graphql/resolvers/notifications.ts`.

```ts
import { Context } from '../../context.js';
import { requireUser } from '../../abilities/guard.js';

const ALL_TYPES = [
  'TASK_ASSIGNED', 'REPORT_SUBMITTED', 'REPORT_UNVERIFIED', 'REPORT_REVIEWED',
  'DOCUMENT_SENT', 'DOCUMENT_SIGNED', 'DOCUMENT_REJECTED', 'PHASE_CHANGED',
  'TASK_OVERDUE', 'INVITE_ACCEPTED', 'BUDGET_EXCEEDED',
] as const;

const shape = (n: any) => ({
  ...n,
  readAt: n.readAt?.toISOString() ?? null,
  createdAt: n.createdAt.toISOString(),
});

export const notificationResolvers = {
  Query: {
    notifications: async (_: unknown, { unreadOnly, skip = 0, take = 30 }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const where = {
        userId: user.userId,
        companyId: user.companyId,
        ...(unreadOnly ? { readAt: null } : {}),
      };
      const [items, unreadCount] = await Promise.all([
        ctx.prisma.notification.findMany({
          where, orderBy: { createdAt: 'desc' }, skip, take: Math.min(take, 100),
        }),
        ctx.prisma.notification.count({
          where: { userId: user.userId, companyId: user.companyId, readAt: null },
        }),
      ]);
      return { items: items.map(shape), unreadCount };
    },

    unreadCount: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      return ctx.prisma.notification.count({
        where: { userId: user.userId, companyId: user.companyId, readAt: null },
      });
    },

    notificationSettings: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      const saved = await ctx.prisma.notificationPreference.findMany({
        where: { userId: user.userId },
      });
      const map = new Map(saved.map((s) => [s.type, s.push]));
      return ALL_TYPES.map((type) => ({ type, push: map.get(type) ?? true }));
    },
  },

  Mutation: {
    registerDevice: async (_: unknown, { deviceId, token, platform }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      // A token belongs to one device. If it moved to another user, take it over.
      await ctx.prisma.deviceToken.deleteMany({ where: { token } });
      await ctx.prisma.deviceToken.upsert({
        where: { userId_deviceId: { userId: user.userId, deviceId } },
        update: { token, platform, lastSeenAt: new Date() },
        create: {
          userId: user.userId, companyId: user.companyId,
          deviceId, token, platform,
        },
      });
      return true;
    },

    unregisterDevice: async (_: unknown, { deviceId }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      await ctx.prisma.deviceToken.deleteMany({
        where: { userId: user.userId, deviceId },
      });
      return true;
    },

    markNotificationRead: async (_: unknown, { id }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const r = await ctx.prisma.notification.updateMany({
        where: { id, userId: user.userId, readAt: null },
        data: { readAt: new Date() },
      });
      return r.count > 0;
    },

    markAllNotificationsRead: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      await ctx.prisma.notification.updateMany({
        where: { userId: user.userId, readAt: null },
        data: { readAt: new Date() },
      });
      return true;
    },

    setNotificationSetting: async (_: unknown, { type, push }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const row = await ctx.prisma.notificationPreference.upsert({
        where: { userId_type: { userId: user.userId, type } },
        update: { push },
        create: { userId: user.userId, type, push },
      });
      return { type: row.type, push: row.push };
    },
  },
};
```

Merge them into `src/graphql/resolvers/index.ts` with the others.

```ts
import { notificationResolvers } from './notifications.js';

// in Query
...notificationResolvers.Query,

// in Mutation
...notificationResolvers.Mutation,
```

Call `unregisterDevice` from the `logout` and `logoutAllDevices` flows, and delete all of a user's device tokens when an account is deactivated, so a former employee's phone stops receiving project news.

## 11. Clean old notifications

In the same scheduler file, add a daily clean-up so the table does not grow forever. This removes read notifications older than 90 days and any notification older than 180 days.

```ts
cron.schedule('30 3 * * *', async () => {
  const d90 = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const d180 = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
  await prisma.notification.deleteMany({
    where: { OR: [{ readAt: { lt: d90 } }, { createdAt: { lt: d180 } }] },
  });
});
```

## 12. The Flutter side

The app does these steps. They are built with the Flutter screens later, and are listed here so the backend matches.

1. Add `firebase_core` and `firebase_messaging` to the app, and the Firebase config files from the console.
2. After login, ask for notification permission, which Android 13 and iOS require.
3. Read the Firebase token with `FirebaseMessaging.instance.getToken()` and call `registerDevice` with the device ID, token and platform. Call it again whenever the token refreshes, through `onTokenRefresh`.
4. When a push arrives while the app is open, show a small banner and refresh the unread count. When the user taps a push while the app is closed or in the background, read `targetType` and `targetId` from the message data and open that task, report, document or project.
5. Show a bell icon with the unread count, using the `unreadCount` query, and a list screen using `notifications`.
6. In settings, list `notificationSettings` as switches, which call `setNotificationSetting`.
7. On logout, call `unregisterDevice`.

## 13. Later: SMS and email

The `notify` function is the only place that decides who gets what. To add SMS through a bulk SMS provider, or email through the mail helper already used for super admin codes, add a sender next to `sendPush` and call it from `notify` based on a per-user channel preference. Nothing in the triggers needs to change. For workers on basic phones, SMS for new task assignments is likely the most useful channel.

## 14. Safety notes

- `notify` always checks that recipients belong to the same company, so a bug in a trigger can never alert someone in another company.
- Push messages show on locked screens. Keep titles and bodies short and free of amounts, so private budget numbers never appear on a lock screen.
- Never put secrets, tokens or file addresses in the push data. It carries only identifiers.
- Keep the Firebase service account file private and rotate it if it ever leaks.
- Muting a type affects only push messages. The in-app list is the complete record.

## 15. Test it

Test first with `PUSH_ENABLED` set to false, then with Firebase on a real phone.

1. As an engineer, assign a task to a worker. The worker's `notifications` query shows a TASK\_ASSIGNED item, and `unreadCount` is 1.
2. As the worker, submit a report. The supervisors and engineer of that project get a report notification, and the worker gets none.
3. Submit a report far from the site. The notification type is REPORT\_UNVERIFIED, with the warning text.
4. As the supervisor, approve the report with a note. The worker gets a REPORT\_REVIEWED item.
5. Send a contract for signing. The client users of the project get a DOCUMENT\_SENT item. Sign it as the client, and the engineers and owner get DOCUMENT\_SIGNED.
6. Call `markNotificationRead` for one item, then `markAllNotificationsRead`. The unread count drops to zero.
7. Call `setNotificationSetting` to turn off REPORT\_SUBMITTED push. A new report still appears in the list, but no push is sent.
8. Create a task due in the past and wait for the job at minute 5 of the hour, or run the job function once by hand. The assignee and supervisors get a TASK\_OVERDUE item, the task becomes DELAYED, and no second reminder arrives later.
9. Log in as a user in another company. Their list never shows any of these items.
10. With Firebase on, register a real device and repeat step 1. The phone receives the push, and tapping it opens the task.

## 16. What is left on the backend

1. PDF progress reports for clients and the company.
2. Rate limiting and security headers across the API.
3. Automated tests for permissions and the location check.
4. Deployment: a server, a managed PostgreSQL with PostGIS, HTTPS, backups and logging.
