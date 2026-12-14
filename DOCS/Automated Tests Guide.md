# Automated Tests Guide

This guide adds automated tests to the construction API. The tests protect the three things that must never break: company isolation, role permissions, and the location check. They run against a separate test database, never your real data. This is part one: setup and the test helpers. Later parts add the permission, location and flow tests.

## 1. What we test and why

- **Company isolation**: a user from one company never sees or changes another company's data.
- **Permissions**: each role sees and does only what the CASL rules allow, including the accountant rules and company-wide access.
- **Location check**: reports near the site are verified, and far, mocked, old or inaccurate ones get the right flags.
- **Main flows**: invitations, the signing rule before construction, report submission and review.

Tests call the real GraphQL server in memory, with a real PostgreSQL test database, so they catch mistakes in queries and rules, not only in functions.

## 2. Install the test tools

```bash
npm install -D vitest
```

Vitest runs TypeScript directly and works with the project's ES modules without extra setup.

## 3. A separate test database

Create a second database, with PostGIS, only for tests.

```sql
CREATE DATABASE construction_test;
\c construction_test
CREATE EXTENSION IF NOT EXISTS postgis;
```

Create a file named `.env.test` in the project root.

```bash
DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/construction_test?schema=public"
JWT_SECRET="test-secret-not-for-production"
SUPER_JWT_SECRET="test-super-secret"
STORAGE_DRIVER="local"
LOCAL_UPLOAD_DIR="./uploads-test"
PUSH_ENABLED="false"
```

Add `.env.test` and `uploads-test` to `.gitignore`.

```text
.env.test
uploads-test
```

The test setup below refuses to run unless the database name ends with `_test`. This protects your real data from being wiped by a mistake.

## 4. Scripts and configuration

Add these scripts to `package.json`.

```json
{
  "scripts": {
    "test": "dotenv -e .env.test -- vitest run",
    "test:watch": "dotenv -e .env.test -- vitest",
    "test:db": "dotenv -e .env.test -- prisma migrate deploy"
  }
}
```

Install the small tool that loads the test environment file.

```bash
npm install -D dotenv-cli
```

Prepare the test database tables once, and again whenever the schema changes.

```bash
npm run test:db
```

