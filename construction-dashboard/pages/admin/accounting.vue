<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();
const { date } = useFormat();

const LOAD = `query {
  currencies { id code name symbol decimals isBase isActive }
  exchangeRates { id from { id code } to { id code } rate effectiveDate source }
  fiscalYears { id name startDate endDate periods { id number startDate endDate status } }
  sequences { id key year prefix padding nextNumber }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const tab = ref<'currencies' | 'rates' | 'periods' | 'sequences'>('currencies');

const isOwner = computed(() => auth.role === 'OWNER');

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

// ---------- Currencies ----------
const blankCurrency = { id: '', code: '', name: '', symbol: '', decimals: 2, isActive: true };
const currency = reactive({ ...blankCurrency });
const editCurrency = (c: any) =>
  Object.assign(currency, {
    id: c.id, code: c.code, name: c.name, symbol: c.symbol ?? '', decimals: c.decimals, isActive: c.isActive,
  });
const resetCurrency = () => Object.assign(currency, { ...blankCurrency });
const saveCurrency = () =>
  run(
    () =>
      currency.id
        ? request(
            `mutation($id: ID!, $input: CurrencyUpdateInput!) { updateCurrency(id: $id, input: $input) { id } }`,
            { id: currency.id, input: { name: currency.name, symbol: currency.symbol || null, decimals: Number(currency.decimals), isActive: currency.isActive } }
          )
        : request(
            `mutation($input: CurrencyInput!) { createCurrency(input: $input) { id } }`,
            { input: { code: currency.code, name: currency.name, symbol: currency.symbol || null, decimals: Number(currency.decimals) } }
          ),
    'Currency saved.'
  ).then(resetCurrency);
const setBase = (c: any) =>
  run(() => request(`mutation($id: ID!) { setBaseCurrency(id: $id) { id } }`, { id: c.id }), `${c.code} is now the base currency.`);

// ---------- Exchange rates ----------
const blankRate = { fromCurrencyId: '', toCurrencyId: '', rate: '', effectiveDate: new Date().toISOString().slice(0, 10), source: '' };
const rate = reactive({ ...blankRate });
const addRate = () =>
  run(
    () =>
      request(
        `mutation($input: ExchangeRateInput!) { addExchangeRate(input: $input) { id } }`,
        { input: { ...rate, source: rate.source || null } }
      ),
    'Exchange rate added.'
  ).then(() => Object.assign(rate, { ...blankRate }));

// ---------- Fiscal years ----------
const blankYear = { name: '', startDate: '', endDate: '', periodCount: 12 };
const year = reactive({ ...blankYear });
const createYear = () =>
  run(
    () =>
      request(
        `mutation($input: FiscalYearInput!) { createFiscalYear(input: $input) { id } }`,
        { input: { ...year, periodCount: Number(year.periodCount) } }
      ),
    'Fiscal year created.'
  ).then(() => Object.assign(year, { ...blankYear }));

const setPeriod = (p: any, status: string) => {
  if (!confirm(`Mark period ${p.number} as ${status}?`)) return;
  run(
    () => request(`mutation($id: ID!, $status: AccountingPeriodStatus!) { setPeriodStatus(id: $id, status: $status) { id } }`, { id: p.id, status }),
    `Period ${p.number} is ${status.toLowerCase()}.`
  );
};

// ---------- Sequences ----------
const blankSeq = { id: undefined as string | undefined, key: '', year: 0, prefix: '', padding: 4 };
const seq = reactive({ ...blankSeq });
const createSeq = () =>
  run(
    () =>
      request(
        `mutation($input: SequenceInput!) { createSequence(input: $input) { id } }`,
        { input: { ...seq, year: Number(seq.year), padding: Number(seq.padding) } }
      ),
    'Sequence created.'
  ).then(() => Object.assign(seq, { ...blankSeq }));
const editSeq = (s: any) => Object.assign(seq, { id: s.id, key: s.key, year: s.year, prefix: s.prefix, padding: s.padding });
const saveSeq = () =>
  run(
    () => request(`mutation($id: ID!, $input: SequenceUpdateInput!) { updateSequence(id: $id, input: $input) { id } }`, { id: seq.id, input: { prefix: seq.prefix, padding: Number(seq.padding) } }),
    'Sequence saved.'
  ).then(() => Object.assign(seq, { ...blankSeq }));
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Accounting settings</h1>
      <p class="text-sm text-gray-600">Currencies, exchange rates, fiscal periods and document numbering.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="flex flex-wrap gap-2 border-b border-gray-200">
        <button
          v-for="t in [
            { key: 'currencies', label: 'Currencies' },
            { key: 'rates', label: 'Exchange rates' },
            { key: 'periods', label: 'Fiscal years' },
            { key: 'sequences', label: 'Numbering' },
          ]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Currencies -->
      <div v-if="tab === 'currencies'" class="space-y-4">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Code</th><th class="py-2">Name</th><th class="py-2">Decimals</th><th class="py-2">Status</th><th v-if="isOwner" class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="c in data.currencies" :key="c.id">
                <td class="py-2 font-medium">
                  {{ c.code }}
                  <span v-if="c.isBase" class="badge ml-2 bg-brand-light text-charcoal">Base</span>
                </td>
                <td class="py-2">{{ c.name }}</td>
                <td class="py-2">{{ c.decimals }}</td>
                <td class="py-2">{{ c.isActive ? 'Active' : 'Inactive' }}</td>
                <td v-if="isOwner" class="py-2 text-right">
                  <div class="flex justify-end gap-2">
                    <button v-if="!c.isBase" class="btn-ghost" @click="setBase(c)">Make base</button>
                    <button class="btn-ghost" @click="editCurrency(c)">Edit</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="isOwner" class="card space-y-3" @submit.prevent="saveCurrency">
          <h2 class="font-semibold">{{ currency.id ? 'Edit currency' : 'Add currency' }}</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div v-if="!currency.id"><label class="label">ISO code</label><input v-model="currency.code" class="input" maxlength="3" required /></div>
            <div><label class="label">Name</label><input v-model="currency.name" class="input" required minlength="2" /></div>
            <div><label class="label">Symbol</label><input v-model="currency.symbol" class="input" maxlength="10" /></div>
            <div><label class="label">Decimals</label><input v-model.number="currency.decimals" class="input" type="number" min="0" max="4" /></div>
            <label v-if="currency.id" class="flex items-center gap-2 text-sm">
              <input v-model="currency.isActive" type="checkbox" class="h-4 w-4" /> Active
            </label>
          </div>
          <div class="flex justify-end gap-2">
            <button v-if="currency.id" type="button" class="btn-ghost" @click="resetCurrency">Cancel</button>
            <button class="btn-primary">{{ currency.id ? 'Save' : 'Add currency' }}</button>
          </div>
        </form>
      </div>

      <!-- Exchange rates -->
      <div v-else-if="tab === 'rates'" class="space-y-4">
        <div class="card overflow-x-auto">
          <EmptyState v-if="data.exchangeRates.length === 0" title="No exchange rates yet" />
          <table v-else class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Date</th><th class="py-2">From</th><th class="py-2">To</th><th class="py-2 text-right">Rate</th><th class="py-2">Source</th></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="r in data.exchangeRates" :key="r.id">
                <td class="py-2">{{ r.effectiveDate }}</td>
                <td class="py-2">{{ r.from.code }}</td>
                <td class="py-2">{{ r.to.code }}</td>
                <td class="py-2 text-right">{{ r.rate }}</td>
                <td class="py-2 text-gray-600">{{ r.source || '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="isOwner" class="card space-y-3" @submit.prevent="addRate">
          <h2 class="font-semibold">Add exchange rate</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="label">From</label>
              <select v-model="rate.fromCurrencyId" class="input" required>
                <option value="">Choose</option>
                <option v-for="c in data.currencies" :key="c.id" :value="c.id">{{ c.code }}</option>
              </select>
            </div>
            <div>
              <label class="label">To</label>
              <select v-model="rate.toCurrencyId" class="input" required>
                <option value="">Choose</option>
                <option v-for="c in data.currencies" :key="c.id" :value="c.id">{{ c.code }}</option>
              </select>
            </div>
            <div><label class="label">Rate</label><input v-model="rate.rate" class="input" inputmode="decimal" required /></div>
            <div><label class="label">Effective date</label><input v-model="rate.effectiveDate" class="input" type="date" required /></div>
            <div class="sm:col-span-2"><label class="label">Source (optional)</label><input v-model="rate.source" class="input" placeholder="Bank of Tanzania" /></div>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Add rate</button></div>
        </form>
      </div>

      <!-- Fiscal years -->
      <div v-else-if="tab === 'periods'" class="space-y-4">
        <div v-for="f in data.fiscalYears" :key="f.id" class="card">
          <div class="mb-2 flex items-center justify-between">
            <h2 class="font-semibold">{{ f.name }}</h2>
            <span class="text-xs text-gray-500">{{ f.startDate }} to {{ f.endDate }}</span>
          </div>
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-1">#</th><th class="py-1">From</th><th class="py-1">To</th><th class="py-1">Status</th><th v-if="isOwner" class="py-1" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="p in f.periods" :key="p.id">
                <td class="py-1">{{ p.number }}</td>
                <td class="py-1">{{ p.startDate }}</td>
                <td class="py-1">{{ p.endDate }}</td>
                <td class="py-1">
                  <span class="badge" :class="p.status === 'OPEN' ? 'bg-green-100 text-success' : p.status === 'CLOSED' ? 'bg-orange-100 text-warning' : 'bg-gray-200 text-gray-600'">{{ p.status }}</span>
                </td>
                <td v-if="isOwner" class="py-1 text-right">
                  <button v-if="p.status === 'OPEN'" class="btn-ghost" @click="setPeriod(p, 'CLOSED')">Close</button>
                  <button v-if="p.status !== 'LOCKED'" class="btn-ghost ml-2" @click="setPeriod(p, 'LOCKED')">Lock</button>
                  <button v-if="p.status === 'CLOSED'" class="btn-ghost ml-2" @click="setPeriod(p, 'OPEN')">Reopen</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="isOwner" class="card space-y-3" @submit.prevent="createYear">
          <h2 class="font-semibold">New fiscal year</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label class="label">Name</label><input v-model="year.name" class="input" placeholder="2027" required /></div>
            <div><label class="label">Periods</label><input v-model.number="year.periodCount" class="input" type="number" min="1" max="12" /></div>
            <div><label class="label">Start</label><input v-model="year.startDate" class="input" type="date" required /></div>
            <div><label class="label">End</label><input v-model="year.endDate" class="input" type="date" required /></div>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Create fiscal year</button></div>
        </form>
      </div>

      <!-- Sequences -->
      <div v-else class="space-y-4">
        <div class="card overflow-x-auto">
          <EmptyState v-if="data.sequences.length === 0" title="No sequences yet" />
          <table v-else class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Key</th><th class="py-2">Year</th><th class="py-2">Prefix</th><th class="py-2">Padding</th><th class="py-2 text-right">Next</th><th v-if="isOwner" class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="s in data.sequences" :key="s.id">
                <td class="py-2 font-medium">{{ s.key }}</td>
                <td class="py-2">{{ s.year || 'All' }}</td>
                <td class="py-2">{{ s.prefix }}</td>
                <td class="py-2">{{ s.padding }}</td>
                <td class="py-2 text-right">{{ s.nextNumber }}</td>
                <td v-if="isOwner" class="py-2 text-right"><button class="btn-ghost" @click="editSeq(s)">Edit</button></td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="isOwner" class="card space-y-3" @submit.prevent="seq.id ? saveSeq() : createSeq()">
          <h2 class="font-semibold">{{ seq.id ? `Edit ${seq.key}` : 'Add sequence' }}</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div v-if="!seq.id"><label class="label">Key</label><input v-model="seq.key" class="input" placeholder="INVOICE" required /></div>
            <div v-if="!seq.id"><label class="label">Year (0 = every year)</label><input v-model.number="seq.year" class="input" type="number" min="0" max="2200" /></div>
            <div><label class="label">Prefix</label><input v-model="seq.prefix" class="input" placeholder="INV-" required /></div>
            <div><label class="label">Padding</label><input v-model.number="seq.padding" class="input" type="number" min="1" max="10" /></div>
          </div>
          <div class="flex justify-end gap-2">
            <button v-if="seq.id" type="button" class="btn-ghost" @click="Object.assign(seq, { ...blankSeq })">Cancel</button>
            <button class="btn-primary">{{ seq.id ? 'Save' : 'Add sequence' }}</button>
          </div>
        </form>
      </div>
    </template>
  </div>
</template>
