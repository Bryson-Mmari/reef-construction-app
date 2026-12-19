import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeProject,
  makeClient,
  addMember,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { toDecimal } from '../src/lib/money.js';

let ctx: any;
let employeeId = '';

beforeAll(async () => {
  const company = await makeCompany('Payroll Co');
  const other = await makeCompany('Other Payroll Co');
  const owner = await makeUser(company.id, 'OWNER');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');

  await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Payroll HQ', code: 'HQ' },
  });
  const year = await prisma.fiscalYear.create({
    data: {
      companyId: company.id,
      name: '2027',
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
    },
  });
  await prisma.accountingPeriod.create({
    data: {
      companyId: company.id,
      fiscalYearId: year.id,
      number: 1,
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
    },
  });
  await prisma.currency.create({
    data: { companyId: company.id, code: 'TZS', name: 'Tanzanian Shilling', isBase: true },
  });
  ctx = { company, other, owner, accountant, engineer, otherOwner, project };

  const emp = await gql(
    `mutation($input: EmployeeInput!) { createEmployee(input: $input) { id } }`,
    { input: { employeeNo: 'E-1', firstName: 'Asha', lastName: 'Juma', hourlyRate: '1000' } },
    owner
  );
  employeeId = emp.data!.createEmployee.id;

  const ts = await gql(
    `mutation($input: TimesheetInput!) { createTimesheet(input: $input) { id } }`,
    {
      input: {
        employeeId,
        periodStart: '2027-02-01',
        periodEnd: '2027-02-07',
        lines: [
          { date: '2027-02-01', projectId: project.id, hours: '6', overtimeHours: '2' },
          { date: '2027-02-02', hours: '4' },
        ],
      },
    },
    engineer
  );
  const tsId = ts.data!.createTimesheet.id;
  await gql(`mutation($id: ID!) { submitTimesheet(id: $id) { id } }`, { id: tsId }, engineer);
  await gql(`mutation($id: ID!) { approveTimesheet(id: $id) { id } }`, { id: tsId }, owner);
});

describe('payroll', () => {
  let runId = '';

  it('builds a run from approved timesheets', async () => {
    const res = await gql(
      `mutation($input: GeneratePayrollInput!) {
        generatePayrollRun(input: $input) {
          id status totalGross totalNet
          payslips { hours overtimeHours basicAmount overtimeAmount grossAmount netAmount }
        }
      }`,
      { input: { periodStart: '2027-02-01', periodEnd: '2027-02-28' } },
      ctx.accountant
    );
    expect(res.errors).toBeUndefined();
    runId = res.data!.generatePayrollRun.id;
    const slip = res.data!.generatePayrollRun.payslips[0];
    expect(slip.hours).toBe('10');
    expect(slip.basicAmount).toBe('10000');
    expect(slip.overtimeAmount).toBe('3000'); // 2 h * 1000 * 1.5
    expect(slip.grossAmount).toBe('13000');
    expect(res.data!.generatePayrollRun.totalGross).toBe('13000');
  });

  it('refuses a second run for the same period', async () => {
    const res = await gql(
      `mutation($input: GeneratePayrollInput!) { generatePayrollRun(input: $input) { id } }`,
      { input: { periodStart: '2027-02-01', periodEnd: '2027-02-28' } },
      ctx.accountant
    );
    expect(res.errors?.[0].code).toBe('CONFLICT');
  });

  it('refuses a period with no approved timesheets', async () => {
    const res = await gql(
      `mutation($input: GeneratePayrollInput!) { generatePayrollRun(input: $input) { id } }`,
      { input: { periodStart: '2027-04-01', periodEnd: '2027-04-30' } },
      ctx.accountant
    );
    expect(res.errors).toBeDefined();
  });

  it('updates allowances and deductions, keeping the totals', async () => {
    const run = await gql(`query($id: ID!) { payrollRun(id: $id) { payslips { id } } }`, { id: runId }, ctx.accountant);
    const payslipId = run.data!.payrollRun.payslips[0].id;

    const res = await gql(
      `mutation($id: ID!, $input: PayslipUpdateInput!) {
        updatePayslip(id: $id, input: $input) { grossAmount netAmount }
      }`,
      { id: payslipId, input: { allowancesAmount: '2000', deductionsAmount: '1000' } },
      ctx.accountant
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.updatePayslip.grossAmount).toBe('15000');
    expect(res.data!.updatePayslip.netAmount).toBe('14000');

    const totals = await gql(`query($id: ID!) { payrollRun(id: $id) { totalGross totalDeductions totalNet } }`, { id: runId }, ctx.accountant);
    expect(totals.data!.payrollRun.totalGross).toBe('15000');
    expect(totals.data!.payrollRun.totalDeductions).toBe('1000');
    expect(totals.data!.payrollRun.totalNet).toBe('14000');
  });

  it('approves, locks and posts the payroll', async () => {
    const approved = await gql(
      `mutation($id: ID!) { approvePayrollRun(id: $id) { status } }`,
      { id: runId },
      ctx.owner
    );
    expect(approved.data!.approvePayrollRun.status).toBe('APPROVED');

    const run = await gql(`query($id: ID!) { payrollRun(id: $id) { payslips { id } } }`, { id: runId }, ctx.owner);
    const locked = await gql(
      `mutation($id: ID!, $input: PayslipUpdateInput!) { updatePayslip(id: $id, input: $input) { id } }`,
      { id: run.data!.payrollRun.payslips[0].id, input: { allowancesAmount: '1' } },
      ctx.owner
    );
    expect(locked.errors).toBeDefined();

    const posted = await gql(
      `mutation($id: ID!) { postPayrollRun(id: $id) { status } }`,
      { id: runId },
      ctx.owner
    );
    expect(posted.errors).toBeUndefined();
    expect(posted.data!.postPayrollRun.status).toBe('POSTED');

    const row = await prisma.payrollRun.findUniqueOrThrow({ where: { id: runId } });
    const entry = await prisma.journalEntry.findUniqueOrThrow({
      where: { id: row.journalEntryId! },
      include: { lines: true },
    });
    expect(entry.status).toBe('POSTED');
    const debit = entry.lines.reduce((s, l) => s.add(l.debit), toDecimal(0));
    const credit = entry.lines.reduce((s, l) => s.add(l.credit), toDecimal(0));
    expect(debit.toString()).toBe(credit.toString());

    const twice = await gql(
      `mutation($id: ID!) { postPayrollRun(id: $id) { id } }`,
      { id: runId },
      ctx.owner
    );
    expect(twice.errors).toBeDefined();
  });

  it('exports the payslips as CSV', async () => {
    const res = await gql(`query($id: ID!) { payrollCsv(payrollRunId: $id) }`, { id: runId }, ctx.accountant);
    expect(res.errors).toBeUndefined();
    expect(res.data!.payrollCsv).toContain('employee_no');
    expect(res.data!.payrollCsv).toContain('E-1');
    expect(res.data!.payrollCsv).toContain('Asha');
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { payrollRuns { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.payrollRuns).toHaveLength(0);
  });
});