Create `vitest.config.ts` in the project root.

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    // Tests share one database, so run files one after another
    fileParallelism: false,
    testTimeout: 20000,
  },
});
```

## 5. Setup file

Create `tests/setup.ts`. It checks the database name and clears all tables before each test file, so every file starts clean.

```ts
import { beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/lib/prisma.js';

beforeAll(async () => {
  const url = process.env.DATABASE_URL ?? '';
  const dbName = url.split('/').pop()?.split('?')[0] ?? '';
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run tests on database "${dbName}"`);
  }

  // Clear every table except Prisma's own migration table
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT IN ('_prisma_migrations', 'spatial_ref_sys')
  `;
  if (tables.length > 0) {
    const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});
```

## 6. Run the API in memory

Tests send GraphQL requests straight to Apollo, without opening a network port. Create `tests/helpers/server.ts`.

```ts
import { ApolloServer } from '@apollo/server';
import { typeDefs } from '../../src/graphql/typeDefs.js';
import { resolvers } from '../../src/graphql/resolvers/index.js';
import { buildContext, Context } from '../../src/context.js';

const server = new ApolloServer<Context>({ typeDefs, resolvers });
let started = false;

export type Caller = { token?: string };

// Sends one GraphQL request as a given user, and returns data and errors
export const gql = async <T = any>(
  query: string,
  variables: Record<string, unknown> = {},
  caller: Caller = {}
): Promise<{ data?: T; errors?: { message: string; code?: string }[] }> => {
  if (!started) {
    await server.start();
    started = true;
  }

  const req = {
    headers: caller.token ? { authorization: `Bearer ${caller.token}` } : {},
    socket: { remoteAddress: '127.0.0.1' },
  };
  const contextValue = await buildContext({ req });

  const res = await server.executeOperation({ query, variables }, { contextValue });
  if (res.body.kind !== 'single') throw new Error('Unexpected response');

  const body = res.body.singleResult;
  return {
    data: body.data as T | undefined,
    errors: body.errors?.map((e) => ({
      message: e.message,
      code: e.extensions?.code as string | undefined,
    })),
  };
};
```

The context code from the earlier guides expects an Express request. The small fake request above provides the two things it reads, the headers and the remote address.

## 7. Factory helpers

Factories create the data each test needs, directly in the database, so tests stay short and do not depend on each other. Create `tests/helpers/factory.ts`.

```ts
import { prisma } from '../../src/lib/prisma.js';
import { hashPassword, signToken } from '../../src/lib/auth.js';

let counter = 0;
const next = () => ++counter;

export const makeCompany = (name = `Company ${next()}`) =>
  prisma.company.create({ data: { name } });

export const makeUser = async (
  companyId: string,
  role: 'OWNER' | 'ENGINEER' | 'SUPERVISOR' | 'ACCOUNTANT' | 'WORKER' | 'CLIENT',
  extra: { companyWideAccess?: boolean } = {}
) => {
  const n = next();
  const user = await prisma.user.create({
    data: {
      companyId,
      fullName: `${role} ${n}`,
      phone: `0700${String(n).padStart(6, '0')}`,
      passwordHash: await hashPassword('password123'),
      role,
      companyWideAccess: extra.companyWideAccess ?? false,
    },
  });
  const token = signToken({
    userId: user.id, companyId, role, companyWide: user.companyWideAccess,
  });
  return { user, token };
};

export const makeClient = (companyId: string, name = `Client ${next()}`) =>
  prisma.client.create({ data: { companyId, type: 'PERSON', name } });

// Site is placed near Dar es Salaam city centre
export const SITE = { lat: -6.8, lng: 39.28 };

export const makeProject = (
  companyId: string,
  clientId: string,
  extra: { phase?: any; name?: string } = {}
) =>
  prisma.project.create({
    data: {
      companyId,
      clientId,
      name: extra.name ?? `Project ${next()}`,
      type: 'HOUSE',
      phase: extra.phase ?? 'CONSTRUCTION',
      siteLat: SITE.lat,
      siteLng: SITE.lng,
      siteRadiusM: 200,
      totalBudget: 10_000_000,
    },
  });

export const addMember = (projectId: string, userId: string, role: any) =>
  prisma.projectMember.create({ data: { projectId, userId, role } });

export const makeStage = (companyId: string, projectId: string, name = 'Foundation') =>
  prisma.stage.create({ data: { companyId, projectId, name, position: 1 } });

export const makeTask = (
  companyId: string,
  projectId: string,
  stageId: string,
  assigneeId?: string
) =>
  prisma.task.create({
    data: {
      companyId, projectId, stageId,
      title: `Task ${next()}`,
      assigneeId: assigneeId ?? null,
    },
  });
```

This factory still uses the single `fullName` field from the first schema. If you applied the change file for first and last name, replace that line with `firstName` and `lastName`.

## 8. A first test to prove the setup

Create `tests/health.test.ts`.

```ts
import { describe, it, expect } from 'vitest';
import { gql } from './helpers/server.js';

describe('setup', () => {
  it('answers the health query', async () => {
    const res = await gql('query { health }');
    expect(res.errors).toBeUndefined();
    expect(res.data?.health).toBe('Construction API is running');
  });

  it('returns nothing for me when not logged in', async () => {
    const res = await gql('query { me { id } }');
    expect(res.data?.me).toBeNull();
  });
});
```

Run it.

```bash
npm test
```

Both tests should pass. If the database name check fails, your `.env.test` is not being loaded. If a table is missing, run `npm run test:db` again.

## 9. What comes next

Part two writes the company isolation and permission tests. Part three writes the location check tests and the main flow tests. They are added to this same document, one part at a time.

## 10. Part two: company isolation tests

These are the most important tests in the whole project. If one fails, one company may be able to see another company's data. Create `tests/isolation.test.ts`.

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany, makeUser, makeClient, makeProject, addMember,
  makeStage, makeTask,
} from './helpers/factory.js';

let a: any; // company A data
let b: any; // company B data

beforeAll(async () => {
  const companyA = await makeCompany('Company A');
  const companyB = await makeCompany('Company B');

  const ownerA = await makeUser(companyA.id, 'OWNER');
  const ownerB = await makeUser(companyB.id, 'OWNER');
  const workerA = await makeUser(companyA.id, 'WORKER');

  const clientA = await makeClient(companyA.id);
  const projectA = await makeProject(companyA.id, clientA.id);
  await addMember(projectA.id, workerA.user.id, 'WORKER');
  const stageA = await makeStage(companyA.id, projectA.id);
  const taskA = await makeTask(companyA.id, projectA.id, stageA.id, workerA.user.id);

  a = { companyA, ownerA, workerA, clientA, projectA, stageA, taskA };
  b = { companyB, ownerB };
});

describe('company isolation', () => {
  it('owner of company A sees the project', async () => {
    const res = await gql('query { projects { id } }', {}, a.ownerA);
    expect(res.data?.projects.map((p: any) => p.id)).toContain(a.projectA.id);
  });

  it('owner of company B sees no projects of company A', async () => {
    const res = await gql('query { projects { id } }', {}, b.ownerB);
    expect(res.data?.projects).toEqual([]);
  });

  it('owner of company B cannot open a project of company A by its id', async () => {
    const res = await gql(
      'query($id: ID!) { project(id: $id) { id name } }',
      { id: a.projectA.id },
      b.ownerB
    );
    expect(res.data?.project ?? null).toBeNull();
  });

  it('owner of company B cannot read budget lines of company A', async () => {
    const res = await gql(
      'query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }',
      { id: a.projectA.id },
      b.ownerB
    );
    expect(res.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('owner of company B cannot add an expense to a project of company A', async () => {
    const res = await gql(
      `mutation($input: ExpenseInput!) { addExpense(input: $input) { id } }`,
      { input: {
        projectId: a.projectA.id, amount: '1000',
        description: 'sneaky', spentOn: new Date().toISOString(),
      } },
      b.ownerB
    );
    expect(res.errors).toBeDefined();
    expect(res.data?.addExpense ?? null).toBeNull();
  });

  it('owner of company B cannot create a stage in a project of company A', async () => {
    const res = await gql(
      `mutation($input: StageInput!) { createStage(input: $input) { id } }`,
      { input: { projectId: a.projectA.id, name: 'Hacked stage' } },
      b.ownerB
    );
    expect(res.errors).toBeDefined();
  });

  it('owner of company B cannot read a task of company A', async () => {
    const res = await gql(
      'query($id: ID!) { task(id: $id) { id } }',
      { id: a.taskA.id },
      b.ownerB
    );
    expect(res.data?.task ?? null).toBeNull();
  });

  it('owner of company B cannot read clients of company A', async () => {
    const res = await gql('query { clients { id } }', {}, b.ownerB);
    expect(res.data?.clients).toEqual([]);
  });

  it('a request with no token sees nothing', async () => {
    const res = await gql('query { projects { id } }');
    expect(res.errors?.[0].code).toBe('UNAUTHENTICATED');
  });
});
```

Every test here is written from the attacker's side. When you add a new feature later, add one isolation test for it in the same style: create data in company A, then try to touch it as company B.

## 11. Part two: role permission tests

These tests check each role against the rules from the permissions guide, including your accountant rules. Create `tests/permissions.test.ts`.

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany, makeUser, makeClient, makeProject, addMember,
  makeStage, makeTask,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Permissions Co');
  const client = await makeClient(company.id);

  // Three projects, so we can see who is allowed to see which
  const p1 = await makeProject(company.id, client.id, { name: 'Project One' });
  const p2 = await makeProject(company.id, client.id, { name: 'Project Two' });
  const p3 = await makeProject(company.id, client.id, { name: 'Project Three' });

  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const accountant = await makeUser(company.id, 'ACCOUNTANT');
  const wideAccountant = await makeUser(company.id, 'ACCOUNTANT', { companyWideAccess: true });
  const worker = await makeUser(company.id, 'WORKER');
  const otherWorker = await makeUser(company.id, 'WORKER');

  // Assignments: engineer, supervisor and accountant are on project one only
  await addMember(p1.id, engineer.user.id, 'ENGINEER');
  await addMember(p1.id, supervisor.user.id, 'SUPERVISOR');
  await addMember(p1.id, accountant.user.id, 'ACCOUNTANT');
  await addMember(p1.id, worker.user.id, 'WORKER');
  await addMember(p1.id, otherWorker.user.id, 'WORKER');

  const stage = await makeStage(company.id, p1.id);
  const myTask = await makeTask(company.id, p1.id, stage.id, worker.user.id);
  const theirTask = await makeTask(company.id, p1.id, stage.id, otherWorker.user.id);

  ctx = {
    company, client, p1, p2, p3, owner, engineer, supervisor,
    accountant, wideAccountant, worker, otherWorker, stage, myTask, theirTask,
  };
});

