# Dashboard: Report Review Queue

This guide adds the screen where supervisors, engineers and owners review progress reports from the site. They see each report's photos, notes, capture position on a map, the distance from the site, and any location flags, then approve or reject with a note. It builds on the Nuxt Web Dashboard Guide, which has the layout, the API connection, the shared components and the site map component.

## 1. What the screen does

- A queue of reports waiting for review, newest first, with filters for project and for unverified location.
- A review page for one report, with a photo gallery, the notes, a map showing the site circle and the capture point, and the flags written in plain words.
- Approve and reject buttons that ask for a note when the API requires one: always for a rejection, and for approving an unverified report.
- A way to move quickly from one report to the next, so a supervisor can clear a day of reports without going back to the list.

Only owners, engineers and supervisors of the project can review. Everyone else never sees the queue, and the API refuses their calls anyway.

## 2. API additions

The review screens need two small additions on the API, so the dashboard does not have to ask project by project.

First, a company-wide queue query, limited by the same permission rules as everything else. In the API's GraphQL types.

```ts
type QueueReport {
  id: ID!
  projectId: ID!
  projectName: String!
  taskTitle: String!
  authorName: String!
  capturedAt: String!
  receivedAt: String!
  locationVerified: Boolean!
  flags: [LocationFlag!]!
  distanceFromSite: Float
  photoCount: Int!
  status: ReportStatus!
}

extend type Query {
  reviewQueue(
    projectId: ID
    onlyUnverified: Boolean
    skip: Int
    take: Int
  ): [QueueReport!]!
}
```

The resolver goes in `src/graphql/resolvers/reports.ts`, next to the others.

```ts
reviewQueue: async (
  _: unknown,
  { projectId, onlyUnverified, skip = 0, take = 30 }: any,
  ctx: Context
) => {
  const { user, ability } = requireUser(ctx);
  if (!['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(user.role)) throw forbid();

  const rows = await ctx.prisma.progressReport.findMany({
    where: {
      AND: [
        accessibleBy(ability, 'read').ProgressReport,
        { status: 'PENDING_REVIEW' },
        projectId ? { projectId } : {},
        onlyUnverified ? { locationVerified: false } : {},
      ],
    },
    orderBy: { receivedAt: 'asc' }, // oldest waiting first
    skip,
    take: Math.min(take, 100),
    include: {
      author: { select: { fullName: true } },
      task: { select: { title: true } },
      _count: { select: { media: true } },
    },
  });

  const projects = await ctx.prisma.project.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.projectId))] } },
    select: { id: true, name: true },
  });
  const names = new Map(projects.map((p) => [p.id, p.name]));

  return rows.map((r) => ({
    id: r.id,
    projectId: r.projectId,
    projectName: names.get(r.projectId) ?? '',
    taskTitle: r.task.title,
    authorName: r.author.fullName,
    capturedAt: r.capturedAt.toISOString(),
    receivedAt: r.receivedAt.toISOString(),
    locationVerified: r.locationVerified,
    flags: r.flags,
    distanceFromSite: r.distanceFromSite,
    photoCount: r._count.media,
    status: r.status,
  }));
},
```

The queue lists the oldest report first, because the report that has waited longest should be reviewed first. Add it to the `Query` object in the resolvers index.

Second, a way to count the queue for the sidebar badge. The overview query from the main guide already returns `pendingReviews`, so the layout can reuse it.

Also, the dashboard needs to open the photos. The download route from the storage guide needs the login header, so a plain image tag cannot load them. The dashboard fetches each photo with the header and shows it from a temporary address, which section 4 does.

## 3. Plain words for flags

The API sends flags as codes. Reviewers need sentences. Create `composables/useFlags.ts`.

```ts
export const useFlags = () => {
  const explain = (flag: string, distance?: number | null): string => {
    switch (flag) {
      case 'OUTSIDE_RADIUS':
        return distance != null
          ? `Taken ${Math.round(distance)} metres from the site, outside the allowed distance`
          : 'Taken outside the allowed distance from the site';
      case 'MOCK_LOCATION':
        return 'The phone reported a fake or mock location';
      case 'POOR_ACCURACY':
        return 'The GPS signal was weak, so the position is not reliable';
      case 'OLD_CAPTURE':
        return 'The photo was taken more than 48 hours before it was sent';
      case 'CLOCK_MISMATCH':
        return 'The phone clock shows a time in the future';
      case 'NO_LOCATION':
        return 'No GPS position was recorded';
      default:
        return flag;
    }
  };

  // How serious each flag is, for ordering and colour
  const severity = (flag: string): 'high' | 'medium' =>
    ['MOCK_LOCATION', 'OUTSIDE_RADIUS', 'NO_LOCATION', 'CLOCK_MISMATCH'].includes(flag)
      ? 'high'
      : 'medium';

  return { explain, severity };
};
```

