import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany,
  makeUser,
  makeClient,
  makeProject,
  addMember,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { drainOutboxOnce } from '../src/workers/outbox.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Collab Co');
  const other = await makeCompany('Other Collab Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  for (const u of [engineer, worker]) await addMember(project.id, u.user.id, u.user.role);
  ctx = { company, other, owner, engineer, worker, otherOwner, project };
});

const add = (caller: any, body: string, extra: any = {}) =>
  gql(
    `mutation($input: AddCommentInput!) {
      addComment(input: $input) { id body author { id } mentions { id } }
    }`,
    {
      input: {
        entityType: 'Project',
        entityId: ctx.project.id,
        body,
        ...extra,
      },
    },
    caller
  );

describe('collaboration', () => {
  let commentId = '';

  it('adds a comment with a mention and notifies the person', async () => {
    const res = await add(ctx.engineer, 'Please check the foundation drawings @owner', {
      mentionedUserIds: [ctx.owner.user.id],
    });
    expect(res.errors).toBeUndefined();
    expect(res.data!.addComment.mentions[0].id).toBe(ctx.owner.user.id);
    commentId = res.data!.addComment.id;

    // Notifications are queued in the outbox; drain it once.
    await drainOutboxOnce();
    const notifications = await prisma.notification.findMany({
      where: { userId: ctx.owner.user.id, type: 'COMMENT_MENTION' },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].title).toContain('mentioned you');
  });

  it('replies stay under the parent', async () => {
    const reply = await add(ctx.owner, 'Checked, it is fine', { parentId: commentId });
    expect(reply.errors).toBeUndefined();

    const list = await gql(
      `query($id: ID!) {
        comments(entityType: "Project", entityId: $id) {
          id body replies { body author { firstName } }
        }
      }`,
      { id: ctx.project.id },
      ctx.engineer
    );
    expect(list.data!.comments).toHaveLength(1);
    expect(list.data!.comments[0].replies).toHaveLength(1);
    expect(list.data!.comments[0].replies[0].body).toBe('Checked, it is fine');
  });

  it('only the author edits, and anyone can archive their own', async () => {
    const mine = await add(ctx.engineer, 'First wording');
    const id = mine.data!.addComment.id;

    const own = await gql(
      `mutation($input: EditCommentInput!) { editComment(input: $input) { body editedAt } }`,
      { input: { id, body: 'Second wording' } },
      ctx.engineer
    );
    expect(own.data!.editComment.body).toBe('Second wording');
    expect(own.data!.editComment.editedAt).toBeTruthy();

    const theirs = await gql(
      `mutation($input: EditCommentInput!) { editComment(input: $input) { id } }`,
      { input: { id, body: 'Hijacked' } },
      ctx.owner
    );
    expect(theirs.errors).toBeDefined();

    const archived = await gql(
      `mutation($id: ID!) { archiveComment(id: $id) }`,
      { id },
      ctx.engineer
    );
    expect(archived.data!.archiveComment).toBe(true);

    const after = await gql(
      `query($id: ID!) { comments(entityType: "Project", entityId: $id) { id } }`,
      { id: ctx.project.id },
      ctx.engineer
    );
    expect(after.data!.comments.find((c: any) => c.id === id)).toBeUndefined();
  });

  it('refuses unknown record types and another company', async () => {
    const unknown = await add(ctx.owner, 'Hello', { entityType: 'Spaceship' });
    expect(unknown.errors).toBeDefined();

    const cross = await gql(
      `mutation($input: AddCommentInput!) { addComment(input: $input) { id } }`,
      { input: { entityType: 'Project', entityId: ctx.project.id, body: 'Hello' } },
      ctx.otherOwner
    );
    expect(cross.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('shows the activity timeline', async () => {
    await prisma.activityEvent.create({
      data: {
        companyId: ctx.company.id,
        actorId: ctx.owner.user.id,
        actingRole: 'OWNER',
        action: 'test.event',
        entityType: 'Project',
        entityId: ctx.project.id,
        after: { phase: 'PLANNING' },
      },
    });
    const res = await gql(
      `query($id: ID!) {
        activityFeed(entityType: "Project", entityId: $id) {
          action after actor { firstName }
        }
      }`,
      { id: ctx.project.id },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.activityFeed[0].action).toBe('test.event');
    expect(res.data!.activityFeed[0].after).toBe('{"phase":"PLANNING"}');
  });
});
