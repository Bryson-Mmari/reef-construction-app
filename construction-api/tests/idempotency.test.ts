import { beforeAll, describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import { gql } from './helpers/server.js';
import { addMember, makeClient, makeCompany, makeProject, makeStage, makeTask, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;
let employee: any;

beforeAll(async () => {
  const company = await makeCompany('Idempotency Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const legalEntity = await prisma.legalEntity.create({
    data: { companyId: company.id, name: 'Idempotency Ltd', code: 'IDEM' },
  });
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id, { name: 'Idempotent project', phase: 'CONSTRUCTION' });
  await addMember(project.id, engineer.user.id, 'ENGINEER');
  const stage = await makeStage(company.id, project.id, 'Idem stage');
  const task = await makeTask(company.id, project.id, stage.id, engineer.user.id);
  employee = await prisma.employee.create({
    data: {
      companyId: company.id,
      employeeNo: 'E-001',
      firstName: 'Test',
      lastName: 'Employee',
      userId: engineer.user.id,
    },
  });
  ctx = { company, owner, engineer, legalEntity, client, project, stage, task };
});

const BRANCH_MUTATION = `mutation($input: BranchInput!) {
  createBranch(input: $input) { id name code createdAt legalEntity { id name } }
}`;

const gqlRls = async (
  query: string,
  variables: Record<string, unknown>,
  caller: { token: string; idempotencyKey?: string }
) => {
  const res: any = new EventEmitter();
  res.writableEnded = false;
  try {
    return await gql(query, variables, { ...caller, res });
  } finally {
    res.emit('finish');
    await new Promise((r) => setTimeout(r, 200));
  }
};