The 48 hours in the old capture sentence matches the limit in the API. If you change that limit, change the sentence too.

## 4. Loading protected photos

Create `composables/useProtectedImage.ts`. It downloads one image with the login header and returns a temporary address the page can show. It frees the memory when the page is left.

```ts
export const useProtectedImage = () => {
  const auth = useAuthStore();
  const config = useRuntimeConfig();
  const urls = new Map<string, string>();

  const load = async (key: string): Promise<string | null> => {
    if (urls.has(key)) return urls.get(key)!;
    try {
      const res = await fetch(
        `${config.public.apiUrl}/files/download?key=${encodeURIComponent(key)}`,
        { headers: { authorization: `Bearer ${auth.token}` } }
      );
      if (!res.ok) return null;
      const url = URL.createObjectURL(await res.blob());
      urls.set(key, url);
      return url;
    } catch {
      return null;
    }
  };

  onBeforeUnmount(() => {
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear();
  });

  return { load };
};
```

Create `components/ProtectedImage.vue`. It shows a grey box while loading and a message if the photo cannot be opened.

```vue
<script setup lang="ts">
const props = defineProps<{ fileKey: string; alt?: string }>();
const { load } = useProtectedImage();

const src = ref<string | null>(null);
const failed = ref(false);

const fetchIt = async () => {
  src.value = null;
  failed.value = false;
  const url = await load(props.fileKey);
  if (url) src.value = url;
  else failed.value = true;
};

onMounted(fetchIt);
watch(() => props.fileKey, fetchIt);
</script>

<template>
  <div class="flex h-full w-full items-center justify-center bg-gray-100">
    <img v-if="src" :src="src" :alt="alt ?? 'Site photo'" class="h-full w-full object-cover" />
    <span v-else-if="failed" class="p-2 text-center text-xs text-gray-500">Photo unavailable</span>
    <span v-else class="text-xs text-gray-400">Loading...</span>
  </div>
</template>
```

Videos work the same way. For a video, download the blob and use it as the source of a video element with controls. Large videos load slowly this way, so a later improvement is for the API to give a short-lived signed link instead.

## 5. The queue page

Create `pages/reviews/index.vue`.

```vue
<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { dateTime } = useFormat();
const { explain, severity } = useFlags();
const auth = useAuthStore();

if (!['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? '')) await navigateTo('/');

const QUEUE = `query($projectId: ID, $onlyUnverified: Boolean) {
  reviewQueue(projectId: $projectId, onlyUnverified: $onlyUnverified, take: 100) {
    id projectId projectName taskTitle authorName capturedAt receivedAt
    locationVerified flags distanceFromSite photoCount
  }
  projects { id name }
}`;

const items = ref<any[]>([]);
const projects = ref<{ id: string; name: string }[]>([]);
const loading = ref(true);
const error = ref('');

const projectId = ref('');
const onlyUnverified = ref(false);

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    const res = await request(QUEUE, {
      projectId: projectId.value || null,
      onlyUnverified: onlyUnverified.value || null,
    });
    items.value = res.reviewQueue;
    projects.value = res.projects;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

onMounted(load);
watch([projectId, onlyUnverified], load);

// Remember the order, so the review page can offer Next
const open = (r: any) => {
  sessionStorage.setItem('review_order', JSON.stringify(items.value.map((i) => i.id)));
  return navigateTo(`/reviews/${r.id}`);
};

const waiting = (iso: string) => {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 36e5);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Review queue</h1>
      <p class="text-sm text-gray-500">Reports waiting for a decision, oldest first.</p>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <select v-model="projectId" class="input w-64">
        <option value="">All projects</option>
        <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
      <label class="flex items-center gap-2 text-sm">
        <input v-model="onlyUnverified" type="checkbox" class="h-4 w-4 rounded border-gray-300" />
        Only reports with a location warning
      </label>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <EmptyState
      v-else-if="items.length === 0"
      title="Nothing waiting"
      text="New reports from the site will appear here."
    />

    <ul v-else class="space-y-3">
      <li
        v-for="r in items" :key="r.id"
        class="card cursor-pointer transition hover:border-brand"
        @click="open(r)"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="font-semibold">{{ r.taskTitle }}</p>
            <p class="text-sm text-gray-500">{{ r.projectName }} - by {{ r.authorName }}</p>
            <p class="mt-1 text-xs text-gray-500">
              Taken {{ dateTime(r.capturedAt) }} - waiting {{ waiting(r.receivedAt) }} - {{ r.photoCount }} file(s)
            </p>
          </div>
          <span
            class="badge"
            :class="r.locationVerified ? 'bg-green-100 text-success' : 'bg-red-100 text-danger'"
          >
            {{ r.locationVerified ? 'Location verified' : 'Location not verified' }}
          </span>
        </div>

        <ul v-if="r.flags.length" class="mt-3 space-y-1">
          <li
            v-for="f in r.flags" :key="f"
            class="text-xs"
            :class="severity(f) === 'high' ? 'text-danger' : 'text-warning'"
          >
            - {{ explain(f, r.distanceFromSite) }}
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>
```

