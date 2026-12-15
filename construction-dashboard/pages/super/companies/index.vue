<script setup lang="ts">
definePageMeta({ layout: 'super', middleware: 'super' });

const sup = useSuper();
const { date } = useFormat();

const PAGE = 20;
const rows = ref<any[]>([]);
const search = ref('');
const page = ref(0);
const hasNext = ref(false);
const loading = ref(true);
const error = ref('');

const load = async () => {
  loading.value = true;
  try {
    const res = (await sup.companies(search.value, page.value * PAGE, PAGE + 1)).companies;
    hasNext.value = res.length > PAGE;
    rows.value = res.slice(0, PAGE);
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

let wait: ReturnType<typeof setTimeout>;
watch(search, () => {
  clearTimeout(wait);
  wait = setTimeout(() => {
    page.value = 0;
    load();
  }, 400);
});
watch(page, load);
</script>

<template>
  <div class="space-y-6">
    <h1 class="text-2xl font-bold">Companies</h1>
    <input v-model="search" class="input max-w-sm" placeholder="Search by company name" />

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <EmptyState v-else-if="rows.length === 0" title="No companies found" />

    <div v-else class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table class="min-w-full text-sm">
        <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th class="px-4 py-3">Company</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Users</th>
            <th class="px-4 py-3 text-right">Projects</th>
            <th class="px-4 py-3">Last report</th>
            <th class="px-4 py-3" />
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="c in rows" :key="c.id" class="hover:bg-gray-50">
            <td class="px-4 py-3 font-medium">{{ c.name }}</td>
            <td class="px-4 py-3">
              <span class="badge" :class="c.isActive ? 'bg-green-100 text-success' : 'bg-red-100 text-danger'">
                {{ c.isActive ? 'Active' : 'Suspended' }}
              </span>
            </td>
            <td class="px-4 py-3 text-right">{{ c.userCount }}</td>
            <td class="px-4 py-3 text-right">{{ c.projectCount }}</td>
            <td class="px-4 py-3 text-xs text-gray-500">{{ c.lastActivityAt ? date(c.lastActivityAt) : 'No reports yet' }}</td>
            <td class="px-4 py-3 text-right">
              <NuxtLink :to="`/super/companies/${c.id}`" class="btn-ghost">Open</NuxtLink>
            </td>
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
