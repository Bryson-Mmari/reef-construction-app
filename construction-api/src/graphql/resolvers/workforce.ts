import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { withTx } from '../../lib/tenant.js';
import { page } from '../../lib/pagination.js';

const READERS = ['OWNER', 'ENGINEER', 'SUPERVISOR', 'ACCOUNTANT'];
const WRITERS = ['OWNER', 'ENGINEER'];

const employeeInput = z.object({
  employeeNo: z.string().min(1).max(30),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().max(200).optional().nullable(),
  position: z.string().max(100).optional().nullable(),
  hireDate: dateString.optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
  userId: z.string().uuid().optional().nullable(),
  basicSalary: moneyString.optional().nullable(),
  hourlyRate: moneyString.optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
});

const employeeUpdate = employeeInput.partial().extend({
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

const time = z.string().regex(/^\d{2}:\d{2}$/, 'use HH:MM');

const attendanceInput = z.object({
  employeeId: z.string().uuid(),
  projectId: z.string().uuid().optional().nullable(),
  date: dateString,
  checkIn: time.optional().nullable(),
  checkOut: time.optional().nullable(),
  hours: moneyString.optional().nullable(),
  overtimeHours: moneyString.optional().nullable(),
  source: z.enum(['MANUAL', 'MOBILE']).optional(),
});

const timesheetInput = z.object({
  employeeId: z.string().uuid(),
  periodStart: dateString,
  periodEnd: dateString,
  lines: z
    .array(
      z.object({
        date: dateString,
        projectId: z.string().uuid().optional().nullable(),
        costCodeId: z.string().uuid().optional().nullable(),
        hours: moneyString,
        overtimeHours: moneyString.optional().nullable(),
        description: z.string().max(500).optional().nullable(),
      })
    )
    .min(1)
    .max(100),
});

const listInput = z.object({
  employeeId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED']).optional().nullable(),
  from: dateString.optional().nullable(),
  to: dateString.optional().nullable(),
});

const idInput = z.object({ id: z.string().uuid() });

const reader = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!READERS.includes(user.role)) throw forbid();
  return user;
};

const writer = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!WRITERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

