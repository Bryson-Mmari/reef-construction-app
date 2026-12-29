<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();
const canManage = computed(() => ['OWNER', 'ACCOUNTANT'].includes(auth.role || ''));
const schedules = ref<any[]>([]);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const form = reactive({
  name: 'Executive scorecard',
  template: 'EXECUTIVE_DASHBOARD',
  recipients: '',
  frequency: 'WEEKLY',
  from: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
  to: new Date().toISOString().slice(0, 10),
});

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    schedules.value = (await request(`query {
      reportSchedules {
        id name template recipients filters frequency format language active nextRunAt lastRunAt createdAt
        deliveries { id status recipients error deliveredAt }
      }
    }`)).reportSchedules;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

const create = async () => {
  saving.value = true;
  error.value = '';
  try {
    const recipients = form.recipients.split(',').map((email) => email.trim()).filter(Boolean);
    await request(`mutation($input: ReportScheduleInput!) {
      scheduleReport(input: $input) { id }
    }`, {
      input: {
        name: form.name,
        template: form.template,
        recipients,
        frequency: form.frequency,
        filters: JSON.stringify({ from: form.from, to: form.to }),
        language: 'en',
      },
    });
    form.recipients = '';
    await load();
  } catch (e: any) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
};

const cancel = async (id: string) => {
  error.value = '';
  try {
    await request(`mutation($id: ID!) { cancelReportSchedule(id: $id) }`, { id });
    await load();
  } catch (e: any) {
    error.value = e.message;
  }
};

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Scheduled reports</h1>
      <p class="text-sm text-gray-500">Email a recurring executive scorecard as a CSV attachment.</p>
      <NuxtLink to="/reports" class="mt-1 inline-block text-sm font-semibold underline">← All reports</NuxtLink>
    </div>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <form v-if="canManage" class="card grid gap-3 md:grid-cols-2 xl:grid-cols-5" @submit.prevent="create">
      <label class="text-sm">Report name<input v-model="form.name" class="input mt-1" required minlength="2" maxlength="100" /></label>
      <label class="text-sm">Template<select v-model="form.template" class="input mt-1"><option value="EXECUTIVE_DASHBOARD">Executive scorecard</option><option value="TRIAL_BALANCE">Trial balance</option><option value="INCOME_STATEMENT">Income statement</option><option value="AR_AGING">Receivables aging</option><option value="AP_AGING">Payables aging</option></select></label>
      <label class="text-sm xl:col-span-2">Email recipients<input v-model="form.recipients" class="input mt-1" placeholder="finance@example.com, owner@example.com" required /></label>
      <label class="text-sm">Frequency<select v-model="form.frequency" class="input mt-1"><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option></select></label>
      <div class="grid grid-cols-2 gap-2">
        <label class="text-sm">From<input v-model="form.from" class="input mt-1" type="date" required /></label>
        <label class="text-sm">To<input v-model="form.to" class="input mt-1" type="date" required /></label>
      </div>
      <div class="md:col-span-2 xl:col-span-5"><button class="btn-primary" :disabled="saving">{{ saving ? 'Saving…' : 'Create schedule' }}</button></div>
    </form>
    <p v-else class="rounded-lg bg-amber-50 p-3 text-sm">Scheduled financial reports are available to owners and accountants.</p>

    <p v-if="loading" class="text-sm text-gray-500">Loading schedules…</p>
    <EmptyState v-else-if="!schedules.length" title="No scheduled reports" text="Create a schedule to deliver the executive scorecard by email." />
    <div v-else class="space-y-3">
      <article v-for="schedule in schedules" :key="schedule.id" class="card">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="font-semibold">{{ schedule.name }}</h2>
            <p class="text-sm text-gray-500">{{ schedule.frequency.toLowerCase() }} · {{ schedule.recipients.join(', ') }}</p>
            <p class="text-xs text-gray-500">Next: {{ new Date(schedule.nextRunAt).toLocaleString() }}</p>
          </div>
          <div class="flex items-center gap-3">
            <StatusBadge :status="schedule.active ? 'ACTIVE' : 'CANCELLED'" />
            <button v-if="schedule.active && canManage" class="btn-secondary" @click="cancel(schedule.id)">Cancel</button>
          </div>
        </div>
        <div class="mt-3 border-t pt-3">
          <h3 class="text-sm font-medium">Recent deliveries</h3>
          <EmptyState v-if="!schedule.deliveries.length" title="No deliveries yet" />
          <ul v-else class="mt-1 divide-y text-sm">
            <li v-for="delivery in schedule.deliveries" :key="delivery.id" class="flex flex-wrap justify-between gap-2 py-2">
              <span>{{ new Date(delivery.deliveredAt).toLocaleString() }}</span>
              <span :class="delivery.status === 'SENT' ? 'text-success' : 'text-danger'">{{ delivery.status }}</span>
              <span v-if="delivery.error" class="text-danger">{{ delivery.error }}</span>
            </li>
          </ul>
        </div>
      </article>
    </div>
  </div>
</template>
