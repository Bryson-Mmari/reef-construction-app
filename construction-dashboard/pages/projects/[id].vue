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
    tasks { id title status priority dueDate progressPercent assignee { id firstName lastName } }
  }
  reports(projectId: $id, take: 20) {
    id notes status capturedAt locationVerified flags progressPercent
    author { id firstName lastName }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const tab = ref('overview');
const showAddMember = ref(false);
const { removeMember: removeProjectMember } = useTeam();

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
    { key: 'schedule', label: 'Schedule', show: true },
    { key: 'daily', label: 'Daily reports', show: true },
    { key: 'discussion', label: 'Discussion', show: true },
    { key: 'boq', label: 'BOQ', show: auth.canSeeMoney },
    { key: 'cost', label: 'Cost control', show: auth.canSeeMoney },
    { key: 'reports', label: 'Reports', show: true },
    { key: 'documents', label: 'Documents', show: true },
    { key: 'budget', label: 'Budget', show: auth.canSeeMoney },
    { key: 'people', label: 'People', show: auth.canManage },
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

const memberName = (m: any) => [m?.firstName, m?.lastName].filter(Boolean).join(' ');

const removeMember = async (m: any) => {
  if (!data.value) return;
  const name = memberName(m.user);
  if (!confirm(`Remove ${name} from this project?`)) return;
  error.value = '';
  try {
    await removeProjectMember(data.value.project.id, m.user.id);
    await load();
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || e.message;
  }
};

const pdf = async () => {
  const config = useRuntimeConfig();
  const res = await fetch(`${config.public.apiUrl}/reports/project/${id}/pdf`, {
    credentials: 'include',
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
      <StagesPanel
        v-else-if="tab === 'stages'"
        :project="data.project"
        :stages="data.stages"
        :members="data.project.members"
        @changed="load"
      />

      <!-- Cost control tab -->
      <CostControlPanel v-else-if="tab === 'cost' && auth.canSeeMoney" :project-id="data.project.id" />

      <!-- BOQ tab -->
      <BoqPanel v-else-if="tab === 'boq' && auth.canSeeMoney" :project-id="data.project.id" />

      <!-- Discussion tab -->
      <CollaborationPanel v-else-if="tab === 'discussion'" :project-id="data.project.id" />

      <!-- Daily reports tab -->
      <DailyReportsPanel v-else-if="tab === 'daily'" :project-id="data.project.id" />

      <!-- Schedule tab -->
      <SchedulePanel v-else-if="tab === 'schedule'" :project-id="data.project.id" />

      <!-- Budget tab -->
      <BudgetPanel
        v-else-if="tab === 'budget' && auth.canSeeMoney"
        :project-id="data.project.id"
        :phase="data.project.phase"
        @changed="load"
      />

      <!-- Documents tab -->
      <DocumentsPanel
        v-else-if="tab === 'documents'"
        :project="data.project"
        @changed="load"
      />

      <!-- Reports tab -->
      <div v-else-if="tab === 'reports'" class="card overflow-x-auto">
        <EmptyState
          v-if="data.reports.length === 0"
          title="No reports yet"
          text="Progress reports sent from the site appear here."
        />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr>
              <th class="py-2">Date</th>
              <th class="py-2">Author</th>
              <th class="py-2 text-right">Progress</th>
              <th class="py-2">Location</th>
              <th class="py-2">Status</th>
              <th class="py-2" />
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in data.reports" :key="r.id">
              <td class="py-3">{{ date(r.capturedAt) }}</td>
              <td class="py-3">{{ memberName(r.author) }}</td>
              <td class="py-3 text-right">{{ r.progressPercent ?? '-' }}%</td>
              <td class="py-3">
                <span v-if="r.locationVerified" class="text-success">Verified</span>
                <span v-else class="text-warning">{{ r.flags.map((f: string) => words(f)).join(', ') || 'Not verified' }}</span>
              </td>
              <td class="py-3"><StatusBadge :status="r.status" /></td>
              <td class="py-3 text-right">
                <NuxtLink v-if="auth.canManage" :to="`/reviews/${r.id}`" class="btn-ghost">Open</NuxtLink>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- People tab -->
      <div v-else-if="tab === 'people'" class="space-y-4">
        <div class="flex items-center justify-between">
          <p class="text-sm text-gray-600">
            People here can open this project. The owner can always see every project.
          </p>
          <button v-if="auth.canManage" class="btn-primary" @click="showAddMember = true">Add person</button>
        </div>

        <div class="card overflow-x-auto">
          <EmptyState v-if="data.project.members.length === 0" title="No one on this project yet" />
          <table v-else class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr>
                <th class="py-2">Name</th>
                <th class="py-2">Role</th>
                <th class="py-2" />
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="m in data.project.members" :key="m.id">
                <td class="py-3 font-medium">{{ memberName(m.user) }}</td>
                <td class="py-3">{{ words(m.user.role) }}</td>
                <td class="py-3 text-right">
                  <button
                    v-if="auth.canManage && m.user.id !== auth.user?.id"
                    class="btn-ghost text-danger"
                    @click="removeMember(m)"
                  >
                    Remove
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <AddMemberDialog
          :open="showAddMember"
          :project-id="data.project.id"
          :members="data.project.members"
          @close="showAddMember = false"
          @added="load"
        />
      </div>

      <p v-else class="text-sm text-gray-500">This tab is added in a later part.</p>
    </template>
  </div>
</template>