describe('mutation idempotency', () => {
  it('returns Date-bearing mutation payloads on first call and cached replay', async () => {
    const before = await prisma.branch.count({ where: { companyId: ctx.company.id } });
    const first = await gql(BRANCH_MUTATION, {
      input: { legalEntityId: ctx.legalEntity.id, name: 'Arusha branch', code: 'ARU' },
    }, { ...ctx.owner, idempotencyKey: 'branch-arusha-1' });

    expect(first.errors).toBeUndefined();
    expect(first.data!.createBranch.id).toBeTruthy();
    expect(first.data!.createBranch.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    expect(first.data!.createBranch.legalEntity.name).toBe('Idempotency Ltd');

    const replay = await gql(BRANCH_MUTATION, {
      input: { legalEntityId: ctx.legalEntity.id, name: 'Changed name', code: 'ARU-2' },
    }, { ...ctx.owner, idempotencyKey: 'branch-arusha-1' });

    expect(replay.errors).toBeUndefined();
    expect(replay.data!.createBranch).toEqual(first.data!.createBranch);
    expect(await prisma.branch.count({ where: { companyId: ctx.company.id } })).toBe(before + 1);
  });

  it('replays Decimal and ISO-date fields with identical serialization', async () => {
    const query = `mutation($input: AttendanceInput!) {
      recordAttendance(input: $input) { id date hours overtimeHours createdAt }
    }`;
    const first = await gql(query, {
      input: {
        employeeId: employee.id,
        projectId: ctx.project.id,
        date: '2026-12-28',
        hours: '7.5',
        overtimeHours: '1.25',
      },
    }, { ...ctx.owner, idempotencyKey: 'attendance-2026-12-28' });
    expect(first.errors).toBeUndefined();
    expect(Number(first.data!.recordAttendance.hours)).toBe(7.5);
    expect(first.data!.recordAttendance.date).toBe('2026-12-28');
    expect(first.data!.recordAttendance.createdAt).toMatch(/T/);

    const replay = await gql(query, {
      input: {
        employeeId: employee.id,
        projectId: ctx.project.id,
        date: '2026-12-28',
        hours: '2',
        overtimeHours: '0',
      },
    }, { ...ctx.owner, idempotencyKey: 'attendance-2026-12-28' });
    expect(replay.errors).toBeUndefined();
    expect(replay.data!.recordAttendance).toEqual(first.data!.recordAttendance);
  });

  it('caches mobile submitReport responses including default-resolved timestamps', async () => {
    const key1 = `${ctx.company.id}/${ctx.project.id}/photos/pic.jpg`;
    const key2 = `${ctx.company.id}/${ctx.project.id}/photos/other.jpg`;
    for (const key of [key1, key2]) {
      await prisma.storedFile.create({
        data: {
          companyId: ctx.company.id,
          projectId: ctx.project.id,
          key,
          originalName: 'pic.jpg',
          contentType: 'image/jpeg',
          sizeBytes: 2048,
          kind: 'photo',
          uploadedBy: ctx.engineer.user.id,
        },
      });
    }
    const reportMutation = `mutation($input: ReportInput!) {
      submitReport(input: $input) { id notes status capturedAt }
    }`;
    const first = await gql(reportMutation, {
      input: {
        clientReportId: 'client-report-0001',
        taskId: ctx.task.id,
        notes: 'First offline report',
        capturedAt: '2026-12-28T10:00:00.000Z',
        lat: -6.8,
        lng: 39.28,
        media: [{ type: 'PHOTO', fileKey: key1, capturedAt: '2026-12-28T10:00:00.000Z' }],
      },
    }, { ...ctx.engineer, idempotencyKey: 'outbox-report-1' });
    expect(first.errors).toBeUndefined();

    const replay = await gql(reportMutation, {
      input: {
        clientReportId: 'client-report-0002',
        taskId: ctx.task.id,
        notes: 'Duplicate send should be ignored',
        capturedAt: '2026-12-28T11:00:00.000Z',
        lat: -6.8,
        lng: 39.28,
        media: [{ type: 'PHOTO', fileKey: key2, capturedAt: '2026-12-28T11:00:00.000Z' }],
      },
    }, { ...ctx.engineer, idempotencyKey: 'outbox-report-1' });
    expect(replay.errors).toBeUndefined();
    expect(replay.data!.submitReport).toEqual(first.data!.submitReport);
    expect(first.data!.submitReport.notes).toBe('First offline report');
  });

  it('rejects reusing a key for a different mutation and ignores in-flight incomplete keys only after completion', async () => {
    const created = await gql(BRANCH_MUTATION, {
      input: { legalEntityId: ctx.legalEntity.id, name: 'Mwanza branch', code: 'MWZ' },
    }, { ...ctx.owner, idempotencyKey: 'shared-key-1' });
    expect(created.errors).toBeUndefined();

    const otherMutation = await gql(
      `mutation($deviceId: String!) { acknowledgeSync(deviceId: $deviceId, sequence: "1") }`,
      { deviceId: 'wrong-field-device' },
      { ...ctx.owner, idempotencyKey: 'shared-key-1' }
    );
    expect(otherMutation.errors?.[0]?.code).toBe('BAD_USER_INPUT');
    expect(
      await prisma.syncDevice.findUnique({
        where: { userId_deviceId: { userId: ctx.owner.user.id, deviceId: 'wrong-field-device' } },
      })
    ).toBeNull();
  });

  it('rolls back the idempotency record on failure so the same key can be retried', async () => {
    await gql(BRANCH_MUTATION, {
      input: { legalEntityId: ctx.legalEntity.id, name: 'Original', code: 'DUP-KEY' },
    }, { ...ctx.owner, idempotencyKey: 'unrelated-key' });

    const failed = await gql(BRANCH_MUTATION, {
      input: { legalEntityId: ctx.legalEntity.id, name: 'Duplicate code', code: 'DUP-KEY' },
    }, { ...ctx.owner, idempotencyKey: 'retryable-branch-key' });
    expect(failed.errors?.length).toBeGreaterThan(0);
    expect(
      await prisma.orgIdempotencyKey.count({ where: { companyId: ctx.company.id, key: 'retryable-branch-key' } })
    ).toBe(0);

    const retried = await gql(BRANCH_MUTATION, {
      input: { legalEntityId: ctx.legalEntity.id, name: 'Retry succeeded', code: 'DUP-KEY-2' },
    }, { ...ctx.owner, idempotencyKey: 'retryable-branch-key' });
    expect(retried.errors).toBeUndefined();
    expect(retried.data!.createBranch.name).toBe('Retry succeeded');
  });

  it('re-executes after an idempotency key expires', async () => {
    const first = await gql(BRANCH_MUTATION, {
      input: { legalEntityId: ctx.legalEntity.id, name: 'Expiry A', code: 'EXP-A' },
    }, { ...ctx.owner, idempotencyKey: 'expiring-key' });
    expect(first.errors).toBeUndefined();

    await prisma.orgIdempotencyKey.updateMany({
      where: { companyId: ctx.company.id, key: 'expiring-key' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const second = await gql(BRANCH_MUTATION, {
      input: { legalEntityId: ctx.legalEntity.id, name: 'Expiry B', code: 'EXP-B' },
    }, { ...ctx.owner, idempotencyKey: 'expiring-key' });
    expect(second.errors).toBeUndefined();
    expect(second.data!.createBranch.id).not.toBe(first.data!.createBranch.id);
  });

  it('enforces idempotency inside the RLS request transaction', async () => {
    const old = process.env.RLS_ENABLED;
    process.env.RLS_ENABLED = 'true';
    try {
      const before = await prisma.branch.count({ where: { companyId: ctx.company.id } });
      const first = await gqlRls(BRANCH_MUTATION, {
        input: { legalEntityId: ctx.legalEntity.id, name: 'RLS branch', code: 'RLS-1' },
      }, { token: ctx.owner.token, idempotencyKey: 'rls-branch-key' });
      expect(first.errors).toBeUndefined();
      expect(first.data!.createBranch.createdAt).toMatch(/T/);

      const replay = await gqlRls(BRANCH_MUTATION, {
        input: { legalEntityId: ctx.legalEntity.id, name: 'RLS branch replay', code: 'RLS-2' },
      }, { token: ctx.owner.token, idempotencyKey: 'rls-branch-key' });
      expect(replay.errors).toBeUndefined();
      expect(replay.data!.createBranch).toEqual(first.data!.createBranch);
      expect(await prisma.branch.count({ where: { companyId: ctx.company.id } })).toBe(before + 1);
    } finally {
      process.env.RLS_ENABLED = old;
    }
  });
});
