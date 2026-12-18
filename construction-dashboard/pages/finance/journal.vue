<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();

const LOAD = `query {
  accounts(take: 100) { id code name type isActive }
  journalEntries(take: 20) {
    id number date description status totalDebit totalCredit
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const canWrite = computed(() => ['OWNER', 'ACCOUNTANT'].includes(auth.role ?? ''));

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

const isOpening = ref(false);

const form = reactive({
  date: new Date().toISOString().slice(0, 10),
  description: '',
  lines: [
    { accountId: '', debit: '', credit: '' },
    { accountId: '', debit: '', credit: '' },
  ],
});

const addLine = () => form.lines.push({ accountId: '', debit: '', credit: '' });
const removeLine = (i: number) => {
  if (form.lines.length > 2) form.lines.splice(i, 1);
};

const totalDebit = computed(() =>
  form.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
);
const totalCredit = computed(() =>
  form.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0)
);
const balanced = computed(
  () => totalDebit.value > 0 && totalDebit.value === totalCredit.value
);

const submit = async () => {
  error.value = '';
  notice.value = '';
  const lines = form.lines
    .filter((l) => l.accountId && (l.debit || l.credit))
    .map((l) => ({
      accountId: l.accountId,
      debit: l.debit || null,
      credit: l.credit || null,
    }));
  if (lines.length < 2) return (error.value = 'Add at least two lines.');
  if (!balanced.value) return (error.value = 'Debits and credits must match.');

  try {
    const op = isOpening.value ? 'postOpeningBalance' : 'postJournalEntry';
    const res: any = await request(
      `mutation($input: PostJournalEntryInput!) {
        ${op}(input: $input) { id number }
      }`,
      {
        input: {
          date: form.date,
          description: form.description || null,
          lines,
        },
      }
    );
    notice.value = `Entry ${res.postJournalEntry.number} posted.`;
    form.description = '';
    form.lines = [
      { accountId: '', debit: '', credit: '' },
      { accountId: '', debit: '', credit: '' },
    ];
    await load();
  } catch (e: any) {
    error.value = e.message;
  }
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Journal</h1>
      <p class="text-sm text-gray-600">Manual double-entry postings. Posted entries cannot be edited.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <form v-if="canWrite" class="card space-y-4" @submit.prevent="submit">
        <h2 class="font-semibold">New entry</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div>
            <label class="label">Date</label>
            <input v-model="form.date" class="input" type="date" required />
          </div>
          <div class="sm:col-span-2">
            <label class="label">Description</label>
            <input v-model="form.description" class="input" placeholder="Why this entry" />
          </div>
        </div>

        <label class="flex items-center gap-2 text-sm">
          <input v-model="isOpening" type="checkbox" class="h-4 w-4" />
          This is the opening balance (entered once per legal entity)
        </label>

        <div class="space-y-2">
          <div
            v-for="(l, i) in form.lines"
            :key="i"
            class="grid items-end gap-2 sm:grid-cols-[1fr_140px_140px_auto]"
          >
            <div>
              <label class="label">Account</label>
              <select v-model="l.accountId" class="input">
                <option value="">Choose</option>
                <option v-for="a in data.accounts.filter((x: any) => x.isActive)" :key="a.id" :value="a.id">
                  {{ a.code }} - {{ a.name }}
                </option>
              </select>
            </div>
            <div>
              <label class="label">Debit</label>
              <input v-model="l.debit" class="input" inputmode="decimal" />
            </div>
            <div>
              <label class="label">Credit</label>
              <input v-model="l.credit" class="input" inputmode="decimal" />
            </div>
            <button type="button" class="btn-ghost" @click="removeLine(i)">Remove</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" class="btn-ghost" @click="addLine">Add line</button>
          <div class="text-sm">
            Debit <strong>{{ money(totalDebit) }}</strong> · Credit
            <strong>{{ money(totalCredit) }}</strong>
            <span v-if="balanced" class="ml-2 text-success">balanced</span>
            <span v-else class="ml-2 text-danger">not balanced</span>
          </div>
        </div>

        <div class="flex justify-end">
          <button class="btn-primary" :disabled="!balanced">Post entry</button>
        </div>
      </form>

      <div class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">Recent entries</h2>
        <EmptyState v-if="data.journalEntries.length === 0" title="No entries yet" />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Number</th><th class="py-2">Date</th><th class="py-2">Description</th><th class="py-2">Status</th><th class="py-2 text-right">Debit</th><th class="py-2 text-right">Credit</th></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="e in data.journalEntries" :key="e.id">
              <td class="py-2 font-medium">{{ e.number }}</td>
              <td class="py-2">{{ date(e.date) }}</td>
              <td class="py-2">{{ e.description || '-' }}</td>
              <td class="py-2"><StatusBadge :status="e.status" /></td>
              <td class="py-2 text-right">{{ money(e.totalDebit) }}</td>
              <td class="py-2 text-right">{{ money(e.totalCredit) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
