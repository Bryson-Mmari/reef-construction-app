<script setup lang="ts">
const props = defineProps<{ projectId: string }>();

const { request } = useApi();
const { money } = useFormat();
const auth = useAuthStore();
const canManage = computed(() => auth.canManage);

const LOAD = `query($id: ID!) {
  boqMaterialVariance(projectId: $id) {
    totalVarianceValue totalIssuedValue
    rows {
      boqItem { code description uom }
      boqQty consumed wasted varianceQty rate varianceValue issuedValue
    }
  }
  boqs(projectId: $id) {
    id version status total approvedAt createdAt
    sections { id code title parent { id } }
    items { id code description uom quantity rate amount section { id } }
  }
}`;

const rows = ref<any[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const selectedId = ref('');

const load = async () => {
  try {
    const res: any = await request(LOAD, { id: props.projectId });
    rows.value = res.boqs;
    material.value = res.boqMaterialVariance;
    if (!selectedId.value && rows.value.length) selectedId.value = rows.value[0].id;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const selected = computed(() => rows.value.find((b) => b.id === selectedId.value) ?? null);

// The variance query is not tied to the selected BOQ version.
const material = ref<any>(null);
const rowsMaterial = computed(
  () => material.value ?? { rows: [], totalIssuedValue: '0', totalVarianceValue: '0' }
);
const isDraft = computed(() => selected.value?.status === 'DRAFT');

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

const createVersion = () =>
  run(
    () => request(`mutation($id: ID!) { createBoq(projectId: $id) { id } }`, { id: props.projectId }),
    'New BOQ version created.'
  );

// ---------- Sections ----------
const section = reactive({ code: '', title: '', parentId: '' });
const addSection = () =>
  run(
    () =>
      request(
        `mutation($input: BoqSectionInput!) { addBoqSection(input: $input) { id } }`,
        { input: { boqId: selected.value.id, code: section.code, title: section.title, parentId: section.parentId || null } }
      ),
    'Section added.'
  ).then(() => Object.assign(section, { code: '', title: '', parentId: '' }));

// ---------- Items ----------
const item = reactive({ sectionId: '', code: '', description: '', uom: 'unit', quantity: '', rate: '' });
const addItem = () =>
  run(
    () =>
      request(
        `mutation($input: BoqItemInput!) { addBoqItem(input: $input) { id } }`,
        {
          input: {
            boqId: selected.value.id,
            sectionId: item.sectionId || null,
            code: item.code,
            description: item.description,
            uom: item.uom || 'unit',
            quantity: item.quantity,
            rate: item.rate,
          },
        }
      ),
    'Item added.'
  ).then(() => Object.assign(item, { description: '', quantity: '', rate: '' }));

const removeItem = (id: string) =>
  run(() => request(`mutation($id: ID!) { deleteBoqItem(id: $id) }`, { id }), 'Item removed.');

const approve = () =>
  run(
    () => request(`mutation($id: ID!) { approveBoq(id: $id) { id } }`, { id: selected.value.id }),
    'BOQ approved.'
  );

const sectionName = (id: string | null) => selected.value?.sections.find((s: any) => s.id === id)?.title ?? '-';
</script>

<template>
  <div class="space-y-4">
    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="b in rows"
          :key="b.id"
          class="rounded-lg px-3 py-1.5 text-sm font-medium"
          :class="selectedId === b.id ? 'bg-brand text-charcoal' : 'bg-white text-gray-600 border border-gray-300'"
          @click="selectedId = b.id"
        >
          v{{ b.version }} · {{ b.status }}
        </button>
        <button v-if="canManage" class="btn-ghost" @click="createVersion">New version</button>
      </div>

      <EmptyState v-if="!selected" title="No BOQ yet" text="Create a version to start measuring the work." />

      <template v-else>
        <div class="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-sm text-gray-500">Total of version {{ selected.version }}</p>
            <p class="text-xl font-bold">{{ money(selected.total) }}</p>
          </div>
          <div class="flex items-center gap-2">
            <StatusBadge :status="selected.status" />
            <button v-if="isDraft && canManage" class="btn-primary" @click="approve">Approve BOQ</button>
          </div>
        </div>

        <div class="card overflow-x-auto">
          <h2 class="mb-3 font-semibold">Items</h2>
          <EmptyState v-if="selected.items.length === 0" title="No items yet" />
          <table v-else class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Code</th><th class="py-2">Description</th><th class="py-2">Section</th><th class="py-2">Unit</th><th class="py-2 text-right">Qty</th><th class="py-2 text-right">Rate</th><th class="py-2 text-right">Amount</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="i in selected.items" :key="i.id">
                <td class="py-2 font-mono text-xs">{{ i.code }}</td>
                <td class="py-2">{{ i.description }}</td>
                <td class="py-2 text-gray-600">{{ sectionName(i.section?.id) }}</td>
                <td class="py-2">{{ i.uom }}</td>
                <td class="py-2 text-right">{{ Number(i.quantity).toLocaleString() }}</td>
                <td class="py-2 text-right">{{ money(i.rate) }}</td>
                <td class="py-2 text-right font-medium">{{ money(i.amount) }}</td>
                <td class="py-2 text-right">
                  <button v-if="isDraft && canManage" class="btn-ghost" @click="removeItem(i.id)">Remove</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="card overflow-x-auto">
          <h2 class="mb-1 font-semibold">Material usage against the BOQ</h2>
          <p class="mb-3 text-xs text-gray-500">
            Issued value {{ money(rowsMaterial.totalIssuedValue) }} ·
            variance {{ money(rowsMaterial.totalVarianceValue) }}
            (positive means more consumed and wasted than the BOQ allows)
          </p>
          <table v-if="rowsMaterial.rows.length" class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Item</th><th class="py-2 text-right">BOQ qty</th><th class="py-2 text-right">Consumed</th><th class="py-2 text-right">Wasted</th><th class="py-2 text-right">Variance qty</th><th class="py-2 text-right">Rate</th><th class="py-2 text-right">Variance value</th><th class="py-2 text-right">Issued value</th></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="r in rowsMaterial.rows" :key="r.boqItem.code">
                <td class="py-2">{{ r.boqItem.code }} {{ r.boqItem.description }}</td>
                <td class="py-2 text-right">{{ Number(r.boqQty).toLocaleString() }} {{ r.boqItem.uom }}</td>
                <td class="py-2 text-right">{{ Number(r.consumed).toLocaleString() }}</td>
                <td class="py-2 text-right">{{ Number(r.wasted).toLocaleString() }}</td>
                <td class="py-2 text-right" :class="Number(r.varianceQty) > 0 ? 'text-danger' : 'text-success'">
                  {{ Number(r.varianceQty).toLocaleString() }}
                </td>
                <td class="py-2 text-right">{{ money(r.rate) }}</td>
                <td class="py-2 text-right font-medium">{{ money(r.varianceValue) }}</td>
                <td class="py-2 text-right">{{ money(r.issuedValue) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="text-sm text-gray-500">No BOQ items to compare yet.</p>
        </div>

        <template v-if="isDraft && canManage">
          <form class="card space-y-3" @submit.prevent="addSection">
            <h2 class="font-semibold">Add a section</h2>
            <div class="grid gap-3 sm:grid-cols-4">
              <div><label class="label">Code</label><input v-model="section.code" class="input" placeholder="1" required /></div>
              <div class="sm:col-span-2"><label class="label">Title</label><input v-model="section.title" class="input" placeholder="Earthworks" required /></div>
              <div>
                <label class="label">Parent</label>
                <select v-model="section.parentId" class="input">
                  <option value="">None</option>
                  <option v-for="s in selected.sections" :key="s.id" :value="s.id">{{ s.code }} {{ s.title }}</option>
                </select>
              </div>
            </div>
            <div class="flex justify-end"><button class="btn-primary">Add section</button></div>
          </form>

          <form class="card space-y-3" @submit.prevent="addItem">
            <h2 class="font-semibold">Add an item</h2>
            <div class="grid gap-3 sm:grid-cols-3">
              <div>
                <label class="label">Section</label>
                <select v-model="item.sectionId" class="input">
                  <option value="">No section</option>
                  <option v-for="s in selected.sections" :key="s.id" :value="s.id">{{ s.code }} {{ s.title }}</option>
                </select>
              </div>
              <div><label class="label">Code</label><input v-model="item.code" class="input" placeholder="1.1" required /></div>
              <div><label class="label">Unit</label><input v-model="item.uom" class="input" placeholder="m3" /></div>
              <div class="sm:col-span-3"><label class="label">Description</label><input v-model="item.description" class="input" required /></div>
              <div><label class="label">Quantity</label><input v-model="item.quantity" class="input" inputmode="decimal" required /></div>
              <div><label class="label">Rate</label><input v-model="item.rate" class="input" inputmode="decimal" required /></div>
              <div class="flex items-end text-sm text-gray-600">
                Amount: {{ money((Number(item.quantity) || 0) * (Number(item.rate) || 0)) }}
              </div>
            </div>
            <div class="flex justify-end"><button class="btn-primary">Add item</button></div>
          </form>
        </template>
      </template>
    </template>
  </div>
</template>
