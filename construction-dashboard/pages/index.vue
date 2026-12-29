<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { words } = useFormat();
const format = useFormat();
const auth = useAuthStore();

const OVERVIEW = `query {
  companyOverview { activeProjects pendingReviews unverifiedReports overdueTasks reportsThisWeek }
  projects(take: 100) { id name type phase progressPercent client { name } }
}`;
const EXECUTIVE = `query($from: String, $to: String, $asOf: String) {
  executiveDashboard(from: $from, to: $to, asOf: $asOf) {
    asOf from to currency activeProjects revenue expenses netProfit cashPosition
    receivables payables inventoryValue openIncidents openNcrs
    reconciliation { trialBalanceDifference inventoryGlValue inventoryVariance trialBalanceBalanced inventoryBalanced }
    portfolio { projectId name phase progressPercent contractValue certifiedRevenue cost profit marginPct budget health }
  }
}`;

const data = ref<any>(null);
const executive = ref<any>(null);
const error = ref('');
const loading = ref(true);
const dashboardDate = new Date().toISOString().slice(0, 10);
const dashboardFrom = ref(`${dashboardDate.slice(0, 7)}-01`);
const dashboardTo = ref(dashboardDate);
const canSeeFinance = computed(() => ['OWNER', 'ACCOUNTANT'].includes(auth.user?.role || ''));

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    const base = await request(OVERVIEW);
    data.value = base;
    if (canSeeFinance.value) {
      executive.value = (await request(EXECUTIVE, {
        from: dashboardFrom.value,
        to: dashboardTo.value,
        asOf: dashboardTo.value,
      })).executiveDashboard;
    }
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

const exportExecutive = async () => {
  if (!executive.value) return;
  const rows = [
    ['Metric', 'Value', 'Currency'],
    ['Revenue', executive.value.revenue, executive.value.currency],
    ['Expenses', executive.value.expenses, executive.value.currency],
    ['Net profit', executive.value.netProfit, executive.value.currency],
    ['Cash position', executive.value.cashPosition, executive.value.currency],
    ['Receivables', executive.value.receivables, executive.value.currency],
    ['Payables', executive.value.payables, executive.value.currency],
    ['Inventory value', executive.value.inventoryValue, executive.value.currency],
    ['Active projects', executive.value.activeProjects, 'count'],
    ['Open incidents', executive.value.openIncidents, 'count'],
    ['Open NCRs', executive.value.openNcrs, 'count'],
    ...executive.value.portfolio.flatMap((project: any) => [
      [`${project.name} · phase`, project.phase, ''],
      [`${project.name} · health`, project.health, ''],
      [`${project.name} · progress`, project.progressPercent, 'percent'],
      [`${project.name} · contract value`, project.contractValue, executive.value.currency],
      [`${project.name} · certified`, project.certifiedRevenue, executive.value.currency],
      [`${project.name} · period cost`, project.cost, executive.value.currency],
      [`${project.name} · period profit`, project.profit, executive.value.currency],
    ]),
  ];
  const csv = rows.map((row) => row.map((value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
  await request(`mutation($template: String!, $filters: String) {
    logReportExport(template: $template, filters: $filters)
  }`, {
    template: 'EXECUTIVE_DASHBOARD',
    filters: JSON.stringify({ from: dashboardFrom.value, to: dashboardTo.value }),
  });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `executive-dashboard-${dashboardTo.value}.csv`;
  link.click();
  URL.revokeObjectURL(url);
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

      <section v-if="canSeeFinance" class="card space-y-4">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 class="font-semibold">Executive scorecard</h2>
            <p class="text-xs text-gray-500">Posted ledger and stock balance sources · {{ executive?.currency || 'company currency' }}</p>
            <NuxtLink to="/reports/kpi-reconciliation" class="mt-1 inline-block text-xs font-semibold underline">KPI reconciliation →</NuxtLink>
          </div>
          <form class="flex flex-wrap items-end gap-2" @submit.prevent="load">
            <label class="text-xs">From<input v-model="dashboardFrom" class="input mt-1" type="date" /></label>
            <label class="text-xs">To<input v-model="dashboardTo" class="input mt-1" type="date" /></label>
            <button class="btn-secondary">Refresh</button>
            <button type="button" class="btn-primary" :disabled="!executive" @click="exportExecutive">Export CSV</button>
          </form>
        </div>
        <p v-if="canSeeFinance && !executive && !loading" class="text-sm text-gray-500">Executive figures could not be loaded. Refresh to try again.</p>
        <div v-if="executive" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Revenue" :value="format.money(executive.revenue, executive.currency)" />
          <StatCard label="Net profit" :value="format.money(executive.netProfit, executive.currency)" />
          <StatCard label="Cash position" :value="format.money(executive.cashPosition, executive.currency)" />
          <StatCard label="AR / AP" :value="`${format.money(executive.receivables, executive.currency)} / ${format.money(executive.payables, executive.currency)}`" />
          <StatCard label="Inventory value" :value="format.money(executive.inventoryValue, executive.currency)" />
          <StatCard label="Open safety incidents" :value="executive.openIncidents" />
          <StatCard label="Open NCRs" :value="executive.openNcrs" />
          <StatCard label="Portfolio" :value="`${executive.activeProjects} active projects`" />
        </div>
        <div v-if="executive" class="rounded-lg border p-3 text-sm">
          <h3 class="font-semibold">Source reconciliation</h3>
          <div class="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            <span :class="executive.reconciliation.trialBalanceBalanced ? 'text-success' : 'text-danger'">
              Trial balance difference: {{ format.money(executive.reconciliation.trialBalanceDifference, executive.currency) }}
            </span>
            <span :class="executive.reconciliation.inventoryBalanced ? 'text-success' : 'text-danger'">
              Stock vs GL inventory variance: {{ format.money(executive.reconciliation.inventoryVariance, executive.currency) }}
            </span>
          </div>
        </div>
        <div v-if="executive?.portfolio?.length" class="overflow-x-auto border-t pt-4">
          <h3 class="mb-2 font-semibold">Project portfolio · latest 100 projects</h3>
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500"><tr><th class="py-2">Project</th><th>Phase</th><th>Health</th><th class="text-right">Progress</th><th class="text-right">Contract</th><th class="text-right">Certified</th><th class="text-right">Period cost</th><th class="text-right">Period profit</th></tr></thead>
            <tbody class="divide-y">
              <tr v-for="project in executive.portfolio" :key="project.projectId">
                <td class="py-2"><NuxtLink class="font-medium underline" :to="`/projects/${project.projectId}`">{{ project.name }}</NuxtLink></td>
                <td>{{ words(project.phase) }}</td><td><StatusBadge :status="project.health" /></td><td class="text-right">{{ Math.round(project.progressPercent) }}%</td>
                <td class="text-right">{{ format.money(project.contractValue, executive.currency) }}</td>
                <td class="text-right">{{ format.money(project.certifiedRevenue, executive.currency) }}</td>
                <td class="text-right">{{ format.money(project.cost, executive.currency) }}</td>
                <td class="text-right" :class="Number(project.profit) < 0 ? 'text-danger' : 'text-success'">{{ format.money(project.profit, executive.currency) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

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