const projectNames = async (caller: any) => {
  const res = await gql('query { projects { name } }', {}, caller);
  return (res.data?.projects ?? []).map((p: any) => p.name).sort();
};

describe('who sees which projects', () => {
  it('the owner sees every project in the company', async () => {
    expect(await projectNames(ctx.owner)).toEqual(
      ['Project One', 'Project Three', 'Project Two']
    );
  });

  it('an accountant sees only the projects they are assigned to', async () => {
    expect(await projectNames(ctx.accountant)).toEqual(['Project One']);
  });

  it('an accountant with company-wide access sees every project', async () => {
    expect(await projectNames(ctx.wideAccountant)).toEqual(
      ['Project One', 'Project Three', 'Project Two']
    );
  });

  it('an engineer sees only the projects they are assigned to', async () => {
    expect(await projectNames(ctx.engineer)).toEqual(['Project One']);
  });

  it('a worker sees only the projects they belong to', async () => {
    expect(await projectNames(ctx.worker)).toEqual(['Project One']);
  });

  it('turning on company-wide access takes effect on the next request', async () => {
    const extra = await makeUser(ctx.company.id, 'ACCOUNTANT');
    expect(await projectNames(extra)).toEqual([]);

    await prisma.user.update({
      where: { id: extra.user.id }, data: { companyWideAccess: true },
    });
    // The token is the same one, the database decides
    expect((await projectNames(extra)).length).toBe(3);
  });

  it('a deactivated user loses access immediately', async () => {
    const temp = await makeUser(ctx.company.id, 'ENGINEER');
    await addMember(ctx.p1.id, temp.user.id, 'ENGINEER');
    expect(await projectNames(temp)).toEqual(['Project One']);

    await prisma.user.update({
      where: { id: temp.user.id }, data: { isActive: false },
    });
    const res = await gql('query { projects { name } }', {}, temp);
    expect(res.errors?.[0].code).toBe('UNAUTHENTICATED');
  });
});

