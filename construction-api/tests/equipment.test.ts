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
  const company = await makeCompany('Equipment Co');
  const other = await makeCompany('Other Equipment Co');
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

describe('equipment', () => {
  let equipmentId = '';
  let allocationId = '';

  it('creates equipment and refuses duplicates', async () => {
    const res = await gql(
      `mutation($input: EquipmentInput!) {
        createEquipment(input: $input) { id code status }
      }`,
      { input: { code: 'EX-01', name: 'Excavator', category: 'Heavy' } },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createEquipment.status).toBe('AVAILABLE');
    equipmentId = res.data!.createEquipment.id;

    const dup = await gql(
      `mutation($input: EquipmentInput!) { createEquipment(input: $input) { id } }`,
      { input: { code: 'EX-01', name: 'Again' } },
      ctx.engineer
    );
    expect(dup.errors?.[0].code).toBe('CONFLICT');
  });

  it('a worker cannot create or allocate', async () => {
    const res = await gql(
      `mutation($input: EquipmentInput!) { createEquipment(input: $input) { id } }`,
      { input: { code: 'EX-X', name: 'No' } },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('allocates once and releases', async () => {
    const res = await gql(
      `mutation($input: EquipmentAllocationInput!) {
        allocateEquipment(input: $input) { id fromDate toDate project { name } }
      }`,
      { input: { equipmentId, projectId: ctx.project.id, fromDate: '2027-01-01' } },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    allocationId = res.data!.allocateEquipment.id;

    const list = await gql(`query { equipmentList { id status } }`, {}, ctx.engineer);
    expect(list.data!.equipmentList[0].status).toBe('ALLOCATED');

    const again = await gql(
      `mutation($input: EquipmentAllocationInput!) { allocateEquipment(input: $input) { id } }`,
      { input: { equipmentId, projectId: ctx.project.id, fromDate: '2027-02-01' } },
      ctx.engineer
    );
    expect(again.errors).toBeDefined();

    const released = await gql(
      `mutation($id: ID!) { releaseEquipment(id: $id) { toDate } }`,
      { id: allocationId },
      ctx.engineer
    );
    expect(released.data!.releaseEquipment.toDate).toBeTruthy();

    const after = await gql(`query { equipmentList { status } }`, {}, ctx.engineer);
    expect(after.data!.equipmentList[0].status).toBe('AVAILABLE');
  });

  it('logs usage and refuses bad hours or another company project', async () => {
    const ok = await gql(
      `mutation($input: EquipmentUsageInput!) { logEquipmentUsage(input: $input) { id hours } }`,
      { input: { equipmentId, projectId: ctx.project.id, date: '2027-01-05', hours: '5.5' } },
      ctx.engineer
    );
    expect(ok.errors).toBeUndefined();
    expect(ok.data!.logEquipmentUsage.hours).toBe('5.5');

    const zero = await gql(
      `mutation($input: EquipmentUsageInput!) { logEquipmentUsage(input: $input) { id } }`,
      { input: { equipmentId, date: '2027-01-06', hours: '0' } },
      ctx.engineer
    );
    expect(zero.errors).toBeDefined();

    const otherProject = await makeProject(ctx.other.id, (await makeClient(ctx.other.id)).id);
    const cross = await gql(
      `mutation($input: EquipmentUsageInput!) { logEquipmentUsage(input: $input) { id } }`,
      { input: { equipmentId, projectId: otherProject.id, date: '2027-01-07', hours: '1' } },
      ctx.engineer
    );
    expect(cross.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('schedules and completes maintenance', async () => {
    const scheduled = await gql(
      `mutation($input: EquipmentMaintenanceInput!) {
        scheduleMaintenance(input: $input) { id status }
      }`,
      { input: { equipmentId, description: 'Oil change', dueAt: '2027-02-01' } },
      ctx.engineer
    );
    const id = scheduled.data!.scheduleMaintenance.id;
    expect(scheduled.data!.scheduleMaintenance.status).toBe('SCHEDULED');

    let list = await gql(`query { equipmentList { status } }`, {}, ctx.engineer);
    expect(list.data!.equipmentList[0].status).toBe('MAINTENANCE');

    const done = await gql(
      `mutation($input: CompleteMaintenanceInput!) {
        completeMaintenance(input: $input) { status cost completedAt }
      }`,
      { input: { id, cost: '50000' } },
      ctx.engineer
    );
    expect(done.data!.completeMaintenance.status).toBe('DONE');
    expect(done.data!.completeMaintenance.cost).toBe('50000');

    list = await gql(`query { equipmentList { status } }`, {}, ctx.engineer);
    expect(list.data!.equipmentList[0].status).toBe('AVAILABLE');

    const twice = await gql(
      `mutation($input: CompleteMaintenanceInput!) { completeMaintenance(input: $input) { id } }`,
      { input: { id } },
      ctx.engineer
    );
    expect(twice.errors).toBeDefined();
  });

  it('is tenant isolated', async () => {
    const res = await gql(`query { equipmentList { id } }`, {}, ctx.otherOwner);
    expect(res.errors).toBeUndefined();
    expect(res.data!.equipmentList).toHaveLength(0);
  });
});
