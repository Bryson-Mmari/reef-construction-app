# Stages, Tasks and Progress Reports Guide

This guide adds the construction work itself: stages, tasks, and progress reports with photos, videos and a location check. A report taken far from the site is accepted but flagged as unverified, so the engineer reviews it and decides. It builds on the earlier guides, the core features guide and the file storage guide.

## 1. How it works

- A project has stages, such as foundation, walls, roofing and finishing. Each stage has tasks.
- An engineer or supervisor creates tasks and assigns them to workers who are members of the project.
- A worker opens a task, takes photos or a video with the in-app camera, writes notes, and submits a report. The phone records the GPS position and time at the moment of capture.
- The server compares the position to the project site, using PostGIS. Inside the allowed distance the report is marked verified. Outside it, or with other warning signs, the report is accepted and marked unverified with the reasons listed.
- A supervisor or engineer reviews each report and approves or rejects it. Approved reports become visible to the client.
- Reports submitted offline keep their original capture time and position, and upload when the connection returns.

## 2. Schema changes

The report needs a few more fields, and photos need their own capture position. Update these models.

```prisma
enum LocationFlag {
  OUTSIDE_RADIUS
  MOCK_LOCATION
  POOR_ACCURACY
  OLD_CAPTURE
  CLOCK_MISMATCH
  NO_LOCATION
}

model ProgressReport {
  id               String         @id @default(uuid())
  companyId        String
  projectId        String
  taskId           String
  authorId         String
  notes            String?
  capturedAt       DateTime       // phone time at capture
  receivedAt       DateTime       @default(now()) // server time at upload
  captureLat       Float?
  captureLng       Float?
  accuracyM        Float?         // GPS accuracy in metres, from the phone
  distanceFromSite Float?         // metres, calculated on the server
  locationVerified Boolean        @default(false)
  flags            LocationFlag[]
  mockLocation     Boolean        @default(false)
  clientReportId   String?        // random ID made by the app, stops duplicates
  status           ReportStatus   @default(PENDING_REVIEW)
  reviewedById     String?
  reviewedAt       DateTime?
  reviewNote       String?
  progressPercent  Int?           // worker's estimate for the task, 0 to 100

  task             Task           @relation(fields: [taskId], references: [id])
  author           User           @relation(fields: [authorId], references: [id])
  media            Media[]

  @@unique([authorId, clientReportId])
  @@index([companyId])
  @@index([projectId, status])
  @@index([taskId])
}

model Media {
  id         String    @id @default(uuid())
  companyId  String
  reportId   String
  type       MediaType
  fileKey    String    // the storage key returned by the upload endpoint
  capturedAt DateTime
  lat        Float?
  lng        Float?
  createdAt  DateTime  @default(now())

  report     ProgressReport @relation(fields: [reportId], references: [id])

  @@index([companyId])
  @@index([reportId])
}
```

The old `fileUrl` and `thumbUrl` fields on `Media` are replaced by `fileKey`. Thumbnails can be made later.

Tasks also get a few fields.

```prisma
model Task {
  // existing fields stay the same
  priority        Int @default(2)   // 1 high, 2 normal, 3 low
  progressPercent Int @default(0)   // latest approved progress
}
```

Run the migration.

```bash
npx prisma migrate dev --name reports_location_flags
```

If you have test data, reset the development database first.

## 3. PostGIS distance check

PostGIS gives the true distance over the earth's surface, which is more accurate than simple formulas. Prisma cannot call it directly, so use one raw query. Create `src/lib/geo.ts`.

```ts
import { prisma } from './prisma.js';

// Distance in metres between two points, using PostGIS geography
export const distanceMetres = async (
  lat1: number, lng1: number, lat2: number, lng2: number
): Promise<number> => {
  const rows = await prisma.$queryRaw<{ d: number }[]>`
    SELECT ST_Distance(
      ST_SetSRID(ST_MakePoint(${lng1}, ${lat1}), 4326)::geography,
      ST_SetSRID(ST_MakePoint(${lng2}, ${lat2}), 4326)::geography
    ) AS d
  `;
  return Number(rows[0].d);
};
```

