<script setup lang="ts">
const props = defineProps<{ projectId: string }>();

const { request } = useApi();
const { date } = useFormat();

const LOAD = `query($id: ID!) {
  siteDailyReports(projectId: $id, take: 50) {
    id date weather labourCount plantCount notes status approvedAt
    lines { id description quantity uom labourCount equipmentHours note }
  }
}`;

const rows = ref<any[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const load = async () => {
  try {
    rows.value = (await request(LOAD, { id: props.projectId })).siteDailyReports;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const run = async (fn: () => Promise<unknown>, message: string) => {
  error.value = '';
  notice.value = '';
  try {
    await fn();
    await load();
    notice.value = message;
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || e.message;
  }
};

const newLine = () => ({ description: '', quantity: '', uom: '', labourCount: 0, equipmentHours: '' });
const form = reactive({
  date: new Date().toISOString().slice(0, 10),
  weather: '',
  notes: '',
  lines: [newLine()],
});

const create = () =>
  run(
    () =>
      request(
        `mutation($input: SiteDailyReportInput!) { createSiteDailyReport(input: $input) { id } }`,
        {
          input: {
            projectId: props.projectId,
            date: form.date,
            weather: form.weather || null,
            notes: form.notes || null,
            lines: form.lines
              .filter((l) => l.description.trim())
              .map((l) => ({
                description: l.description,
                quantity: l.quantity || null,
                uom: l.uom || null,
                labourCount: Number(l.labourCount) || 0,
                equipmentHours: l.equipmentHours || null,
              })),
          },
        }
      ),
    'Daily report saved.'
  ).then(() => Object.assign(form, { weather: '', notes: '', lines: [newLine()] }));

const action = (name: string, id: string) =>
  run(() => request(`mutation($id: ID!) { ${name}(id: $id) { id } }`, { id }), 'Done.');
</script>

<template>
  <div class="space-y-4">
    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else>
      <div class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">Daily reports</h2>
        <EmptyState v-if="rows.length === 0" title="No daily reports yet" text="Record the day's work, labour and plant." />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Date</th><th class="py-2">Weather</th><th class="py-2 text-right">Labour</th><th class="py-2 text-right">Plant</th><th class="py-2">Status</th><th class="py-2">Work</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in rows" :key="r.id">
              <td class="py-2 font-medium">{{ date(r.date) }}</td>
              <td class="py-2">{{ r.weather || '-' }}</td>
              <td class="py-2 text-right">{{ r.labourCount }}</td>
              <td class="py-2 text-right">{{ r.plantCount }}</td>
              <td class="py-2"><StatusBadge :status="r.status" /></td>
              <td class="py-2 text-xs text-gray-600">
                <p v-for="l in r.lines" :key="l.id">
                  {{ l.description }}
                  <span v-if="l.quantity">· {{ Number(l.quantity).toLocaleString() }} {{ l.uom || '' }}</span>
                  <span v-if="l.labourCount">· {{ l.labourCount }} people</span>
                </p>
              </td>
              <td class="py-2 text-right">
                <div class="flex justify-end gap-1">
                  <button v-if="r.status === 'DRAFT'" class="btn-ghost" @click="action('submitSiteDailyReport', r.id)">Submit</button>
                  <button v-if="r.status === 'SUBMITTED'" class="btn-primary" @click="action('approveSiteDailyReport', r.id)">Approve</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <form class="card space-y-3" @submit.prevent="create">
        <h2 class="font-semibold">New daily report</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div><label class="label">Date</label><input v-model="form.date" class="input" type="date" required /></div>
          <div><label class="label">Weather</label><input v-model="form.weather" class="input" placeholder="Sunny, rain..." /></div>
          <div><label class="label">Notes</label><input v-model="form.notes" class="input" /></div>
        </div>

        <div class="space-y-2">
          <div v-for="(l, i) in form.lines" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_100px_90px_90px_100px_auto]">
            <div><label class="label">Work</label><input v-model="l.description" class="input" /></div>
            <div><label class="label">Quantity</label><input v-model="l.quantity" class="input" inputmode="decimal" /></div>
            <div><label class="label">Unit</label><input v-model="l.uom" class="input" /></div>
            <div><label class="label">People</label><input v-model.number="l.labourCount" class="input" type="number" min="0" /></div>
            <div><label class="label">Plant h</label><input v-model="l.equipmentHours" class="input" inputmode="decimal" /></div>
            <button type="button" class="btn-ghost" @click="form.lines.length > 1 && form.lines.splice(i, 1)">×</button>
          </div>
          <button type="button" class="btn-ghost" @click="form.lines.push(newLine())">Add line</button>
        </div>

        <div class="flex justify-end"><button class="btn-primary">Save draft</button></div>
      </form>
    </template>
  </div>
</template>
