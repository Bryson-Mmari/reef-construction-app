import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
  makeStage,
  makeTask,
  SITE,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let f: any;

beforeAll(async () => {
  const company = await makeCompany('Flow Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const worker = await makeUser(company.id, 'WORKER');
  const client = await makeClient(company.id);

  // A project still in planning, to test the signing rule
  const planning = await makeProject(company.id, client.id, {
    phase: 'PLANNING',
  });
  await addMember(planning.id, engineer.user.id, 'ENGINEER');

  // A project in construction, for reports
  const building = await makeProject(company.id, client.id, {
    phase: 'CONSTRUCTION',
  });
  await addMember(building.id, engineer.user.id, 'ENGINEER');
  await addMember(building.id, supervisor.user.id, 'SUPERVISOR');
  await addMember(building.id, worker.user.id, 'WORKER');
  const stage = await makeStage(company.id, building.id);
  const task = await makeTask(
    company.id,
    building.id,
    stage.id,
    worker.user.id
  );

  f = {
    company,
    owner,
    engineer,
    supervisor,
    worker,
    client,
    planning,
    building,
    stage,
    task,
  };
});

const pending = () => ({
  taskId: f.task.id,
  capturedAt: new Date().toISOString(),
  lat: SITE.lat,
  lng: SITE.lng,
  accuracyM: 10,
  mockLocation: false,
});

const makePhotoFile = async (projectId: string) => {
  const key = `${f.company.id}/${projectId}/photos/${Math.random()
    .toString(36)
    .slice(2)}.jpg`;
  await prisma.storedFile.create({
    data: {
      companyId: f.company.id,
      projectId,
      key,
      originalName: 'site.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 1000,
      kind: 'photo',
      uploadedBy: f.worker.user.id,
    },
  });
  return key;
};

const SUBMIT = `mutation($input: ReportInput!) {
  submitReport(input: $input) {
    id locationVerified flags status distanceFromSite
  }
}`;

const submit = async (caller: any, overrides: any = {}) => {
  const key = await makePhotoFile(f.building.id);
  return gql(
    SUBMIT,
    {
      input: {
        clientReportId: `r-${Math.random().toString(36).slice(2)}`,
        ...pending(),
        media: [
          {
            type: 'PHOTO',
            fileKey: key,
            capturedAt: new Date().toISOString(),
          },
        ],
        ...overrides,
      },
    },
    caller
  );
};

describe('signing before construction', () => {
  it('blocks construction when no contract is signed', async () => {
    // The project must be in signing first
    await prisma.project.update({
      where: { id: f.planning.id },
      data: { phase: 'SIGNING' },
    });
    const res = await gql(
      'mutation($id: ID!) { changeProjectPhase(id: $id, phase: CONSTRUCTION) { id } }',
      { id: f.planning.id },
      f.owner
    );
    expect(res.errors?.[0].message).toMatch(/contract is signed/i);
  });

  it('allows construction once a current contract is signed', async () => {
    await prisma.document.create({
      data: {
        companyId: f.company.id,
        projectId: f.planning.id,
        category: 'CONTRACT',
        title: 'Contract',
        fileUrl: 'x',
        status: 'SIGNED',
        isCurrent: true,
        uploadedBy: f.owner.user.id,
      },
    });
    const res = await gql(
      'mutation($id: ID!) { changeProjectPhase(id: $id, phase: CONSTRUCTION) { phase } }',
      { id: f.planning.id },
      f.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.changeProjectPhase.phase).toBe('CONSTRUCTION');
  });

  it('moves one phase at a time', async () => {
    const p = await makeProject(f.company.id, f.client.id, {
      phase: 'PLANNING',
    });
    const res = await gql(
      'mutation($id: ID!) { changeProjectPhase(id: $id, phase: HANDOVER) { id } }',
      { id: p.id },
      f.owner
    );
    expect(res.errors).toBeDefined();
  });

  it('does not allow tasks before construction starts', async () => {
    const p = await makeProject(f.company.id, f.client.id, {
      phase: 'PLANNING',
    });
    const s = await makeStage(f.company.id, p.id);
    const res = await gql(
      'mutation($input: TaskInput!) { createTask(input: $input) { id } }',
      { input: { stageId: s.id, title: 'Too early' } },
      f.owner
    );
    expect(res.errors).toBeDefined();
  });
});

describe('submitting reports', () => {
  it('verifies a report taken at the site', async () => {
    const res = await submit(f.worker);
    expect(res.errors).toBeUndefined();
    expect(res.data?.submitReport.locationVerified).toBe(true);
    expect(res.data?.submitReport.flags).toEqual([]);
    expect(res.data?.submitReport.status).toBe('PENDING_REVIEW');
  });

  it('accepts a far-away report but marks it unverified', async () => {
    const res = await submit(f.worker, { lat: SITE.lat + 0.02 });
    expect(res.errors).toBeUndefined();
    expect(res.data?.submitReport.locationVerified).toBe(false);
    expect(res.data?.submitReport.flags).toContain('OUTSIDE_RADIUS');
  });

  it('accepts a mock location report but flags it', async () => {
    const res = await submit(f.worker, { mockLocation: true });
    expect(res.data?.submitReport.flags).toContain('MOCK_LOCATION');
  });

  it('moves the task to in progress after the first report', async () => {
    const t = await prisma.task.findUnique({ where: { id: f.task.id } });
    expect(t?.status).toBe('IN_PROGRESS');
  });

  it('saves a report only once when the same id is sent twice', async () => {
    const id = 'same-report-id-12345';
    const first = await submit(f.worker, { clientReportId: id });
    const second = await submit(f.worker, { clientReportId: id });
    expect(second.data?.submitReport.id).toBe(first.data?.submitReport.id);

    const count = await prisma.progressReport.count({
      where: { clientReportId: id },
    });
    expect(count).toBe(1);
  });

  it('refuses a report on a task assigned to someone else', async () => {
    const other = await makeUser(f.company.id, 'WORKER');
    await addMember(f.building.id, other.user.id, 'WORKER');
    const res = await submit(other);
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('refuses a report with a file from another project', async () => {
    const wrongKey = await makePhotoFile(f.planning.id);
    const res = await gql(
      SUBMIT,
      {
        input: {
          clientReportId: `r-${Math.random().toString(36).slice(2)}`,
          ...pending(),
          media: [
            {
              type: 'PHOTO',
              fileKey: wrongKey,
              capturedAt: new Date().toISOString(),
            },
          ],
        },
      },
      f.worker
    );
    expect(res.errors).toBeDefined();
  });

  it('refuses a report with no photo or video', async () => {
    const res = await gql(
      SUBMIT,
      {
        input: {
          clientReportId: `r-${Math.random().toString(36).slice(2)}`,
          ...pending(),
          media: [],
        },
      },
      f.worker
    );
    expect(res.errors).toBeDefined();
  });
});

describe('reviewing reports', () => {
  it('lets a supervisor approve a verified report without a note', async () => {
    const sent = await submit(f.worker);
    const res = await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }',
      { id: sent.data?.submitReport.id },
      f.supervisor
    );
    expect(res.data?.reviewReport.status).toBe('APPROVED');
  });

  it('requires a note to approve an unverified report', async () => {
    const sent = await submit(f.worker, { lat: SITE.lat + 0.02 });
    const id = sent.data?.submitReport.id;

    const without = await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }',
      { id },
      f.supervisor
    );
    expect(without.errors).toBeDefined();

    const withNote = await gql(
      'mutation($id: ID!, $note: String) { reviewReport(id: $id, approve: true, note: $note) { status } }',
      { id, note: 'Site visit confirmed by phone' },
      f.supervisor
    );
    expect(withNote.data?.reviewReport.status).toBe('APPROVED');
  });

  it('requires a note to reject a report', async () => {
    const sent = await submit(f.worker);
    const res = await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: false) { status } }',
      { id: sent.data?.submitReport.id },
      f.supervisor
    );
    expect(res.errors).toBeDefined();
  });

  it('does not let a worker review reports', async () => {
    const sent = await submit(f.worker);
    const res = await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }',
      { id: sent.data?.submitReport.id },
      f.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('does not allow a second review of the same report', async () => {
    const sent = await submit(f.worker);
    const id = sent.data?.submitReport.id;
    const mutation =
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }';
    await gql(mutation, { id }, f.supervisor);
    const again = await gql(mutation, { id }, f.supervisor);
    expect(again.errors).toBeDefined();
  });

  it('raises the task progress when a report with progress is approved', async () => {
    const sent = await submit(f.worker, { progressPercent: 60 });
    await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }',
      { id: sent.data?.submitReport.id },
      f.supervisor
    );
    const t = await prisma.task.findUnique({ where: { id: f.task.id } });
    expect(t?.progressPercent).toBe(60);
  });
});