Note the order. PostGIS takes longitude first, then latitude. Getting it backwards is the most common mistake and puts every point in the wrong country.

If you do not have PostGIS yet, a plain formula called haversine gives results close enough for a 200 metre check. PostGIS is still the recommended route, because it also lets you later search for reports near a point.

## 4. The location check

Create `src/lib/locationCheck.ts`. It returns the distance, the flags, and a verified result. A report is verified only when it has no flags at all.

```ts
import { distanceMetres } from './geo.js';

export type LocationFlag =
  | 'OUTSIDE_RADIUS' | 'MOCK_LOCATION' | 'POOR_ACCURACY'
  | 'OLD_CAPTURE' | 'CLOCK_MISMATCH' | 'NO_LOCATION';

const MAX_ACCURACY_M = 100;        // GPS worse than this is not trusted
const MAX_CAPTURE_AGE_HOURS = 48; // reports older than this are flagged
const MAX_CLOCK_SKEW_MIN = 10;    // capture time in the future

export type CheckInput = {
  siteLat: number;
  siteLng: number;
  siteRadiusM: number;
  lat?: number | null;
  lng?: number | null;
  accuracyM?: number | null;
  mockLocation?: boolean | null;
  capturedAt: Date;
  receivedAt: Date;
};

export const checkLocation = async (i: CheckInput) => {
  const flags: LocationFlag[] = [];
  let distance: number | null = null;

  if (i.lat == null || i.lng == null) {
    flags.push('NO_LOCATION');
  } else {
    distance = await distanceMetres(i.lat, i.lng, i.siteLat, i.siteLng);
    // The phone's accuracy circle counts in the worker's favour, up to a limit
    const allowance = Math.min(i.accuracyM ?? 0, MAX_ACCURACY_M);
    if (distance - allowance > i.siteRadiusM) flags.push('OUTSIDE_RADIUS');
    if ((i.accuracyM ?? 0) > MAX_ACCURACY_M) flags.push('POOR_ACCURACY');
  }

  if (i.mockLocation) flags.push('MOCK_LOCATION');

  const ageHours = (i.receivedAt.getTime() - i.capturedAt.getTime()) / 36e5;
  if (ageHours > MAX_CAPTURE_AGE_HOURS) flags.push('OLD_CAPTURE');

  const futureMin = (i.capturedAt.getTime() - i.receivedAt.getTime()) / 6e4;
  if (futureMin > MAX_CLOCK_SKEW_MIN) flags.push('CLOCK_MISMATCH');

  return {
    distanceFromSite: distance,
    flags,
    verified: flags.length === 0,
  };
};
```

Flags are never used to reject a report. They only explain to the engineer why a report needs a closer look. An old capture is not always a lie, since a worker may have been offline for days, so it is shown as a warning, not a failure.

The phone clock can be changed by the worker, which is why the server also records its own receive time. A large gap between capture time and receive time shows up in the review screen, and a capture time in the future is flagged.

## 5. GraphQL types

Add to the type definitions.