describe('budget amounts', () => {
  const budget = (caller: any, projectId: string) =>
    gql('query($id: ID!) { project(id: $id) { totalBudget } }', { id: projectId }, caller);

  it('owner, engineer and accountant see the budget', async () => {
    for (const who of [ctx.owner, ctx.engineer, ctx.accountant]) {
      const res = await budget(who, ctx.p1.id);
      expect(res.data?.project.totalBudget).not.toBeNull();
    }
  });

  it('supervisor and worker do not see the budget amount', async () => {
    for (const who of [ctx.supervisor, ctx.worker]) {
      const res = await budget(who, ctx.p1.id);
      expect(res.data?.project.totalBudget).toBeNull();
    }
  });

  it('a worker cannot read the budget summary', async () => {
    const res = await gql(
      'query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }',
      { id: ctx.p1.id },
      ctx.worker
    );
    expect(res.errors).toBeDefined();
  });

  it('an assigned accountant cannot read the budget of another project', async () => {
    const res = await gql(
      'query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }',
      { id: ctx.p2.id },
      ctx.accountant
    );
    expect(res.errors?.[0].code).toBe('NOT_FOUND');
  });

  it('a company-wide accountant can read the budget of any project', async () => {
    const res = await gql(
      'query($id: ID!) { budgetSummary(projectId: $id) { totalBudget } }',
      { id: ctx.p2.id },
      ctx.wideAccountant
    );
    expect(res.errors).toBeUndefined();
  });
});

