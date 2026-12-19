<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();

const canWrite = computed(() => ['OWNER', 'ACCOUNTANT'].includes(auth.role ?? ''));

const LOAD = `query {
  customers: clients(partnerType: CUSTOMER, take: 100) { id name }
  suppliers: clients(partnerType: SUPPLIER, take: 100) { id name }
  creditNotes(take: 50) { id number date amount taxAmount total reason status client { name } }
  debitNotes(take: 50) { id number date amount taxAmount total reason status supplier { name } }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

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

const blank = () => ({
  partyId: '',
  date: new Date().toISOString().slice(0, 10),
  amount: '',
  taxAmount: '',
  reason: '',
});
const credit = reactive(blank());
const debit = reactive(blank());

const createCredit = () =>
  run(
    () =>
      request(
        `mutation($input: CreateCreditNoteInput!) { createCreditNote(input: $input) { id } }`,
        {
          input: {
            clientId: credit.partyId,
            date: credit.date,
            amount: credit.amount,
            taxAmount: credit.taxAmount || null,
            reason: credit.reason,
          },
        }
      ),
    'Credit note saved as a draft.'
  ).then(() => Object.assign(credit, blank()));

const createDebit = () =>
  run(
    () =>
      request(
        `mutation($input: CreateDebitNoteInput!) { createDebitNote(input: $input) { id } }`,
        {
          input: {
            supplierId: debit.partyId,
            date: debit.date,
            amount: debit.amount,
            taxAmount: debit.taxAmount || null,
            reason: debit.reason,
          },
        }
      ),
    'Debit note saved as a draft.'
  ).then(() => Object.assign(debit, blank()));

const postCredit = (id: string) =>
  run(() => request(`mutation($id: ID!) { postCreditNote(id: $id) { id } }`, { id }), 'Credit note posted.');
const postDebit = (id: string) =>
  run(() => request(`mutation($id: ID!) { postDebitNote(id: $id) { id } }`, { id }), 'Debit note posted.');
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Credit and debit notes</h1>
      <p class="text-sm text-gray-600">Reduce what a client owes (credit) or what we owe a supplier (debit).</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="grid gap-6 lg:grid-cols-2">
        <!-- Credit notes -->
        <div class="space-y-4">
          <div class="card overflow-x-auto">
            <h2 class="mb-3 font-semibold">Credit notes (to clients)</h2>
            <EmptyState v-if="data.creditNotes.length === 0" title="No credit notes yet" />
            <table v-else class="min-w-full text-sm">
              <thead class="text-left text-xs uppercase text-gray-500">
                <tr><th class="py-2">Number</th><th class="py-2">Client</th><th class="py-2">Date</th><th class="py-2">Status</th><th class="py-2 text-right">Total</th><th class="py-2" /></tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-for="n in data.creditNotes" :key="n.id">
                  <td class="py-2 font-medium">{{ n.number }}</td>
                  <td class="py-2">{{ n.client.name }}</td>
                  <td class="py-2">{{ date(n.date) }}</td>
                  <td class="py-2"><StatusBadge :status="n.status" /></td>
                  <td class="py-2 text-right">{{ money(n.total) }}</td>
                  <td class="py-2 text-right">
                    <button v-if="canWrite && n.status === 'DRAFT'" class="btn-ghost" @click="postCredit(n.id)">Post</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <form v-if="canWrite" class="card space-y-3" @submit.prevent="createCredit">
            <h3 class="font-medium">New credit note</h3>
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label">Client</label>
                <select v-model="credit.partyId" class="input" required>
                  <option value="">Choose</option>
                  <option v-for="c in data.customers" :key="c.id" :value="c.id">{{ c.name }}</option>
                </select>
              </div>
              <div><label class="label">Date</label><input v-model="credit.date" class="input" type="date" required /></div>
              <div><label class="label">Amount before tax</label><input v-model="credit.amount" class="input" inputmode="decimal" required /></div>
              <div><label class="label">Tax</label><input v-model="credit.taxAmount" class="input" inputmode="decimal" /></div>
              <div class="sm:col-span-2"><label class="label">Reason</label><input v-model="credit.reason" class="input" required minlength="3" /></div>
            </div>
            <div class="flex justify-end"><button class="btn-primary">Save draft</button></div>
          </form>
        </div>

        <!-- Debit notes -->
        <div class="space-y-4">
          <div class="card overflow-x-auto">
            <h2 class="mb-3 font-semibold">Debit notes (from suppliers)</h2>
            <EmptyState v-if="data.debitNotes.length === 0" title="No debit notes yet" />
            <table v-else class="min-w-full text-sm">
              <thead class="text-left text-xs uppercase text-gray-500">
                <tr><th class="py-2">Number</th><th class="py-2">Supplier</th><th class="py-2">Date</th><th class="py-2">Status</th><th class="py-2 text-right">Total</th><th class="py-2" /></tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-for="n in data.debitNotes" :key="n.id">
                  <td class="py-2 font-medium">{{ n.number }}</td>
                  <td class="py-2">{{ n.supplier.name }}</td>
                  <td class="py-2">{{ date(n.date) }}</td>
                  <td class="py-2"><StatusBadge :status="n.status" /></td>
                  <td class="py-2 text-right">{{ money(n.total) }}</td>
                  <td class="py-2 text-right">
                    <button v-if="canWrite && n.status === 'DRAFT'" class="btn-ghost" @click="postDebit(n.id)">Post</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <form v-if="canWrite" class="card space-y-3" @submit.prevent="createDebit">
            <h3 class="font-medium">New debit note</h3>
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label">Supplier</label>
                <select v-model="debit.partyId" class="input" required>
                  <option value="">Choose</option>
                  <option v-for="c in data.suppliers" :key="c.id" :value="c.id">{{ c.name }}</option>
                </select>
              </div>
              <div><label class="label">Date</label><input v-model="debit.date" class="input" type="date" required /></div>
              <div><label class="label">Amount before tax</label><input v-model="debit.amount" class="input" inputmode="decimal" required /></div>
              <div><label class="label">Tax</label><input v-model="debit.taxAmount" class="input" inputmode="decimal" /></div>
              <div class="sm:col-span-2"><label class="label">Reason</label><input v-model="debit.reason" class="input" required minlength="3" /></div>
            </div>
            <div class="flex justify-end"><button class="btn-primary">Save draft</button></div>
          </form>
        </div>
      </div>
    </template>
  </div>
</template>