```ts
enum WorkStatus { NOT_STARTED IN_PROGRESS DONE DELAYED }
enum ReportStatus { PENDING_REVIEW APPROVED REJECTED }
enum MediaType { PHOTO VIDEO FILE }
enum LocationFlag {
  OUTSIDE_RADIUS MOCK_LOCATION POOR_ACCURACY
  OLD_CAPTURE CLOCK_MISMATCH NO_LOCATION
}

type Stage {
  id: ID!
  projectId: ID!
  name: String!
  position: Int!
  status: WorkStatus!
  startDate: String
  endDate: String
  taskCount: Int!
  doneCount: Int!
  tasks: [Task!]!
}

type Task {
  id: ID!
  projectId: ID!
  stageId: ID!
  title: String!
  description: String
  status: WorkStatus!
  priority: Int!
  dueDate: String
  progressPercent: Int!
  assignee: User
  reportCount: Int!
}

type Media {
  id: ID!
  type: MediaType!
  fileKey: String!
  capturedAt: String!
  lat: Float
  lng: Float
}

type ProgressReport {
  id: ID!
  taskId: ID!
  projectId: ID!
  author: User!
  notes: String
  capturedAt: String!
  receivedAt: String!
  captureLat: Float
  captureLng: Float
  accuracyM: Float
  distanceFromSite: Float
  locationVerified: Boolean!
  flags: [LocationFlag!]!
  status: ReportStatus!
  reviewNote: String
  reviewedAt: String
  progressPercent: Int
  media: [Media!]!
}

input StageInput {
  projectId: ID!
  name: String!
  position: Int
  startDate: String
  endDate: String
}

input TaskInput {
  stageId: ID!
  title: String!
  description: String
  assigneeId: ID
  priority: Int
  dueDate: String
}

input MediaInput {
  type: MediaType!
  fileKey: String!
  capturedAt: String!
  lat: Float
  lng: Float
}

input ReportInput {
  clientReportId: String!
  taskId: ID!
  notes: String
  capturedAt: String!
  lat: Float
  lng: Float
  accuracyM: Float
  mockLocation: Boolean
  progressPercent: Int
  media: [MediaInput!]!
}

extend type Query {
  stages(projectId: ID!): [Stage!]!
  myTasks(status: WorkStatus): [Task!]!
  task(id: ID!): Task
  reports(projectId: ID!, status: ReportStatus, onlyUnverified: Boolean, skip: Int, take: Int): [ProgressReport!]!
  report(id: ID!): ProgressReport
}

extend type Mutation {
  createStage(input: StageInput!): Stage!
  updateStage(id: ID!, name: String, status: WorkStatus): Stage!
  createTask(input: TaskInput!): Task!
  assignTask(id: ID!, assigneeId: ID): Task!
  updateTaskStatus(id: ID!, status: WorkStatus!): Task!
  submitReport(input: ReportInput!): ProgressReport!
  reviewReport(id: ID!, approve: Boolean!, note: String): ProgressReport!
}
```

## 6. Stages and tasks

Create `src/graphql/resolvers/stages.ts`. Engineers and supervisors manage the work, and workers only see and update their own tasks.

