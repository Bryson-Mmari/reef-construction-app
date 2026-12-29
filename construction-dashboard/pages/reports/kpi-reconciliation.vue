<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();

const KPI = `query($from: String, $to: String) {
  kpiReconciliation(from: $from, to: $to) {
    companyId from to generatedAt reconciled
    checks { code label baselineSource baselineValue comparedSource comparedValue variance tolerance reconciled detail }
  }
}`;
const REFRESH = `mutation { refreshReportReadModels { modelName rows refreshedAt driftedRows lastReconciled } }`;

const today = new Date().toISOString().slice(0, 10);
const from = ref(`${today.slice(0, 7)}-01`);
const to = ref(today);

const data = ref<any>(null);
const loading = ref(true);
const refreshing = ref(false);
const error = ref('');
const success = ref('');

const canRefresh = computed(() => ['OWNER', 'ACCOUNTANT', 'ENGINEER'].includes(auth.role || ''));
const checks = computed<any[]>(() => data.value?.checks ?? []);
const reconciledCount = computed(() => checks.value.filter((check) => check.reconciled).length);
const varianceCount = computed(() => checks.value.length - reconciledCount.value);

const timestamp = (value: string | null | undefined) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const escapeCsv = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;

const run = async () => {
  loading.value = true;
  error.value = '';
  try {
    const res = await request(KPI, { from: from.value || null, to: to.value || null });
    data.value = res?.kpiReconciliation ?? null;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

const refresh = async () => {
  if (!canRefresh.value) return;
  refreshing.value = true;
  error.value = '';
  success.value = '';
  try {
    const res = await request(REFRESH);
    const models: any[] = Array.isArray(res?.refreshReportReadModels) ? res.refreshReportReadModels : [];
    const totalRows = models.reduce((sum, model) => sum + Number(model.rows || 0), 0);
    success.value = `Read models refreshed: ${models.length} model${models.length === 1 ? '' : 's'}, ${totalRows} rows.`;
    await run();
  } catch (e: any) {
    error.value = e.message;
  } finally {
    refreshing.value = false;
  }
};

const exportCsv = () => {
  const header = [
    'code',
    'label',
    'baselineSource',
    'baselineValue',
    'comparedSource',
    'comparedValue',
    'variance',
    'tolerance',
    'reconciled',
  ];
  const rows = [
    header,
    ...checks.value.map((check) => header.map((key) => check[key])),
  ];
  const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `kpi-reconciliation-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
};

onMounted(run);
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <NuxtLink to="/reports" class="text-sm font-semibold underline">← All reports</NuxtLink>
        <h1 class="mt-1 text-2xl font-bold">KPI reconciliation</h1>
        <p class="text-sm text-gray-500">Compare reconciled read models with live ledger and operational sources.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="btn-ghost" :disabled="!checks.length" @click="exportCsv">Export checks CSV</button>
        <button class="btn-primary" :disabled="!canRefresh || refreshing || loading" @click="refresh">
          {{ refreshing ? 'Refreshing…' : 'Refresh read models' }}
        </button>
      </div>
    </div>

    <p v-if="!canRefresh" class="text-xs text-gray-500">
      Read model refreshes are limited to owners, accountants and engineers.
    </p>
    <p v-if="success" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ success }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <form class="card flex flex-wrap items-end gap-3" @submit.prevent="run">
      <label class="text-sm">
        From
        <input v-model="from" class="input mt-1" type="date" />
      </label>
      <label class="text-sm">
        To
        <input v-model="to" class="input mt-1" type="date" />
      </label>
      <button class="btn-primary" :disabled="loading">{{ loading ? 'Running…' : 'Run reconciliation' }}</button>
    </form>

    <template v-if="data">
      <div
        class="rounded-lg p-4 text-sm"
        :class="data.reconciled ? 'bg-green-50 text-success' : 'bg-red-50 text-danger'"
      >
        <p class="font-semibold">
          {{ data.reconciled ? 'Reconciled — all checks pass' : 'Variance detected — review checks below' }}
        </p>
        <p class="mt-1 text-xs text-gray-600">Last generated {{ timestamp(data.generatedAt) }}</p>
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total checks" :value="checks.length" />
        <StatCard label="Reconciled" :value="reconciledCount" />
        <StatCard label="Variance" :value="varianceCount" />
      </div>

      <EmptyState v-if="!checks.length" title="No checks" text="No reconciliation checks were returned for this period." />
      <div v-else class="card overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr>
              <th class="py-2 pr-4">Check</th>
              <th class="py-2 pr-4">Baseline</th>
              <th class="py-2 pr-4">Compared</th>
              <th class="py-2 pr-4 text-right">Variance</th>
              <th class="py-2 pr-4 text-right">Tolerance</th>
              <th class="py-2 pr-4">Status</th>
              <th class="py-2">Details</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            <tr v-for="check in checks" :key="check.code" class="hover:bg-gray-50">
              <td class="py-2 pr-4">
                <p class="font-medium">{{ check.label }}</p>
                <p class="text-xs text-gray-500">{{ check.code }}</p>
              </td>
              <td class="py-2 pr-4">
                <p class="font-medium">{{ check.baselineValue }}</p>
                <p class="text-xs text-gray-500">{{ check.baselineSource }}</p>
              </td>
              <td class="py-2 pr-4">
                <p class="font-medium">{{ check.comparedValue }}</p>
                <p class="text-xs text-gray-500">{{ check.comparedSource }}</p>
              </td>
              <td class="whitespace-nowrap py-2 pr-4 text-right" :class="check.reconciled ? '' : 'font-semibold text-danger'">
                {{ check.variance }}
              </td>
              <td class="whitespace-nowrap py-2 pr-4 text-right">{{ check.tolerance }}</td>
              <td class="py-2 pr-4">
                <span class="badge" :class="check.reconciled ? 'bg-green-100 text-success' : 'bg-red-100 text-danger'">
                  {{ check.reconciled ? 'Pass' : 'Variance' }}
                </span>
              </td>
              <td class="max-w-xs py-2 text-xs text-gray-600">{{ check.detail || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <p v-else-if="loading" class="text-sm text-gray-500">Loading reconciliation…</p>
  </div>
</template>
