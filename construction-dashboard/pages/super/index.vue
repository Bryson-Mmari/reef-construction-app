<script setup lang="ts">
definePageMeta({ layout: 'super', middleware: 'super' });

const sup = useSuper();
const { dateTime } = useFormat();
const { text, isChange } = useAuditText();

const data = ref<any>(null);
const error = ref('');

onMounted(async () => {
  try {
    data.value = (await sup.overview()).platformOverview;
  } catch (e: any) {
    error.value = e.message;
  }
});
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Platform overview</h1>
      <p class="text-sm text-gray-500">Totals only. Open a company to see its details.</p>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-else-if="!data" class="text-sm text-gray-500">Loading...</p>

    <template v-else>
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Companies" :value="data.totalCompanies" :hint="`${data.activeCompanies} active`" />
        <StatCard label="Users" :value="data.totalUsers" />
        <StatCard label="Projects" :value="data.totalProjects" :hint="`${data.activeProjects} in construction`" />
        <StatCard label="Reports today" :value="data.reportsToday" />
        <StatCard label="New companies this month" :value="data.newCompaniesThisMonth" />
      </div>

      <div class="card">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="font-semibold">Recent activity</h2>
          <NuxtLink to="/super/audit" class="text-sm font-semibold underline">Full audit log</NuxtLink>
        </div>
        <ul class="divide-y divide-gray-100 text-sm">
          <li v-for="a in data.recentActivity" :key="a.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <span :class="isChange(a.action) ? 'font-semibold text-danger' : ''">
              {{ text(a.action) }}<span v-if="a.companyName"> - {{ a.companyName }}</span>
            </span>
            <span class="text-xs text-gray-500">{{ a.superAdminName }} - {{ dateTime(a.createdAt) }}</span>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
