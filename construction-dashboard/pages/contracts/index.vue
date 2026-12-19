<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();
const canManage = computed(() => auth.canManage);

const LOAD = `query {
  clients(partnerType: CUSTOMER, take: 100) { id name }
  projects(take: 100) { id name }
  contracts(take: 100) {
    id number title status value retentionPct advanceAmount startDate endDate signedAt
    client { name }
    project { name }
    variations { id number description amount status approvedAt }
    certificates { id number periodStart periodEnd grossAmount retentionAmount advanceRecovery netAmount status invoiceId }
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
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const selected = computed(
  () => data.value?.contracts.find((c: any) => c.id === selectedId.value) ?? null
);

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

// ---------- New contract ----------
const blankContract = {
  clientId: '',
  projectId: '',
  title: '',
  value: '',
  retentionPct: '',
  advanceAmount: '',
  startDate: '',
  endDate: '',
};
const contract = reactive({ ...blankContract });
const createContract = () =>
  run(
    () =>
      request(
        `mutation($input: ContractInput!) { createContract(input: $input) { id } }`,
        {
          input: {
            clientId: contract.clientId,
            projectId: contract.projectId || null,
            title: contract.title,
            value: contract.value,
            retentionPct: contract.retentionPct || null,
            advanceAmount: contract.advanceAmount || null,
            startDate: contract.startDate || null,
            endDate: contract.endDate || null,
          },
        }
      ),
    'Contract created.'
  ).then(() => Object.assign(contract, { ...blankContract }));

// ---------- Variations ----------
const variation = reactive({ description: '', amount: '' });
const addVariation = () =>
  run(
    () =>
      request(
        `mutation($input: ContractVariationInput!) { addContractVariation(input: $input) { id } }`,
        {
          input: {
            contractId: selected.value.id,
            description: variation.description,
            amount: variation.amount,
          },
        }
      ),
    'Variation added.'
  ).then(() => Object.assign(variation, { description: '', amount: '' }));

const decideVariation = (id: string, approve: boolean) =>
  run(
    () =>
      request(
        `mutation($id: ID!, $approve: Boolean!) { approveContractVariation(id: $id, approve: $approve) { id } }`,
        { id, approve }
      ),
    approve ? 'Variation approved.' : 'Variation rejected.'
  );

// ---------- Certificates ----------
const cert = reactive({
  periodStart: '',
  periodEnd: '',
  advanceRecovery: '',
  lines: [{ description: '', amount: '' }],
});
const certGross = computed(() => cert.lines.reduce((s, l) => s + (Number(l.amount) || 0), 0));
const certRetention = computed(() => (certGross.value * Number(selected.value?.retentionPct ?? 0)) / 100);
const certNet = computed(() => certGross.value - certRetention.value - (Number(cert.advanceRecovery) || 0));

const createCertificate = () =>
  run(
    () =>
      request(
        `mutation($input: CertificateInput!) { createCertificate(input: $input) { id } }`,
        {
          input: {
            contractId: selected.value.id,
            periodStart: cert.periodStart,
            periodEnd: cert.periodEnd,
            advanceRecovery: cert.advanceRecovery || null,
            lines: cert.lines.map((l) => ({ description: l.description, amount: String(l.amount) })),
          },
        }
      ),
    'Certificate created.'
  ).then(() =>
    Object.assign(cert, { advanceRecovery: '', lines: [{ description: '', amount: '' }] })
  );

const certAction = (name: string, id: string) =>
  run(() => request(`mutation($id: ID!) { ${name}(id: $id) { id } }`, { id }), 'Done.');
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Contracts</h1>
      <p class="text-sm text-gray-600">Contract value, variations and payment certificates.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="card overflow-x-auto">
        <EmptyState v-if="data.contracts.length === 0" title="No contracts yet" />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Number</th><th class="py-2">Title</th><th class="py-2">Client</th><th class="py-2">Status</th><th class="py-2 text-right">Value</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="c in data.contracts" :key="c.id" :class="selectedId === c.id ? 'font-semibold' : ''">
              <td class="py-2">{{ c.number }}</td>
              <td class="py-2">{{ c.title }}<span v-if="c.project" class="block text-xs font-normal text-gray-500">{{ c.project.name }}</span></td>
              <td class="py-2">{{ c.client.name }}</td>
              <td class="py-2"><StatusBadge :status="c.status" /></td>
              <td class="py-2 text-right">{{ money(c.value) }}</td>
              <td class="py-2 text-right">
                <button class="btn-ghost" @click="selectedId = c.id">Open</button>
                <button v-if="canManage && c.status === 'DRAFT'" class="btn-primary ml-2" @click="run(() => request(`mutation($id: ID!) { activateContract(id: $id) { id } }`, { id: c.id }), 'Contract activated.')">Activate</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <template v-if="selected">
        <div class="card space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-semibold">{{ selected.number }} - {{ selected.title }}</h2>
            <span class="text-sm text-gray-600">
              Value {{ money(selected.value) }} · Retention {{ selected.retentionPct }}% · Advance {{ money(selected.advanceAmount) }}
            </span>
          </div>
          <p class="text-xs text-gray-500">
            {{ selected.startDate || '-' }} to {{ selected.endDate || '-' }}
            <span v-if="selected.signedAt"> · signed {{ date(selected.signedAt) }}</span>
          </p>

          <div>
            <h3 class="mb-2 text-sm font-semibold uppercase text-gray-500">Variations</h3>
            <ul class="divide-y divide-gray-100 text-sm">
              <li v-for="v in selected.variations" :key="v.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{{ v.number }} · {{ v.description }}</span>
                <span class="flex items-center gap-3">
                  {{ money(v.amount) }}
                  <StatusBadge :status="v.status" />
                  <template v-if="canManage && v.status === 'DRAFT'">
                    <button class="btn-ghost" @click="decideVariation(v.id, false)">Reject</button>
                    <button class="btn-primary" @click="decideVariation(v.id, true)">Approve</button>
                  </template>
                </span>
              </li>
            </ul>

            <form v-if="canManage" class="mt-3 flex flex-wrap items-end gap-2" @submit.prevent="addVariation">
              <div class="min-w-56 flex-1"><label class="label">Description</label><input v-model="variation.description" class="input" required /></div>
              <div><label class="label">Amount</label><input v-model="variation.amount" class="input" inputmode="decimal" required /></div>
              <button class="btn-primary">Add variation</button>
            </form>
          </div>

          <div>
            <h3 class="mb-2 text-sm font-semibold uppercase text-gray-500">Certificates</h3>
            <ul class="divide-y divide-gray-100 text-sm">
              <li v-for="c in selected.certificates" :key="c.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{{ c.number }} · {{ c.periodStart }} to {{ c.periodEnd }}<span v-if="c.invoiceId" class="ml-2 text-xs text-gray-500">invoiced</span></span>
                <span class="flex items-center gap-3">
                  gross {{ money(c.grossAmount) }} · net {{ money(c.netAmount) }}
                  <StatusBadge :status="c.status" />
                  <template v-if="canManage">
                    <button v-if="c.status === 'DRAFT'" class="btn-ghost" @click="certAction('submitCertificate', c.id)">Submit</button>
                    <button v-if="c.status === 'SUBMITTED'" class="btn-primary" @click="certAction('approveCertificate', c.id)">Approve</button>
                    <button v-if="c.status === 'APPROVED'" class="btn-dark" @click="certAction('invoiceCertificate', c.id)">Invoice</button>
                  </template>
                </span>
              </li>
            </ul>

            <form v-if="canManage && selected.status === 'ACTIVE'" class="mt-3 space-y-3 rounded-lg border border-gray-200 p-3" @submit.prevent="createCertificate">
              <h4 class="font-medium">New certificate</h4>
              <div class="grid gap-3 sm:grid-cols-3">
                <div><label class="label">Period start</label><input v-model="cert.periodStart" class="input" type="date" required /></div>
                <div><label class="label">Period end</label><input v-model="cert.periodEnd" class="input" type="date" required /></div>
                <div><label class="label">Advance recovery</label><input v-model="cert.advanceRecovery" class="input" inputmode="decimal" /></div>
              </div>
              <div v-for="(l, i) in cert.lines" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_140px_auto]">
                <div><label class="label">Description</label><input v-model="l.description" class="input" required /></div>
                <div><label class="label">Amount</label><input v-model="l.amount" class="input" inputmode="decimal" required /></div>
                <button type="button" class="btn-ghost" @click="cert.lines.length > 1 && cert.lines.splice(i, 1)">×</button>
              </div>
              <button type="button" class="btn-ghost" @click="cert.lines.push({ description: '', amount: '' })">Add line</button>
              <p class="text-sm text-gray-600">
                Gross {{ money(certGross) }} · retention {{ money(certRetention) }} · net {{ money(certNet) }}
              </p>
              <div class="flex justify-end"><button class="btn-primary">Create certificate</button></div>
            </form>
          </div>
        </div>
      </template>

      <form v-if="canManage" class="card space-y-3" @submit.prevent="createContract">
        <h2 class="font-semibold">New contract</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div>
            <label class="label">Client</label>
            <select v-model="contract.clientId" class="input" required>
              <option value="">Choose</option>
              <option v-for="c in data.clients" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Project</label>
            <select v-model="contract.projectId" class="input">
              <option value="">None</option>
              <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </div>
          <div><label class="label">Title</label><input v-model="contract.title" class="input" required /></div>
          <div><label class="label">Value</label><input v-model="contract.value" class="input" inputmode="decimal" required /></div>
          <div><label class="label">Retention %</label><input v-model="contract.retentionPct" class="input" inputmode="decimal" /></div>
          <div><label class="label">Advance</label><input v-model="contract.advanceAmount" class="input" inputmode="decimal" /></div>
          <div><label class="label">Start</label><input v-model="contract.startDate" class="input" type="date" /></div>
          <div><label class="label">End</label><input v-model="contract.endDate" class="input" type="date" /></div>
        </div>
        <div class="flex justify-end"><button class="btn-primary">Create contract</button></div>
      </form>
    </template>
  </div>
</template>
