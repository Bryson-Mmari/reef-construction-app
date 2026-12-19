<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();
const canWrite = computed(() => ['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? ''));

const LOAD = `query {
  projects(take: 100) { id name }
  equipmentList(take: 100) {
    id code name category ownership registrationNo status purchaseCost
    allocations { id fromDate toDate project { name } }
    usageLogs { id date hours km note project { name } }
    maintenance { id description dueAt completedAt status cost }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const selectedId = ref('');

const load = async () => {
  try {
    data.value = await request(LOAD);
    if (!selectedId.value && data.value.equipmentList.length) selectedId.value = data.value.equipmentList[0].id;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const selected = computed(() => data.value?.equipmentList.find((e: any) => e.id === selectedId.value) ?? null);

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

// ---------- New equipment ----------
const blank = { code: '', name: '', category: '', ownership: 'OWNED', registrationNo: '', purchaseCost: '' };
const form = reactive({ ...blank });
const create = () =>
  run(
    () =>
      request(
        `mutation($input: EquipmentInput!) { createEquipment(input: $input) { id } }`,
        { input: { ...form, purchaseCost: form.purchaseCost || null } }
      ),
    'Equipment added.'
  ).then(() => Object.assign(form, { ...blank }));

// ---------- Allocation ----------
const alloc = reactive({ projectId: '', fromDate: new Date().toISOString().slice(0, 10) });
const allocate = () =>
  run(
    () =>
      request(
        `mutation($input: EquipmentAllocationInput!) { allocateEquipment(input: $input) { id } }`,
        { input: { equipmentId: selected.value.id, projectId: alloc.projectId, fromDate: alloc.fromDate } }
      ),
    'Equipment allocated.'
  );
const release = (id: string) =>
  run(() => request(`mutation($id: ID!) { releaseEquipment(id: $id) { id } }`, { id }), 'Equipment released.');

// ---------- Usage ----------
const usage = reactive({ projectId: '', date: new Date().toISOString().slice(0, 10), hours: '', km: '', note: '' });
const logUsage = () =>
  run(
    () =>
      request(
        `mutation($input: EquipmentUsageInput!) { logEquipmentUsage(input: $input) { id } }`,
        {
          input: {
            equipmentId: selected.value.id,
            projectId: usage.projectId || null,
            date: usage.date,
            hours: usage.hours,
            km: usage.km || null,
            note: usage.note || null,
          },
        }
      ),
    'Usage logged.'
  ).then(() => Object.assign(usage, { hours: '', km: '', note: '' }));

// ---------- Maintenance ----------
const maint = reactive({ description: '', dueAt: '' });
const schedule = () =>
  run(
    () =>
      request(
        `mutation($input: EquipmentMaintenanceInput!) { scheduleMaintenance(input: $input) { id } }`,
        { input: { equipmentId: selected.value.id, description: maint.description, dueAt: maint.dueAt || null } }
      ),
    'Maintenance scheduled.'
  ).then(() => Object.assign(maint, { description: '', dueAt: '' }));

const complete = (id: string) => {
  const cost = prompt('Cost of the maintenance (optional)') || null;
  run(
    () => request(`mutation($input: CompleteMaintenanceInput!) { completeMaintenance(input: $input) { id } }`, { input: { id, cost } }),
    'Maintenance completed.'
  );
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Equipment</h1>
      <p class="text-sm text-gray-600">Machines and vehicles: allocation, usage and maintenance.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="card overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Code</th><th class="py-2">Name</th><th class="py-2">Category</th><th class="py-2">Ownership</th><th class="py-2">Status</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="e in data.equipmentList" :key="e.id" :class="selectedId === e.id ? 'font-semibold' : ''">
              <td class="py-2 font-mono text-xs">{{ e.code }}</td>
              <td class="py-2">{{ e.name }}</td>
              <td class="py-2">{{ e.category || '-' }}</td>
              <td class="py-2">{{ e.ownership }}</td>
              <td class="py-2"><StatusBadge :status="e.status" /></td>
              <td class="py-2 text-right"><button class="btn-ghost" @click="selectedId = e.id">Open</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <template v-if="selected">
        <div class="grid gap-4 lg:grid-cols-3">
          <!-- Allocation -->
          <div class="card space-y-3">
            <h2 class="font-semibold">Allocation</h2>
            <ul class="divide-y divide-gray-100 text-sm">
              <li v-for="a in selected.allocations" :key="a.id" class="flex items-center justify-between gap-2 py-2">
                <span>{{ a.project.name }}<span class="block text-xs text-gray-500">{{ a.fromDate }} to {{ a.toDate || 'now' }}</span></span>
                <button v-if="canWrite && !a.toDate" class="btn-ghost" @click="release(a.id)">Release</button>
              </li>
              <li v-if="selected.allocations.length === 0" class="py-2 text-gray-500">Not allocated yet.</li>
            </ul>
            <form v-if="canWrite && selected.status !== 'RETIRED'" class="space-y-2" @submit.prevent="allocate">
              <div>
                <label class="label">Project</label>
                <select v-model="alloc.projectId" class="input" required>
                  <option value="">Choose</option>
                  <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
                </select>
              </div>
              <div><label class="label">From</label><input v-model="alloc.fromDate" class="input" type="date" required /></div>
              <div class="flex justify-end"><button class="btn-primary">Allocate</button></div>
            </form>
          </div>

          <!-- Usage -->
          <div class="card space-y-3">
            <h2 class="font-semibold">Usage</h2>
            <ul class="max-h-48 divide-y divide-gray-100 overflow-y-auto text-sm">
              <li v-for="u in selected.usageLogs" :key="u.id" class="flex justify-between gap-2 py-2">
                <span>{{ date(u.date) }}<span class="block text-xs text-gray-500">{{ u.project?.name || 'No project' }}</span></span>
                <span class="text-right">{{ u.hours }} h<span v-if="u.km" class="block text-xs text-gray-500">{{ u.km }} km</span></span>
              </li>
              <li v-if="selected.usageLogs.length === 0" class="py-2 text-gray-500">No usage yet.</li>
            </ul>
            <form v-if="canWrite" class="space-y-2" @submit.prevent="logUsage">
              <div class="grid grid-cols-2 gap-2">
                <div><label class="label">Date</label><input v-model="usage.date" class="input" type="date" required /></div>
                <div><label class="label">Hours</label><input v-model="usage.hours" class="input" inputmode="decimal" required /></div>
                <div><label class="label">Km</label><input v-model="usage.km" class="input" inputmode="decimal" /></div>
                <div>
                  <label class="label">Project</label>
                  <select v-model="usage.projectId" class="input">
                    <option value="">None</option>
                    <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
                  </select>
                </div>
              </div>
              <div class="flex justify-end"><button class="btn-primary">Log usage</button></div>
            </form>
          </div>

          <!-- Maintenance -->
          <div class="card space-y-3">
            <h2 class="font-semibold">Maintenance</h2>
            <ul class="max-h-48 divide-y divide-gray-100 overflow-y-auto text-sm">
              <li v-for="m in selected.maintenance" :key="m.id" class="flex items-center justify-between gap-2 py-2">
                <span>{{ m.description }}<span class="block text-xs text-gray-500">{{ m.dueAt ? date(m.dueAt) : 'no date' }} · {{ m.cost ? money(m.cost) : '' }}</span></span>
                <span class="flex items-center gap-2">
                  <StatusBadge :status="m.status" />
                  <button v-if="canWrite && m.status === 'SCHEDULED'" class="btn-ghost" @click="complete(m.id)">Done</button>
                </span>
              </li>
              <li v-if="selected.maintenance.length === 0" class="py-2 text-gray-500">Nothing scheduled.</li>
            </ul>
            <form v-if="canWrite" class="space-y-2" @submit.prevent="schedule">
              <div><label class="label">Description</label><input v-model="maint.description" class="input" required /></div>
              <div><label class="label">Due</label><input v-model="maint.dueAt" class="input" type="date" /></div>
              <div class="flex justify-end"><button class="btn-primary">Schedule</button></div>
            </form>
          </div>
        </div>
      </template>

      <form v-if="canWrite" class="card space-y-3" @submit.prevent="create">
        <h2 class="font-semibold">New equipment</h2>
        <div class="grid gap-3 sm:grid-cols-4">
          <div><label class="label">Code</label><input v-model="form.code" class="input" required /></div>
          <div><label class="label">Name</label><input v-model="form.name" class="input" required /></div>
          <div><label class="label">Category</label><input v-model="form.category" class="input" /></div>
          <div>
            <label class="label">Ownership</label>
            <select v-model="form.ownership" class="input">
              <option value="OWNED">Owned</option>
              <option value="RENTED">Rented</option>
            </select>
          </div>
          <div><label class="label">Registration</label><input v-model="form.registrationNo" class="input" /></div>
          <div><label class="label">Purchase cost</label><input v-model="form.purchaseCost" class="input" inputmode="decimal" /></div>
        </div>
        <div class="flex justify-end"><button class="btn-primary">Add equipment</button></div>
      </form>
    </template>
  </div>
</template>