## 6. The review page

Create `pages/reviews/[id].vue`. The left side shows the photos and notes. The right side shows the facts, the map and the decision form.

```vue
<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const route = useRoute();
const { request } = useApi();
const { dateTime, words } = useFormat();
const { explain, severity } = useFlags();

const id = computed(() => route.params.id as string);

const REPORT = `query($id: ID!) {
  report(id: $id) {
    id taskId projectId notes capturedAt receivedAt
    captureLat captureLng accuracyM distanceFromSite
    locationVerified flags status reviewNote progressPercent
    author { fullName phone }
    media { id type fileKey capturedAt lat lng }
  }
}`;

const report = ref<any>(null);
const project = ref<any>(null);
const taskTitle = ref('');
const loading = ref(true);
const error = ref('');

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    const res = await request(REPORT, { id: id.value });
    report.value = res.report;
    if (!report.value) {
      error.value = 'Report not found.';
      return;
    }
    // The site position and the task name come from the project and its stages
    const extra = await request(
      `query($pid: ID!) {
        project(id: $pid) { id name siteLat siteLng siteRadiusM }
        stages(projectId: $pid) { tasks { id title } }
      }`,
      { pid: report.value.projectId }
    );
    project.value = extra.project;
    taskTitle.value =
      extra.stages.flatMap((s: any) => s.tasks).find((t: any) => t.id === report.value.taskId)?.title ?? '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

onMounted(load);
watch(id, () => { note.value = ''; selected.value = 0; load(); });

// ---------- Photos ----------
const selected = ref(0);
const photos = computed(() => (report.value?.media ?? []).filter((m: any) => m.type === 'PHOTO'));
const videos = computed(() => (report.value?.media ?? []).filter((m: any) => m.type === 'VIDEO'));

// ---------- Map points ----------
const points = computed(() => {
  if (report.value?.captureLat == null) return [];
  return [{
    lat: report.value.captureLat,
    lng: report.value.captureLng,
    label: 'Where the report was taken',
    ok: report.value.locationVerified,
  }];
});

// ---------- Decision ----------
const note = ref('');
const busy = ref(false);
const decisionError = ref('');

const needsNote = (approve: boolean) => !approve || !report.value.locationVerified;

const decide = async (approve: boolean) => {
  decisionError.value = '';
  if (needsNote(approve) && !note.value.trim()) {
    decisionError.value = approve
      ? 'Write a note to approve a report whose location is not verified.'
      : 'Write a note explaining why the report is rejected.';
    return;
  }
  busy.value = true;
  try {
    await request(
      `mutation($id: ID!, $approve: Boolean!, $note: String) {
        reviewReport(id: $id, approve: $approve, note: $note) { id status }
      }`,
      { id: id.value, approve, note: note.value.trim() || null }
    );
    await goNext();
  } catch (e: any) {
    decisionError.value = e.message;
  } finally {
    busy.value = false;
  }
};

// Moves to the next report in the order from the queue, or back to the queue
const goNext = async () => {
  const order: string[] = JSON.parse(sessionStorage.getItem('review_order') || '[]');
  const index = order.indexOf(id.value);
  const rest = index >= 0 ? order.slice(index + 1) : [];
  if (rest.length) {
    sessionStorage.setItem('review_order', JSON.stringify(rest));
    await navigateTo(`/reviews/${rest[0]}`);
  } else {
    sessionStorage.removeItem('review_order');
    await navigateTo('/reviews');
  }
};

const isPending = computed(() => report.value?.status === 'PENDING_REVIEW');
</script>

<template>
  <div class="space-y-6">
    <NuxtLink to="/reviews" class="text-sm text-gray-500 underline">Review queue</NuxtLink>

    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>
    <p v-else-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <template v-else-if="report && project">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold">{{ taskTitle || 'Progress report' }}</h1>
          <p class="text-sm text-gray-500">
            {{ project.name }} - by {{ report.author.fullName }}
          </p>
        </div>
        <StatusBadge :status="report.status" />
      </div>

      <div class="grid gap-6 lg:grid-cols-5">
        <!-- Photos and notes -->
        <div class="space-y-4 lg:col-span-3">
          <div class="card">
            <div class="aspect-video overflow-hidden rounded-lg bg-gray-100">
              <ProtectedImage v-if="photos[selected]" :file-key="photos[selected].fileKey" />
              <p v-else class="flex h-full items-center justify-center text-sm text-gray-500">No photos</p>
            </div>
            <div v-if="photos.length > 1" class="mt-3 flex gap-2 overflow-x-auto">
              <button
                v-for="(p, i) in photos" :key="p.id"
                class="h-16 w-20 shrink-0 overflow-hidden rounded-md border-2"
                :class="i === selected ? 'border-brand' : 'border-transparent'"
                @click="selected = i"
              >
                <ProtectedImage :file-key="p.fileKey" />
              </button>
            </div>
            <p v-if="videos.length" class="mt-3 text-xs text-gray-500">
              This report also has {{ videos.length }} video(s). Videos open in the next version of this screen.
            </p>
          </div>

          <div class="card">
            <h2 class="mb-1 font-semibold">Notes from the site</h2>
            <p v-if="report.notes" class="whitespace-pre-line text-sm">{{ report.notes }}</p>
            <p v-else class="text-sm text-gray-500">No notes were written.</p>
            <p v-if="report.progressPercent != null" class="mt-3 text-sm">
              Worker's estimate: <strong>{{ report.progressPercent }}%</strong> of the task is done.
            </p>
          </div>
        </div>

        <!-- Facts, map and decision -->
        <div class="space-y-4 lg:col-span-2">
          <div class="card space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="font-semibold">Location check</h2>
              <span
                class="badge"
                :class="report.locationVerified ? 'bg-green-100 text-success' : 'bg-red-100 text-danger'"
              >
                {{ report.locationVerified ? 'Verified' : 'Not verified' }}
              </span>
            </div>

            <SiteMap
              :lat="project.siteLat"
              :lng="project.siteLng"
              :radius="project.siteRadiusM"
              :points="points"
            />
            <p class="text-xs text-gray-500">
              The amber circle is the allowed area. The dot is where the phone was when the report was taken.
            </p>

            <ul v-if="report.flags.length" class="space-y-1">
              <li
                v-for="f in report.flags" :key="f"
                class="text-sm"
                :class="severity(f) === 'high' ? 'text-danger' : 'text-warning'"
              >
                - {{ explain(f, report.distanceFromSite) }}
              </li>
            </ul>
            <p v-else class="text-sm text-success">Taken at the site, with a good GPS signal.</p>

            <dl class="grid grid-cols-2 gap-2 text-xs text-gray-600">
              <div><dt>Taken</dt><dd class="font-medium text-ink">{{ dateTime(report.capturedAt) }}</dd></div>
              <div><dt>Received</dt><dd class="font-medium text-ink">{{ dateTime(report.receivedAt) }}</dd></div>
              <div v-if="report.distanceFromSite != null"><dt>Distance</dt><dd class="font-medium text-ink">{{ Math.round(report.distanceFromSite) }} m</dd></div>
              <div v-if="report.accuracyM != null"><dt>GPS accuracy</dt><dd class="font-medium text-ink">{{ Math.round(report.accuracyM) }} m</dd></div>
            </dl>
          </div>

          <!-- Decision -->
          <div v-if="isPending" class="card space-y-3">
            <h2 class="font-semibold">Your decision</h2>
            <div>
              <label class="label">
                Note
                <span class="font-normal text-gray-500">
                  ({{ report.locationVerified ? 'needed to reject' : 'needed for every decision on this report' }})
                </span>
              </label>
              <textarea v-model="note" class="input" rows="3" placeholder="For example: confirmed with the site foreman by phone" />
            </div>

            <p v-if="decisionError" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ decisionError }}</p>

            <div class="flex gap-2">
              <button class="btn-danger flex-1" :disabled="busy" @click="decide(false)">Reject</button>
              <button class="btn-primary flex-1" :disabled="busy" @click="decide(true)">Approve</button>
            </div>
          </div>

          <div v-else class="card">
            <h2 class="font-semibold">Decision</h2>
            <p class="mt-1 text-sm">
              This report was {{ words(report.status).toLowerCase() }}.
            </p>
            <p v-if="report.reviewNote" class="mt-2 text-sm text-gray-600">Note: {{ report.reviewNote }}</p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
```