```ts
import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';

const MANAGERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

const stageSchema = z.object({
  projectId: z.string().uuid(),
  name: z.string().min(2),
  position: z.number().int().min(1).optional(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
});

const taskSchema = z.object({
  stageId: z.string().uuid(),
  title: z.string().min(2),
  description: z.string().optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  priority: z.number().int().min(1).max(3).optional(),
  dueDate: z.string().optional().nullable(),
});

// A task may only be given to someone who is a member of its project
const assertAssignable = async (
  ctx: Context, projectId: string, assigneeId?: string | null
) => {
  if (!assigneeId) return;
  const member = await ctx.prisma.projectMember.findFirst({
    where: { projectId, userId: assigneeId, user: { isActive: true } },
  });
  if (!member) throw new GraphQLError('This person is not a member of the project');
};

export const stageResolvers = {
  Query: {
    stages: async (_: unknown, { projectId }: any, ctx: Context) => {
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.stage.findMany({
        where: { projectId: project.id, companyId: project.companyId },
        orderBy: { position: 'asc' },
      });
    },

    // The worker's own list, across all their projects
    myTasks: async (_: unknown, { status }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      return ctx.prisma.task.findMany({
        where: {
          companyId: user.companyId,
          assigneeId: user.userId,
          ...(status ? { status } : {}),
        },
        orderBy: [{ dueDate: 'asc' }, { priority: 'asc' }],
      });
    },

    task: async (_: unknown, { id }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const task = await ctx.prisma.task.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!task) return null;
      await loadProject(ctx, task.projectId);
      // Workers see only their own tasks
      if (user.role === 'WORKER' && task.assigneeId !== user.userId) return null;
      return task;
    },
  },

  Mutation: {
    createStage: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
      const data = stageSchema.parse(input);
      const project = await loadProject(ctx, data.projectId);

      // New stages go to the end unless a position is given
      const last = await ctx.prisma.stage.aggregate({
        where: { projectId: project.id }, _max: { position: true },
      });
      return ctx.prisma.stage.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          name: data.name,
          position: data.position ?? (last._max.position ?? 0) + 1,
          startDate: data.startDate ? new Date(data.startDate) : null,
          endDate: data.endDate ? new Date(data.endDate) : null,
        },
      });
    },

    updateStage: async (_: unknown, { id, name, status }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const stage = await ctx.prisma.stage.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!stage) throw new GraphQLError('Stage not found');
      await loadProject(ctx, stage.projectId);

      // A stage cannot be marked done while it has unfinished tasks
      if (status === 'DONE') {
        const open = await ctx.prisma.task.count({
          where: { stageId: id, status: { not: 'DONE' } },
        });
        if (open > 0) throw new GraphQLError(`${open} task(s) are not finished yet`);
      }

      return ctx.prisma.stage.update({
        where: { id },
        data: { ...(name ? { name } : {}), ...(status ? { status } : {}) },
      });
    },

    createTask: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const data = taskSchema.parse(input);

      const stage = await ctx.prisma.stage.findFirst({
        where: { id: data.stageId, companyId: user.companyId },
      });
      if (!stage) throw new GraphQLError('Stage not found');
      const project = await loadProject(ctx, stage.projectId);

      // Work starts only after the contract is signed
      if (!['CONSTRUCTION', 'HANDOVER'].includes(project.phase)) {
        throw new GraphQLError('Tasks can be added once construction has started');
      }
      await assertAssignable(ctx, project.id, data.assigneeId);

      return ctx.prisma.task.create({
        data: {
          companyId: project.companyId,
          projectId: project.id,
          stageId: stage.id,
          title: data.title,
          description: data.description ?? null,
          assigneeId: data.assigneeId ?? null,
          priority: data.priority ?? 2,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
        },
      });
    },

    assignTask: async (_: unknown, { id, assigneeId }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const task = await ctx.prisma.task.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!task) throw new GraphQLError('Task not found');
      await loadProject(ctx, task.projectId);
      await assertAssignable(ctx, task.projectId, assigneeId);
      return ctx.prisma.task.update({
        where: { id }, data: { assigneeId: assigneeId ?? null },
      });
    },

    // Workers may start their own tasks. Finishing needs an approved report.
    updateTaskStatus: async (_: unknown, { id, status }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const task = await ctx.prisma.task.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!task) throw new GraphQLError('Task not found');
      await loadProject(ctx, task.projectId);

      const isManager = MANAGERS.includes(user.role);
      const isOwnTask = task.assigneeId === user.userId;
      if (!isManager && !isOwnTask) throw forbid();

      if (status === 'DONE' && !isManager) {
        throw new GraphQLError('A supervisor or engineer marks the task done');
      }
      return ctx.prisma.task.update({ where: { id }, data: { status } });
    },
  },

  Stage: {
    tasks: (s: any, _: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      return ctx.prisma.task.findMany({
        where: {
          stageId: s.id, companyId: s.companyId,
          // workers see only their own tasks inside a stage
          ...(user.role === 'WORKER' ? { assigneeId: user.userId } : {}),
        },
        orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
      });
    },
    taskCount: (s: any, _: unknown, ctx: Context) =>
      ctx.prisma.task.count({ where: { stageId: s.id } }),
    doneCount: (s: any, _: unknown, ctx: Context) =>
      ctx.prisma.task.count({ where: { stageId: s.id, status: 'DONE' } }),
  },

  Task: {
    assignee: (t: any, _: unknown, ctx: Context) =>
      t.assigneeId
        ? ctx.prisma.user.findUnique({ where: { id: t.assigneeId } })
        : null,
    reportCount: (t: any, _: unknown, ctx: Context) =>
      ctx.prisma.progressReport.count({ where: { taskId: t.id } }),
  },
};
```

## 7. Submitting a report

This is the most important function. It checks the task, checks the files, runs the location check, saves everything in one transaction, and handles duplicate submissions from flaky connections. Create `src/graphql/resolvers/reports.ts`.

