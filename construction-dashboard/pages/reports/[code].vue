<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const route = useRoute();
const { request } = useApi();

const CATALOG = `query { reportCatalog { code title category description permissions filters supportsCsv } }`;
const RUN = `query($code: String!, $params: String, $skip: Int, $take: Int) {
  runReport(code: $code, params: $params, skip: $skip, take: $take) {
    code title columns { key label numeric } rows totals { label value } rowCount generatedAt
  }
}`;
const EXPORT = `mutation($code: String!, $params: String) { exportReportCsv(code: $code, params: $params) }`;
const PROJECTS = `query { projects(take: 200) { id name } }`;
const WAREHOUSES = `query { warehouses { id name } }`;

const pageSize = 50;
const today = new Date().toISOString().slice(0, 10);
const monthStart = `${today.slice(0, 7)}-01`;

const code = computed(() => decodeURIComponent(String(route.params.code ?? '')));
const catalog = ref<any[]>([]);
const catalogItem = computed(() => catalog.value.find((item) => item.code === code.value) ?? null);
const filterKeys = computed<string[]>(() =>
  Array.isArray(catalogItem.value?.filters) ? catalogItem.value.filters : []
);
const showExport = computed(() => !catalogItem.value || catalogItem.value.supportsCsv !== false);

const filters = reactive<Record<string, string>>({});
const projects = ref<any[]>([]);
const warehouses = ref<any[]>([]);
const projectsFallback = ref(false);
const warehousesFallback = ref(false);

const report = ref<any>(null);
const skip = ref(0);
const loading = ref(true);
const exporting = ref(false);
const error = ref('');

const parsedRows = computed<Record<string, any>[]>(() =>
  (report.value?.rows ?? []).map((raw: string) => {
    try {
      const value = JSON.parse(raw);
      return value && typeof value === 'object' ? value : {};
    } catch {
      return {};
    }
  })
);
const rowCount = computed(() => Number(report.value?.rowCount ?? 0));
const fromRow = computed(() => (rowCount.value === 0 ? 0 : skip.value + 1));
const toRow = computed(() => skip.value + parsedRows.value.length);
const canPrevious = computed(() => skip.value > 0);
const canNext = computed(() => skip.value + pageSize < rowCount.value);

const labels: Record<string, string> = {
  from: 'From',
  to: 'To',
  asOf: 'As of',
  projectId: 'Project',
  warehouseId: 'Warehouse',
  itemId: 'Item',
  branchId: 'Branch',
  departmentId: 'Department',
  category: 'Category',
  status: 'Status',
};
const humanize = (key: string) =>
  labels[key] ??
  key
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();

const params = computed<string | null>(() => {
  const cleaned: Record<string, string> = {};
  for (const key of filterKeys.value) {
    const value = filters[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      cleaned[key] = String(value).trim();
    }
  }
  return Object.keys(cleaned).length ? JSON.stringify(cleaned) : null;
});

const applyDefaults = () => {
  for (const key of Object.keys(filters)) delete filters[key];
  for (const key of filterKeys.value) {
    filters[key] = key === 'from' ? monthStart : key === 'to' ? today : '';
  }
};

const loadReferenceData = async () => {
  projectsFallback.value = false;
  warehousesFallback.value = false;
  if (filterKeys.value.includes('projectId')) {
    try {
      projects.value = (await request(PROJECTS)).projects ?? [];
    } catch {
      projects.value = [];
      projectsFallback.value = true;
    }
  }
  if (filterKeys.value.includes('warehouseId')) {
    try {
      warehouses.value = (await request(WAREHOUSES)).warehouses ?? [];
    } catch {
      warehouses.value = [];
      warehousesFallback.value = true;
    }
  }
};

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    const res = await request(RUN, {
      code: code.value,
      params: params.value,
      skip: skip.value,
      take: pageSize,
    });
    report.value = res?.runReport ?? null;
  } catch (e: any) {
    error.value = e.message;
    report.value = null;
  } finally {
    loading.value = false;
  }
};

