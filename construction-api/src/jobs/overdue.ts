import cron from 'node-cron';
import { prisma } from '../lib/prisma.js';
import { notify } from '../notifications/notify.js';
import { projectStaff } from '../notifications/audience.js';

// Finds overdue tasks, notifies once, and marks them delayed.
// Exported so it can also be run by hand: npm run job:overdue
export const runOverdueJob = async () => {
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
};

// Read notifications are kept 90 days, everything 180 days.
export const runNotificationCleanup = async () => {
  const d90 = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const d180 = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
  await prisma.notification.deleteMany({
    where: { OR: [{ readAt: { lt: d90 } }, { createdAt: { lt: d180 } }] },
  });
};

export const startOverdueJob = () => {
  // At minute 5 of every hour
  cron.schedule('5 * * * *', async () => {
    try {
      await runOverdueJob();
    } catch (err) {
      console.error('overdue job failed:', err);
    }
  });

  // Daily clean-up at 03:30
  cron.schedule('30 3 * * *', async () => {
    try {
      await runNotificationCleanup();
    } catch (err) {
      console.error('notification cleanup failed:', err);
    }
  });
};