```ts
import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { loadProject } from '../../lib/projectAccess.js';
import { checkLocation } from '../../lib/locationCheck.js';
import { assertFileInProject } from '../../storage/check.js';

const reportSchema = z.object({
  clientReportId: z.string().min(8).max(100),
  taskId: z.string().uuid(),
  notes: z.string().max(5000).optional().nullable(),
  capturedAt: z.string(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  accuracyM: z.number().min(0).optional().nullable(),
  mockLocation: z.boolean().optional().nullable(),
  progressPercent: z.number().int().min(0).max(100).optional().nullable(),
  media: z.array(z.object({
    type: z.enum(['PHOTO', 'VIDEO', 'FILE']),
    fileKey: z.string().min(5),
    capturedAt: z.string(),
    lat: z.number().optional().nullable(),
    lng: z.number().optional().nullable(),
  })).min(1).max(20),
});

const MANAGERS = ['OWNER', 'ENGINEER', 'SUPERVISOR'];

export const reportResolvers = {
  Mutation: {
    submitReport: async (_: unknown, { input }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      const data = reportSchema.parse(input);

      // Retrying the same report returns the one already saved
      const duplicate = await ctx.prisma.progressReport.findUnique({
        where: {
          authorId_clientReportId: {
            authorId: user.userId, clientReportId: data.clientReportId,
          },
        },
      });
      if (duplicate) return duplicate;

      const task = await ctx.prisma.task.findFirst({
        where: { id: data.taskId, companyId: user.companyId },
      });
      if (!task) throw new GraphQLError('Task not found');
      const project = await loadProject(ctx, task.projectId);

      // Workers report on their own tasks. Managers may report on any task.
      if (task.assigneeId !== user.userId && !MANAGERS.includes(user.role)) {
        throw forbid();
      }
      if (!['CONSTRUCTION', 'HANDOVER'].includes(project.phase)) {
        throw new GraphQLError('This project is not in construction');
      }

      const capturedAt = new Date(data.capturedAt);
      if (Number.isNaN(capturedAt.getTime())) throw new GraphQLError('Invalid capture time');
      const receivedAt = new Date();

      // Every file must belong to this project and be a photo or video upload
      for (const m of data.media) {
        const file = await assertFileInProject(m.fileKey, project.companyId, project.id);
        if (m.type === 'PHOTO' && file.kind !== 'photo') throw new GraphQLError('Wrong file kind');
        if (m.type === 'VIDEO' && file.kind !== 'video') throw new GraphQLError('Wrong file kind');
      }

      const check = await checkLocation({
        siteLat: project.siteLat,
        siteLng: project.siteLng,
        siteRadiusM: project.siteRadiusM,
        lat: data.lat,
        lng: data.lng,
        accuracyM: data.accuracyM,
        mockLocation: data.mockLocation,
        capturedAt,
        receivedAt,
      });

      return ctx.prisma.$transaction(async (tx) => {
        const report = await tx.progressReport.create({
          data: {
            companyId: project.companyId,
            projectId: project.id,
            taskId: task.id,
            authorId: user.userId,
            notes: data.notes ?? null,
            capturedAt,
            receivedAt,
            captureLat: data.lat ?? null,
            captureLng: data.lng ?? null,
            accuracyM: data.accuracyM ?? null,
            distanceFromSite: check.distanceFromSite,
            locationVerified: check.verified,
            flags: check.flags,
            mockLocation: !!data.mockLocation,
            clientReportId: data.clientReportId,
            progressPercent: data.progressPercent ?? null,
            media: {
              create: data.media.map((m) => ({
                companyId: project.companyId,
                type: m.type,
                fileKey: m.fileKey,
                capturedAt: new Date(m.capturedAt),
                lat: m.lat ?? null,
                lng: m.lng ?? null,
              })),
            },
          },
        });

        // The first report moves the task to in progress
        if (task.status === 'NOT_STARTED') {
          await tx.task.update({
            where: { id: task.id }, data: { status: 'IN_PROGRESS' },
          });
        }
        return report;
      });
    },

    // Supervisors and engineers decide on each report
    reviewReport: async (_: unknown, { id, approve, note }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();

      const report = await ctx.prisma.progressReport.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!report) throw new GraphQLError('Report not found');
      await loadProject(ctx, report.projectId);

      if (report.status !== 'PENDING_REVIEW') {
        throw new GraphQLError('This report was already reviewed');
      }
      // A rejection needs a reason, and so does approving an unverified report
      if ((!approve || !report.locationVerified) && !note?.trim()) {
        throw new GraphQLError('A note is required for this decision');
      }

      return ctx.prisma.$transaction(async (tx) => {
        const updated = await tx.progressReport.update({
          where: { id },
          data: {
            status: approve ? 'APPROVED' : 'REJECTED',
            reviewedById: user.userId,
            reviewedAt: new Date(),
            reviewNote: note ?? null,
          },
        });
        // An approved report moves the task's progress forward
        if (approve && report.progressPercent != null) {
          await tx.task.update({
            where: { id: report.taskId },
            data: { progressPercent: report.progressPercent },
          });
        }
        return updated;
      });
    },
  },
};
```

