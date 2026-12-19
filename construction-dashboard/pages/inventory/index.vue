<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, dateTime } = useFormat();

const LOAD = `query {
  materialCategories { id code name }
  warehouses { id code name type project { id name } }
  stockItems { id sku name baseUom category { name } }
  projects(take: 100) { id name }
  stockBalances(take: 100) {
    id quantity value averageCost
    warehouse { id name }
    item { id sku name baseUom }
  }
  stockMovements(take: 50) {
    id type quantity unitCost value occurredAt note
    warehouse { name }
    item { sku name }
    project { name }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const tab = ref<'balances' | 'movements' | 'setup'>('balances');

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

// ---------- Setup ----------
const cat = reactive({ code: '', name: '' });
const addCategory = () =>
  run(
    () => request(`mutation($input: MaterialCategoryInput!) { createMaterialCategory(input: $input) { id } }`, { input: cat }),
    'Category added.'
  ).then(() => Object.assign(cat, { code: '', name: '' }));

const wh = reactive({ code: '', name: '', type: 'CENTRAL', projectId: '' });
const addWarehouse = () =>
  run(
    () => request(`mutation($input: WarehouseInput!) { createWarehouse(input: $input) { id } }`, { input: { ...wh, projectId: wh.projectId || null } }),
    'Warehouse added.'
  ).then(() => Object.assign(wh, { code: '', name: '', projectId: '' }));

const itemForm = reactive({ sku: '', name: '', categoryId: '', baseUom: 'unit' });
const addItem = () =>
  run(
    () => request(`mutation($input: StockItemInput!) { createStockItem(input: $input) { id } }`, { input: { ...itemForm, categoryId: itemForm.categoryId || null } }),
    'Item added.'
  ).then(() => Object.assign(itemForm, { sku: '', name: '', categoryId: '', baseUom: 'unit' }));

// ---------- Movements ----------
const mode = ref<'receive' | 'issue' | 'transfer' | 'adjust'>('receive');
const mv = reactive({
  warehouseId: '',
  toWarehouseId: '',
  itemId: '',
  projectId: '',
  boqItemId: '',
  quantity: '',
  wastageQty: '',
  unitCost: '',
  reason: '',
});

// BOQ items of the chosen project, for material consumption tracking.
const boqItems = ref<any[]>([]);
watch(
  () => mv.projectId,
  async (id) => {
    mv.boqItemId = '';
    boqItems.value = [];
    if (!id) return;
    try {
      const boqs: any[] = (
        await request(
          `query($id: ID!) { boqs(projectId: $id) { id version status items { id code description } } }`,
          { id }
        )
      ).boqs;
      const chosen = boqs.find((b) => b.status === 'APPROVED') ?? boqs[0];
      boqItems.value = chosen?.items ?? [];
    } catch {
      boqItems.value = [];
    }
  }
);
const record = () =>
  run(
    () => {
      if (mode.value === 'receive') {
        return request(
          `mutation($input: ReceiveStockInput!) { receiveStock(input: $input) { id } }`,
          { input: { warehouseId: mv.warehouseId, itemId: mv.itemId, quantity: mv.quantity, unitCost: mv.unitCost } }
        );
      }
      if (mode.value === 'issue') {
        return request(
          `mutation($input: IssueStockInput!) { issueStock(input: $input) { id } }`,
          {
            input: {
              warehouseId: mv.warehouseId,
              itemId: mv.itemId,
              quantity: mv.quantity,
              wastageQty: mv.wastageQty || null,
              projectId: mv.projectId || null,
              boqItemId: mv.boqItemId || null,
            },
          }
        );
      }
      if (mode.value === 'transfer') {
        return request(
          `mutation($input: TransferStockInput!) { transferStock(input: $input) { id } }`,
          { input: { fromWarehouseId: mv.warehouseId, toWarehouseId: mv.toWarehouseId, itemId: mv.itemId, quantity: mv.quantity } }
        );
      }
      return request(
        `mutation($input: AdjustStockInput!) { adjustStock(input: $input) { id } }`,
        { input: { warehouseId: mv.warehouseId, itemId: mv.itemId, quantityDelta: mv.quantity, unitCost: mv.unitCost || null, reason: mv.reason } }
      );
    },
    'Movement recorded.'
  ).then(() =>
    Object.assign(mv, { quantity: '', wastageQty: '', unitCost: '', reason: '' })
  );
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Inventory</h1>
      <p class="text-sm text-gray-600">Stores, stock items and the movement ledger.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="flex gap-2 border-b border-gray-200">
        <button
          v-for="t in [{ key: 'balances', label: 'Stock' }, { key: 'movements', label: 'Movements' }, { key: 'setup', label: 'Setup' }]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Balances -->
      <template v-if="tab === 'balances'">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Warehouse</th><th class="py-2">Item</th><th class="py-2 text-right">Quantity</th><th class="py-2 text-right">Average cost</th><th class="py-2 text-right">Value</th></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="b in data.stockBalances" :key="b.id">
                <td class="py-2">{{ b.warehouse.name }}</td>
                <td class="py-2">{{ b.item.sku }} - {{ b.item.name }}</td>
                <td class="py-2 text-right">{{ Number(b.quantity).toLocaleString() }} {{ b.item.baseUom }}</td>
                <td class="py-2 text-right">{{ money(b.averageCost) }}</td>
                <td class="py-2 text-right font-medium">{{ money(b.value) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="data.stockBalances.length === 0" class="py-6 text-center text-sm text-gray-500">Nothing in stock yet.</p>
        </div>
      </template>

      <!-- Movements -->
      <template v-else-if="tab === 'movements'">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">When</th><th class="py-2">Type</th><th class="py-2">Warehouse</th><th class="py-2">Item</th><th class="py-2 text-right">Quantity</th><th class="py-2 text-right">Value</th><th class="py-2">Note</th></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="m in data.stockMovements" :key="m.id">
                <td class="py-2 text-xs text-gray-500">{{ dateTime(m.occurredAt) }}</td>
                <td class="py-2"><StatusBadge :status="m.type" /></td>
                <td class="py-2">{{ m.warehouse.name }}</td>
                <td class="py-2">{{ m.item.sku }}</td>
                <td class="py-2 text-right" :class="Number(m.quantity) < 0 ? 'text-danger' : 'text-success'">
                  {{ Number(m.quantity).toLocaleString() }}
                </td>
                <td class="py-2 text-right">{{ money(m.value) }}</td>
                <td class="py-2 text-xs text-gray-500">{{ m.note || '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <!-- Setup -->
      <template v-else>
        <div class="grid gap-4 lg:grid-cols-3">
          <form class="card space-y-3" @submit.prevent="addCategory">
            <h2 class="font-semibold">Material category</h2>
            <div><label class="label">Code</label><input v-model="cat.code" class="input" required /></div>
            <div><label class="label">Name</label><input v-model="cat.name" class="input" required /></div>
            <div class="flex justify-end"><button class="btn-primary">Add</button></div>
          </form>

          <form class="card space-y-3" @submit.prevent="addWarehouse">
            <h2 class="font-semibold">Warehouse / store</h2>
            <div><label class="label">Code</label><input v-model="wh.code" class="input" required /></div>
            <div><label class="label">Name</label><input v-model="wh.name" class="input" required /></div>
            <div>
              <label class="label">Type</label>
              <select v-model="wh.type" class="input">
                <option value="CENTRAL">Central</option>
                <option value="PROJECT">Project store</option>
                <option value="SITE">Site store</option>
              </select>
            </div>
            <div>
              <label class="label">Project (for project stores)</label>
              <select v-model="wh.projectId" class="input">
                <option value="">None</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div class="flex justify-end"><button class="btn-primary">Add</button></div>
          </form>

          <form class="card space-y-3" @submit.prevent="addItem">
            <h2 class="font-semibold">Stock item</h2>
            <div><label class="label">SKU</label><input v-model="itemForm.sku" class="input" required /></div>
            <div><label class="label">Name</label><input v-model="itemForm.name" class="input" required /></div>
            <div>
              <label class="label">Category</label>
              <select v-model="itemForm.categoryId" class="input">
                <option value="">None</option>
                <option v-for="c in data.materialCategories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>
            <div><label class="label">Unit</label><input v-model="itemForm.baseUom" class="input" /></div>
            <div class="flex justify-end"><button class="btn-primary">Add</button></div>
          </form>
        </div>

        <div class="card">
          <h2 class="mb-3 font-semibold">Record a movement</h2>
          <div class="mb-3 flex flex-wrap gap-2">
            <button
              v-for="m in [{ key: 'receive', label: 'Receive' }, { key: 'issue', label: 'Issue' }, { key: 'transfer', label: 'Transfer' }, { key: 'adjust', label: 'Adjust' }]"
              :key="m.key"
              class="rounded-lg px-3 py-1.5 text-sm font-medium"
              :class="mode === m.key ? 'bg-brand text-charcoal' : 'border border-gray-300 bg-white text-gray-600'"
              @click="mode = m.key as any"
            >
              {{ m.label }}
            </button>
          </div>

          <form class="grid gap-3 sm:grid-cols-3" @submit.prevent="record">
            <div>
              <label class="label">{{ mode === 'transfer' ? 'From warehouse' : 'Warehouse' }}</label>
              <select v-model="mv.warehouseId" class="input" required>
                <option value="">Choose</option>
                <option v-for="w in data.warehouses" :key="w.id" :value="w.id">{{ w.name }}</option>
              </select>
            </div>
            <div v-if="mode === 'transfer'">
              <label class="label">To warehouse</label>
              <select v-model="mv.toWarehouseId" class="input" required>
                <option value="">Choose</option>
                <option v-for="w in data.warehouses" :key="w.id" :value="w.id">{{ w.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">Item</label>
              <select v-model="mv.itemId" class="input" required>
                <option value="">Choose</option>
                <option v-for="i in data.stockItems" :key="i.id" :value="i.id">{{ i.sku }} - {{ i.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">{{ mode === 'adjust' ? 'Quantity change (+/-)' : 'Quantity' }}</label>
              <input v-model="mv.quantity" class="input" inputmode="decimal" required />
            </div>
            <template v-if="mode === 'issue'">
              <div>
                <label class="label">Project</label>
                <select v-model="mv.projectId" class="input">
                  <option value="">None</option>
                  <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
                </select>
              </div>
              <div>
                <label class="label">BOQ item</label>
                <select v-model="mv.boqItemId" class="input" :disabled="!mv.projectId">
                  <option value="">None</option>
                  <option v-for="b in boqItems" :key="b.id" :value="b.id">{{ b.code }} {{ b.description }}</option>
                </select>
              </div>
              <div>
                <label class="label">Wastage quantity</label>
                <input v-model="mv.wastageQty" class="input" inputmode="decimal" />
              </div>
            </template>
            <div v-if="mode === 'receive' || mode === 'adjust'">
              <label class="label">Unit cost {{ mode === 'adjust' ? '(optional)' : '' }}</label>
              <input v-model="mv.unitCost" class="input" inputmode="decimal" :required="mode === 'receive'" />
            </div>
            <div v-if="mode === 'adjust'" class="sm:col-span-3">
              <label class="label">Reason</label>
              <input v-model="mv.reason" class="input" required />
            </div>
            <div class="sm:col-span-3 flex justify-end"><button class="btn-primary">Record</button></div>
          </form>
        </div>
      </template>
    </template>
  </div>
</template>
