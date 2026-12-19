<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();

const canWrite = computed(() => ['OWNER', 'ACCOUNTANT'].includes(auth.role ?? ''));

const LOAD = `query {
  customers: clients(partnerType: CUSTOMER, take: 100) { id name }
  suppliers: clients(partnerType: SUPPLIER, take: 100) { id name }
  purchaseOrders(take: 100) { id number status supplier { id name } }
  projects(take: 100) { id name }
  accounts(take: 100) { id code name isActive type }
  customerInvoices(take: 50) {
    id number invoiceDate status subtotal taxAmount retentionAmount advanceRecovery total paidAmount
    client { name } project { name }
  }
  supplierInvoices(take: 50) {
    id number internalNumber invoiceDate status subtotal taxAmount total paidAmount
    supplier { name } project { name }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const tab = ref<'customer' | 'supplier'>('customer');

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

const taxCodes = ref<any[]>([]);
const loadTaxCodes = async (d: string) => {
  try {
    taxCodes.value = (
      await request(
        `query($d: String!) {
          applicableTaxCodes(jurisdiction: "TZ-MAINLAND", onDate: $d) { id code name rate }
        }`,
        { d }
      )
    ).applicableTaxCodes;
  } catch {
    taxCodes.value = [];
  }
};
const rateOf = (id: string) => Number(taxCodes.value.find((c) => c.id === id)?.rate ?? 0);

const newLine = () => ({ accountId: '', description: '', quantity: '1', unitPrice: '' });
const lineTotal = (l: any) => (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);

// ---------- Customer invoices ----------
const cust = reactive({
  clientId: '',
  projectId: '',
  invoiceDate: new Date().toISOString().slice(0, 10),
  taxAmount: '',
  taxCodeVersionId: '',
  retentionAmount: '',
  advanceRecovery: '',
  lines: [newLine()],
});
const custSubtotal = computed(() => cust.lines.reduce((s, l) => s + lineTotal(l), 0));
const custTax = computed(() =>
  cust.taxCodeVersionId
    ? (custSubtotal.value * rateOf(cust.taxCodeVersionId)) / 100
    : Number(cust.taxAmount) || 0
);
const custTotal = computed(
  () => custSubtotal.value + custTax.value - (Number(cust.retentionAmount) || 0) - (Number(cust.advanceRecovery) || 0)
);
const createCustomer = () =>
  run(
    () =>
      request(
        `mutation($input: CustomerInvoiceInput!) { createCustomerInvoice(input: $input) { id } }`,
        {
          input: {
            clientId: cust.clientId,
            projectId: cust.projectId || null,
            invoiceDate: cust.invoiceDate,
            taxAmount: cust.taxCodeVersionId ? null : cust.taxAmount || null,
            taxCodeVersionId: cust.taxCodeVersionId || null,
            retentionAmount: cust.retentionAmount || null,
            advanceRecovery: cust.advanceRecovery || null,
            lines: cust.lines.map((l) => ({ ...l, quantity: String(l.quantity), unitPrice: String(l.unitPrice) })),
          },
        }
      ),
    'Invoice saved as a draft.'
  ).then(() => {
    Object.assign(cust, {
      clientId: '', projectId: '', taxAmount: '', taxCodeVersionId: '', retentionAmount: '', advanceRecovery: '', lines: [newLine()],
    });
  });

// ---------- Supplier invoices ----------
const supp = reactive({
  supplierId: '',
  projectId: '',
  purchaseOrderId: '',
  number: '',
  invoiceDate: new Date().toISOString().slice(0, 10),
  taxAmount: '',
  taxCodeVersionId: '',
  lines: [newLine()],
});
const suppSubtotal = computed(() => supp.lines.reduce((s, l) => s + lineTotal(l), 0));

// What is left to bill on the chosen purchase order.
const poMatch = ref<any>(null);
watch(
  () => supp.purchaseOrderId,
  async (id) => {
    poMatch.value = null;
    if (!id) return;
    try {
      poMatch.value = (
        await request(
          `query($id: ID!) {
            supplierInvoiceMatch(id: $id) { orderedValue receivedValue invoicedValue remainingValue }
          }`,
          { id }
        )
      ).supplierInvoiceMatch;
    } catch (e: any) {
      error.value = e.message;
    }
  }
);
const createSupplier = () =>
  run(
    () =>
      request(
        `mutation($input: SupplierInvoiceInput!) { createSupplierInvoice(input: $input) { id } }`,
        {
          input: {
            supplierId: supp.supplierId,
            projectId: supp.projectId || null,
            purchaseOrderId: supp.purchaseOrderId || null,
            number: supp.number,
            invoiceDate: supp.invoiceDate,
            taxAmount: supp.taxCodeVersionId ? null : supp.taxAmount || null,
            taxCodeVersionId: supp.taxCodeVersionId || null,
            lines: supp.lines.map((l) => ({ ...l, quantity: String(l.quantity), unitPrice: String(l.unitPrice) })),
          },
        }
      ),
    'Bill saved as a draft.'
  ).then(() => {
    Object.assign(supp, { supplierId: '', projectId: '', purchaseOrderId: '', number: '', taxAmount: '', taxCodeVersionId: '', lines: [newLine()] });
  });

// ---------- Post / receive / pay ----------
// A document that needs approval cannot post yet; offer to start it.
const approvalFor = ref<{ kind: string; id: string; amount: string } | null>(null);

const postDocument = async (kind: 'CustomerInvoice' | 'SupplierInvoice', i: any) => {
  approvalFor.value = null;
  error.value = '';
  notice.value = '';
  const field = kind === 'CustomerInvoice' ? 'postCustomerInvoice' : 'postSupplierInvoice';
  try {
    await request(`mutation($id: ID!) { ${field}(id: $id) { id } }`, { id: i.id });
    await load();
    notice.value = kind === 'CustomerInvoice' ? 'Invoice posted.' : 'Bill posted.';
  } catch (e: any) {
    const first = e?.response?.errors?.[0];
    if (first?.extensions?.code === 'APPROVAL_REQUIRED') {
      approvalFor.value = { kind, id: i.id, amount: i.total };
    }
    error.value = first?.message || e.message;
  }
};

const startApproval = async () => {
  if (!approvalFor.value) return;
  try {
    await request(
      `mutation($input: SubmitApprovalInput!) { submitForApproval(input: $input) { id } }`,
      {
        input: {
          entityType: approvalFor.value.kind,
          entityId: approvalFor.value.id,
          amount: approvalFor.value.amount,
        },
      }
    );
    approvalFor.value = null;
    notice.value = 'Sent for approval. The Approvals page shows its progress.';
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || e.message;
  }
};

const dlg = reactive({
  open: false,
  kind: 'receipt' as 'receipt' | 'payment',
  invoiceId: '',
  label: '',
  cashAccountId: '',
  date: new Date().toISOString().slice(0, 10),
  amount: '',
  busy: false,
  error: '',
});

const ask = (kind: 'receipt' | 'payment', inv: any) =>
  Object.assign(dlg, {
    open: true,
    kind,
    invoiceId: inv.id,
    label: `${inv.number} - owed ${money(Number(inv.total) - Number(inv.paidAmount))}`,
    cashAccountId: '',
    date: new Date().toISOString().slice(0, 10),
    amount: String(Number(inv.total) - Number(inv.paidAmount)),
    busy: false,
    error: '',
  });

// After every declaration above, so nothing is used before it exists.
onMounted(() => loadTaxCodes(cust.invoiceDate));
watch(() => cust.invoiceDate, loadTaxCodes);
watch(() => supp.invoiceDate, loadTaxCodes);

const saveMoney = async () => {
  dlg.error = '';
  dlg.busy = true;
  try {
    if (dlg.kind === 'receipt') {
      await request(
        `mutation($input: ReceiptInput!) { recordReceipt(input: $input) { id } }`,
        { input: { invoiceId: dlg.invoiceId, cashAccountId: dlg.cashAccountId, date: dlg.date, amount: dlg.amount } }
      );
    } else {
      await request(
        `mutation($input: SupplierPaymentInput!) { paySupplier(input: $input) { id } }`,
        { input: { invoiceId: dlg.invoiceId, cashAccountId: dlg.cashAccountId, date: dlg.date, amount: dlg.amount } }
      );
    }
    dlg.open = false;
    await load();
    notice.value = dlg.kind === 'receipt' ? 'Receipt recorded.' : 'Payment recorded.';
  } catch (e: any) {
    dlg.error = e?.response?.errors?.[0]?.message || e.message;
  } finally {
    dlg.busy = false;
  }
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Invoices and bills</h1>
      <p class="text-sm text-gray-600">Customer invoices, supplier bills, receipts and payments.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">
      {{ error }}
      <button v-if="approvalFor" class="ml-2 font-semibold underline" @click="startApproval">
        Send for approval
      </button>
    </p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="flex gap-2 border-b border-gray-200">
        <button
          v-for="t in [{ key: 'customer', label: 'Customer invoices' }, { key: 'supplier', label: 'Supplier bills' }]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Customer invoices -->
      <template v-if="tab === 'customer'">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Number</th><th class="py-2">Client</th><th class="py-2">Project</th><th class="py-2">Date</th><th class="py-2">Status</th><th class="py-2 text-right">Total</th><th class="py-2 text-right">Paid</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="i in data.customerInvoices" :key="i.id">
                <td class="py-2 font-medium">{{ i.number }}</td>
                <td class="py-2">{{ i.client.name }}</td>
                <td class="py-2">{{ i.project?.name || '-' }}</td>
                <td class="py-2">{{ date(i.invoiceDate) }}</td>
                <td class="py-2"><StatusBadge :status="i.status" /></td>
                <td class="py-2 text-right">{{ money(i.total) }}</td>
                <td class="py-2 text-right">{{ money(i.paidAmount) }}</td>
                <td class="py-2 text-right">
                  <button v-if="canWrite && i.status === 'DRAFT'" class="btn-ghost" @click="postDocument('CustomerInvoice', i)">Post</button>
                  <button v-if="canWrite && ['POSTED', 'PARTIALLY_PAID'].includes(i.status)" class="btn-ghost" @click="ask('receipt', i)">Receive</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="createCustomer">
          <h2 class="font-semibold">New customer invoice</h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label class="label">Client</label>
              <select v-model="cust.clientId" class="input" required>
                <option value="">Choose</option>
                <option v-for="c in data.customers" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">Project</label>
              <select v-model="cust.projectId" class="input">
                <option value="">None</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div><label class="label">Invoice date</label><input v-model="cust.invoiceDate" class="input" type="date" required /></div>
          </div>

          <div class="space-y-2">
            <div v-for="(l, i) in cust.lines" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_1fr_90px_120px_auto]">
              <div>
                <label class="label">Account</label>
                <select v-model="l.accountId" class="input">
                  <option value="">Choose</option>
                  <option v-for="a in data.accounts.filter((x: any) => x.isActive)" :key="a.id" :value="a.id">{{ a.code }} - {{ a.name }}</option>
                </select>
              </div>
              <div><label class="label">Description</label><input v-model="l.description" class="input" /></div>
              <div><label class="label">Qty</label><input v-model="l.quantity" class="input" inputmode="decimal" /></div>
              <div><label class="label">Unit price</label><input v-model="l.unitPrice" class="input" inputmode="decimal" /></div>
              <button type="button" class="btn-ghost" @click="cust.lines.length > 1 && cust.lines.splice(i, 1)">×</button>
            </div>
            <button type="button" class="btn-ghost" @click="cust.lines.push(newLine())">Add line</button>
          </div>

          <div class="grid gap-3 sm:grid-cols-5">
            <div>
              <label class="label">Tax code</label>
              <select v-model="cust.taxCodeVersionId" class="input">
                <option value="">No code (type the tax)</option>
                <option v-for="t in taxCodes" :key="t.id" :value="t.id">{{ t.code }} {{ t.rate }}%</option>
              </select>
            </div>
            <div><label class="label">Tax</label><input v-model="cust.taxAmount" class="input" inputmode="decimal" :disabled="!!cust.taxCodeVersionId" /></div>
            <div><label class="label">Retention</label><input v-model="cust.retentionAmount" class="input" inputmode="decimal" /></div>
            <div><label class="label">Advance recovery</label><input v-model="cust.advanceRecovery" class="input" inputmode="decimal" /></div>
            <div class="text-right text-sm">
              <p class="text-xs text-gray-500">Subtotal</p>
              <p class="font-semibold">{{ money(custSubtotal) }}</p>
              <p class="text-xs text-gray-500">Receivable</p>
              <p class="font-semibold">{{ money(custTotal) }}</p>
            </div>
          </div>

          <div class="flex justify-end"><button class="btn-primary">Save draft</button></div>
        </form>
      </template>

      <!-- Supplier bills -->
      <template v-else>
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Internal</th><th class="py-2">Supplier no.</th><th class="py-2">Supplier</th><th class="py-2">Date</th><th class="py-2">Status</th><th class="py-2 text-right">Total</th><th class="py-2 text-right">Paid</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="i in data.supplierInvoices" :key="i.id">
                <td class="py-2 font-medium">{{ i.internalNumber }}</td>
                <td class="py-2">{{ i.number }}</td>
                <td class="py-2">{{ i.supplier.name }}</td>
                <td class="py-2">{{ date(i.invoiceDate) }}</td>
                <td class="py-2"><StatusBadge :status="i.status" /></td>
                <td class="py-2 text-right">{{ money(i.total) }}</td>
                <td class="py-2 text-right">{{ money(i.paidAmount) }}</td>
                <td class="py-2 text-right">
                  <button v-if="canWrite && i.status === 'DRAFT'" class="btn-ghost" @click="postDocument('SupplierInvoice', i)">Post</button>
                  <button v-if="canWrite && ['POSTED', 'PARTIALLY_PAID'].includes(i.status)" class="btn-ghost" @click="ask('payment', i)">Pay</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="createSupplier">
          <h2 class="font-semibold">New supplier bill</h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label class="label">Supplier</label>
              <select v-model="supp.supplierId" class="input" required>
                <option value="">Choose</option>
                <option v-for="c in data.suppliers" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">Project</label>
              <select v-model="supp.projectId" class="input">
                <option value="">None</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">Purchase order (optional)</label>
              <select v-model="supp.purchaseOrderId" class="input">
                <option value="">Not linked</option>
                <option v-for="o in data.purchaseOrders" :key="o.id" :value="o.id">{{ o.number }} · {{ o.supplier.name }}</option>
              </select>
              <p v-if="poMatch" class="mt-1 text-xs text-gray-500">
                Received {{ money(poMatch.receivedValue) }}, invoiced {{ money(poMatch.invoicedValue) }},
                left {{ money(poMatch.remainingValue) }}
              </p>
            </div>
            <div><label class="label">Supplier invoice no.</label><input v-model="supp.number" class="input" required /></div>
            <div><label class="label">Invoice date</label><input v-model="supp.invoiceDate" class="input" type="date" required /></div>
            <div>
              <label class="label">Tax code</label>
              <select v-model="supp.taxCodeVersionId" class="input">
                <option value="">No code (type the tax)</option>
                <option v-for="t in taxCodes" :key="t.id" :value="t.id">{{ t.code }} {{ t.rate }}%</option>
              </select>
            </div>
            <div><label class="label">Tax</label><input v-model="supp.taxAmount" class="input" inputmode="decimal" :disabled="!!supp.taxCodeVersionId" /></div>
            <div class="text-right text-sm">
              <p class="text-xs text-gray-500">Subtotal</p>
              <p class="font-semibold">{{ money(suppSubtotal) }}</p>
            </div>
          </div>

          <div class="space-y-2">
            <div v-for="(l, i) in supp.lines" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_1fr_90px_120px_auto]">
              <div>
                <label class="label">Account</label>
                <select v-model="l.accountId" class="input">
                  <option value="">Choose</option>
                  <option v-for="a in data.accounts.filter((x: any) => x.isActive)" :key="a.id" :value="a.id">{{ a.code }} - {{ a.name }}</option>
                </select>
              </div>
              <div><label class="label">Description</label><input v-model="l.description" class="input" /></div>
              <div><label class="label">Qty</label><input v-model="l.quantity" class="input" inputmode="decimal" /></div>
              <div><label class="label">Unit price</label><input v-model="l.unitPrice" class="input" inputmode="decimal" /></div>
              <button type="button" class="btn-ghost" @click="supp.lines.length > 1 && supp.lines.splice(i, 1)">×</button>
            </div>
            <button type="button" class="btn-ghost" @click="supp.lines.push(newLine())">Add line</button>
          </div>

          <div class="flex justify-end"><button class="btn-primary">Save draft</button></div>
        </form>
      </template>
    </template>

    <FormDialog
      :open="dlg.open"
      :title="dlg.kind === 'receipt' ? 'Record a receipt' : 'Pay a supplier'"
      :submit-label="dlg.kind === 'receipt' ? 'Record receipt' : 'Record payment'"
      :busy="dlg.busy"
      :error="dlg.error"
      @submit="saveMoney"
      @close="dlg.open = false"
    >
      <p class="text-sm text-gray-600">{{ dlg.label }}</p>
      <div>
        <label class="label">Cash / bank account</label>
        <select v-model="dlg.cashAccountId" class="input" required>
          <option value="">Choose</option>
          <option v-for="a in data?.accounts ?? []" :key="a.id" :value="a.id">{{ a.code }} - {{ a.name }}</option>
        </select>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label class="label">Date</label><input v-model="dlg.date" class="input" type="date" required /></div>
        <div><label class="label">Amount</label><input v-model="dlg.amount" class="input" inputmode="decimal" required /></div>
      </div>
    </FormDialog>
  </div>
</template>
