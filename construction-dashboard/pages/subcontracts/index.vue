<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money } = useFormat();
const auth = useAuthStore();
const canManage = computed(() => auth.canManage);

const LOAD = `query {
  projects(take: 100) { id name }
  clients(take: 100) { id name partnerType }
  subcontracts(take: 100) {
    id number title value retentionPct advanceAmount status signedAt
    project { id name }
    subcontractor { name }
    packages { id code description quantity uom rate amount }
    valuations {
      id number periodStart periodEnd grossAmount retentionAmount advanceRecovery netAmount status
    }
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
    if (!selectedId.value && data.value.subcontracts.length) selectedId.value = data.value.subcontracts[0].id;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const selected = computed(() => data.value?.subcontracts.find((s: any) => s.id === selectedId.value) ?? null);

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

// ---------- New agreement ----------
const blank = { projectId: '', subcontractorId: '', title: '', value: '', retentionPct: '', advanceAmount: '' };
const agreement = reactive({ ...blank });
const createAgreement = () =>
  run(
    () =>
      request(
        `mutation($input: SubcontractInput!) { createSubcontract(input: $input) { id } }`,
        {
          input: {
            projectId: agreement.projectId,
            subcontractorId: agreement.subcontractorId,
            title: agreement.title,
            value: agreement.value,
            retentionPct: agreement.retentionPct || null,
            advanceAmount: agreement.advanceAmount || null,
          },
        }
      ),
    'Subcontract created.'
  ).then(() => Object.assign(agreement, { ...blank }));

const activate = () =>
  run(
    () => request(`mutation($id: ID!) { activateSubcontract(id: $id) { id } }`, { id: selected.value.id }),
    'Subcontract activated.'
  );

// ---------- Work package ----------
const pkg = reactive({ code: '', description: '', quantity: '', uom: 'unit', rate: '' });
const addPackage = () =>
  run(
    () =>
      request(
        `mutation($input: WorkPackageInput!) { addWorkPackage(input: $input) { id } }`,
        { input: { agreementId: selected.value.id, ...pkg } }
      ),
    'Work package added.'
  ).then(() => Object.assign(pkg, { code: '', description: '', quantity: '', uom: 'unit', rate: '' }));

// ---------- Valuation ----------
const val = reactive({
  periodStart: '',
  periodEnd: '',
  advanceRecovery: '',
  lines: [{ packageId: '', quantity: '' }],
});
const valuationGross = computed(() =>
  val.lines.reduce((sum, l) => {
    const p = selected.value?.packages.find((x: any) => x.id === l.packageId);
    return sum + (Number(l.quantity) || 0) * Number(p?.rate ?? 0);
  }, 0)
);
const createValuation = () =>
  run(
    () =>
      request(
        `mutation($input: SubValuationInput!) { createSubValuation(input: $input) { id } }`,
        {
          input: {
            agreementId: selected.value.id,
            periodStart: val.periodStart,
            periodEnd: val.periodEnd,
            advanceRecovery: val.advanceRecovery || null,
            lines: val.lines.filter((l) => l.packageId && Number(l.quantity) > 0),
          },
        }
      ),
    'Valuation created.'
  );

const valAction = (name: string, id: string) =>
  run(() => request(`mutation($id: ID!) { ${name}(id: $id) { id } }`, { id }), 'Done.');
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Subcontracts</h1>
      <p class="text-sm text-gray-600">Agreements, work packages and valuations.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="card overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Number</th><th class="py-2">Title</th><th class="py-2">Project</th><th class="py-2">Subcontractor</th><th class="py-2">Status</th><th class="py-2 text-right">Value</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="s in data.subcontracts" :key="s.id" :class="selectedId === s.id ? 'font-semibold' : ''">
              <td class="py-2">{{ s.number }}</td>
              <td class="py-2">{{ s.title }}</td>
              <td class="py-2">{{ s.project.name }}</td>
              <td class="py-2">{{ s.subcontractor.name }}</td>
              <td class="py-2"><StatusBadge :status="s.status" /></td>
              <td class="py-2 text-right">{{ money(s.value) }}</td>
              <td class="py-2 text-right"><button class="btn-ghost" @click="selectedId = s.id">Open</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <template v-if="selected">
        <div class="card space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-semibold">{{ selected.number }} - {{ selected.title }}</h2>
            <div class="flex items-center gap-2">
              <span class="text-sm text-gray-600">
                Value {{ money(selected.value) }} · Retention {{ selected.retentionPct }}% · Advance {{ money(selected.advanceAmount) }}
              </span>
              <button v-if="canManage && selected.status === 'DRAFT'" class="btn-primary" @click="activate">Activate</button>
            </div>
          </div>

          <div>
            <h3 class="mb-2 text-sm font-semibold uppercase text-gray-500">Work packages</h3>
            <table class="min-w-full text-sm">
              <tbody class="divide-y divide-gray-100">
                <tr v-for="p in selected.packages" :key="p.id">
                  <td class="py-2 font-mono text-xs">{{ p.code }}</td>
                  <td class="py-2">{{ p.description }}</td>
                  <td class="py-2 text-right">{{ Number(p.quantity).toLocaleString() }} {{ p.uom }}</td>
                  <td class="py-2 text-right">{{ money(p.rate) }}</td>
                  <td class="py-2 text-right font-medium">{{ money(p.amount) }}</td>
                </tr>
              </tbody>
            </table>

            <form v-if="canManage" class="mt-3 grid items-end gap-2 sm:grid-cols-6" @submit.prevent="addPackage">
              <div><label class="label">Code</label><input v-model="pkg.code" class="input" required /></div>
              <div class="sm:col-span-2"><label class="label">Description</label><input v-model="pkg.description" class="input" required /></div>
              <div><label class="label">Quantity</label><input v-model="pkg.quantity" class="input" inputmode="decimal" required /></div>
              <div><label class="label">Rate</label><input v-model="pkg.rate" class="input" inputmode="decimal" required /></div>
              <button class="btn-primary">Add</button>
            </form>
          </div>

          <div>
            <h3 class="mb-2 text-sm font-semibold uppercase text-gray-500">Valuations</h3>
            <table class="min-w-full text-sm">
              <tbody class="divide-y divide-gray-100">
                <tr v-for="v in selected.valuations" :key="v.id">
                  <td class="py-2">{{ v.number }}</td>
                  <td class="py-2 text-xs text-gray-500">{{ v.periodStart }} to {{ v.periodEnd }}</td>
                  <td class="py-2 text-right">gross {{ money(v.grossAmount) }}</td>
                  <td class="py-2 text-right">net {{ money(v.netAmount) }}</td>
                  <td class="py-2"><StatusBadge :status="v.status" /></td>
                  <td class="py-2 text-right">
                    <template v-if="canManage">
                      <button v-if="v.status === 'DRAFT'" class="btn-ghost" @click="valAction('submitSubValuation', v.id)">Submit</button>
                      <button v-if="v.status === 'SUBMITTED'" class="btn-primary ml-2" @click="valAction('approveSubValuation', v.id)">Approve</button>
                    </template>
                  </td>
                </tr>
              </tbody>
            </table>

            <form v-if="canManage && selected.status === 'ACTIVE'" class="mt-3 space-y-3 rounded-lg border border-gray-200 p-3" @submit.prevent="createValuation">
              <h4 class="font-medium">New valuation</h4>
              <div class="grid gap-3 sm:grid-cols-3">
                <div><label class="label">Period start</label><input v-model="val.periodStart" class="input" type="date" required /></div>
                <div><label class="label">Period end</label><input v-model="val.periodEnd" class="input" type="date" required /></div>
                <div><label class="label">Advance recovery</label><input v-model="val.advanceRecovery" class="input" inputmode="decimal" /></div>
              </div>
              <div v-for="(l, i) in val.lines" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_140px_auto]">
                <div>
                  <label class="label">Package</label>
                  <select v-model="l.packageId" class="input">
                    <option value="">Choose</option>
                    <option v-for="p in selected.packages" :key="p.id" :value="p.id">{{ p.code }} {{ p.description }} ({{ money(p.rate) }})</option>
                  </select>
                </div>
                <div><label class="label">Quantity</label><input v-model="l.quantity" class="input" inputmode="decimal" /></div>
                <button type="button" class="btn-ghost" @click="val.lines.length > 1 && val.lines.splice(i, 1)">×</button>
              </div>
              <button type="button" class="btn-ghost" @click="val.lines.push({ packageId: '', quantity: '' })">Add line</button>
              <p class="text-sm text-gray-600">Gross {{ money(valuationGross) }} (retention is computed by the server)</p>
              <div class="flex justify-end"><button class="btn-primary">Create valuation</button></div>
            </form>
          </div>
        </div>
      </template>

      <form v-if="canManage" class="card space-y-3" @submit.prevent="createAgreement">
        <h2 class="font-semibold">New subcontract</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div>
            <label class="label">Project</label>
            <select v-model="agreement.projectId" class="input" required>
              <option value="">Choose</option>
              <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Subcontractor</label>
            <select v-model="agreement.subcontractorId" class="input" required>
              <option value="">Choose</option>
              <option v-for="c in data.clients" :key="c.id" :value="c.id">{{ c.name }} ({{ c.partnerType }})</option>
            </select>
          </div>
          <div><label class="label">Title</label><input v-model="agreement.title" class="input" required /></div>
          <div><label class="label">Value</label><input v-model="agreement.value" class="input" inputmode="decimal" required /></div>
          <div><label class="label">Retention %</label><input v-model="agreement.retentionPct" class="input" inputmode="decimal" /></div>
          <div><label class="label">Advance</label><input v-model="agreement.advanceAmount" class="input" inputmode="decimal" /></div>
        </div>
        <div class="flex justify-end"><button class="btn-primary">Create subcontract</button></div>
      </form>
    </template>
  </div>
</template>
