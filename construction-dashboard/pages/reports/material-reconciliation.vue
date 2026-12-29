<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();

const PROJECTS = `query { projects(take: 200) { id name } }`;
const MATERIAL = `query($projectId: ID, $from: String, $to: String, $skip: Int, $take: Int) {
  materialReconciliation(projectId: $projectId, from: $from, to: $to, skip: $skip, take: $take) {
    generatedAt reconciled totals { label value }
    rows { projectName warehouseName itemCode itemName uom boqPlannedQuantity receivedQuantity issuedQuantity consumedQuantity wastageQuantity returnedQuantity transferNetQuantity adjustmentQuantity closingBalanceQuantity computedClosingQuantity varianceQuantity reconciled }
  }
}`;

const pageSize = 50;
const today = new Date().toISOString().slice(0, 10);
const projectId = ref('');
const from = ref('');
const to = ref('');

const projects = ref<any[]>([]);
const projectsFallback = ref(false);

const data = ref<any>(null);
const skip = ref(0);
const loading = ref(true);
const error = ref('');

const rows = computed<any[]>(() => data.value?.rows ?? []);
const totals = computed<any[]>(() => data.value?.totals ?? []);
const canPrevious = computed(() => skip.value > 0);
const canNext = computed(() => rows.value.length === pageSize);

const columns = [
  { key: 'projectName', label: 'Project' },
  { key: 'warehouseName', label: 'Warehouse' },
  { key: 'itemCode', label: 'Item code' },
  { key: 'itemName', label: 'Item' },
  { key: 'uom', label: 'UoM' },
  { key: 'boqPlannedQuantity', label: 'BOQ planned', numeric: true },
  { key: 'receivedQuantity', label: 'Received', numeric: true },
  { key: 'issuedQuantity', label: 'Issued', numeric: true },
  { key: 'consumedQuantity', label: 'Consumed', numeric: true },
  { key: 'wastageQuantity', label: 'Wastage', numeric: true },
  { key: 'returnedQuantity', label: 'Returned', numeric: true },
  { key: 'transferNetQuantity', label: 'Transfer net', numeric: true },
  { key: 'adjustmentQuantity', label: 'Adjustment', numeric: true },
  { key: 'closingBalanceQuantity', label: 'Closing balance', numeric: true },
  { key: 'computedClosingQuantity', label: 'Computed closing', numeric: true },
  { key: 'varianceQuantity', label: 'Variance', numeric: true },
];

const timestamp = (value: string | null | undefined) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const escapeCsv = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;

const loadProjects = async () => {
  projectsFallback.value = false;
  try {
    projects.value = (await request(PROJECTS)).projects ?? [];
  } catch {
    projects.value = [];
    projectsFallback.value = true;
  }
};

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    const res = await request(MATERIAL, {
      projectId: projectId.value || null,
      from: from.value || null,
      to: to.value || null,
      skip: skip.value,
      take: pageSize,
    });
    data.value = res?.materialReconciliation ?? null;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

const applyFilters = async () => {
  skip.value = 0;
  await load();
};

const goPrevious = async () => {
  if (!canPrevious.value) return;
  skip.value = Math.max(0, skip.value - pageSize);
  await load();
};

const goNext = async () => {
  if (!canNext.value) return;
  skip.value += pageSize;
  await load();
};

const exportCsv = () => {
  const header = [...columns.map((column) => column.key), 'reconciled'];
  const csvRows = [
    header,
    ...rows.value.map((row) => header.map((key) => row[key])),
  ];
  const csv = csvRows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `material-reconciliation-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
};

onMounted(async () => {
  await loadProjects();
  await load();
});
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <NuxtLink to="/reports" class="text-sm font-semibold underline">← All reports</NuxtLink>
        <h1 class="mt-1 text-2xl font-bold">Material reconciliation</h1>
        <p class="text-sm text-gray-500">
          Reconcile stock balances against BOQ plans and inventory movements.
          <span v-if="data"> · Generated {{ timestamp(data.generatedAt) }}</span>
        </p>
      </div>
      <div class="flex items-center gap-3">
        <span
          v-if="data"
          class="badge"
          :class="data.reconciled ? 'bg-green-100 text-success' : 'bg-red-100 text-danger'"
        >
          {{ data.reconciled ? 'Reconciled' : 'Variance detected' }}
        </span>
        <button class="btn-ghost" :disabled="!rows.length || loading" @click="exportCsv">Export CSV</button>
      </div>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <form class="card flex flex-wrap items-end gap-3" @submit.prevent="applyFilters">
      <label class="w-full text-sm sm:w-64">
        Project
        <select v-if="!projectsFallback" v-model="projectId" class="input mt-1">
          <option value="">All projects</option>
          <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
        </select>
        <input v-else v-model="projectId" class="input mt-1" type="text" placeholder="Project ID" />
      </label>
      <label class="text-sm">
        From
        <input v-model="from" class="input mt-1" type="date" />
      </label>
      <label class="text-sm">
        To
        <input v-model="to" class="input mt-1" type="date" />
      </label>
      <button class="btn-primary" :disabled="loading">{{ loading ? 'Loading…' : 'Apply' }}</button>
    </form>

    <div v-if="totals.length" class="flex flex-wrap gap-2">
      <div v-for="(total, idx) in totals" :key="`${total.label}-${idx}`" class="card px-4 py-2">
        <span class="text-xs text-gray-500">{{ total.label }}: </span>
        <span class="font-semibold">{{ total.value }}</span>
      </div>
    </div>

    <p v-if="loading" class="text-sm text-gray-500">Loading material reconciliation…</p>
    <EmptyState
      v-else-if="!rows.length"
      title="No material movements for these filters"
      text="Try another project or date range."
    />
    <div v-else class="card overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="text-left text-xs uppercase text-gray-500">
          <tr>
            <th v-for="column in columns" :key="column.key" class="whitespace-nowrap py-2 pr-4" :class="column.numeric ? 'text-right' : 'text-left'">
              {{ column.label }}
            </th>
            <th class="py-2">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y">
          <tr v-for="(row, idx) in rows" :key="idx" class="hover:bg-gray-50">
            <td
              v-for="column in columns"
              :key="column.key"
              class="py-2 pr-4"
              :class="[
                column.numeric ? 'whitespace-nowrap text-right' : 'max-w-xs truncate',
                column.key === 'varianceQuantity' && !row.reconciled ? 'font-semibold text-danger' : '',
              ]"
              :title="column.numeric ? undefined : row[column.key] ?? ''"
            >
              {{ row[column.key] ?? '—' }}
            </td>
            <td class="py-2">
              <span class="badge" :class="row.reconciled ? 'bg-green-100 text-success' : 'bg-red-100 text-danger'">
                {{ row.reconciled ? 'Pass' : 'Variance' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="data" class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-gray-500">
        Page {{ Math.floor(skip / pageSize) + 1 }} · {{ rows.length }} row{{ rows.length === 1 ? '' : 's' }}
      </p>
      <div class="flex gap-2">
        <button class="btn-ghost" :disabled="!canPrevious || loading" @click="goPrevious">Previous</button>
        <button class="btn-ghost" :disabled="!canNext || loading" @click="goNext">Next</button>
      </div>
    </div>
  </div>
</template>
