import { beforeAll, describe, expect, it } from 'vitest';
import { gql } from './helpers/server.js';
import { addMember, makeClient, makeCompany, makeProject, makeStage, makeTask, makeUser } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Sync Co');
  const other = await makeCompany('Other Sync Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id, { name: 'Visible project' });
  const hiddenProject = await makeProject(company.id, client.id, { name: 'Unassigned project' });
  const otherClient = await makeClient(other.id);
  const otherProject = await makeProject(other.id, otherClient.id, { name: 'Other tenant project' });
  await addMember(project.id, engineer.user.id, 'ENGINEER');
  const stage = await makeStage(company.id, project.id, 'Sync stage');
  const task = await makeTask(company.id, project.id, stage.id, engineer.user.id);
  ctx = { company, other, owner, engineer, otherOwner, project, hiddenProject, otherProject, stage, task };
});

describe('mobile delta sync', () => {
  it('returns ordered project changes in bounded, resumable pages and acknowledges applied data', async () => {
    const first = await gql(`query($deviceId: String!, $after: String, $take: Int) {
      syncPull(deviceId: $deviceId, after: $after, take: $take) {
        nextSequence hasMore changes { sequence entityType entityId operation payload }
      }
    }`, { deviceId: 'owner-device', after: '0', take: 2 }, ctx.owner);
    expect(first.errors).toBeUndefined();
    expect(first.data!.syncPull.changes).toHaveLength(2);
    expect(first.data!.syncPull.hasMore).toBe(true);
    const sequences = first.data!.syncPull.changes.map((change: any) => BigInt(change.sequence));
    expect(sequences[0]).toBeLessThan(sequences[1]);

    const ack = await gql(`mutation($deviceId: String!, $sequence: String!) {
      acknowledgeSync(deviceId: $deviceId, sequence: $sequence)
    }`, { deviceId: 'owner-device', sequence: first.data!.syncPull.nextSequence }, ctx.owner);
    expect(ack.data!.acknowledgeSync).toBe(true);
    const device = await prisma.syncDevice.findUniqueOrThrow({ where: { userId_deviceId: { userId: ctx.owner.user.id, deviceId: 'owner-device' } } });
    expect(device.lastSequence.toString()).toBe(first.data!.syncPull.nextSequence);

    const second = await gql(`query($deviceId: String!, $after: String, $take: Int) {
      syncPull(deviceId: $deviceId, after: $after, take: $take) {
        nextSequence hasMore changes { sequence entityType entityId }
      }
    }`, { deviceId: 'owner-device', after: first.data!.syncPull.nextSequence, take: 20 }, ctx.owner);
    expect(second.errors).toBeUndefined();
    expect(second.data!.syncPull.changes.some((change: any) => change.entityId === ctx.task.id)).toBe(true);
    expect(second.data!.syncPull.hasMore).toBe(false);
  });

  it('limits pull results to the caller project permissions and tenant', async () => {
    const engineer = await gql(`query($deviceId: String!) {
      syncPull(deviceId: $deviceId, after: "0", take: 100) {
        changes { entityType entityId payload }
      }
    }`, { deviceId: 'engineer-device' }, ctx.engineer);
    expect(engineer.errors).toBeUndefined();
    const engineerRows = engineer.data!.syncPull.changes;
    expect(engineerRows.some((change: any) => change.entityId === ctx.project.id)).toBe(true);
    expect(engineerRows.some((change: any) => change.entityId === ctx.hiddenProject.id)).toBe(false);

    const other = await gql(`query($deviceId: String!) {
      syncPull(deviceId: $deviceId, after: "0", take: 100) {
        changes { entityType entityId payload }
      }
    }`, { deviceId: 'other-device' }, ctx.otherOwner);
    expect(other.errors).toBeUndefined();
    const otherRows = other.data!.syncPull.changes;
    expect(otherRows.some((change: any) => change.entityId === ctx.otherProject.id)).toBe(true);
    expect(otherRows.some((change: any) => change.entityId === ctx.project.id)).toBe(false);
  });

  it('replays a completed mobile mutation by idempotency key', async () => {
    const deviceId = 'idempotent-device';
    const initial = await gql(`query($deviceId: String!) { syncPull(deviceId: $deviceId) { nextSequence } }`, { deviceId }, ctx.owner);
    const sequence = initial.data!.syncPull.nextSequence;
    const mutation = `mutation($deviceId: String!, $sequence: String!) {
      acknowledgeSync(deviceId: $deviceId, sequence: $sequence)
    }`;
    const first = await gql(mutation, { deviceId, sequence }, {
      ...ctx.owner,
      idempotencyKey: 'outbox-entry-1',
    });
    const replay = await gql(mutation, { deviceId, sequence: '0' }, {
      ...ctx.owner,
      idempotencyKey: 'outbox-entry-1',
    });
    expect(first.errors).toBeUndefined();
    expect(replay.errors).toBeUndefined();
    expect(replay.data!.acknowledgeSync).toBe(true);
    const device = await prisma.syncDevice.findUniqueOrThrow({
      where: { userId_deviceId: { userId: ctx.owner.user.id, deviceId } },
    });
    expect(device.lastSequence.toString()).toBe(sequence);
  });

  it('exposes registered sync devices to owners only', async () => {
    const owner = await gql(`query { mobileSyncDevices { deviceId userName lastSequence } }`, {}, ctx.owner);
    expect(owner.errors).toBeUndefined();
    expect(owner.data!.mobileSyncDevices.some((device: any) => device.deviceId === 'owner-device')).toBe(true);
    const engineer = await gql(`query { mobileSyncDevices { deviceId } }`, {}, ctx.engineer);
    expect(engineer.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('returns project tombstones so clients can clear deleted offline records', async () => {
    const deletedProject = await makeProject(ctx.company.id, ctx.project.clientId, {
      name: 'Deleted offline project',
    });
    await prisma.project.delete({ where: { id: deletedProject.id } });
    const result = await gql(`query($deviceId: String!) {
      syncPull(deviceId: $deviceId, after: "0", take: 500) {
        changes { entityId operation payload }
      }
    }`, { deviceId: 'tombstone-device' }, ctx.owner);
    expect(result.errors).toBeUndefined();
    const tombstone = result.data!.syncPull.changes.find(
      (change: any) => change.entityId === deletedProject.id,
    );
    expect(tombstone).toMatchObject({ operation: 'DELETE', payload: null });
  });

  it('returns stage and task tombstones and scopes them to visible projects', async () => {
    const maxBefore = await prisma.syncChange.aggregate({ _max: { sequence: true } });
    const after = (maxBefore._max.sequence ?? 0n).toString();

    const stage = await makeStage(ctx.company.id, ctx.project.id, 'Doomed stage');
    const task = await makeTask(ctx.company.id, ctx.project.id, stage.id, ctx.engineer.user.id);
    const hiddenStage = await makeStage(ctx.company.id, ctx.hiddenProject.id, 'Hidden stage');
    const hiddenTask = await makeTask(ctx.company.id, ctx.hiddenProject.id, hiddenStage.id);

    await prisma.task.delete({ where: { id: task.id } });
    await prisma.stage.delete({ where: { id: stage.id } });
    await prisma.task.delete({ where: { id: hiddenTask.id } });
    await prisma.stage.delete({ where: { id: hiddenStage.id } });

    const ownerPull = await gql(`query($after: String!) {
      syncPull(deviceId: "stage-task-tomb-owner", after: $after, take: 500) {
        changes { entityType entityId operation payload }
      }
    }`, { after }, ctx.owner);
    expect(ownerPull.errors).toBeUndefined();
    const ownerChanges = ownerPull.data!.syncPull.changes;
    expect(ownerChanges).toContainEqual({
      entityType: 'Task', entityId: task.id, operation: 'DELETE', payload: null,
    });
    expect(ownerChanges).toContainEqual({
      entityType: 'Stage', entityId: stage.id, operation: 'DELETE', payload: null,
    });
    expect(ownerChanges.some((c: any) => c.entityId === hiddenTask.id && c.operation === 'DELETE')).toBe(true);

    const engineerPull = await gql(`query($after: String!) {
      syncPull(deviceId: "stage-task-tomb-eng", after: $after, take: 500) {
        changes { entityType entityId operation payload }
      }
    }`, { after }, ctx.engineer);
    expect(engineerPull.errors).toBeUndefined();
    const engineerChanges = engineerPull.data!.syncPull.changes;
    expect(engineerChanges.some((c: any) => c.entityId === task.id && c.operation === 'DELETE')).toBe(true);
    expect(engineerChanges.some((c: any) => c.entityId === stage.id && c.operation === 'DELETE')).toBe(true);
    expect(engineerChanges.some((c: any) => c.entityId === hiddenTask.id)).toBe(false);
    expect(engineerChanges.some((c: any) => c.entityId === hiddenStage.id)).toBe(false);
  });

  it('returns tombstones under RLS tenant transactions', async () => {
    const { EventEmitter } = await import('node:events');
    const maxBefore = await prisma.syncChange.aggregate({ _max: { sequence: true } });
    const after = (maxBefore._max.sequence ?? 0n).toString();

    const stage = await makeStage(ctx.company.id, ctx.project.id, 'RLS doomed stage');
    const task = await makeTask(ctx.company.id, ctx.project.id, stage.id, ctx.engineer.user.id);
    await prisma.task.delete({ where: { id: task.id } });
    await prisma.stage.delete({ where: { id: stage.id } });

    const old = process.env.RLS_ENABLED;
    process.env.RLS_ENABLED = 'true';
    try {
      const res: any = new EventEmitter();
      res.writableEnded = false;
      const result = await gql(`query($after: String!) {
        syncPull(deviceId: "rls-tombstone-device", after: $after, take: 500) {
          changes { entityType entityId operation }
        }
      }`, { after }, { ...ctx.engineer, res });
      res.emit('finish');
      await new Promise((r) => setTimeout(r, 200));

      expect(result.errors).toBeUndefined();
      const changes = result.data!.syncPull.changes;
      expect(changes.some((c: any) => c.entityId === task.id && c.operation === 'DELETE')).toBe(true);
      expect(changes.some((c: any) => c.entityId === stage.id && c.operation === 'DELETE')).toBe(true);
    } finally {
      process.env.RLS_ENABLED = old;
    }
  });
});