export const workforceResolvers = {
  Query: {
    employees: async (_: unknown, args: any, ctx: Context) => {
      const user = reader(ctx);
      const search = args?.search as string | undefined;
      return ctx.prisma.employee.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.status ? { status: args.status } : {}),
          ...(search
            ? {
                OR: [
                  { firstName: { contains: search, mode: 'insensitive' } },
                  { lastName: { contains: search, mode: 'insensitive' } },
                  { employeeNo: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
        ...page(args),
      });
    },

    attendance: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { employeeId, projectId, from, to } = parseInput(listInput, args ?? {});
      if (projectId) await loadProject(ctx, projectId);
      return ctx.prisma.attendance.findMany({
        where: {
          companyId: ctx.user!.companyId,
          ...(employeeId ? { employeeId } : {}),
          ...(projectId ? { projectId } : {}),
          ...(from || to
            ? {
                date: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(to) } : {}),
                },
              }
            : {}),
        },
        orderBy: { date: 'desc' },
        ...page(args),
      });
    },

    // The employee record linked to the signed-in person, if any.
    myEmployee: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      return ctx.prisma.employee.findFirst({
        where: { userId: user.userId, companyId: user.companyId },
      });
    },

    timesheets: async (_: unknown, args: any, ctx: Context) => {
      reader(ctx);
      const { employeeId, status } = parseInput(listInput, args ?? {});
      return ctx.prisma.timesheet.findMany({
        where: {
          companyId: ctx.user!.companyId,
          ...(employeeId ? { employeeId } : {}),
          ...(status ? { status } : {}),
        },
        orderBy: [{ periodStart: 'desc' }, { createdAt: 'desc' }],
        ...page(args),
      });
    },
  },

  Mutation: {
    createEmployee: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(employeeInput, input);

      for (const [field, id] of [
        ['branch', data.branchId],
        ['department', data.departmentId],
        ['user', data.userId],
      ] as const) {
        if (!id) continue;
        const found =
          field === 'branch'
            ? await ctx.prisma.branch.findFirst({ where: { id, companyId: user.companyId } })
            : field === 'department'
              ? await ctx.prisma.department.findFirst({ where: { id, companyId: user.companyId } })
              : await ctx.prisma.user.findFirst({ where: { id, companyId: user.companyId } });
        if (!found) throw new GraphQLError(`${field} not found`, { extensions: { code: 'NOT_FOUND' } });
      }

      try {
        return await ctx.prisma.employee.create({
          data: {
            companyId: user.companyId,
            employeeNo: data.employeeNo,
            firstName: data.firstName,
            lastName: data.lastName,
            phone: data.phone ?? null,
            email: data.email ?? null,
            position: data.position ?? null,
            hireDate: data.hireDate ? new Date(data.hireDate) : null,
            branchId: data.branchId ?? null,
            departmentId: data.departmentId ?? null,
            userId: data.userId ?? null,
            basicSalary: data.basicSalary ? toDecimal(data.basicSalary) : null,
            hourlyRate: data.hourlyRate ? toDecimal(data.hourlyRate) : null,
            currencyId: data.currencyId ?? null,
          },
        });
      } catch (e: any) {
        if (e?.code === 'P2002') {
          throw new GraphQLError('This employee number or login is already used', {
            extensions: { code: 'CONFLICT' },
          });
        }
        throw e;
      }
    },

    updateEmployee: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(employeeUpdate, input);
      const existing = await ctx.prisma.employee.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Employee not found', { extensions: { code: 'NOT_FOUND' } });

      return ctx.prisma.employee.update({
        where: { id },
        data: {
          ...(data.firstName ? { firstName: data.firstName } : {}),
          ...(data.lastName ? { lastName: data.lastName } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.position !== undefined ? { position: data.position } : {}),
          ...(data.hireDate !== undefined
            ? { hireDate: data.hireDate ? new Date(data.hireDate) : null }
            : {}),
          ...(data.branchId !== undefined ? { branchId: data.branchId } : {}),
          ...(data.departmentId !== undefined ? { departmentId: data.departmentId } : {}),
          ...(data.basicSalary !== undefined
            ? { basicSalary: data.basicSalary ? toDecimal(data.basicSalary) : null }
            : {}),
          ...(data.hourlyRate !== undefined
            ? { hourlyRate: data.hourlyRate ? toDecimal(data.hourlyRate) : null }
            : {}),
          ...(data.status ? { status: data.status } : {}),
        },
      });
    },

    recordAttendance: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = parseInput(attendanceInput, input);

      const employee = await ctx.prisma.employee.findFirst({
        where: { id: data.employeeId, companyId: user.companyId, status: 'ACTIVE' },
      });
      if (!employee) throw new GraphQLError('Employee not found', { extensions: { code: 'NOT_FOUND' } });

      // Managers record anyone. A worker may record only their own day.
      const isManager = WRITERS.includes(user.role);
      const isSelf = employee.userId === user.userId;
      if (!isManager && !isSelf) throw forbid();
      if (!isManager && isSelf) {
        const day = new Date(data.date);
        if (Number.isNaN(day.getTime())) {
          throw new GraphQLError('You can only record attendance for today or the past 14 days', { extensions: { code: 'BAD_REQUEST' } });
        }
        const today = new Date();
        const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
        const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const diffDays = Math.round((todayStart.getTime() - dayStart.getTime()) / 86400000);
        if (diffDays < 0 || diffDays > 14) {
          throw new GraphQLError('You can only record attendance for today or the past 14 days', { extensions: { code: 'BAD_REQUEST' } });
        }
      }
      if (data.projectId) await loadProject(ctx, data.projectId);

      const date = new Date(data.date);
      const hours = data.hours ? toDecimal(data.hours) : null;
      const overtime = data.overtimeHours ? toDecimal(data.overtimeHours) : toDecimal(0);

      // One record per person per day: a second entry corrects the first.
      return ctx.prisma.attendance.upsert({
        where: { employeeId_date: { employeeId: employee.id, date } },
        update: {
          projectId: data.projectId ?? null,
          checkIn: data.checkIn ?? null,
          checkOut: data.checkOut ?? null,
          hours,
          overtimeHours: overtime,
          source: data.source ?? 'MANUAL',
          recordedById: user.userId,
        },
        create: {
          companyId: user.companyId,
          employeeId: employee.id,
          projectId: data.projectId ?? null,
          date,
          checkIn: data.checkIn ?? null,
          checkOut: data.checkOut ?? null,
          hours,
          overtimeHours: overtime,
          source: data.source ?? 'MANUAL',
          recordedById: user.userId,
        },
      });
    },

    createTimesheet: async (_: unknown, { input }: any, ctx: Context) => {
      const user = writer(ctx);
      const data = parseInput(timesheetInput, input);

      const employee = await ctx.prisma.employee.findFirst({
        where: { id: data.employeeId, companyId: user.companyId, status: 'ACTIVE' },
      });
      if (!employee) throw new GraphQLError('Employee not found', { extensions: { code: 'NOT_FOUND' } });

      const start = new Date(data.periodStart);
      const end = new Date(data.periodEnd);
      if (start > end) throw new GraphQLError('The period end is before its start', { extensions: { code: 'BAD_REQUEST' } });

      for (const l of data.lines) {
        const d = new Date(l.date);
        if (d < start || d > end) throw new GraphQLError('A line is outside the period', { extensions: { code: 'BAD_REQUEST' } });
        if (l.projectId) await loadProject(ctx, l.projectId);
        if (l.costCodeId) {
          const c = await ctx.prisma.costCode.findFirst({
            where: { id: l.costCodeId, companyId: user.companyId },
          });
          if (!c) throw new GraphQLError('Cost code not found', { extensions: { code: 'NOT_FOUND' } });
        }
      }

      const totalHours = data.lines.reduce((s, l) => s.add(toDecimal(l.hours)), toDecimal(0));
      const overtimeHours = data.lines.reduce(
        (s, l) => s.add(toDecimal(l.overtimeHours ?? '0')),
        toDecimal(0)
      );

      return withTx(ctx, async (tx) => {
        try {
          return await tx.timesheet.create({
            data: {
              companyId: user.companyId,
              employeeId: employee.id,
              periodStart: start,
              periodEnd: end,
              totalHours,
              overtimeHours,
              lines: {
                create: data.lines.map((l) => ({
                  companyId: user.companyId,
                  date: new Date(l.date),
                  projectId: l.projectId ?? null,
                  costCodeId: l.costCodeId ?? null,
                  hours: toDecimal(l.hours),
                  overtimeHours: toDecimal(l.overtimeHours ?? '0'),
                  description: l.description ?? null,
                })),
              },
            },
          });
        } catch (e: any) {
          if (e?.code === 'P2002') {
            throw new GraphQLError('A timesheet already exists for this period', {
              extensions: { code: 'CONFLICT' },
            });
          }
          throw e;
        }
      });
    },

    submitTimesheet: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.timesheet.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Timesheet not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'DRAFT') throw new GraphQLError('This timesheet is not a draft', { extensions: { code: 'CONFLICT' } });
      return ctx.prisma.timesheet.update({
        where: { id },
        data: { status: 'SUBMITTED', submittedAt: new Date() },
      });
    },

    approveTimesheet: async (_: unknown, args: any, ctx: Context) => {
      const user = writer(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.timesheet.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Timesheet not found', { extensions: { code: 'NOT_FOUND' } });
      if (row.status !== 'SUBMITTED') {
        throw new GraphQLError('Only a submitted timesheet can be approved', { extensions: { code: 'CONFLICT' } });
      }
      return ctx.prisma.timesheet.update({
        where: { id },
        data: { status: 'APPROVED', approvedById: user.userId, approvedAt: new Date() },
      });
    },
  },

  Employee: {
    hireDate: (e: any) => isoDate(e.hireDate),
    basicSalary: (e: any) => e.basicSalary?.toString() ?? null,
    hourlyRate: (e: any) => e.hourlyRate?.toString() ?? null,
    createdAt: (e: any) => e.createdAt.toISOString(),
    user: (e: any, _: unknown, ctx: Context) =>
      e.userId ? ctx.prisma.user.findUnique({ where: { id: e.userId } }) : null,
    branch: (e: any, _: unknown, ctx: Context) =>
      e.branchId ? ctx.prisma.branch.findUnique({ where: { id: e.branchId } }) : null,
    department: (e: any, _: unknown, ctx: Context) =>
      e.departmentId ? ctx.prisma.department.findUnique({ where: { id: e.departmentId } }) : null,
  },

  Attendance: {
    date: (a: any) => isoDate(a.date),
    hours: (a: any) => a.hours?.toString() ?? null,
    overtimeHours: (a: any) => a.overtimeHours.toString(),
    createdAt: (a: any) => a.createdAt.toISOString(),
    employee: (a: any, _: unknown, ctx: Context) =>
      ctx.prisma.employee.findUniqueOrThrow({ where: { id: a.employeeId } }),
    project: (a: any, _: unknown, ctx: Context) =>
      a.projectId ? ctx.prisma.project.findUnique({ where: { id: a.projectId } }) : null,
  },

  Timesheet: {
    periodStart: (t: any) => isoDate(t.periodStart),
    periodEnd: (t: any) => isoDate(t.periodEnd),
    totalHours: (t: any) => t.totalHours.toString(),
    overtimeHours: (t: any) => t.overtimeHours.toString(),
    submittedAt: (t: any) => t.submittedAt?.toISOString() ?? null,
    approvedAt: (t: any) => t.approvedAt?.toISOString() ?? null,
    createdAt: (t: any) => t.createdAt.toISOString(),
    employee: (t: any, _: unknown, ctx: Context) =>
      ctx.prisma.employee.findUniqueOrThrow({ where: { id: t.employeeId } }),
    approvedBy: (t: any, _: unknown, ctx: Context) =>
      t.approvedById ? ctx.prisma.user.findUnique({ where: { id: t.approvedById } }) : null,
    lines: (t: any, _: unknown, ctx: Context) =>
      ctx.prisma.timesheetLine.findMany({ where: { timesheetId: t.id }, orderBy: { date: 'asc' } }),
  },

  TimesheetLine: {
    date: (l: any) => isoDate(l.date),
    hours: (l: any) => l.hours.toString(),
    overtimeHours: (l: any) => l.overtimeHours.toString(),
    project: (l: any, _: unknown, ctx: Context) =>
      l.projectId ? ctx.prisma.project.findUnique({ where: { id: l.projectId } }) : null,
    costCode: (l: any, _: unknown, ctx: Context) =>
      l.costCodeId ? ctx.prisma.costCode.findUnique({ where: { id: l.costCodeId } }) : null,
  },
};
