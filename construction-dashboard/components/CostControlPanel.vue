<script setup lang="ts">
const props = defineProps<{ projectId: string }>();

const { request } = useApi();
const { money } = useFormat();
const auth = useAuthStore();
const canManage = computed(() => auth.canManage);

const LOAD = `query($id: ID!) {
  costCodes { id code name isActive parent { id code name } }
  costCommitments(projectId: $id) { id description amount currency status sourceType createdAt costCode { id code name } }
  costForecasts(projectId: $id) { id costToComplete note createdAt updatedBy { firstName lastName } }
  projectCostReport(projectId: $id) {
    budget committed actual ledgerActual expenseActual forecast eac variance utilizationPct
    rows { budget committed costCode { id code name } }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const load = async () => {
  try {
    data.value = await request(LOAD, { id: props.projectId });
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

// ---------- Cost codes ----------
const code = reactive({ code: '', name: '', parentId: '' });
const addCode = () =>
  run(
    () =>
      request(
        `mutation($input: CostCodeInput!) { createCostCode(input: $input) { id } }`,
        { input: { code: code.code, name: code.name, parentId: code.parentId || null } }
      ),
    'Cost code added.'
  ).then(() => Object.assign(code, { code: '', name: '', parentId: '' }));

// ---------- Commitments ----------
const commitment = reactive({ costCodeId: '', description: '', amount: '' });
const addCommitment = () =>
  run(
    () =>
      request(
        `mutation($input: CostCommitmentInput!) { addCostCommitment(input: $input) { id } }`,
        { input: { projectId: props.projectId, ...commitment, costCodeId: commitment.costCodeId || null } }
      ),
    'Commitment added.'
  ).then(() => Object.assign(commitment, { costCodeId: '', description: '', amount: '' }));

const closeCommitment = (id: string) =>
  run(() => request(`mutation($id: ID!) { closeCostCommitment(id: $id) { id } }`, { id }), 'Commitment closed.');

// ---------- Forecast ----------
const forecast = reactive({ costToComplete: '', note: '' });
const saveForecast = () =>
  run(
    () =>
      request(
        `mutation($input: CostForecastInput!) { setCostForecast(input: $input) { id } }`,
        { input: { projectId: props.projectId, costToComplete: forecast.costToComplete, note: forecast.note || null } }
      ),
    'Forecast saved.'
  ).then(() => Object.assign(forecast, { costToComplete: '', note: '' }));
</script>

<template>
  <div class="space-y-4">
    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Budget" :value="money(data.projectCostReport.budget)" />
        <StatCard label="Committed" :value="money(data.projectCostReport.committed)" />
        <StatCard label="Actual" :value="money(data.projectCostReport.actual)" :hint="`Ledger ${money(data.projectCostReport.ledgerActual)} + expenses ${money(data.projectCostReport.expenseActual)}`" />
        <StatCard label="Forecast to complete" :value="money(data.projectCostReport.forecast)" />
        <StatCard label="Estimate at completion" :value="money(data.projectCostReport.eac)" />
        <StatCard
          label="Variance against budget"
          :value="money(data.projectCostReport.variance)"
          :hint="Number(data.projectCostReport.variance) < 0 ? 'Over budget' : 'Within budget'"
        />
        <StatCard label="Used (actual + committed)" :value="`${data.projectCostReport.utilizationPct}%`" />
      </div>

      <div class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">By cost code</h2>
        <EmptyState v-if="data.projectCostReport.rows.length === 0" title="Nothing budgeted or committed yet" />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Cost code</th><th class="py-2 text-right">Budget</th><th class="py-2 text-right">Committed</th></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in data.projectCostReport.rows" :key="r.costCode?.id">
              <td class="py-2">{{ r.costCode?.code }} {{ r.costCode?.name }}</td>
              <td class="py-2 text-right">{{ money(r.budget) }}</td>
              <td class="py-2 text-right">{{ money(r.committed) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <!-- Cost codes -->
        <div class="card">
          <h2 class="mb-3 font-semibold">Cost codes</h2>
          <ul class="divide-y divide-gray-100 text-sm">
            <li v-for="c in data.costCodes" :key="c.id" class="py-2">
              <span class="font-mono text-xs text-gray-500">{{ c.code }}</span> {{ c.name }}
              <span v-if="c.parent" class="text-xs text-gray-500">· under {{ c.parent.code }} {{ c.parent.name }}</span>
            </li>
          </ul>
          <form v-if="canManage" class="mt-3 flex flex-wrap items-end gap-2" @submit.prevent="addCode">
            <div><label class="label">Code</label><input v-model="code.code" class="input w-24" required /></div>
            <div class="min-w-40 flex-1"><label class="label">Name</label><input v-model="code.name" class="input" required /></div>
            <div>
              <label class="label">Parent</label>
              <select v-model="code.parentId" class="input">
                <option value="">None</option>
                <option v-for="c in data.costCodes" :key="c.id" :value="c.id">{{ c.code }} {{ c.name }}</option>
              </select>
            </div>
            <button class="btn-primary">Add</button>
          </form>
        </div>

        <!-- Forecast -->
        <div class="card">
          <h2 class="mb-3 font-semibold">Forecast history</h2>
          <ul class="divide-y divide-gray-100 text-sm">
            <li v-for="f in data.costForecasts" :key="f.id" class="py-2">
              <span class="font-medium">{{ money(f.costToComplete) }}</span>
              <span class="text-xs text-gray-500">· {{ f.note || 'no note' }} · {{ f.updatedBy?.firstName || '' }}</span>
            </li>
            <li v-if="data.costForecasts.length === 0" class="py-2 text-gray-500">No forecast yet.</li>
          </ul>
          <form v-if="canManage" class="mt-3 flex flex-wrap items-end gap-2" @submit.prevent="saveForecast">
            <div><label class="label">Cost to complete</label><input v-model="forecast.costToComplete" class="input" inputmode="decimal" required /></div>
            <div class="min-w-40 flex-1"><label class="label">Note</label><input v-model="forecast.note" class="input" /></div>
            <button class="btn-primary">Save</button>
          </form>
        </div>
      </div>

      <!-- Commitments -->
      <div class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">Commitments</h2>
        <EmptyState v-if="data.costCommitments.length === 0" title="No commitments yet" text="Purchase orders and subcontracts will post here too." />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Description</th><th class="py-2">Cost code</th><th class="py-2">Status</th><th class="py-2 text-right">Amount</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="c in data.costCommitments" :key="c.id">
              <td class="py-2">{{ c.description }}</td>
              <td class="py-2">{{ c.costCode ? `${c.costCode.code} ${c.costCode.name}` : '-' }}</td>
              <td class="py-2"><span class="badge" :class="c.status === 'OPEN' ? 'bg-green-100 text-success' : 'bg-gray-200 text-gray-600'">{{ c.status }}</span></td>
              <td class="py-2 text-right">{{ money(c.amount) }}</td>
              <td class="py-2 text-right">
                <button v-if="canManage && c.status === 'OPEN'" class="btn-ghost" @click="closeCommitment(c.id)">Close</button>
              </td>
            </tr>
          </tbody>
        </table>

        <form v-if="canManage" class="mt-3 grid gap-3 sm:grid-cols-4" @submit.prevent="addCommitment">
          <div class="sm:col-span-2"><label class="label">Description</label><input v-model="commitment.description" class="input" required /></div>
          <div><label class="label">Amount</label><input v-model="commitment.amount" class="input" inputmode="decimal" required /></div>
          <div>
            <label class="label">Cost code</label>
            <select v-model="commitment.costCodeId" class="input">
              <option value="">None</option>
              <option v-for="c in data.costCodes" :key="c.id" :value="c.id">{{ c.code }} {{ c.name }}</option>
            </select>
          </div>
          <div class="sm:col-span-4 flex justify-end"><button class="btn-primary">Add commitment</button></div>
        </form>
      </div>
    </template>
  </div>
</template>