describe('what a client may see', () => {
  it('sees approved reports only, without coordinates or flags', async () => {
    const link = await makeUser(f.company.id, 'CLIENT');
    await prisma.clientUser.create({
      data: {
        companyId: f.company.id,
        userId: link.user.id,
        clientId: f.client.id,
      },
    });

    const res = await gql(
      `query($id: ID!) {
        reports(projectId: $id) { status captureLat captureLng flags distanceFromSite }
      }`,
      { id: f.building.id },
      link
    );
    expect(res.errors).toBeUndefined();
    for (const r of res.data?.reports ?? []) {
      expect(r.status).toBe('APPROVED');
      expect(r.captureLat).toBeNull();
      expect(r.captureLng).toBeNull();
      expect(r.flags).toEqual([]);
      expect(r.distanceFromSite).toBeNull();
    }
  });
});

describe('invitations', () => {
  const join = (code: string, phone: string) =>
    gql(
      `mutation($input: JoinWithCodeInput!) {
        joinWithCode(input: $input) { token user { companyId role } }
      }`,
      {
        input: {
          code,
          firstName: 'New',
          lastName: 'Person',
          phone,
          password: 'strongpass123',
          device: { deviceId: 'test-device', deviceName: 'Test' },
        },
      }
    );

  const invite = async (role = 'WORKER', extra = '') => {
    const res = await gql(
      `mutation { createInvitation(input: { role: ${role} ${extra} }) { code } }`,
      {},
      f.owner
    );
    return res.data?.createInvitation.code as string;
  };

  it('puts a new person in the right company with the right role', async () => {
    const code = await invite('WORKER');
    const res = await join(code, '0711000001');
    expect(res.errors).toBeUndefined();
    expect(res.data?.joinWithCode.user.companyId).toBe(f.company.id);
    expect(res.data?.joinWithCode.user.role).toBe('WORKER');
  });

  it('does not allow the same single-use code twice', async () => {
    const code = await invite('WORKER');
    await join(code, '0711000002');
    const again = await join(code, '0711000003');
    expect(again.errors).toBeDefined();
  });

  it('refuses an unknown code', async () => {
    const res = await join('ZZZZZZZZ', '0711000004');
    expect(res.errors).toBeDefined();
  });

  it('refuses an expired code', async () => {
    const code = await invite('WORKER');
    await prisma.invitation.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await join(code, '0711000005');
    expect(res.errors).toBeDefined();
  });

  it('refuses a cancelled code', async () => {
    const created = await gql(
      'mutation { createInvitation(input: { role: WORKER }) { id code } }',
      {},
      f.owner
    );
    await gql(
      'mutation($id: ID!) { cancelInvitation(id: $id) }',
      { id: created.data?.createInvitation.id },
      f.owner
    );
    const res = await join(
      created.data?.createInvitation.code,
      '0711000006'
    );
    expect(res.errors).toBeDefined();
  });

  it('stores only a hash of the code, never the code itself', async () => {
    const code = await invite('WORKER');
    const rows = await prisma.invitation.findMany();
    for (const row of rows) {
      expect(row.codeHash).not.toBe(code);
      expect(row.codeHash).toHaveLength(64);
    }
  });
});