Two rules make unverified reports safe. The engineer must type a note to approve a report that failed the location check, so approving one is always a conscious decision that is recorded, and a client sees only approved reports.

## 8. Reading reports

Add the queries and the field resolvers in the same file.

```ts
import { accessibleBy } from '@casl/prisma';

export const reportQueries = {
  Query: {
    reports: async (
      _: unknown,
      { projectId, status, onlyUnverified, skip = 0, take = 30 }: any,
      ctx: Context
    ) => {
      const { user, ability } = requireUser(ctx);
      const project = await loadProject(ctx, projectId);
      return ctx.prisma.progressReport.findMany({
        where: {
          AND: [
            { projectId: project.id },
            accessibleBy(ability, 'read').ProgressReport,
            status ? { status } : {},
            onlyUnverified ? { locationVerified: false } : {},
          ],
        },
        orderBy: { capturedAt: 'desc' },
        skip,
        take: Math.min(take, 100),
      });
    },

    report: async (_: unknown, { id }: any, ctx: Context) => {
      const { ability } = requireUser(ctx);
      return ctx.prisma.progressReport.findFirst({
        where: { AND: [{ id }, accessibleBy(ability, 'read').ProgressReport] },
      });
    },
  },

  ProgressReport: {
    author: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.user.findUniqueOrThrow({ where: { id: r.authorId } }),
    media: (r: any, _: unknown, ctx: Context) =>
      ctx.prisma.media.findMany({ where: { reportId: r.id } }),
  },
};
```

The CASL rules decide who sees which reports. Workers see their own, supervisors and engineers see their projects, and clients see approved reports only. In the CASL guide, the supervisor rule used a company-wide filter for tasks and reports. Tighten both to the project filter now that tasks and reports carry a project ID.

```ts
// supervisor
can('manage', 'Task', inMyProjects);
can(['read', 'update'], 'ProgressReport', inMyProjects);

// engineer, add
can('manage', 'Task', inMyProjects);
can(['read', 'update'], 'ProgressReport', inMyProjects);

// worker, tasks and reports use their own filters as before

// client
can('read', 'ProgressReport', { ...inMyProjects, status: 'APPROVED' });
```

Clients should not see the exact GPS coordinates or the flag details of reports, because these are internal. Add field resolvers that hide them from the CLIENT role.

```ts
captureLat: (r: any, _: unknown, ctx: Context) =>
  ctx.user?.role === 'CLIENT' ? null : r.captureLat,
captureLng: (r: any, _: unknown, ctx: Context) =>
  ctx.user?.role === 'CLIENT' ? null : r.captureLng,
flags: (r: any, _: unknown, ctx: Context) =>
  ctx.user?.role === 'CLIENT' ? [] : r.flags,
distanceFromSite: (r: any, _: unknown, ctx: Context) =>
  ctx.user?.role === 'CLIENT' ? null : r.distanceFromSite,
```

Put these inside the `ProgressReport` object. Because the type marks them as optional or as a list, hiding them is safe.

## 9. Merge the resolvers

In `src/graphql/resolvers/index.ts`, add the new pieces.

```ts
import { stageResolvers } from './stages.js';
import { reportResolvers, reportQueries } from './reports.js';

// in Query
...stageResolvers.Query,
...reportQueries.Query,

// in Mutation
...stageResolvers.Mutation,
...reportResolvers.Mutation,

// type resolvers
Stage: stageResolvers.Stage,
Task: stageResolvers.Task,
ProgressReport: reportQueries.ProgressReport,
```

