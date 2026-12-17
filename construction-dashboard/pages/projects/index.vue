<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { words, money } = useFormat();
const auth = useAuthStore();

const LIST = `query($skip: Int, $take: Int) {
  projects(skip: $skip, take: $take) {
    id name type phase progressPercent totalBudget spentTotal endDate
    client { name }
  }
}`;

const PAGE = 50;
const projects = ref<any[]>([]);
const loading = ref(true);
const loadingMore = ref(false);
const hasMore = ref(false);
const skip = ref(0);
const error = ref('');

const search = ref('');
const phase = ref('');
const type = ref('');

const load = async (more = false) => {
  if (more) loadingMore.value = true;
  else loading.value = true;
  try {
    // One extra row tells us whether a next page exists.
    const rows = (await request(LIST, { skip: skip.value, take: PAGE + 1 })).projects;
    hasMore.value = rows.length > PAGE;
    const pageRows = rows.slice(0, PAGE);
    projects.value = more ? [...projects.value, ...pageRows] : pageRows;
    skip.value += pageRows.length;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
};
onMounted(() => load());

const filtered = computed(() =>
  projects.value.filter((p) => {
    const text = `${p.name} ${p.client?.name ?? ''}`.toLowerCase();
    return (
      text.includes(search.value.toLowerCase()) &&
      (!phase.value || p.phase === phase.value) &&
      (!type.value || p.type === type.value)
    );
  })
);
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold">Projects</h1>
      <NuxtLink v-if="auth.canManage" to="/projects/new" class="btn-primary">New project</NuxtLink>
    </div>

    <div class="grid gap-3 sm:grid-cols-3">
      <input v-model="search" class="input" placeholder="Search by project or client" />
      <select v-model="phase" class="input">
        <option value="">All phases</option>
        <option v-for="p in ['PLANNING', 'SIGNING', 'CONSTRUCTION', 'HANDOVER', 'COMPLETED']" :key="p" :value="p">
          {{ words(p) }}
        </option>
      </select>
      <select v-model="type" class="input">
        <option value="">All types</option>
        <option v-for="t in ['HOUSE', 'ROAD', 'COMMERCIAL', 'OTHER']" :key="t" :value="t">
          {{ words(t) }}
        </option>
      </select>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <EmptyState
      v-else-if="filtered.length === 0"
      title="No projects found"
      text="Try a different search, or create a new project."
    />

    <div v-else class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table class="min-w-full text-sm">
        <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th class="px-4 py-3">Project</th>
            <th class="px-4 py-3">Client</th>
            <th class="px-4 py-3">Phase</th>
            <th class="px-4 py-3">Progress</th>
            <th v-if="auth.canSeeMoney" class="px-4 py-3 text-right">Budget</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="p in filtered" :key="p.id" class="hover:bg-gray-50">
            <td class="px-4 py-3">
              <NuxtLink :to="`/projects/${p.id}`" class="font-medium underline-offset-2 hover:underline">
                {{ p.name }}
              </NuxtLink>
              <p class="text-xs text-gray-500">{{ words(p.type) }}</p>
            </td>
            <td class="px-4 py-3">{{ p.client?.name }}</td>
            <td class="px-4 py-3"><StatusBadge :status="p.phase" /></td>
            <td class="w-48 px-4 py-3">
              <div class="h-2 rounded-full bg-gray-200">
                <div class="h-2 rounded-full bg-brand" :style="{ width: (p.progressPercent || 0) + '%' }" />
              </div>
              <p class="mt-1 text-xs text-gray-500">{{ p.progressPercent }}%</p>
            </td>
            <td v-if="auth.canSeeMoney" class="px-4 py-3 text-right">
              <p>{{ money(p.totalBudget) }}</p>
              <p class="text-xs text-gray-500">spent {{ money(p.spentTotal) }}</p>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="hasMore" class="border-t border-gray-100 p-3 text-center">
        <button class="btn-ghost" :disabled="loadingMore" @click="load(true)">
          {{ loadingMore ? 'Loading...' : 'Load more' }}
        </button>
      </div>
    </div>
  </div>
</template>
