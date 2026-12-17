<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();

const canWrite = computed(() => ['OWNER', 'ACCOUNTANT'].includes(auth.role ?? ''));

const BASE = `query {
  bankAccounts { id name type provider accountNo isActive glAccount { id code name } }
  accounts(take: 100) { id code name type isActive }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const selectedId = ref('');
const summary = ref<any>(null);
const lines = ref<any[]>([]);

const loadBase = async () => {
  try {
    data.value = await request(BASE);
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(loadBase);

const selected = computed(() => data.value?.bankAccounts.find((a: any) => a.id === selectedId.value) ?? null);

const loadSummary = async () => {
  if (!selectedId.value) return;
  summary.value = (
    await request(
      `query($id: ID!) { bankAccountSummary(accountId: $id) {
        glBalance statementBalance difference matchedCount unmatchedCount lastStatementAt
      } }`,
      { id: selectedId.value }
    )
  ).bankAccountSummary;
};

const loadLines = async () => {
  if (!selectedId.value) return;
  lines.value = (
    await request(
      `query($id: ID!) { bankStatementLines(accountId: $id, take: 100) {
        id statementId date description reference debit credit status
        matchedJournalLine { id entry { number } }
      } }`,
      { id: selectedId.value }
    )
  ).bankStatementLines;
};

const selectAccount = async (id: string) => {
  selectedId.value = id;
  notice.value = '';
  await Promise.all([loadSummary(), loadLines()]);
};

const run = async (fn: () => Promise<unknown>, message: string) => {
  error.value = '';
  notice.value = '';
  try {
    await fn();
    await Promise.all([loadSummary(), loadLines()]);
    notice.value = message;
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || e.message;
  }
};

// ---------- New account ----------
const account = reactive({ name: '', type: 'BANK', provider: '', accountNo: '', glAccountId: '' });
const createAccount = () =>
  run(
    () =>
      request(
        `mutation($input: BankAccountInput!) { createBankAccount(input: $input) { id } }`,
        {
          input: {
            name: account.name,
            type: account.type,
            provider: account.provider || null,
            accountNo: account.accountNo || null,
            glAccountId: account.glAccountId,
          },
        }
      ),
    'Account added.'
  ).then(() => Object.assign(account, { name: '', provider: '', accountNo: '', glAccountId: '' }));

// ---------- Import ----------
const imp = reactive({
  periodStart: '',
  periodEnd: '',
  openingBalance: '',
  closingBalance: '',
  csv: '',
});

const parseCsv = () =>
  imp.csv
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [d, description, reference, debit, credit] = l.split(',').map((x) => x.trim());
      return {
        date: d,
        description,
        reference: reference || null,
        debit: debit || null,
        credit: credit || null,
      };
    });

const importLines = () =>
  run(
    () =>
      request(
        `mutation($input: ImportStatementInput!) { importStatement(input: $input) }`,
        {
          input: {
            bankAccountId: selectedId.value,
            periodStart: imp.periodStart || null,
            periodEnd: imp.periodEnd || null,
            openingBalance: imp.openingBalance || null,
            closingBalance: imp.closingBalance || null,
            lines: parseCsv(),
          },
        }
      ),
    'Statement imported.'
  ).then(() => (imp.csv = ''));

const autoMatch = (statementId: string) =>
  run(
    () => request(`mutation($id: ID!) { autoMatchStatement(statementId: $id) }`, { id: statementId }),
    'Matching finished.'
  );

const unmatch = (lineId: string) =>
  run(
    () => request(`mutation($id: ID!) { unmatchStatementLine(lineId: $id) { id } }`, { id: lineId }),
    'Unmatched.'
  );
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Bank and mobile money</h1>
      <p class="text-sm text-gray-600">Accounts, imported statements and matching against the ledger.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="card">
        <h2 class="mb-3 font-semibold">Accounts</h2>
        <EmptyState v-if="data.bankAccounts.length === 0" title="No bank or mobile-money account yet" />
        <ul v-else class="divide-y divide-gray-100 text-sm">
          <li
            v-for="a in data.bankAccounts"
            :key="a.id"
            class="flex cursor-pointer items-center justify-between gap-3 py-2"
            :class="selectedId === a.id ? 'font-semibold' : ''"
            @click="selectAccount(a.id)"
          >
            <div>
              <p>{{ a.name }} <span class="text-xs text-gray-500">{{ a.type }}</span></p>
              <p class="text-xs text-gray-500">{{ a.glAccount.code }} - {{ a.glAccount.name }} {{ a.accountNo ? `· ${a.accountNo}` : '' }}</p>
            </div>
            <span class="text-xs underline">Open</span>
          </li>
        </ul>

        <form v-if="canWrite" class="mt-4 space-y-3 border-t border-gray-100 pt-4" @submit.prevent="createAccount">
          <h3 class="font-medium">Add an account</h3>
          <div class="grid gap-3 sm:grid-cols-3">
            <div><label class="label">Name</label><input v-model="account.name" class="input" required /></div>
            <div>
              <label class="label">Type</label>
              <select v-model="account.type" class="input">
                <option value="BANK">Bank</option>
                <option value="MOBILE_MONEY">Mobile money</option>
                <option value="CASH">Cash</option>
              </select>
            </div>
            <div>
              <label class="label">GL account</label>
              <select v-model="account.glAccountId" class="input" required>
                <option value="">Choose an asset account</option>
                <option v-for="a in data.accounts.filter((x: any) => x.isActive && x.type === 'ASSET')" :key="a.id" :value="a.id">
                  {{ a.code }} - {{ a.name }}
                </option>
              </select>
            </div>
            <div><label class="label">Provider (mobile money)</label><input v-model="account.provider" class="input" placeholder="M-Pesa, Tigo, Airtel" /></div>
            <div><label class="label">Number / phone</label><input v-model="account.accountNo" class="input" /></div>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Add account</button></div>
        </form>
      </div>

      <template v-if="selected">
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Ledger balance" :value="money(summary?.glBalance)" />
          <StatCard label="Statement balance" :value="money(summary?.statementBalance)" />
          <StatCard label="Difference" :value="money(summary?.difference)" />
          <StatCard label="Lines matched" :value="`${summary?.matchedCount ?? 0} / ${(summary?.matchedCount ?? 0) + (summary?.unmatchedCount ?? 0)}`" />
        </div>

        <div class="card overflow-x-auto">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="font-semibold">{{ selected.name }} statement lines</h2>
            <button
              v-if="canWrite && lines.some((l: any) => l.status === 'UNMATCHED')"
              class="btn-ghost"
              @click="autoMatch(lines.find((l: any) => l.status === 'UNMATCHED').statementId)"
            >
              Auto-match
            </button>
          </div>

          <EmptyState v-if="lines.length === 0" title="No statement lines yet" text="Import a statement below." />
          <table v-else class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Date</th><th class="py-2">Description</th><th class="py-2 text-right">In</th><th class="py-2 text-right">Out</th><th class="py-2">Status</th><th class="py-2">Ledger</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="l in lines" :key="l.id">
                <td class="py-2">{{ date(l.date) }}</td>
                <td class="py-2">
                  {{ l.description }}
                  <span v-if="l.reference" class="text-xs text-gray-500">({{ l.reference }})</span>
                </td>
                <td class="py-2 text-right">{{ Number(l.debit) ? money(l.debit) : '-' }}</td>
                <td class="py-2 text-right">{{ Number(l.credit) ? money(l.credit) : '-' }}</td>
                <td class="py-2"><StatusBadge :status="l.status" /></td>
                <td class="py-2 text-xs">{{ l.matchedJournalLine?.entry?.number || '-' }}</td>
                <td class="py-2 text-right">
                  <button v-if="canWrite && l.status === 'MATCHED'" class="btn-ghost" @click="unmatch(l.id)">Unmatch</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="importLines">
          <h2 class="font-semibold">Import a statement</h2>
          <div class="grid gap-3 sm:grid-cols-4">
            <div><label class="label">Period start</label><input v-model="imp.periodStart" class="input" type="date" /></div>
            <div><label class="label">Period end</label><input v-model="imp.periodEnd" class="input" type="date" /></div>
            <div><label class="label">Opening</label><input v-model="imp.openingBalance" class="input" inputmode="decimal" /></div>
            <div><label class="label">Closing</label><input v-model="imp.closingBalance" class="input" inputmode="decimal" /></div>
          </div>
          <div>
            <label class="label">Lines, one per line: date, description, reference, money in, money out</label>
            <textarea
              v-model="imp.csv"
              class="input font-mono text-xs"
              rows="6"
              placeholder="2027-03-02,Customer payment,REF-1,500000,
2027-03-05,Bank charge,,,20000"
              required
            />
          </div>
          <div class="flex justify-end"><button class="btn-primary">Import</button></div>
        </form>
      </template>
    </template>
  </div>
</template>
