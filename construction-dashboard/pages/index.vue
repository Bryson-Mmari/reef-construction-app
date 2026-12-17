<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { words } = useFormat();
const auth = useAuthStore();

const OVERVIEW = `query {
  companyOverview { activeProjects pendingReviews unverifiedReports overdueTasks reportsThisWeek }
  projects(take: 100) { id name type phase progressPercent client { name } }
}`;

const data = ref<any>(null);
const error = ref('');
const loading = ref(true);

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    data.value = await request(OVERVIEW);
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

onMounted(load);

const recent = computed(() => (data.value?.projects ?? []).slice(0, 6));
const firstName = computed(() => auth.user?.firstName || 'there');
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Welcome, {{ firstName }}</h1>
      <p class="text-sm text-gray-500">Here is what needs your attention today.</p>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">
      {{ error }} <button class="underline" @click="load">Try again</button>
    </p>

    <div v-if="loading" class="text-sm text-gray-500">Loading...</div>

    <template v-else-if="data">
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Active projects" :value="data.companyOverview.activeProjects" />
        <StatCard label="Reports to review" :value="data.companyOverview.pendingReviews" />
        <StatCard
          label="Unverified location"
          :value="data.companyOverview.unverifiedReports"
          hint="Need a closer look"
        />
        <StatCard label="Overdue tasks" :value="data.companyOverview.overdueTasks" />
        <StatCard label="Reports this week" :value="data.companyOverview.reportsThisWeek" />
      </div>

      <div class="card">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="font-semibold">Projects</h2>
          <NuxtLink to="/projects" class="text-sm font-semibold underline">See all</NuxtLink>
        </div>

        <EmptyState
          v-if="recent.length === 0"
          title="No projects yet"
          text="Create your first project to start tracking work."
        >
          <NuxtLink v-if="auth.canManage" to="/projects/new" class="btn-primary">New project</NuxtLink>
        </EmptyState>

        <ul v-else class="divide-y divide-gray-100">
          <li v-for="p in recent" :key="p.id">
            <NuxtLink :to="`/projects/${p.id}`" class="flex items-center gap-4 py-3 hover:bg-gray-50">
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium">{{ p.name }}</p>
                <p class="text-xs text-gray-500">{{ p.client.name }} - {{ words(p.type) }}</p>
              </div>
              <StatusBadge :status="p.phase" />
              <div class="hidden w-40 sm:block">
                <div class="h-2 rounded-full bg-gray-200">
                  <div class="h-2 rounded-full bg-brand" :style="{ width: p.progressPercent + '%' }" />
                </div>
                <p class="mt-1 text-right text-xs text-gray-500">{{ p.progressPercent }}%</p>
              </div>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
