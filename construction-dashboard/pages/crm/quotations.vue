<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();
const canManage = computed(() => auth.canManage);

const LOAD = `query {
  clients(partnerType: CUSTOMER, take: 100) { id name }
  crmQuotations(take: 100) {
    id number version status subtotal taxAmount total validUntil rejectReason createdAt
    client { name }
    lines { id description quantity unitPrice amount }
  }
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

// ---------- New quotation ----------
const form = reactive({
  clientId: '',
  validUntil: '',
  notes: '',
  taxAmount: '',
  lines: [{ description: '', quantity: '1', unitPrice: '' }],
});
const lineTotal = (l: any) => (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);
const subtotal = computed(() => form.lines.reduce((s, l) => s + lineTotal(l), 0));
const total = computed(() => subtotal.value + (Number(form.taxAmount) || 0));

const create = () =>
  run(
    () =>
      request(
        `mutation($input: QuotationInput!) { createQuotation(input: $input) { id } }`,
        {
          input: {
            clientId: form.clientId,
            validUntil: form.validUntil || null,
            notes: form.notes || null,
            taxAmount: form.taxAmount || null,
            lines: form.lines.map((l) => ({
              description: l.description,
              quantity: String(l.quantity),
              unitPrice: String(l.unitPrice),
            })),
          },
        }
      ),
    'Quotation created as a draft.'
  ).then(() => {
    Object.assign(form, { clientId: '', validUntil: '', notes: '', taxAmount: '', lines: [{ description: '', quantity: '1', unitPrice: '' }] });
  });

// ---------- Actions ----------
const action = (name: string, id: string) =>
  run(
    () => request(`mutation($id: ID!) { ${name}(id: $id) { id } }`, { id }),
    'Done.'
  );

const reject = reactive({ open: false, id: '', reason: '', busy: false, error: '' });
const askReject = (q: any) => Object.assign(reject, { open: true, id: q.id, reason: '', busy: false, error: '' });
const saveReject = async () => {
  reject.error = '';
  reject.busy = true;
  try {
    await request(
      `mutation($input: RejectQuotationInput!) { rejectQuotation(input: $input) { id } }`,
      { input: { id: reject.id, reason: reject.reason.trim() } }
    );
    reject.open = false;
    await load();
  } catch (e: any) {
    reject.error = e?.response?.errors?.[0]?.message || e.message;
  } finally {
    reject.busy = false;
  }
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Quotations</h1>
      <p class="text-sm text-gray-600">Draft → submitted → approved → sent → accepted or rejected.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="card overflow-x-auto">
        <EmptyState v-if="data.crmQuotations.length === 0" title="No quotations yet" />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Number</th><th class="py-2">Client</th><th class="py-2">Status</th><th class="py-2 text-right">Total</th><th class="py-2">Valid until</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="q in data.crmQuotations" :key="q.id">
              <td class="py-2 font-medium">{{ q.number }} <span class="text-xs text-gray-500">v{{ q.version }}</span></td>
              <td class="py-2">{{ q.client.name }}</td>
              <td class="py-2">
                <StatusBadge :status="q.status" />
                <p v-if="q.rejectReason" class="text-xs text-danger">{{ q.rejectReason }}</p>
              </td>
              <td class="py-2 text-right">{{ money(q.total) }}</td>
              <td class="py-2">{{ q.validUntil ? date(q.validUntil) : '-' }}</td>
              <td class="py-2 text-right">
                <div class="flex flex-wrap justify-end gap-1">
                  <button v-if="canManage && q.status === 'DRAFT'" class="btn-ghost" @click="action('submitQuotation', q.id)">Submit</button>
                  <button v-if="canManage && q.status === 'SUBMITTED'" class="btn-ghost" @click="action('approveQuotation', q.id)">Approve</button>
                  <button v-if="canManage && q.status === 'APPROVED'" class="btn-ghost" @click="action('sendQuotation', q.id)">Send</button>
                  <button v-if="canManage && q.status === 'SENT'" class="btn-ghost" @click="askReject(q)">Reject</button>
                  <button v-if="canManage && q.status === 'SENT'" class="btn-primary" @click="action('acceptQuotation', q.id)">Accept</button>
                  <button v-if="canManage && ['ACCEPTED', 'REJECTED'].includes(q.status)" class="btn-ghost" @click="action('reviseQuotation', q.id)">Revise</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <form v-if="canManage" class="card space-y-3" @submit.prevent="create">
        <h2 class="font-semibold">New quotation</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div>
            <label class="label">Client</label>
            <select v-model="form.clientId" class="input" required>
              <option value="">Choose</option>
              <option v-for="c in data.clients" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </div>
          <div><label class="label">Valid until</label><input v-model="form.validUntil" class="input" type="date" /></div>
          <div><label class="label">Tax</label><input v-model="form.taxAmount" class="input" inputmode="decimal" /></div>
          <div class="sm:col-span-3"><label class="label">Notes</label><input v-model="form.notes" class="input" /></div>
        </div>

        <div class="space-y-2">
          <div v-for="(l, i) in form.lines" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_100px_130px_auto]">
            <div><label class="label">Description</label><input v-model="l.description" class="input" required /></div>
            <div><label class="label">Qty</label><input v-model="l.quantity" class="input" inputmode="decimal" /></div>
            <div><label class="label">Unit price</label><input v-model="l.unitPrice" class="input" inputmode="decimal" /></div>
            <button type="button" class="btn-ghost" @click="form.lines.length > 1 && form.lines.splice(i, 1)">×</button>
          </div>
          <button type="button" class="btn-ghost" @click="form.lines.push({ description: '', quantity: '1', unitPrice: '' })">Add line</button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm">Subtotal <strong>{{ money(subtotal) }}</strong> · Total <strong>{{ money(total) }}</strong></p>
          <button class="btn-primary">Create draft</button>
        </div>
      </form>
    </template>

    <FormDialog
      :open="reject.open"
      title="Reject the quotation"
      submit-label="Reject"
      :busy="reject.busy"
      :error="reject.error"
      @submit="saveReject"
      @close="reject.open = false"
    >
      <div>
        <label class="label">Reason</label>
        <textarea v-model="reject.reason" class="input" rows="3" required />
      </div>
    </FormDialog>
  </div>
</template>
