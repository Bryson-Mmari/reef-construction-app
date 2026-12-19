<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();
const { words } = useFormat();

if (!auth.canManage) await navigateTo('/projects');

const clients = ref<{ id: string; name: string; type: string }[]>([]);
const branches = ref<{ id: string; name: string }[]>([]);
const departments = ref<{ id: string; name: string; branch: { id: string } | null }[]>([]);
const error = ref('');
const busy = ref(false);

const form = reactive({
  clientId: '',
  branchId: '',
  departmentId: '',
  name: '',
  type: 'HOUSE',
  description: '',
  siteLat: null as number | null,
  siteLng: null as number | null,
  siteRadiusM: 200,
  totalBudget: '',
  startDate: '',
  endDate: '',
});

const newClient = reactive({ show: false, name: '', type: 'PERSON', phone: '' });

const loadClients = async () => {
  clients.value = (await request(`query { clients(partnerType: CUSTOMER, take: 100) { id name type } }`)).clients;
  const org: any = await request(
    `query { branches(take: 100) { id name } departments(take: 100) { id name branch { id } } }`
  );
  branches.value = org.branches;
  departments.value = org.departments;
};
onMounted(loadClients);

// Departments of the chosen branch (or all when no branch is chosen).
const departmentChoices = computed(() =>
  departments.value.filter((d) => !form.branchId || d.branch?.id === form.branchId)
);
watch(
  () => form.branchId,
  () => {
    if (form.departmentId && !departmentChoices.value.some((d) => d.id === form.departmentId)) {
      form.departmentId = '';
    }
  }
);

const addClient = async () => {
  error.value = '';
  try {
    const res: any = await request(
      `mutation($input: ClientInput!) { createClient(input: $input) { id name type } }`,
      { input: { type: newClient.type, name: newClient.name.trim(), phone: newClient.phone || null } }
    );
    await loadClients();
    form.clientId = res.createClient.id;
    Object.assign(newClient, { show: false, name: '', phone: '' });
  } catch (e: any) {
    error.value = e.message;
  }
};

const pick = (p: { lat: number; lng: number }) => {
  form.siteLat = Number(p.lat.toFixed(6));
  form.siteLng = Number(p.lng.toFixed(6));
};

const submit = async () => {
  error.value = '';
  if (!form.clientId) return (error.value = 'Choose a client.');
  if (form.siteLat == null || form.siteLng == null)
    return (error.value = 'Click the site on the map.');
  if (!/^\d+(\.\d{1,2})?$/.test(form.totalBudget))
    return (error.value = 'Enter the budget as a number.');

  busy.value = true;
  try {
    const res: any = await request(
      `mutation($input: ProjectInput!) { createProject(input: $input) { id } }`,
      {
        input: {
          clientId: form.clientId,
          branchId: form.branchId || null,
          departmentId: form.departmentId || null,
          name: form.name.trim(),
          type: form.type,
          description: form.description || null,
          siteLat: form.siteLat,
          siteLng: form.siteLng,
          siteRadiusM: Number(form.siteRadiusM),
          totalBudget: form.totalBudget,
          startDate: form.startDate || null,
          endDate: form.endDate || null,
        },
      }
    );
    await navigateTo(`/projects/${res.createProject.id}`);
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <h1 class="text-2xl font-bold">New project</h1>

    <form class="card space-y-5" @submit.prevent="submit">
      <div>
        <label class="label">Client</label>
        <div class="flex gap-2">
          <select v-model="form.clientId" class="input" required>
            <option value="" disabled>Choose a client</option>
            <option v-for="c in clients" :key="c.id" :value="c.id">
              {{ c.name }} ({{ words(c.type) }})
            </option>
          </select>
          <button type="button" class="btn-ghost whitespace-nowrap" @click="newClient.show = !newClient.show">
            New client
          </button>
        </div>

        <div v-if="newClient.show" class="mt-3 grid gap-3 rounded-lg bg-canvas p-3 sm:grid-cols-4">
          <input v-model="newClient.name" class="input sm:col-span-2" placeholder="Client name" />
          <select v-model="newClient.type" class="input">
            <option value="PERSON">Person</option>
            <option value="COMPANY">Company</option>
          </select>
          <button type="button" class="btn-dark" :disabled="newClient.name.trim().length < 2" @click="addClient">
            Add
          </button>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label">Branch / office</label>
          <select v-model="form.branchId" class="input">
            <option value="">Not set</option>
            <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
        </div>
        <div>
          <label class="label">Department</label>
          <select v-model="form.departmentId" class="input">
            <option value="">Not set</option>
            <option v-for="d in departmentChoices" :key="d.id" :value="d.id">{{ d.name }}</option>
          </select>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label">Project name</label>
          <input v-model="form.name" class="input" minlength="2" required />
        </div>
        <div>
          <label class="label">Type</label>
          <select v-model="form.type" class="input">
            <option v-for="t in ['HOUSE', 'ROAD', 'COMMERCIAL', 'OTHER']" :key="t" :value="t">
              {{ words(t) }}
            </option>
          </select>
        </div>
      </div>

      <div>
        <label class="label">Description</label>
        <textarea v-model="form.description" class="input" rows="3" />
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <div>
          <label class="label">Total budget (TZS)</label>
          <input v-model="form.totalBudget" class="input" inputmode="decimal" placeholder="150000000" required />
        </div>
        <div>
          <label class="label">Start date</label>
          <input v-model="form.startDate" class="input" type="date" />
        </div>
        <div>
          <label class="label">Planned end</label>
          <input v-model="form.endDate" class="input" type="date" />
        </div>
      </div>

      <div>
        <label class="label">Site location</label>
        <p class="mb-2 text-xs text-gray-500">
          Click the exact spot of the site. Photos taken far from here are flagged for review.
        </p>
        <SiteMap :lat="form.siteLat" :lng="form.siteLng" :radius="Number(form.siteRadiusM)" editable @pick="pick" />

        <div class="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label class="label">Latitude</label>
            <input v-model.number="form.siteLat" class="input" type="number" step="any" />
          </div>
          <div>
            <label class="label">Longitude</label>
            <input v-model.number="form.siteLng" class="input" type="number" step="any" />
          </div>
          <div>
            <label class="label">Allowed distance (metres)</label>
            <input v-model.number="form.siteRadiusM" class="input" type="number" min="20" max="5000" />
          </div>
        </div>
        <p class="mt-2 text-xs text-gray-500">
          A house plot suits 100 to 200 metres. A road needs a larger distance, or several measuring points later.
        </p>
      </div>

      <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

      <div class="flex justify-end gap-2">
        <NuxtLink to="/projects" class="btn-ghost">Cancel</NuxtLink>
        <button class="btn-primary" :disabled="busy">{{ busy ? 'Creating...' : 'Create project' }}</button>
      </div>
    </form>
  </div>
</template>
