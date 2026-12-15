<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const route = useRoute();
const { request } = useApi();
const { dateTime, words, fullName } = useFormat();
const { explain, severity } = useFlags();

const id = computed(() => route.params.id as string);

const REPORT = `query($id: ID!) {
  report(id: $id) {
    id taskId projectId notes capturedAt receivedAt
    captureLat captureLng accuracyM distanceFromSite
    locationVerified flags status reviewNote progressPercent
    author { firstName lastName phone }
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
    // The site position and the task name come from the project and its stages.
    const extra = await request(
      `query($pid: ID!) {
        project(id: $pid) { id name siteLat siteLng siteRadiusM }
        stages(projectId: $pid) { tasks { id title } }
      }`,
      { pid: report.value.projectId }
    );
    project.value = extra.project;
    taskTitle.value =
      extra.stages
        .flatMap((s: any) => s.tasks)
        .find((t: any) => t.id === report.value.taskId)?.title ?? '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

onMounted(load);
watch(id, () => {
  note.value = '';
  selected.value = 0;
  load();
});

// ---------- Photos ----------
const selected = ref(0);
const photos = computed(() => (report.value?.media ?? []).filter((m: any) => m.type === 'PHOTO'));
const videos = computed(() => (report.value?.media ?? []).filter((m: any) => m.type === 'VIDEO'));

// ---------- Map points ----------
const points = computed(() => {
  if (report.value?.captureLat == null || report.value?.captureLng == null) return [];
  return [
    {
      lat: report.value.captureLat,
      lng: report.value.captureLng,
      label: 'Where the report was taken',
      ok: report.value.locationVerified,
    },
  ];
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

// Moves to the next report in the order from the queue, or back to the queue.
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
            {{ project.name }} - by {{ fullName(report.author) }}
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
                v-for="(p, i) in photos"
                :key="p.id"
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
                v-for="f in report.flags"
                :key="f"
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
              <div v-if="report.distanceFromSite != null">
                <dt>Distance</dt><dd class="font-medium text-ink">{{ Math.round(report.distanceFromSite) }} m</dd>
              </div>
              <div v-if="report.accuracyM != null">
                <dt>GPS accuracy</dt><dd class="font-medium text-ink">{{ Math.round(report.accuracyM) }} m</dd>
              </div>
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
              <textarea
                v-model="note"
                class="input"
                rows="3"
                placeholder="For example: confirmed with the site foreman by phone"
              />
            </div>

            <p v-if="decisionError" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ decisionError }}</p>

            <div class="flex gap-2">
              <button class="btn-danger flex-1" :disabled="busy" @click="decide(false)">Reject</button>
              <button class="btn-primary flex-1" :disabled="busy" @click="decide(true)">Approve</button>
            </div>
          </div>

          <div v-else class="card">
            <h2 class="font-semibold">Decision</h2>
            <p class="mt-1 text-sm">This report was {{ words(report.status).toLowerCase() }}.</p>
            <p v-if="report.reviewNote" class="mt-2 text-sm text-gray-600">Note: {{ report.reviewNote }}</p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
