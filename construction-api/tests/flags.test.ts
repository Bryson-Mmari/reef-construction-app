import { describe, it, expect, beforeAll } from 'vitest';
import { EventEmitter } from 'node:events';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser, makeClient, makeProject } from './helpers/factory.js';
import { buildContext } from '../src/context.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Flags Co');
  const other = await makeCompany('Other Flags Co');
  const owner = await makeUser(company.id, 'OWNER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  const worker = await makeUser(company.id, 'WORKER');
  const client = await makeClient(company.id);
  const otherClient = await makeClient(other.id);
  const project = await makeProject(company.id, client.id, { name: 'Mine' });
  const otherProject = await makeProject(other.id, otherClient.id, { name: 'Theirs' });
  ctx = { company, other, owner, otherOwner, worker, project, otherProject };
});

describe('security flags', () => {
  it('RLS_ENABLED runs the request in a restricted tenant transaction', async () => {
    const old = process.env.RLS_ENABLED;
    process.env.RLS_ENABLED = 'true';

    // A fake HTTP response: the transaction commits on finish.
    const res: any = new EventEmitter();
    res.writableEnded = false;

    const context = await buildContext({
      req: {
        headers: { authorization: `Bearer ${ctx.owner.token}` },
        socket: { remoteAddress: '127.0.0.1' },
      },
      res,
    });

    try {
      expect(context.inTransaction).toBe(true);
      expect(context.user?.companyId).toBe(ctx.company.id);

      const own = await context.prisma.project.findMany({ select: { name: true } });
      expect(own.map((p) => p.name)).toEqual(['Mine']);

      // Another company's row is invisible even by id.
      const cross = await context.prisma.project.findMany({
        where: { id: ctx.otherProject.id },
      });
      expect(cross).toHaveLength(0);
    } finally {
      res.emit('finish');
      await new Promise((r) => setTimeout(r, 1000)); // let the transaction commit
      process.env.RLS_ENABLED = old;
    }
  });

  it('MFA_ENFORCE_PRIVILEGED blocks other work but allows enrollment', async () => {
    const old = process.env.MFA_ENFORCE_PRIVILEGED;
    process.env.MFA_ENFORCE_PRIVILEGED = 'true';
    try {
      const blocked = await gql(`query { projects { id } }`, {}, ctx.owner);
      expect(blocked.errors?.[0].code).toBe('MFA_ENROLLMENT_REQUIRED');

      const setup = await gql(`mutation { mfaSetup { secret otpauthUrl } }`, {}, ctx.owner);
      expect(setup.errors).toBeUndefined();
      expect(setup.data!.mfaSetup.secret).toBeTruthy();

      // A worker without a privileged role is not blocked.
      const other = await gql(`query { projects { id } }`, {}, ctx.worker);
      expect(other.errors).toBeUndefined();
    } finally {
      process.env.MFA_ENFORCE_PRIVILEGED = old;
    }
  });
});
