<script setup lang="ts">
definePageMeta({ layout: 'super', middleware: 'super' });

const sup = useSuper();
const { dateTime } = useFormat();
const { text, isChange, actions } = useAuditText();

const PAGE = 50;
const rows = ref<any[]>([]);
const companies = ref<{ id: string; name: string }[]>([]);
const companyId = ref('');
const action = ref('');
const hideRoutine = ref(true);
const page = ref(0);
const hasNext = ref(false);
const loading = ref(true);
const error = ref('');

const load = async () => {
  loading.value = true;
  try {
    const res = (
      await sup.audit({
        companyId: companyId.value,
        action: action.value,
        hideRoutine: hideRoutine.value,
        skip: page.value * PAGE,
        take: PAGE + 1,
      })
    ).auditLogs;
    hasNext.value = res.length > PAGE;
    rows.value = res.slice(0, PAGE);
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

onMounted(async () => {
  try {
    companies.value = (await sup.companies(null, 0, 50)).companies;
  } catch {
    // filter can still be used without the company list
  }
  await load();
});

watch([companyId, action, hideRoutine], () => {
  page.value = 0;
  load();
});
watch(page, load);

const pretty = (json: string | null) => {
  if (!json) return '';
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return json;
  }
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Audit log</h1>
      <p class="text-sm text-gray-500">Every super admin action, newest first. Entries cannot be edited or deleted here.</p>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <select v-model="companyId" class="input w-56">
        <option value="">All companies</option>
        <option v-for="c in companies" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
      <select v-model="action" class="input w-56">
        <option value="">All actions</option>
        <option v-for="a in actions" :key="a" :value="a">{{ text(a) }}</option>
      </select>
      <label class="flex items-center gap-2 text-sm">
        <input v-model="hideRoutine" type="checkbox" class="h-4 w-4 rounded border-gray-300" />
        Hide routine views
      </label>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>
    <EmptyState v-else-if="rows.length === 0" title="No entries match" />

    <div v-else class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table class="min-w-full text-sm">
        <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th class="px-4 py-3">When</th>
            <th class="px-4 py-3">Who</th>
            <th class="px-4 py-3">What</th>
            <th class="px-4 py-3">Company</th>
            <th class="px-4 py-3">From</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="a in rows" :key="a.id" class="align-top">
            <td class="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{{ dateTime(a.createdAt) }}</td>
            <td class="px-4 py-3">{{ a.superAdminName }}</td>
            <td class="px-4 py-3">
              <span :class="isChange(a.action) ? 'font-semibold text-danger' : ''">{{ text(a.action) }}</span>
              <details v-if="a.details" class="mt-1">
                <summary class="cursor-pointer text-xs text-gray-500">Details</summary>
                <pre class="mt-1 whitespace-pre-wrap rounded bg-canvas p-2 text-xs">{{ pretty(a.details) }}</pre>
              </details>
            </td>
            <td class="px-4 py-3">{{ a.companyName ?? '-' }}</td>
            <td class="px-4 py-3 text-xs text-gray-500">{{ a.ipAddress ?? '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="flex items-center justify-between text-sm">
      <button class="btn-ghost" :disabled="page === 0" @click="page--">Previous</button>
      <span class="text-gray-500">Page {{ page + 1 }}</span>
      <button class="btn-ghost" :disabled="!hasNext" @click="page++">Next</button>
    </div>
  </div>
</template>