The project's `progressPercent`, from the core features guide, can now use task progress instead of finished stages. A better formula is the average of all task progress values in the project, which moves smoothly as reports are approved.

```ts
progressPercent: async (p: any, _: unknown, ctx: Context) => {
  const agg = await ctx.prisma.task.aggregate({
    where: { projectId: p.id },
    _avg: { progressPercent: true },
  });
  return Math.round(agg._avg.progressPercent ?? 0);
},
```

## 10. The Flutter side

The app does these steps for each report, in this order.

1. Open the in-app camera only. Never offer the gallery. In Flutter, the `camera` package gives a live preview and captures straight to a file.
2. At the moment of capture, read the GPS position with the `geolocator` package, with high accuracy, and note the accuracy value and the phone's time.
3. Check for a mock location. On Android, `geolocator` exposes an `isMocked` flag on each position, and the app sends it as `mockLocation`. Also refuse to capture when location permission is off.
4. Save the photo to a private app folder, together with its position, accuracy and time, in the local SQLite database. Create a random `clientReportId` for the report.
5. When the worker submits, and a connection exists, upload each file with `POST /files/upload`, using kind `photo` or `video`. Then call `submitReport` with the keys and the saved positions and times.
6. With no connection, keep the report in the local queue with the status waiting. A background task retries when the network returns. Because of `clientReportId`, a retry after a half-finished attempt never creates a duplicate.
7. After a report is sent, delete the local copies.

Suggested packages.

```yaml
dependencies:
  camera: ^0.11.0
  geolocator: ^12.0.0
  sqflite: ^2.3.3
  workmanager: ^0.5.2
  connectivity_plus: ^6.0.3
```

Show the worker a clear message on the camera screen. If GPS accuracy is poor, say "Waiting for a better GPS signal", and allow capture only once accuracy is under about 50 metres, or after ten seconds with a warning. This avoids unnecessary flags caused by a weak first fix.

On the engineer's review screen, show each report with its photos, a small map with the site and the capture point, the distance, and any flags written in plain words, such as "Taken 640 metres from the site" or "Mock location detected". Buttons for Approve and Reject open a note box, and the note is required for rejections and for unverified reports.

## 11. Limits to be honest about

No system can make faking impossible. This design raises the effort a lot and makes every fake visible.

- A determined person with a rooted phone can still fake a position. Mock detection catches the common apps, not every trick.
- Photo metadata is not trusted. The position comes from the app at capture time, and the server judges it.
- Photos of old photos are a risk. The engineer's eye and a short note in the report help. A later version can ask for a quick selfie with the site, or a short video, for key stages.
- The check proves the phone was near the site, not that the work was done. The review step covers that.

## 12. Test it

Set up a project in CONSTRUCTION phase with a signed contract, a stage, a task assigned to a worker who is a project member, and a supervisor in the project.

1. As the worker, upload a photo with the upload endpoint with kind `photo`, then call `submitReport` with a position at the site. The report is verified, with no flags.
2. Submit another with a position 2 kilometres away. It is saved, marked unverified, and flagged OUTSIDE\_RADIUS, with the distance filled in.
3. Submit with `mockLocation` true. It is saved with the MOCK\_LOCATION flag.
4. Submit with a capture time three days ago. It is saved with OLD\_CAPTURE.
5. Submit the same `clientReportId` twice. Only one report exists.
6. Try to submit a report on a task assigned to another worker. It must be refused.
7. As the supervisor, call `reports` with `onlyUnverified` true, then `reviewReport` with approve true and no note on an unverified report. It must fail. With a note, it works.
8. Approve a report with a progress percentage. The task's progress and the project's progress rise.
9. As the client, call `reports`. Only approved reports appear, with no coordinates or flags.
10. As a user from another company, try to read any of these. Nothing is returned.

## 13. Next steps

1. Notifications, so engineers know when new reports arrive and workers know about new tasks.
2. PDF progress reports for clients and the company.
3. Flutter app screens for login, projects, tasks, the camera and the review queue.
4. Nuxt web dashboard, including the super admin section.
