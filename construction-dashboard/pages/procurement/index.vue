<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();

const canWrite = computed(() => ['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? ''));
const canApprove = computed(() => ['OWNER', 'ENGINEER'].includes(auth.role ?? ''));

const LOAD = `query {
  projects(take: 100) { id name }
  suppliers: clients(partnerType: SUPPLIER, take: 100) { id name }
  warehouses { id name }
  requisitions(take: 100) {
    id number status neededBy notes rejectReason createdAt
    project { name } requestedBy { firstName lastName }
    lines { id description quantity uom estimatedPrice amount }
  }
  purchaseOrders(take: 100) {
    id number status orderDate expectedAt notes createdAt
    supplier { name } project { name }
    requisition { number }
    lines { id description quantity unitPrice amount receivedQty item { id name } }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const tab = ref<'req' | 'po'>('req');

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

// ---------- Requisition ----------
const newLine = () => ({ description: '', quantity: '1', uom: 'unit', estimatedPrice: '' });
const req = reactive({ projectId: '', neededBy: '', notes: '', lines: [newLine()] });
const createReq = () =>
  run(
    () =>
      request(
        `mutation($input: RequisitionInput!) { createRequisition(input: $input) { id } }`,
        {
          input: {
            projectId: req.projectId || null,
            neededBy: req.neededBy || null,
            notes: req.notes || null,
            lines: req.lines.map((l) => ({
              description: l.description,
              quantity: String(l.quantity),
              uom: l.uom || 'unit',
              estimatedPrice: l.estimatedPrice || null,
            })),
          },
        }
      ),
    'Requisition created.'
  ).then(() => Object.assign(req, { projectId: '', neededBy: '', notes: '', lines: [newLine()] }));

const submitReq = (id: string) =>
  run(() => request(`mutation($id: ID!) { submitRequisition(id: $id) { id } }`, { id }), 'Requisition submitted.');
const decideReq = (id: string, approve: boolean) => {
  let reason: string | null = null;
  if (!approve) {
    reason = prompt('Why is it rejected?');
    if (!reason) return;
  }
  run(
    () => request(`mutation($input: ProcurementDecisionInput!) { decideRequisition(input: $input) { id } }`, { input: { id, approve, reason } }),
    approve ? 'Requisition approved.' : 'Requisition rejected.'
  );
};

// ---------- Purchase order ----------
const po = reactive({ supplierId: '', projectId: '', requisitionId: '', expectedAt: '', notes: '' });
const approvedReqs = computed(() => data.value?.requisitions.filter((r: any) => r.status === 'APPROVED') ?? []);
const createPo = () =>
  run(
    () =>
      request(
        `mutation($input: PurchaseOrderInput!) { createPurchaseOrder(input: $input) { id } }`,
        {
          input: {
            supplierId: po.supplierId,
            projectId: po.projectId || null,
            requisitionId: po.requisitionId,
            expectedAt: po.expectedAt || null,
            notes: po.notes || null,
          },
        }
      ),
    'Purchase order created.'
  ).then(() => Object.assign(po, { supplierId: '', projectId: '', requisitionId: '', expectedAt: '', notes: '' }));

const submitPo = (id: string) =>
  run(() => request(`mutation($id: ID!) { submitPurchaseOrder(id: $id) { id } }`, { id }), 'Purchase order submitted.');
const decidePo = (id: string, approve: boolean) => {
  let reason: string | null = null;
  if (!approve) {
    reason = prompt('Why is it rejected?');
    if (!reason) return;
  }
  run(
    () => request(`mutation($input: ProcurementDecisionInput!) { decidePurchaseOrder(input: $input) { id } }`, { input: { id, approve, reason } }),
    approve ? 'Purchase order approved.' : 'Purchase order rejected.'
  );
};
// ---------- Receive a purchase order ----------
const grn = reactive({
  open: false,
  poId: '',
  poNumber: '',
  warehouseId: '',
  lines: [] as { poLineId: string; label: string; remaining: string; quantity: string }[],
  busy: false,
  error: '',
});

const askReceive = (o: any) => {
  Object.assign(grn, {
    open: true,
    poId: o.id,
    poNumber: o.number,
    warehouseId: '',
    busy: false,
    error: '',
    lines: o.lines
      .filter((l: any) => Number(l.receivedQty) < Number(l.quantity))
      .map((l: any) => ({
        poLineId: l.id,
        label: `${l.description} (${Number(l.quantity) - Number(l.receivedQty)} left)`,
        remaining: String(Number(l.quantity) - Number(l.receivedQty)),
        quantity: '',
      })),
  });
};

const saveReceive = async () => {
  grn.error = '';
  const lines = grn.lines
    .filter((l) => Number(l.quantity) > 0)
    .map((l) => ({ poLineId: l.poLineId, quantity: l.quantity }));
  if (!grn.warehouseId) return (grn.error = 'Choose the warehouse.');
  if (lines.length === 0) return (grn.error = 'Enter at least one quantity.');
  grn.busy = true;
  try {
    await request(
      `mutation($input: GoodsReceivedInput!) { receivePurchaseOrder(input: $input) { id } }`,
      { input: { purchaseOrderId: grn.poId, warehouseId: grn.warehouseId, lines } }
    );
    grn.open = false;
    await load();
    notice.value = 'Goods received into stock.';
  } catch (e: any) {
    grn.error = e?.response?.errors?.[0]?.message || e.message;
  } finally {
    grn.busy = false;
  }
};

const cancelPo = (id: string) => {
  const reason = prompt('Why cancel it?');
  if (!reason) return;
  run(
    () => request(`mutation($input: CancelPurchaseOrderInput!) { cancelPurchaseOrder(input: $input) { id } }`, { input: { id, reason } }),
    'Purchase order cancelled.'
  );
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Procurement</h1>
      <p class="text-sm text-gray-600">Requisitions, approvals and purchase orders.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="flex gap-2 border-b border-gray-200">
        <button
          v-for="t in [{ key: 'req', label: 'Requisitions' }, { key: 'po', label: 'Purchase orders' }]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Requisitions -->
      <template v-if="tab === 'req'">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Number</th><th class="py-2">Project</th><th class="py-2">Asked by</th><th class="py-2">Needed by</th><th class="py-2">Status</th><th class="py-2">Lines</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="r in data.requisitions" :key="r.id">
                <td class="py-2 font-medium">{{ r.number }}</td>
                <td class="py-2">{{ r.project?.name || '-' }}</td>
                <td class="py-2">{{ r.requestedBy.firstName }} {{ r.requestedBy.lastName }}</td>
                <td class="py-2">{{ r.neededBy ? date(r.neededBy) : '-' }}</td>
                <td class="py-2">
                  <StatusBadge :status="r.status" />
                  <p v-if="r.rejectReason" class="text-xs text-danger">{{ r.rejectReason }}</p>
                </td>
                <td class="py-2 text-xs text-gray-600">{{ r.lines.length }} line(s)</td>
                <td class="py-2 text-right">
                  <div class="flex justify-end gap-1">
                    <button v-if="canWrite && r.status === 'DRAFT'" class="btn-ghost" @click="submitReq(r.id)">Submit</button>
                    <template v-if="canApprove && r.status === 'SUBMITTED'">
                      <button class="btn-ghost" @click="decideReq(r.id, false)">Reject</button>
                      <button class="btn-primary" @click="decideReq(r.id, true)">Approve</button>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="createReq">
          <h2 class="font-semibold">New requisition</h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label class="label">Project</label>
              <select v-model="req.projectId" class="input">
                <option value="">None</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div><label class="label">Needed by</label><input v-model="req.neededBy" class="input" type="date" /></div>
            <div><label class="label">Notes</label><input v-model="req.notes" class="input" /></div>
          </div>

          <div class="space-y-2">
            <div v-for="(l, i) in req.lines" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_100px_110px_140px_auto]">
              <div><label class="label">Description</label><input v-model="l.description" class="input" required /></div>
              <div><label class="label">Qty</label><input v-model="l.quantity" class="input" inputmode="decimal" /></div>
              <div><label class="label">Unit</label><input v-model="l.uom" class="input" /></div>
              <div><label class="label">Est. price</label><input v-model="l.estimatedPrice" class="input" inputmode="decimal" /></div>
              <button type="button" class="btn-ghost" @click="req.lines.length > 1 && req.lines.splice(i, 1)">×</button>
            </div>
            <button type="button" class="btn-ghost" @click="req.lines.push(newLine())">Add line</button>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Create requisition</button></div>
        </form>
      </template>

      <!-- Purchase orders -->
      <template v-else>
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Number</th><th class="py-2">Supplier</th><th class="py-2">From requisition</th><th class="py-2">Ordered</th><th class="py-2">Status</th><th class="py-2 text-right">Value</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="o in data.purchaseOrders" :key="o.id">
                <td class="py-2 font-medium">{{ o.number }}</td>
                <td class="py-2">{{ o.supplier.name }}</td>
                <td class="py-2">{{ o.requisition?.number || '-' }}</td>
                <td class="py-2">{{ date(o.orderDate) }}</td>
                <td class="py-2"><StatusBadge :status="o.status" /></td>
                <td class="py-2 text-right">
                  {{ money(o.lines.reduce((s: number, l: any) => s + Number(l.amount), 0)) }}
                </td>
                <td class="py-2 text-right">
                  <div class="flex justify-end gap-1">
                    <button v-if="canWrite && ['APPROVED', 'PARTIALLY_RECEIVED'].includes(o.status)" class="btn-ghost" @click="askReceive(o)">Receive</button>
                    <button v-if="canWrite && o.status === 'DRAFT'" class="btn-ghost" @click="submitPo(o.id)">Submit</button>
                    <button v-if="canWrite && ['DRAFT', 'PENDING_APPROVAL'].includes(o.status)" class="btn-ghost" @click="cancelPo(o.id)">Cancel</button>
                    <template v-if="canApprove && o.status === 'PENDING_APPROVAL'">
                      <button class="btn-ghost" @click="decidePo(o.id, false)">Reject</button>
                      <button class="btn-primary" @click="decidePo(o.id, true)">Approve</button>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="createPo">
          <h2 class="font-semibold">New purchase order</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="label">Supplier</label>
              <select v-model="po.supplierId" class="input" required>
                <option value="">Choose</option>
                <option v-for="c in data.suppliers" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">Approved requisition</label>
              <select v-model="po.requisitionId" class="input" required>
                <option value="">Choose</option>
                <option v-for="r in approvedReqs" :key="r.id" :value="r.id">{{ r.number }}</option>
              </select>
            </div>
            <div>
              <label class="label">Project</label>
              <select v-model="po.projectId" class="input">
                <option value="">None</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div><label class="label">Expected</label><input v-model="po.expectedAt" class="input" type="date" /></div>
            <div class="sm:col-span-2"><label class="label">Notes</label><input v-model="po.notes" class="input" /></div>
          </div>
          <p class="text-xs text-gray-500">The order copies the approved requisition lines.</p>
          <div class="flex justify-end"><button class="btn-primary">Create purchase order</button></div>
        </form>
      </template>
    </template>

    <FormDialog
      :open="grn.open"
      :title="`Receive ${grn.poNumber}`"
      submit-label="Receive into stock"
      :busy="grn.busy"
      :error="grn.error"
      @submit="saveReceive"
      @close="grn.open = false"
    >
      <div>
        <label class="label">Warehouse</label>
        <select v-model="grn.warehouseId" class="input">
          <option value="">Choose</option>
          <option v-for="w in data?.warehouses ?? []" :key="w.id" :value="w.id">{{ w.name }}</option>
        </select>
      </div>
      <div v-for="l in grn.lines" :key="l.poLineId" class="grid items-end gap-2 sm:grid-cols-[1fr_140px]">
        <div>
          <label class="label">{{ l.label }}</label>
          <p class="text-xs text-gray-500">At most {{ l.remaining }}</p>
        </div>
        <div>
          <label class="label">Quantity</label>
          <input v-model="l.quantity" class="input" inputmode="decimal" />
        </div>
      </div>
    </FormDialog>
  </div>
</template>
