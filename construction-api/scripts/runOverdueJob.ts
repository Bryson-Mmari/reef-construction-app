import 'dotenv/config';
import { runOverdueJob } from '../src/jobs/overdue.js';
import { prisma } from '../src/lib/prisma.js';

try {
  await runOverdueJob();
  console.log('Overdue job finished.');
} catch (err) {
  console.error('Overdue job failed:', err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