describe('tasks', () => {
  it('a worker sees only their own task', async () => {
    const res = await gql('query { myTasks { id } }', {}, ctx.worker);
    const ids = res.data?.myTasks.map((t: any) => t.id);
    expect(ids).toContain(ctx.myTask.id);
    expect(ids).not.toContain(ctx.theirTask.id);
  });

  it('a worker cannot open a task assigned to someone else', async () => {
    const res = await gql(
      'query($id: ID!) { task(id: $id) { id } }',
      { id: ctx.theirTask.id },
      ctx.worker
    );
    expect(res.data?.task ?? null).toBeNull();
  });

  it('a worker cannot assign tasks', async () => {
    const res = await gql(
      'mutation($id: ID!, $to: ID) { assignTask(id: $id, assigneeId: $to) { id } }',
      { id: ctx.theirTask.id, to: ctx.worker.user.id },
      ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('a worker cannot mark their own task as done', async () => {
    const res = await gql(
      'mutation($id: ID!) { updateTaskStatus(id: $id, status: DONE) { id } }',
      { id: ctx.myTask.id },
      ctx.worker
    );
    expect(res.errors).toBeDefined();
  });

  it('a supervisor can assign a task to a project member', async () => {
    const res = await gql(
      'mutation($id: ID!, $to: ID) { assignTask(id: $id, assigneeId: $to) { id } }',
      { id: ctx.myTask.id, to: ctx.worker.user.id },
      ctx.supervisor
    );
    expect(res.errors).toBeUndefined();
  });

  it('a task cannot be given to someone outside the project', async () => {
    const outsider = await makeUser(ctx.company.id, 'WORKER');
    const res = await gql(
      'mutation($id: ID!, $to: ID) { assignTask(id: $id, assigneeId: $to) { id } }',
      { id: ctx.myTask.id, to: outsider.user.id },
      ctx.supervisor
    );
    expect(res.errors).toBeDefined();
  });
});

describe('invitations and company-wide access', () => {
  it('a worker cannot create an invitation', async () => {
    const res = await gql(
      'mutation { createInvitation(input: { role: WORKER }) { code } }',
      {}, ctx.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('nobody can invite an owner', async () => {
    const res = await gql(
      'mutation { createInvitation(input: { role: OWNER }) { code } }',
      {}, ctx.owner
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('only the owner can give an accountant company-wide access', async () => {
    const mutation =
      'mutation($id: ID!) { setCompanyWideAccess(userId: $id, enabled: true) { id } }';
    const asEngineer = await gql(mutation, { id: ctx.accountant.user.id }, ctx.engineer);
    expect(asEngineer.errors?.[0].code).toBe('FORBIDDEN');

    const asOwner = await gql(mutation, { id: ctx.accountant.user.id }, ctx.owner);
    expect(asOwner.errors).toBeUndefined();
  });

  it('company-wide access cannot be given to a worker', async () => {
    const res = await gql(
      'mutation($id: ID!) { setCompanyWideAccess(userId: $id, enabled: true) { id } }',
      { id: ctx.worker.user.id },
      ctx.owner
    );
    expect(res.errors).toBeDefined();
  });
});
```

One test at the end of this file changes the accountant to company-wide. Because each test file starts with a cleared database, this does not leak into other files, but tests inside one file run in order, so keep that test last in its group or create a fresh accountant for it.

## 12. What failures mean

- A failing isolation test is a security bug. Fix it before anything else.
- A failing permission test means a rule in `defineAbility.ts` or a resolver check is wrong, or the test describes a rule that you changed on purpose. If you changed the rule on purpose, change the test in the same commit.
- If many tests fail at once with login errors, check that the factory matches your current user model, for example first and last name instead of full name.

## 13. What comes next

Part three adds the location check tests and the main flow tests: signing before construction, invitations, report submission and review. It is added to this same document.

## 14. Part three: location check tests

These tests call the location check function directly, with fixed times, so results never change from day to day. They need the PostGIS extension in the test database. Create `tests/location.test.ts`.

```ts
import { describe, it, expect } from 'vitest';
import { checkLocation } from '../src/lib/locationCheck.js';
import { distanceMetres } from '../src/lib/geo.js';
import { SITE } from './helpers/factory.js';

const NOW = new Date('2026-12-14T10:00:00Z');

const base = {
  siteLat: SITE.lat,
  siteLng: SITE.lng,
  siteRadiusM: 200,
  lat: SITE.lat,
  lng: SITE.lng,
  accuracyM: 10,
  mockLocation: false,
  capturedAt: NOW,
  receivedAt: NOW,
};

// About 0.001 degrees of latitude is 111 metres
const northBy = (metres: number) => SITE.lat + metres / 111_000;

describe('distance', () => {
  it('is zero for the same point', async () => {
    expect(await distanceMetres(SITE.lat, SITE.lng, SITE.lat, SITE.lng)).toBeCloseTo(0, 1);
  });

  it('measures about 111 metres for 0.001 degrees of latitude', async () => {
    const d = await distanceMetres(SITE.lat + 0.001, SITE.lng, SITE.lat, SITE.lng);
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(118);
  });

  it('uses longitude first, as PostGIS expects', async () => {
    // If latitude and longitude were swapped, this point would be thousands of km away
    const d = await distanceMetres(SITE.lat, SITE.lng + 0.001, SITE.lat, SITE.lng);
    expect(d).toBeLessThan(120);
  });
});

describe('location check', () => {
  it('verifies a report taken at the site', async () => {
    const r = await checkLocation(base);
    expect(r.verified).toBe(true);
    expect(r.flags).toEqual([]);
  });

  it('verifies a report 100 metres from the site', async () => {
    const r = await checkLocation({ ...base, lat: northBy(100) });
    expect(r.verified).toBe(true);
  });

  it('flags a report 2 kilometres away as outside the radius', async () => {
    const r = await checkLocation({ ...base, lat: northBy(2000) });
    expect(r.verified).toBe(false);
    expect(r.flags).toContain('OUTSIDE_RADIUS');
    expect(r.distanceFromSite).toBeGreaterThan(1900);
  });

  it('gives the worker the benefit of a small GPS accuracy circle', async () => {
    // 250 metres away, but the phone says it is accurate only to 80 metres
    const r = await checkLocation({ ...base, lat: northBy(250), accuracyM: 80 });
    expect(r.flags).not.toContain('OUTSIDE_RADIUS');
  });

  it('does not let a huge accuracy circle excuse a far-away report', async () => {
    const r = await checkLocation({ ...base, lat: northBy(2000), accuracyM: 5000 });
    expect(r.flags).toContain('OUTSIDE_RADIUS');
    expect(r.flags).toContain('POOR_ACCURACY');
  });

  it('flags a mock location even when the position is exactly right', async () => {
    const r = await checkLocation({ ...base, mockLocation: true });
    expect(r.verified).toBe(false);
    expect(r.flags).toContain('MOCK_LOCATION');
  });

  it('flags a report with no position at all', async () => {
    const r = await checkLocation({ ...base, lat: null, lng: null });
    expect(r.verified).toBe(false);
    expect(r.flags).toContain('NO_LOCATION');
    expect(r.distanceFromSite).toBeNull();
  });

  it('flags poor GPS accuracy', async () => {
    const r = await checkLocation({ ...base, accuracyM: 300 });
    expect(r.flags).toContain('POOR_ACCURACY');
  });

  it('flags a capture older than 48 hours', async () => {
    const old = new Date(NOW.getTime() - 72 * 60 * 60 * 1000);
    const r = await checkLocation({ ...base, capturedAt: old });
    expect(r.flags).toContain('OLD_CAPTURE');
  });

  it('accepts a capture that is a few hours old, as after a weak connection', async () => {
    const hours = new Date(NOW.getTime() - 5 * 60 * 60 * 1000);
    const r = await checkLocation({ ...base, capturedAt: hours });
    expect(r.flags).not.toContain('OLD_CAPTURE');
  });

  it('flags a capture time in the future, which means the phone clock was changed', async () => {
    const future = new Date(NOW.getTime() + 60 * 60 * 1000);
    const r = await checkLocation({ ...base, capturedAt: future });
    expect(r.flags).toContain('CLOCK_MISMATCH');
  });

  it('can raise several flags at once', async () => {
    const r = await checkLocation({
      ...base,
      lat: northBy(3000),
      mockLocation: true,
      capturedAt: new Date(NOW.getTime() - 100 * 60 * 60 * 1000),
    });
    expect(r.flags).toEqual(
      expect.arrayContaining(['OUTSIDE_RADIUS', 'MOCK_LOCATION', 'OLD_CAPTURE'])
    );
  });
});
```

The 200 metre radius, the 100 metre accuracy limit and the 48 hour age limit are written into these tests on purpose. If you change a limit in `locationCheck.ts`, these tests fail, which reminds you to confirm the change is intended.

## 15. Part three: main flow tests

These tests follow the real journeys through the API. Create `tests/flows.test.ts`. They use small helper functions for the repeated GraphQL calls.

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import {
  makeCompany, makeUser, makeClient, makeProject, addMember,
  makeStage, makeTask, SITE,
} from './helpers/factory.js';
import { prisma } from '../src/lib/prisma.js';
import { signToken } from '../src/lib/auth.js';

let f: any;

beforeAll(async () => {
  const company = await makeCompany('Flow Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const supervisor = await makeUser(company.id, 'SUPERVISOR');
  const worker = await makeUser(company.id, 'WORKER');
  const client = await makeClient(company.id);

  // A project still in planning, to test the signing rule
  const planning = await makeProject(company.id, client.id, { phase: 'PLANNING' });
  await addMember(planning.id, engineer.user.id, 'ENGINEER');

  // A project in construction, for reports
  const building = await makeProject(company.id, client.id, { phase: 'CONSTRUCTION' });
  await addMember(building.id, engineer.user.id, 'ENGINEER');
  await addMember(building.id, supervisor.user.id, 'SUPERVISOR');
  await addMember(building.id, worker.user.id, 'WORKER');
  const stage = await makeStage(company.id, building.id);
  const task = await makeTask(company.id, building.id, stage.id, worker.user.id);

  f = { company, owner, engineer, supervisor, worker, client, planning, building, stage, task };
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
  const key = `${f.company.id}/${projectId}/photos/${Math.random().toString(36).slice(2)}.jpg`;
  await prisma.storedFile.create({
    data: {
      companyId: f.company.id, projectId, key,
      originalName: 'site.jpg', contentType: 'image/jpeg',
      sizeBytes: 1000, kind: 'photo', uploadedBy: f.worker.user.id,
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
  return gql(SUBMIT, {
    input: {
      clientReportId: `r-${Math.random().toString(36).slice(2)}`,
      ...pending(),
      media: [{ type: 'PHOTO', fileKey: key, capturedAt: new Date().toISOString() }],
      ...overrides,
    },
  }, caller);
};

describe('signing before construction', () => {
  it('blocks construction when no contract is signed', async () => {
    // The project must be in signing first
    await prisma.project.update({ where: { id: f.planning.id }, data: { phase: 'SIGNING' } });
    const res = await gql(
      'mutation($id: ID!) { changeProjectPhase(id: $id, phase: CONSTRUCTION) { id } }',
      { id: f.planning.id }, f.owner
    );
    expect(res.errors?.[0].message).toMatch(/contract is signed/i);
  });

  it('allows construction once a current contract is signed', async () => {
    await prisma.document.create({
      data: {
        companyId: f.company.id, projectId: f.planning.id,
        category: 'CONTRACT', title: 'Contract', fileUrl: 'x',
        status: 'SIGNED', isCurrent: true, uploadedBy: f.owner.user.id,
      },
    });
    const res = await gql(
      'mutation($id: ID!) { changeProjectPhase(id: $id, phase: CONSTRUCTION) { phase } }',
      { id: f.planning.id }, f.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data?.changeProjectPhase.phase).toBe('CONSTRUCTION');
  });

  it('moves one phase at a time', async () => {
    const p = await makeProject(f.company.id, f.client.id, { phase: 'PLANNING' });
    const res = await gql(
      'mutation($id: ID!) { changeProjectPhase(id: $id, phase: HANDOVER) { id } }',
      { id: p.id }, f.owner
    );
    expect(res.errors).toBeDefined();
  });

  it('does not allow tasks before construction starts', async () => {
    const p = await makeProject(f.company.id, f.client.id, { phase: 'PLANNING' });
    const s = await makeStage(f.company.id, p.id);
    const res = await gql(
      'mutation($input: TaskInput!) { createTask(input: $input) { id } }',
      { input: { stageId: s.id, title: 'Too early' } }, f.owner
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
    const res = await gql(SUBMIT, {
      input: {
        clientReportId: `r-${Math.random().toString(36).slice(2)}`,
        ...pending(),
        media: [{ type: 'PHOTO', fileKey: wrongKey, capturedAt: new Date().toISOString() }],
      },
    }, f.worker);
    expect(res.errors).toBeDefined();
  });

  it('refuses a report with no photo or video', async () => {
    const res = await gql(SUBMIT, {
      input: {
        clientReportId: `r-${Math.random().toString(36).slice(2)}`,
        ...pending(),
        media: [],
      },
    }, f.worker);
    expect(res.errors).toBeDefined();
  });
});

describe('reviewing reports', () => {
  it('lets a supervisor approve a verified report without a note', async () => {
    const sent = await submit(f.worker);
    const res = await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }',
      { id: sent.data?.submitReport.id }, f.supervisor
    );
    expect(res.data?.reviewReport.status).toBe('APPROVED');
  });

  it('requires a note to approve an unverified report', async () => {
    const sent = await submit(f.worker, { lat: SITE.lat + 0.02 });
    const id = sent.data?.submitReport.id;

    const without = await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }',
      { id }, f.supervisor
    );
    expect(without.errors).toBeDefined();

    const withNote = await gql(
      'mutation($id: ID!, $note: String) { reviewReport(id: $id, approve: true, note: $note) { status } }',
      { id, note: 'Site visit confirmed by phone' }, f.supervisor
    );
    expect(withNote.data?.reviewReport.status).toBe('APPROVED');
  });

  it('requires a note to reject a report', async () => {
    const sent = await submit(f.worker);
    const res = await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: false) { status } }',
      { id: sent.data?.submitReport.id }, f.supervisor
    );
    expect(res.errors).toBeDefined();
  });

  it('does not let a worker review reports', async () => {
    const sent = await submit(f.worker);
    const res = await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }',
      { id: sent.data?.submitReport.id }, f.worker
    );
    expect(res.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('does not allow a second review of the same report', async () => {
    const sent = await submit(f.worker);
    const id = sent.data?.submitReport.id;
    const mutation = 'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }';
    await gql(mutation, { id }, f.supervisor);
    const again = await gql(mutation, { id }, f.supervisor);
    expect(again.errors).toBeDefined();
  });

  it('raises the task progress when a report with progress is approved', async () => {
    const sent = await submit(f.worker, { progressPercent: 60 });
    await gql(
      'mutation($id: ID!) { reviewReport(id: $id, approve: true) { status } }',
      { id: sent.data?.submitReport.id }, f.supervisor
    );
    const t = await prisma.task.findUnique({ where: { id: f.task.id } });
    expect(t?.progressPercent).toBe(60);
  });
});

describe('what a client may see', () => {
  it('sees approved reports only, without coordinates or flags', async () => {
    const link = await makeUser(f.company.id, 'CLIENT');
    await prisma.clientUser.create({
      data: { companyId: f.company.id, userId: link.user.id, clientId: f.client.id },
    });

    const res = await gql(
      `query($id: ID!) {
        reports(projectId: $id) { status captureLat captureLng flags distanceFromSite }
      }`,
      { id: f.building.id }, link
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
      { input: {
        code, fullName: 'New Person', phone, password: 'strongpass123',
        device: { deviceId: 'test-device', deviceName: 'Test' },
      } }
    );

  const invite = async (role = 'WORKER', extra = '') => {
    const res = await gql(
      `mutation { createInvitation(input: { role: ${role} ${extra} }) { code } }`,
      {}, f.owner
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
      {}, f.owner
    );
    await gql(
      'mutation($id: ID!) { cancelInvitation(id: $id) }',
      { id: created.data?.createInvitation.id }, f.owner
    );
    const res = await join(created.data?.createInvitation.code, '0711000006');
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
```

Several flow tests use the join mutation with a `device` field and the `fullName` field. These follow the biometric login change file and the first schema. If you applied the first and last name change, replace `fullName` with `firstName` and `lastName` in the test input. If you have not applied the biometric change file yet, remove the `device` object.

The invitation expiry test updates every invitation in the table, which is fine in the test database because it is cleared between files. The tests in one file run in order and share data, so if you reorder them, check that each test still creates what it needs.

## 16. Run everything

```bash
npm test
```

All files run one after another. A good first target is that every test passes on a fresh checkout and a fresh test database. To run one file, add its name.

```bash
npm test -- tests/location.test.ts
```

While building a feature, `npm run test:watch` reruns the tests each time you save a file.

## 17. Habits that keep the tests useful

- Every bug you find in real use gets a test that fails first, then the fix that makes it pass.
- Every new resolver gets at least one permission test and one isolation test.
- Run the full suite before every deployment. A deployment with failing tests does not go out.
- Later, run the tests automatically on every push with a free CI service such as GitHub Actions, with a PostgreSQL and PostGIS service container.

## 18. What is left on the backend

1. PDF progress reports for clients and the company.
2. Rate limiting and security headers across the API.
3. Deployment: a server, a managed PostgreSQL with PostGIS, HTTPS, backups and logging.
