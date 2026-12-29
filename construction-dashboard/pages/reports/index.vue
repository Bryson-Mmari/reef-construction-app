<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();

const CATALOG = `query($category: String, $search: String) {
  reportCatalog(category: $category, search: $search) {
    code title category description permissions filters supportsCsv
  }
}`;

const items = ref<any[]>([]);
const loading = ref(true);
const error = ref('');
const search = ref('');
const category = ref('ALL');

const categories = computed(() =>
  Array.from(new Set(items.value.map((i) => String(i.category || 'General')))).sort((a, b) =>
    a.localeCompare(b)
  )
);

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (category.value !== 'ALL' && String(item.category || 'General') !== category.value) return false;
    if (!q) return true;
    return [item.title, item.code, item.description, item.category]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q));
  });
});

const groups = computed(() => {
  const map = new Map<string, any[]>();
  for (const item of filtered.value) {
    const key = String(item.category || 'General');
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return Array.from(map.entries()).map(([name, list]) => ({ name, items: list }));
});

const reportHref = (code: string) => {
  if (code === 'KPI_RECONCILIATION') return '/reports/kpi-reconciliation';
  if (code === 'MATERIAL_RECONCILIATION') return '/reports/material-reconciliation';
  return `/reports/${encodeURIComponent(code)}`;
};

const isRestricted = (item: any) => {
  const permissions: string[] = Array.isArray(item.permissions) ? item.permissions : [];
  const looksLikeRoles = permissions.length > 0 && permissions.every((p) => !p.includes(':'));
  return looksLikeRoles && !!auth.role && !permissions.includes(auth.role);
};

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    const res = await request(CATALOG);
    items.value = Array.isArray(res?.reportCatalog) ? res.reportCatalog : [];
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Reports</h1>
      <p class="text-sm text-gray-500">Browse, run and export operational and financial reports.</p>
    </div>

    <div class="grid gap-4 md:grid-cols-3">
      <NuxtLink to="/reports/kpi-reconciliation" class="card block transition hover:border-brand">
        <p class="text-sm font-semibold">KPI reconciliation</p>
        <p class="mt-1 text-xs text-gray-500">Compare read-model baselines against live sources and refresh drifted rows.</p>
      </NuxtLink>
      <NuxtLink to="/reports/material-reconciliation" class="card block transition hover:border-brand">
        <p class="text-sm font-semibold">Material reconciliation</p>
        <p class="mt-1 text-xs text-gray-500">Check stock balances against BOQ, receipts, issues and adjustments.</p>
      </NuxtLink>
      <NuxtLink to="/reports/schedules" class="card block transition hover:border-brand">
        <p class="text-sm font-semibold">Scheduled reports</p>
        <p class="mt-1 text-xs text-gray-500">Manage recurring report deliveries by email.</p>
      </NuxtLink>
    </div>

    <form class="card flex flex-wrap items-end gap-3" @submit.prevent>
      <label class="flex-1 text-sm">
        Search reports
        <input v-model="search" class="input mt-1" type="search" placeholder="Search by title, code or description" />
      </label>
      <label class="w-full text-sm sm:w-56">
        Category
        <select v-model="category" class="input mt-1">
          <option value="ALL">All categories</option>
          <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
        </select>
      </label>
    </form>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">
      {{ error }} <button class="underline" @click="load">Try again</button>
    </p>
    <p v-if="loading" class="text-sm text-gray-500">Loading report catalog…</p>
    <EmptyState
      v-else-if="!groups.length"
      title="No reports found"
      text="Try a different search term or category."
    />

    <section v-for="group in groups" :key="group.name" class="space-y-3">
      <h2 class="text-lg font-semibold">{{ group.name }}</h2>
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <NuxtLink
          v-for="item in group.items"
          :key="item.code"
          :to="reportHref(item.code)"
          class="card flex flex-col gap-2 transition hover:border-brand"
        >
          <div class="flex items-start justify-between gap-2">
            <h3 class="font-semibold">{{ item.title }}</h3>
            <span v-if="isRestricted(item)" class="badge bg-gray-100 text-gray-600">Restricted role</span>
          </div>
          <p class="text-xs font-mono text-gray-500">{{ item.code }}</p>
          <p v-if="item.description" class="text-sm text-gray-600">{{ item.description }}</p>
          <div class="mt-auto flex flex-wrap gap-1 pt-2">
            <span v-for="filter in item.filters" :key="filter" class="badge bg-brand-light text-charcoal">
              {{ filter }}
            </span>
            <span v-if="item.supportsCsv" class="badge bg-gray-100 text-gray-700">CSV</span>
          </div>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
