import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { withTenant } from '../src/lib/tenant.js';
import { makeCompany, makeClient, makeProject } from './helpers/factory.js';

let a: any;
let b: any;

beforeAll(async () => {
  a = await makeCompany('RLS A');
  b = await makeCompany('RLS B');
  const ca = await makeClient(a.id);
  const cb = await makeClient(b.id);
  a.project = await makeProject(a.id, ca.id, { name: 'A project' });
  b.project = await makeProject(b.id, cb.id, { name: 'B project' });
});

describe('row-level security', () => {
  it('shows only the tenant rows inside a tenant transaction', async () => {
    const names = await withTenant(prisma, a.id, async (tx) => {
      const rows = await tx.project.findMany({ select: { name: true } });
      return rows.map((r) => r.name);
    });
    expect(names).toContain('A project');
    expect(names).not.toContain('B project');
  });

  it('cannot update another tenant row', async () => {
    const count = await withTenant(prisma, a.id, async (tx) => {
      const res = await tx.project.updateMany({
        where: { id: b.project.id },
        data: { name: 'hacked' },
      });
      return res.count;
    });
    expect(count).toBe(0);
  });

  it('returns nothing without a tenant setting, even as the restricted role', async () => {
    const rows = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE reef_app');
      return tx.project.findMany({ select: { id: true } });
    });
    expect(rows).toHaveLength(0);
  });

  it('keeps the audit log append-only for the API role', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SET LOCAL ROLE reef_app');
        await tx.$executeRawUnsafe('DELETE FROM "AuditLog" WHERE false');
      })
    ).rejects.toThrow();
  });
});