After a decision, the page moves to the next report in the order the queue had, so a reviewer can work through the list without going back. When the list runs out, it returns to the queue.

The `report` query used here is the one from the stages and reports guide. It already hides other people's reports through the permission rules, so a supervisor not on the project gets a not found answer.

## 7. A badge in the sidebar

In `layouts/default.vue`, load the pending count and show it beside the Review queue link. Add this to the script.

```ts
const { request } = useApi();
const pending = ref(0);

const loadPending = async () => {
  if (!['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? '')) return;
  try {
    pending.value = (await request(`query { companyOverview { pendingReviews } }`)).companyOverview.pendingReviews;
  } catch {}
};

onMounted(() => {
  loadPending();
  setInterval(loadPending, 60_000); // refresh every minute
});
watch(() => route.path, loadPending);
```

In the link list, show the badge for the review link.

```vue
<span
  v-if="l.to === '/reviews' && pending > 0"
  class="ml-auto rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-white"
>
  {{ pending }}
</span>
```

The minute-long refresh is simple and enough for now. A later version can use the push notifications, or a live connection, to update at once.

## 8. Good habits for reviewers

The screen helps with the decision, and a few habits make it stronger. These can be shared with the engineers and supervisors who use it.

- Look at the photo first, then the map. A photo that clearly shows the stage of work and a position at the site is the normal good case.
- A location warning is a reason to look closer, not a reason to reject. Weak GPS under tree cover, inside a building, or a long delay before the phone connected are common honest causes.
- When approving a flagged report, write what you checked, for example a call to the foreman or a visit. That note is kept with the report, and shows later that a person made the decision.
- A mock location flag deserves a conversation with the worker. Reject, explain why, and ask for a new report taken properly.
- Compare photos of the same task over days. The same view with visible progress is the best sign of real work.
- Reject with a clear reason, since the worker receives the note as a notification and needs to know what to fix.

