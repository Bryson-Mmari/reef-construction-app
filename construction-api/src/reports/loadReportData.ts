import { GraphQLError } from 'graphql';
import { prisma } from '../lib/prisma.js';
import { Context } from '../context.js';
import { loadProject } from '../lib/projectAccess.js';
import { toDecimal } from '../lib/money.js';

export type ReportOptions = {
  from?: Date;
  to?: Date;
};

export const STAFF_ROLES = ['OWNER', 'ENGINEER', 'ACCOUNTANT', 'SUPERVISOR'];

export const loadReportData = async (
  ctx: Context,
  projectId: string,
  opts: ReportOptions
) => {
  if (!ctx.user) throw new GraphQLError('Please log in');
  const project = await loadProject(ctx, projectId);

  const role = ctx.user.role;
  const isStaff = STAFF_ROLES.includes(role);
  const canSeeMoney = ['OWNER', 'ENGINEER', 'ACCOUNTANT'].includes(role);

  const [company, client, stages, members] = await Promise.all([
    prisma.company.findUniqueOrThrow({ where: { id: project.companyId } }),
    prisma.client.findUniqueOrThrow({ where: { id: project.clientId } }),
    prisma.stage.findMany({
      where: { projectId: project.id },
      orderBy: { position: 'asc' },
      include: {
        tasks: {
          orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
          include: {
            assignee: { select: { firstName: true, lastName: true } },
          },
        },
      },
    }),
    prisma.projectMember.count({ where: { projectId: project.id } }),
  ]);

  // Approved reports only for clients. Staff see everything in the range.
  const dateFilter = {
    ...(opts.from ? { gte: opts.from } : {}),
    ...(opts.to ? { lte: opts.to } : {}),
  };
  const reports = await prisma.progressReport.findMany({
    where: {
      projectId: project.id,
      ...(isStaff ? { status: { not: 'REJECTED' } } : { status: 'APPROVED' }),
      ...(Object.keys(dateFilter).length ? { capturedAt: dateFilter } : {}),
    },
    orderBy: { capturedAt: 'asc' },
    take: 200,
    include: {
      author: { select: { firstName: true, lastName: true } },
      task: { select: { title: true } },
      media: {
        where: { type: 'PHOTO' },
        take: 4,
        orderBy: { capturedAt: 'asc' },
      },
    },
  });

  let budget: null | {
    total: string;
    planned: string;
    spent: string;
    remaining: string;
    lines: { category: string; planned: string; spent: string }[];
  } = null;

  if (canSeeMoney) {
    const lines = await prisma.budgetLine.findMany({
      where: { projectId: project.id },
      include: { expenses: { select: { amount: true } } },
    });
    const rows = lines.map((l) => ({
      category: l.category,
      planned: l.plannedAmount,
      spent: l.expenses.reduce((s, e) => s.add(e.amount), toDecimal(0)),
    }));
    const planned = rows.reduce((s, r) => s.add(r.planned), toDecimal(0));
    const spent = rows.reduce((s, r) => s.add(r.spent), toDecimal(0));
    budget = {
      total: project.totalBudget.toString(),
      planned: planned.toString(),
      spent: spent.toString(),
      remaining: project.totalBudget.sub(spent).toString(),
      lines: rows.map((r) => ({
        category: r.category,
        planned: r.planned.toString(),
        spent: r.spent.toString(),
      })),
    };
  }

  const taskList = stages.flatMap((s) => s.tasks);
  const progress = taskList.length
    ? Math.round(
        taskList.reduce((s, t) => s + t.progressPercent, 0) / taskList.length
      )
    : 0;

  return {
    company,
    client,
    project,
    stages,
    reports,
    budget,
    progress,
    members,
    isStaff,
    canSeeMoney,
    range: { from: opts.from ?? null, to: opts.to ?? null },
    madeAt: new Date(),
  };
};
