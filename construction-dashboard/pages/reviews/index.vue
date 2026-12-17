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
  projects(take: 100) { id name }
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

// Remember the order, so the review page can offer Next.
const open = async (r: any) => {
  sessionStorage.setItem('review_order', JSON.stringify(items.value.map((i) => i.id)));
  await navigateTo(`/reviews/${r.id}`);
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
        v-for="r in items"
        :key="r.id"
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
            v-for="f in r.flags"
            :key="f"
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