## 9. Test it

Prepare a project in construction with a worker, a supervisor, and several reports from the API tests: one verified, one far away, one with a mock location, and one old.

1. As the supervisor, open the Review queue. All pending reports appear, oldest first. The sidebar badge shows the same count.
2. Tick Only reports with a location warning. Only the unverified ones remain.
3. Open the far-away report. The photo shows, the map shows the amber circle with a red dot outside it, and the flag text gives the distance in metres.
4. Press Approve with no note. The red message asks for a note. Add one, and approve. The page moves to the next report.
5. Open the verified report and press Approve with no note. It works, since no note is needed here.
6. Open another and press Reject with no note. The message asks for a reason. Add one, and reject.
7. Check as the worker, in the app or by the API, that the worker received a notification with the note.
8. Open an already reviewed report. The decision form is replaced by the result and the note.
9. Sign in as a worker. The Review queue link is not shown, and opening its address sends you to the overview.
10. Sign in as a supervisor of a different project. Reports of the first project do not appear in the queue, and opening one by its address says not found.
11. Cut the connection while a photo loads. It shows Photo unavailable, and the rest of the page still works.

## 10. What comes next

The next document covers budgets and expenses on the dashboard: the budget lines, the planned against spent chart, adding expenses with receipts, and the change history with reasons.
