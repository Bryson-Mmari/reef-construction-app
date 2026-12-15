<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const route = useRoute();
const { request } = useApi();
const { words, money, date, fullName } = useFormat();
const auth = useAuthStore();

const id = route.params.id as string;

const PROJECT = `query($id: ID!) {
  project(id: $id) {
    id name type phase description progressPercent
    siteLat siteLng siteRadiusM totalBudget spentTotal
    startDate endDate signedAt
    client { id name phone email }
    members { id role user { id firstName lastName } }
  }
  stages(projectId: $id) {
    id name position status taskCount doneCount
    tasks { id title status priority dueDate progressPercent assignee { firstName lastName } }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const tab = ref('overview');

const load = async () => {
  loading.value = true;
  try {
    data.value = await request(PROJECT, { id });
    if (!data.value.project) error.value = 'Project not found.';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const tabs = computed(() =>
  [
    { key: 'overview', label: 'Overview', show: true },
    { key: 'stages', label: 'Stages and tasks', show: true },
    { key: 'reports', label: 'Reports', show: true },
    { key: 'documents', label: 'Documents', show: true },
    { key: 'budget', label: 'Budget', show: auth.canSeeMoney },
  ].filter((t) => t.show)
);

const NEXT_PHASE: Record<string, string> = {
  PLANNING: 'SIGNING',
  SIGNING: 'CONSTRUCTION',
  CONSTRUCTION: 'HANDOVER',
  HANDOVER: 'COMPLETED',
};

const advance = async () => {
  error.value = '';
  try {
    await request(
      `mutation($id: ID!, $phase: ProjectPhase!) { changeProjectPhase(id: $id, phase: $phase) { id phase } }`,
      { id, phase: NEXT_PHASE[data.value.project.phase] }
    );
    await load();
  } catch (e: any) {
    error.value = e.message;
  }
};

const pdf = async () => {
  const config = useRuntimeConfig();
  const res = await fetch(`${config.public.apiUrl}/reports/project/${id}/pdf`, {
    headers: { authorization: `Bearer ${auth.token}` },
  });
  if (!res.ok) {
    error.value = 'Could not create the PDF report.';
    return;
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `progress-${(data.value?.project?.name || 'project').replace(/\s+/g, '-')}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
};
</script>

<template>
  <div class="space-y-6">
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>
    <p v-else-if="error && !data?.project" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <template v-else-if="data?.project">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <NuxtLink to="/projects" class="text-sm text-gray-500 underline">Projects</NuxtLink>
          <h1 class="text-2xl font-bold">{{ data.project.name }}</h1>
          <div class="mt-1 flex items-center gap-2 text-sm text-gray-600">
            <StatusBadge :status="data.project.phase" />
            <span>{{ data.project.client?.name }}</span>
            <span>- {{ words(data.project.type) }}</span>
          </div>
        </div>
        <div class="flex gap-2">
          <button class="btn-ghost" @click="pdf">Download PDF report</button>
          <button
            v-if="auth.canManage && NEXT_PHASE[data.project.phase]"
            class="btn-primary"
            @click="advance"
          >
            Move to {{ words(NEXT_PHASE[data.project.phase]) }}
          </button>
        </div>
      </div>

      <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

      <!-- Tabs -->
      <div class="flex gap-1 overflow-x-auto border-b border-gray-200">
        <button
          v-for="t in tabs"
          :key="t.key"
          class="whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500 hover:text-charcoal'"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Overview tab -->
      <div v-if="tab === 'overview'" class="grid gap-4 lg:grid-cols-3">
        <div class="card space-y-4 lg:col-span-2">
          <div>
            <p class="text-sm text-gray-500">Overall progress</p>
            <div class="mt-1 h-3 rounded-full bg-gray-200">
              <div class="h-3 rounded-full bg-brand" :style="{ width: data.project.progressPercent + '%' }" />
            </div>
            <p class="mt-1 text-sm font-semibold">{{ data.project.progressPercent }}%</p>
          </div>
          <p v-if="data.project.description" class="text-sm">{{ data.project.description }}</p>
          <dl class="grid grid-cols-2 gap-3 text-sm">
            <div><dt class="text-gray-500">Start</dt><dd>{{ date(data.project.startDate) }}</dd></div>
            <div><dt class="text-gray-500">Planned end</dt><dd>{{ date(data.project.endDate) }}</dd></div>
            <div><dt class="text-gray-500">Contract signed</dt><dd>{{ date(data.project.signedAt) }}</dd></div>
            <div v-if="auth.canSeeMoney"><dt class="text-gray-500">Budget</dt><dd>{{ money(data.project.totalBudget) }}</dd></div>
            <div v-if="auth.canSeeMoney"><dt class="text-gray-500">Spent</dt><dd>{{ money(data.project.spentTotal) }}</dd></div>
          </dl>
        </div>

        <div class="space-y-4">
          <div class="card">
            <h2 class="mb-2 font-semibold">Site</h2>
            <SiteMap :lat="data.project.siteLat" :lng="data.project.siteLng" :radius="data.project.siteRadiusM" />
          </div>
          <div class="card">
            <h2 class="mb-2 font-semibold">Team</h2>
            <ul class="space-y-1 text-sm">
              <li v-for="m in data.project.members" :key="m.id" class="flex justify-between">
                <span>{{ fullName(m.user) }}</span>
                <span class="text-gray-500">{{ words(m.role) }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Stages tab -->
      <div v-else-if="tab === 'stages'" class="space-y-4">
        <EmptyState
          v-if="data.stages.length === 0"
          title="No stages yet"
          text="Add stages such as foundation, walls and roofing."
        />
        <div v-for="s in data.stages" :key="s.id" class="card">
          <div class="flex items-center justify-between">
            <h3 class="font-semibold">{{ s.position }}. {{ s.name }}</h3>
            <div class="flex items-center gap-3 text-sm text-gray-500">
              <span>{{ s.doneCount }} of {{ s.taskCount }} tasks done</span>
              <StatusBadge :status="s.status" />
            </div>
          </div>
          <ul class="mt-3 divide-y divide-gray-100 text-sm">
            <li v-for="t in s.tasks" :key="t.id" class="flex items-center gap-3 py-2">
              <span class="min-w-0 flex-1 truncate">{{ t.title }}</span>
              <span class="hidden text-gray-500 sm:block">{{ fullName(t.assignee) || 'Unassigned' }}</span>
              <span class="hidden text-gray-500 md:block">{{ date(t.dueDate) }}</span>
              <StatusBadge :status="t.status" />
            </li>
          </ul>
        </div>
      </div>

      <p v-else class="text-sm text-gray-500">This tab is added in a later part.</p>
    </template>
  </div>
</template>
