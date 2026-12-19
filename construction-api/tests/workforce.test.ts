import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
} from './helpers/factory.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Workforce Co');
  const other = await makeCompany('Other Workforce Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');
  await addMember(project.id, worker.user.id, 'WORKER');
  ctx = { company, other, owner, engineer, worker, otherOwner, project };
});

describe('workforce', () => {
  let employeeId = '';

  it('creates an employee and refuses duplicates', async () => {
    const res = await gql(
      `mutation($input: EmployeeInput!) {
        createEmployee(input: $input) { id employeeNo firstName status }
      }`,
      { input: { employeeNo: 'EMP-001', firstName: 'Juma', lastName: 'Mwangi', position: 'Mason' } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createEmployee.status).toBe('ACTIVE');
    employeeId = res.data!.createEmployee.id;

    const dup = await gql(
      `mutation($input: EmployeeInput!) { createEmployee(input: $input) { id } }`,
      { input: { employeeNo: 'EMP-001', firstName: 'Again', lastName: 'Person' } },
      ctx.owner
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');
  });

  it('a worker cannot create employees', async () => {
    const res = await gql(
      `mutation($input: EmployeeInput!) { createEmployee(input: $input) { id } }`,
      { input: { employeeNo: 'EMP-X', firstName: 'No', lastName: 'Way' } },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('records one attendance per day and corrects it', async () => {
    const first = await gql(
      `mutation($input: AttendanceInput!) {
        recordAttendance(input: $input) { id hours overtimeHours project { id } }
      }`,
      { input: { employeeId, projectId: ctx.project.id, date: '2027-02-01', hours: '8', overtimeHours: '2' } },
      ctx.engineer
    );
    expect(first.errors).toBeUndefined();
    expect(first.data!.recordAttendance.hours).toBe('8');
    const id = first.data!.recordAttendance.id;

    const second = await gql(
      `mutation($input: AttendanceInput!) { recordAttendance(input: $input) { id hours } }`,
      { input: { employeeId, date: '2027-02-01', hours: '7' } },
      ctx.engineer
    );
    expect(second.data!.recordAttendance.id).toBe(id);
    expect(second.data!.recordAttendance.hours).toBe('7');
  });

  it('refuses a project of another company', async () => {
    const outsiderProject = await makeProject(ctx.other.id, (await makeClient(ctx.other.id)).id);
    const res = await gql(
      `mutation($input: AttendanceInput!) { recordAttendance(input: $input) { id } }`,
      { input: { employeeId, projectId: outsiderProject.id, date: '2027-02-02' } },
      ctx.engineer
    );
    expect(res.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('builds a timesheet with totals, then submits and approves it', async () => {
    const res = await gql(
      `mutation($input: TimesheetInput!) {
        createTimesheet(input: $input) { id totalHours overtimeHours status }
      }`,
      {
        input: {
          employeeId,
          periodStart: '2027-02-01',
          periodEnd: '2027-02-07',
          lines: [
            { date: '2027-02-01', projectId: ctx.project.id, hours: '8', overtimeHours: '1' },
            { date: '2027-02-02', hours: '6' },
          ],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createTimesheet.totalHours).toBe('14');
    expect(res.data!.createTimesheet.overtimeHours).toBe('1');
    const id = res.data!.createTimesheet.id;

    const dup = await gql(
      `mutation($input: TimesheetInput!) { createTimesheet(input: $input) { id } }`,
      {
        input: {
          employeeId,
          periodStart: '2027-02-01',
          periodEnd: '2027-02-07',
          lines: [{ date: '2027-02-01', hours: '1' }],
        },
      },
      ctx.engineer
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');

    const early = await gql(`mutation($id: ID!) { approveTimesheet(id: $id) { id } }`, { id }, ctx.owner);
    expect(early.errors).toBeDefined();

    await gql(`mutation($id: ID!) { submitTimesheet(id: $id) { id } }`, { id }, ctx.engineer);
    const approved = await gql(
      `mutation($id: ID!) { approveTimesheet(id: $id) { status approvedBy { id } } }`,
      { id },
      ctx.owner
    );
    expect(approved.data!.approveTimesheet.status).toBe('APPROVED');
    expect(approved.data!.approveTimesheet.approvedBy.id).toBe(ctx.owner.user.id);
  });

  it('refuses a line outside the period', async () => {
    const res = await gql(
      `mutation($input: TimesheetInput!) { createTimesheet(input: $input) { id } }`,
      {
        input: {
          employeeId,
          periodStart: '2027-03-01',
          periodEnd: '2027-03-07',
          lines: [{ date: '2027-03-20', hours: '8' }],
        },
      },
      ctx.engineer
    );
    expect(res.errors).toBeDefined();
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { employees { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.employees).toHaveLength(0);
  });
});


describe('self attendance', () => {
  let selfEmployee = '';
  let otherEmployee = '';
  const today = new Date().toISOString().slice(0, 10);
  const record = (employeeId: string, day: string, caller: any) =>
    gql(
      `mutation($input: AttendanceInput!) { recordAttendance(input: $input) { id hours } }`,
      { input: { employeeId, date: day, hours: '8' } },
      caller
    );

  it('links an employee to a worker login', async () => {
    const mine = await gql(
      `mutation($input: EmployeeInput!) { createEmployee(input: $input) { id } }`,
      { input: { employeeNo: 'EMP-SELF', firstName: 'Self', lastName: 'Worker', userId: ctx.worker.user.id } },
      ctx.owner
    );
    expect(mine.errors).toBeUndefined();
    selfEmployee = mine.data!.createEmployee.id;

    const other = await gql(
      `mutation($input: EmployeeInput!) { createEmployee(input: $input) { id } }`,
      { input: { employeeNo: 'EMP-OTHER', firstName: 'Other', lastName: 'Worker' } },
      ctx.owner
    );
    otherEmployee = other.data!.createEmployee.id;

    const me = await gql(`query { myEmployee { id employeeNo } }`, {}, ctx.worker);
    expect(me.data!.myEmployee.id).toBe(selfEmployee);
  });

  it('a worker records their own day, today only', async () => {
    expect((await record(selfEmployee, today, ctx.worker)).errors).toBeUndefined();

    const past = await record(selfEmployee, '2020-01-01', ctx.worker);
    expect(past.errors?.[0].message).toContain('today');
  });

  it('a worker cannot record for someone else', async () => {
    const res = await record(otherEmployee, today, ctx.worker);
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('a manager can record for anyone on any date', async () => {
    const res = await record(selfEmployee, '2020-01-01', ctx.owner);
    expect(res.errors).toBeUndefined();
  });
});
