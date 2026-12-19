import { describe, it, expect, beforeAll } from 'vitest';
import crypto from 'crypto';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser, makeClient, makeProject, addMember } from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { storage } from '../src/storage/index.js';

let ctx: any;
let key1 = '';
let key2 = '';
let documentId = '';

const makeFile = async (key: string, content: string) => {
  await storage.save(key, Buffer.from(content), 'application/pdf');
  await prisma.storedFile.create({
    data: {
      companyId: ctx.company.id,
      projectId: ctx.project.id,
      key,
      originalName: 'test.pdf',
      contentType: 'application/pdf',
      sizeBytes: content.length,
      kind: 'document',
      uploadedBy: ctx.owner.user.id,
      driver: 'local',
    },
  });
};

beforeAll(async () => {
  const company = await makeCompany('Docs Co');
  const other = await makeCompany('Other Docs Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const clientUser = await makeUser(company.id, 'CLIENT');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id, 'Doc Client');
  const project = await makeProject(company.id, client.id);
  await addMember(project.id, engineer.user.id, 'ENGINEER');
  await prisma.clientUser.create({
    data: { companyId: company.id, userId: clientUser.user.id, clientId: client.id },
  });
  ctx = { company, other, owner, engineer, clientUser, otherOwner, client, project };

  key1 = `${company.id}/${project.id}/documents/${crypto.randomUUID()}.pdf`;
  key2 = `${company.id}/${project.id}/documents/${crypto.randomUUID()}.pdf`;
  await makeFile(key1, 'hello');
  await makeFile(key2, 'hello again');
});

describe('document governance', () => {
  it('uploads a document and its first version', async () => {
    const res = await gql(
      `mutation($input: DocumentInput!) {
        uploadDocument(input: $input) { id version status }
      }`,
      {
        input: {
          projectId: ctx.project.id,
          category: 'CONTRACT',
          title: 'Agreement',
          fileUrl: key1,
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    documentId = res.data!.uploadDocument.id;

    const versions = await gql(
      `query($id: ID!) {
        documentVersions(projectId: $id, category: CONTRACT, title: "Agreement") {
          id version status isCurrent
        }
      }`,
      { id: ctx.project.id },
      ctx.owner
    );
    expect(versions.data!.documentVersions).toHaveLength(1);
    expect(versions.data!.documentVersions[0].version).toBe(1);
    expect(versions.data!.documentVersions[0].isCurrent).toBe(true);
  });

  it('uploads a second version and keeps the chain', async () => {
    const res = await gql(
      `mutation($id: ID!, $file: String!) {
        uploadDocumentVersion(documentId: $id, fileUrl: $file) { id version }
      }`,
      { id: documentId, file: key2 },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.uploadDocumentVersion.version).toBe(2);

    const versions = await gql(
      `query($id: ID!) {
        documentVersions(projectId: $id, category: CONTRACT, title: "Agreement") {
          version isCurrent
        }
      }`,
      { id: ctx.project.id },
      ctx.owner
    );
    expect(versions.data!.documentVersions.map((v: any) => v.version)).toEqual([2, 1]);
    expect(versions.data!.documentVersions[0].isCurrent).toBe(true);
  });

  it('approves (sends) and the client signs with a file hash', async () => {
    const versions = await gql(
      `query($id: ID!) {
        documentVersions(projectId: $id, category: CONTRACT, title: "Agreement") {
          id version
        }
      }`,
      { id: ctx.project.id },
      ctx.owner
    );
    const latest = versions.data!.documentVersions[0].id;

    const approved = await gql(
      `mutation($id: ID!, $ok: Boolean!) {
        approveDocumentVersion(versionId: $id, approve: $ok) { status approvals { decision } }
      }`,
      { id: latest, ok: true },
      ctx.engineer
    );
    expect(approved.errors).toBeUndefined();
    expect(approved.data!.approveDocumentVersion.status).toBe('SENT');
    expect(approved.data!.approveDocumentVersion.approvals[0].decision).toBe('APPROVED');

    const signed = await gql(
      `mutation($id: ID!, $note: String) {
        signDocumentVersion(versionId: $id, note: $note) {
          status signatures { hashSha256 method signer { id } }
        }
      }`,
      { id: latest, note: null },
      ctx.clientUser
    );
    expect(signed.errors).toBeUndefined();
    expect(signed.data!.signDocumentVersion.status).toBe('SIGNED');
    const expected = crypto.createHash('sha256').update('hello again').digest('hex');
    expect(signed.data!.signDocumentVersion.signatures[0].hashSha256).toBe(expected);
    expect(signed.data!.signDocumentVersion.signatures[0].signer.id).toBe(ctx.clientUser.user.id);
  });

  it('refuses to replace a signed document', async () => {
    const res = await gql(
      `mutation($id: ID!, $file: String!) {
        uploadDocumentVersion(documentId: $id, fileUrl: $file) { id }
      }`,
      { id: documentId, file: key1 },
      ctx.owner
    );
    expect(res.errors?.[0].message).toContain('signed');
  });

  it('requires a reason to reject and a note for staff signatures', async () => {
    const doc = await gql(
      `mutation($input: DocumentInput!) { uploadDocument(input: $input) { id version } }`,
      {
        input: {
          projectId: ctx.project.id,
          category: 'OTHER',
          title: 'Second',
          fileUrl: key1,
        },
      },
      ctx.owner
    );
    const versions = await gql(
      `query($id: ID!) {
        documentVersions(projectId: $id, category: OTHER, title: "Second") { id }
      }`,
      { id: ctx.project.id },
      ctx.owner
    );
    const versionId = versions.data!.documentVersions[0].id;

    const noReason = await gql(
      `mutation($id: ID!) { approveDocumentVersion(versionId: $id, approve: false) { id } }`,
      { id: versionId },
      ctx.engineer
    );
    expect(noReason.errors).toBeDefined();

    await gql(
      `mutation($id: ID!) { approveDocumentVersion(versionId: $id, approve: true) { id } }`,
      { id: versionId },
      ctx.engineer
    );
    const staffNoNote = await gql(
      `mutation($id: ID!) { signDocumentVersion(versionId: $id) { id } }`,
      { id: versionId },
      ctx.owner
    );
    expect(staffNoNote.errors).toBeDefined();
  });

  it('is tenant isolated', async () => {
    const res = await gql(
      `query($id: ID!) {
        documentVersions(projectId: $id, category: CONTRACT, title: "Agreement") { id }
      }`,
      { id: ctx.project.id },
      ctx.otherOwner
    );
    expect(res.errors).toBeDefined();
  });
});
