<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money } = useFormat();

const today = new Date().toISOString().slice(0, 10);
const yearStart = `${new Date().getFullYear()}-01-01`;
const asOf = ref(today);
const from = ref(yearStart);
const to = ref(today);

const STATEMENTS = `query($asOf: String, $from: String, $to: String) {
  trialBalance(asOf: $asOf) {
    rows { account { code name } debit credit net }
    totalDebit totalCredit
  }
  incomeStatement(from: $from, to: $to) {
    revenue { rows { account { code name } amount } total }
    expenses { rows { account { code name } amount } total }
    netProfit
  }
  balanceSheet(asOf: $asOf) {
    assets { total } liabilities { total } equity { total }
    profitForPeriod totalAssets totalLiabilitiesAndEquity balanced
  }
  arAging(asOf: $asOf) {
    total
    rows { party { name } current days1_30 days31_60 days61_90 over90 total }
  }
  apAging(asOf: $asOf) {
    total
    rows { party { name } current days1_30 days31_60 days61_90 over90 total }
  }
  taxSummary(from: $from, to: $to) { outputVat inputVat netPayable }
  cashFlow(from: $from, to: $to) {
    operating { total } investing { total } financing { total } netChange
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');

const load = async () => {
  loading.value = true;
  try {
    data.value = await request(STATEMENTS, {
      asOf: asOf.value || null,
      from: from.value || null,
      to: to.value || null,
    });
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

// ---------- Project profitability ----------
const projects = ref<any[]>([]);
const projectId = ref('');
const projectResult = ref<any>(null);
const projectError = ref('');

onMounted(async () => {
  try {
    projects.value = (await request(`query { projects(take: 100) { id name } }`)).projects;
  } catch {
    // the statements still work
  }
});

const loadProject = async () => {
  if (!projectId.value) return;
  projectError.value = '';
  projectResult.value = null;
  try {
    projectResult.value = (
      await request(
        `query($id: ID!, $from: String, $to: String) {
          projectProfitability(projectId: $id, from: $from, to: $to) {
            revenue cost profit marginPct
          }
        }`,
        { id: projectId.value, from: from.value || null, to: to.value || null }
      )
    ).projectProfitability;
  } catch (e: any) {
    projectError.value = e.message;
  }
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Finance reports</h1>
      <p class="text-sm text-gray-600">Figures come straight from the posted ledger.</p>
    </div>

    <form class="card grid gap-3 sm:grid-cols-4" @submit.prevent="load">
      <div>
        <label class="label">From</label>
        <input v-model="from" class="input" type="date" />
      </div>
      <div>
        <label class="label">To</label>
        <input v-model="to" class="input" type="date" />
      </div>
      <div>
        <label class="label">Balance as of</label>
        <input v-model="asOf" class="input" type="date" />
      </div>
      <div class="flex items-end">
        <button class="btn-primary w-full">Run</button>
      </div>
    </form>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <!-- Trial balance -->
      <div class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">Trial balance</h2>
        <table class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Account</th><th class="py-2 text-right">Debit</th><th class="py-2 text-right">Credit</th><th class="py-2 text-right">Net</th></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in data.trialBalance.rows" :key="r.account.code">
              <td class="py-2">{{ r.account.code }} - {{ r.account.name }}</td>
              <td class="py-2 text-right">{{ money(r.debit) }}</td>
              <td class="py-2 text-right">{{ money(r.credit) }}</td>
              <td class="py-2 text-right" :class="Number(r.net) < 0 ? 'text-danger' : ''">{{ money(r.net) }}</td>
            </tr>
          </tbody>
          <tfoot class="border-t border-gray-200 font-semibold">
            <tr>
              <td class="py-2">Total</td>
              <td class="py-2 text-right">{{ money(data.trialBalance.totalDebit) }}</td>
              <td class="py-2 text-right">{{ money(data.trialBalance.totalCredit) }}</td>
              <td class="py-2 text-right">
                <span :class="data.trialBalance.totalDebit === data.trialBalance.totalCredit ? 'text-success' : 'text-danger'">
                  {{ data.trialBalance.totalDebit === data.trialBalance.totalCredit ? 'Balanced' : 'Not balanced' }}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- Income statement -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Income statement</h2>
        <div class="grid gap-6 lg:grid-cols-2">
          <div>
            <h3 class="mb-2 text-sm font-semibold uppercase text-gray-500">Revenue</h3>
            <ul class="divide-y divide-gray-100 text-sm">
              <li v-for="r in data.incomeStatement.revenue.rows" :key="r.account.code" class="flex justify-between py-1">
                <span>{{ r.account.code }} - {{ r.account.name }}</span>
                <span>{{ money(r.amount) }}</span>
              </li>
              <li class="flex justify-between py-1 font-semibold">
                <span>Total</span><span>{{ money(data.incomeStatement.revenue.total) }}</span>
              </li>
            </ul>
          </div>
          <div>
            <h3 class="mb-2 text-sm font-semibold uppercase text-gray-500">Expenses</h3>
            <ul class="divide-y divide-gray-100 text-sm">
              <li v-for="r in data.incomeStatement.expenses.rows" :key="r.account.code" class="flex justify-between py-1">
                <span>{{ r.account.code }} - {{ r.account.name }}</span>
                <span>{{ money(r.amount) }}</span>
              </li>
              <li class="flex justify-between py-1 font-semibold">
                <span>Total</span><span>{{ money(data.incomeStatement.expenses.total) }}</span>
              </li>
            </ul>
          </div>
        </div>
        <p class="mt-4 border-t border-gray-200 pt-3 text-right font-semibold">
          Net profit: <span :class="Number(data.incomeStatement.netProfit) < 0 ? 'text-danger' : 'text-success'">
            {{ money(data.incomeStatement.netProfit) }}
          </span>
        </p>
      </div>

      <!-- Balance sheet -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Balance sheet</h2>
        <div class="grid gap-4 text-sm sm:grid-cols-4">
          <div><p class="text-xs uppercase text-gray-500">Assets</p><p class="font-semibold">{{ money(data.balanceSheet.assets.total) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Liabilities</p><p class="font-semibold">{{ money(data.balanceSheet.liabilities.total) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Equity</p><p class="font-semibold">{{ money(data.balanceSheet.equity.total) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Profit so far</p><p class="font-semibold">{{ money(data.balanceSheet.profitForPeriod) }}</p></div>
        </div>
        <p class="mt-3 text-sm" :class="data.balanceSheet.balanced ? 'text-success' : 'text-danger'">
          {{ data.balanceSheet.balanced
            ? 'The balance sheet balances.'
            : `Not balanced: assets ${money(data.balanceSheet.totalAssets)} vs liabilities and equity ${money(data.balanceSheet.totalLiabilitiesAndEquity)}.` }}
        </p>
      </div>

      <!-- Aging -->
      <div v-for="a in [
        { title: 'Receivables aging', data: data.arAging },
        { title: 'Payables aging', data: data.apAging },
      ]" :key="a.title" class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">{{ a.title }} <span class="text-sm font-normal text-gray-500">total {{ money(a.data.total) }}</span></h2>
        <EmptyState v-if="a.data.rows.length === 0" title="Nothing outstanding" />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Party</th><th class="py-2 text-right">Current</th><th class="py-2 text-right">1-30</th><th class="py-2 text-right">31-60</th><th class="py-2 text-right">61-90</th><th class="py-2 text-right">90+</th><th class="py-2 text-right">Total</th></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in a.data.rows" :key="r.party.name">
              <td class="py-2">{{ r.party.name }}</td>
              <td class="py-2 text-right">{{ money(r.current) }}</td>
              <td class="py-2 text-right">{{ money(r.days1_30) }}</td>
              <td class="py-2 text-right">{{ money(r.days31_60) }}</td>
              <td class="py-2 text-right">{{ money(r.days61_90) }}</td>
              <td class="py-2 text-right text-danger">{{ money(r.over90) }}</td>
              <td class="py-2 text-right font-semibold">{{ money(r.total) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Tax -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Tax summary</h2>
        <div class="grid gap-4 text-sm sm:grid-cols-3">
          <div><p class="text-xs uppercase text-gray-500">Output VAT</p><p class="font-semibold">{{ money(data.taxSummary.outputVat) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Input VAT</p><p class="font-semibold">{{ money(data.taxSummary.inputVat) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Net payable</p><p class="font-semibold">{{ money(data.taxSummary.netPayable) }}</p></div>
        </div>
        <p class="mt-2 text-xs text-gray-500">From the VAT accounts. Withholding tax and statutory formats are configured with the tax advisor.</p>
      </div>

      <!-- Cash flow -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Cash flow</h2>
        <div class="grid gap-4 text-sm sm:grid-cols-4">
          <div><p class="text-xs uppercase text-gray-500">Operating</p><p class="font-semibold">{{ money(data.cashFlow.operating.total) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Investing</p><p class="font-semibold">{{ money(data.cashFlow.investing.total) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Financing</p><p class="font-semibold">{{ money(data.cashFlow.financing.total) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Net change</p><p class="font-semibold" :class="Number(data.cashFlow.netChange) < 0 ? 'text-danger' : 'text-success'">{{ money(data.cashFlow.netChange) }}</p></div>
        </div>
        <p class="mt-2 text-xs text-gray-500">Classified from the counter-account of each cash movement.</p>
      </div>

      <!-- Project profitability -->
      <div class="card space-y-3">
        <h2 class="font-semibold">Project profitability</h2>
        <div class="flex flex-wrap items-end gap-2">
          <div class="min-w-56">
            <label class="label">Project</label>
            <select v-model="projectId" class="input">
              <option value="">Choose a project</option>
              <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </div>
          <button class="btn-ghost" :disabled="!projectId" @click="loadProject">Check</button>
        </div>
        <p v-if="projectError" class="text-sm text-danger">{{ projectError }}</p>
        <div v-if="projectResult" class="grid gap-4 text-sm sm:grid-cols-4">
          <div><p class="text-xs uppercase text-gray-500">Revenue</p><p class="font-semibold">{{ money(projectResult.revenue) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Cost</p><p class="font-semibold">{{ money(projectResult.cost) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Profit</p><p class="font-semibold">{{ money(projectResult.profit) }}</p></div>
          <div><p class="text-xs uppercase text-gray-500">Margin</p><p class="font-semibold">{{ projectResult.marginPct }}%</p></div>
        </div>
      </div>
    </template>
  </div>
</template>