const init = async () => {
  loading.value = true;
  error.value = '';
  try {
    catalog.value = (await request(CATALOG)).reportCatalog ?? [];
  } catch {
    catalog.value = [];
  }
  applyDefaults();
  await loadReferenceData();
  await load();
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

const exportCsv = async () => {
  exporting.value = true;
  error.value = '';
  let url: string | null = null;
  try {
    const res = await request(EXPORT, { code: code.value, params: params.value });
    const csv = typeof res === 'string' ? res : res?.exportReportCsv;
    if (typeof csv !== 'string') throw new Error('CSV export returned no data.');
    url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${code.value}-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (e: any) {
    error.value = e.message;
  } finally {
    if (url) URL.revokeObjectURL(url);
    exporting.value = false;
  }
};

const formatNumber = (value: string) => {
  const [int, dec] = value.split('.');
  const sign = int.startsWith('-') ? '-' : '';
  return `${sign}${int.replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${dec !== undefined ? `.${dec}` : ''}`;
};

const cellText = (value: unknown, numeric: boolean) => {
  if (value === null || value === undefined || value === '') return '—';
  const text = String(value);
  return numeric && /^-?\d+(\.\d+)?$/.test(text) ? formatNumber(text) : text;
};

const generatedLabel = computed(() => {
  const value = report.value?.generatedAt;
  if (!value) return '';
  const dateObj = new Date(value);
  return Number.isNaN(dateObj.getTime()) ? String(value) : dateObj.toLocaleString();
});

watch(code, () => void init());
onMounted(() => void init());
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <NuxtLink to="/reports" class="text-sm font-semibold underline">← All reports</NuxtLink>
        <h1 class="mt-1 text-2xl font-bold">{{ report?.title || catalogItem?.title || code }}</h1>
        <p class="text-sm text-gray-500">
          {{ catalogItem?.description || 'Report results' }}
          <span v-if="generatedLabel"> · Generated {{ generatedLabel }}</span>
        </p>
      </div>
      <button
        v-if="showExport"
        class="btn-primary"
        :disabled="exporting || loading || !report"
        @click="exportCsv"
      >
        {{ exporting ? 'Downloading…' : 'Download CSV' }}
      </button>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <form v-if="filterKeys.length" class="card grid gap-3 md:grid-cols-2 xl:grid-cols-4" @submit.prevent="applyFilters">
      <label v-for="key in filterKeys" :key="key" class="text-sm">
        {{ humanize(key) }}
        <input v-if="key === 'from' || key === 'to'" v-model="filters[key]" class="input mt-1" type="date" />
        <select
          v-else-if="key === 'projectId' && !projectsFallback"
          v-model="filters[key]"
          class="input mt-1"
        >
          <option value="">All projects</option>
          <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
        </select>
        <select
          v-else-if="key === 'warehouseId' && !warehousesFallback"
          v-model="filters[key]"
          class="input mt-1"
        >
          <option value="">All warehouses</option>
          <option v-for="warehouse in warehouses" :key="warehouse.id" :value="warehouse.id">{{ warehouse.name }}</option>
        </select>
        <input
          v-else
          v-model="filters[key]"
          class="input mt-1"
          type="text"
          :placeholder="`Filter by ${humanize(key).toLowerCase()}`"
        />
      </label>
      <div class="flex items-end md:col-span-2 xl:col-span-4">
        <button class="btn-primary" :disabled="loading">{{ loading ? 'Running…' : 'Apply filters' }}</button>
      </div>
    </form>

    <div v-if="report?.totals?.length" class="flex flex-wrap gap-2">
      <div v-for="(total, idx) in report.totals" :key="`${total.label}-${idx}`" class="card px-4 py-2">
        <span class="text-xs text-gray-500">{{ total.label }}: </span>
        <span class="font-semibold">{{ cellText(total.value, /^-?\d+(\.\d+)?$/.test(String(total.value))) }}</span>
      </div>
    </div>

    <p v-if="loading" class="text-sm text-gray-500">Loading report…</p>
    <EmptyState
      v-else-if="!parsedRows.length"
      title="No rows match these filters"
      text="Adjust the filters above and apply again."
    />
    <div v-else class="card overflow-x-auto">
      <table class="min-w-full text-sm">
        <thead class="text-left text-xs uppercase text-gray-500">
          <tr>
            <th
              v-for="column in report?.columns || []"
              :key="column.key"
              class="whitespace-nowrap py-2 pr-4"
              :class="column.numeric ? 'text-right' : 'text-left'"
            >
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y">
          <tr v-for="(row, rowIdx) in parsedRows" :key="rowIdx" class="hover:bg-gray-50">
            <td
              v-for="column in report?.columns || []"
              :key="column.key"
              class="py-2 pr-4"
              :class="column.numeric ? 'whitespace-nowrap text-right' : 'max-w-xs truncate'"
              :title="column.numeric ? undefined : cellText(row[column.key], false)"
            >
              {{ cellText(row[column.key], column.numeric) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="report && (canPrevious || canNext || rowCount > 0)" class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-gray-500">Showing {{ fromRow }}–{{ toRow }} of {{ rowCount }}</p>
      <div class="flex gap-2">
        <button class="btn-ghost" :disabled="!canPrevious || loading" @click="goPrevious">Previous</button>
        <button class="btn-ghost" :disabled="!canNext || loading" @click="goNext">Next</button>
      </div>
    </div>
  </div>
</template>
