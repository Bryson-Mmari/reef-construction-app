<script setup lang="ts">
definePageMeta({ layout: 'super', middleware: 'super' });

const sup = useSuper();

const LOAD = `query {
  taxRulePacks {
    id jurisdiction code name version reviewStatus effectiveFrom effectiveTo
    publishedAt sourceLegislation sourceUrl
  }
}`;

const packs = ref<any[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const selected = ref<any>(null);

const load = async () => {
  try {
    packs.value = (await sup.taxPacks()).taxRulePacks;
    if (selected.value) {
      selected.value = packs.value.find((p) => p.id === selected.value.id) ?? null;
    }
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

const pack = reactive({
  jurisdiction: 'TZ-MAINLAND',
  code: '',
  name: '',
  effectiveFrom: new Date().toISOString().slice(0, 10),
  effectiveTo: '',
  sourceLegislation: '',
  sourceUrl: '',
});

const createPack = () =>
  run(
    () =>
      sup.createTaxRulePack({
        ...pack,
        effectiveTo: pack.effectiveTo || null,
        sourceLegislation: pack.sourceLegislation || null,
        sourceUrl: pack.sourceUrl || null,
      }),
    'Pack created. Add at least one code version, then publish.'
  );

const version = reactive({
  code: '',
  name: '',
  category: 'VAT_OUTPUT',
  rate: '',
  effectiveFrom: new Date().toISOString().slice(0, 10),
  effectiveTo: '',
  legalReference: '',
  amendmentNote: '',
});

const addVersion = () =>
  run(
    () =>
      sup.addTaxCodeVersion({
        packId: selected.value.id,
        ...version,
        effectiveTo: version.effectiveTo || null,
        legalReference: version.legalReference || null,
        amendmentNote: version.amendmentNote || null,
      }),
    'Code version added.'
  );

const publish = (p: any) => {
  if (!confirm(`Publish ${p.code} v${p.version}? Older published versions of this code are retired.`)) return;
  run(() => sup.publishTaxRulePack(p.id), 'Pack published.');
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Tax rule packs</h1>
      <p class="text-sm text-gray-500">
        Legal tax content is versioned here. Verify every rate and reference with a qualified tax professional before publishing.
      </p>
    </div>

    <p class="rounded-lg bg-orange-50 p-3 text-sm text-warning">
      Nothing on this page is legal advice. Unverified content must stay in draft.
    </p>
    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else>
      <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table class="min-w-full text-sm">
          <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr><th class="px-4 py-3">Jurisdiction</th><th class="px-4 py-3">Code</th><th class="px-4 py-3">Name</th><th class="px-4 py-3">Version</th><th class="px-4 py-3">Status</th><th class="px-4 py-3">Effective</th><th class="px-4 py-3" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="p in packs" :key="p.id">
              <td class="px-4 py-3">{{ p.jurisdiction }}</td>
              <td class="px-4 py-3 font-medium">{{ p.code }}</td>
              <td class="px-4 py-3">{{ p.name }}</td>
              <td class="px-4 py-3">v{{ p.version }}</td>
              <td class="px-4 py-3">
                <span class="badge" :class="p.reviewStatus === 'PUBLISHED' ? 'bg-green-100 text-success' : p.reviewStatus === 'RETIRED' ? 'bg-gray-200 text-gray-600' : 'bg-orange-100 text-warning'">{{ p.reviewStatus }}</span>
              </td>
              <td class="px-4 py-3 text-xs text-gray-500">{{ p.effectiveFrom }}<span v-if="p.effectiveTo"> to {{ p.effectiveTo }}</span></td>
              <td class="px-4 py-3 text-right">
                <button class="btn-ghost" @click="selected = p">Open</button>
                <button v-if="p.reviewStatus !== 'PUBLISHED' && p.reviewStatus !== 'RETIRED'" class="btn-primary ml-2" @click="publish(p)">Publish</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <form class="card space-y-3" @submit.prevent="createPack">
        <h2 class="font-semibold">New pack</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="label">Jurisdiction</label>
            <select v-model="pack.jurisdiction" class="input">
              <option value="TZ-MAINLAND">Tanzania - Mainland</option>
              <option value="TZ-ZANZIBAR">Tanzania - Zanzibar</option>
            </select>
          </div>
          <div><label class="label">Code</label><input v-model="pack.code" class="input" placeholder="VAT" required /></div>
          <div><label class="label">Name</label><input v-model="pack.name" class="input" required /></div>
          <div><label class="label">Effective from</label><input v-model="pack.effectiveFrom" class="input" type="date" required /></div>
          <div><label class="label">Effective to</label><input v-model="pack.effectiveTo" class="input" type="date" /></div>
          <div><label class="label">Source legislation</label><input v-model="pack.sourceLegislation" class="input" /></div>
          <div class="sm:col-span-2"><label class="label">Source URL</label><input v-model="pack.sourceUrl" class="input" type="url" /></div>
        </div>
        <div class="flex justify-end"><button class="btn-primary">Create pack</button></div>
      </form>

      <form v-if="selected" class="card space-y-3" @submit.prevent="addVersion">
        <h2 class="font-semibold">Add a code version to {{ selected.code }} v{{ selected.version }}</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <div><label class="label">Tax code</label><input v-model="version.code" class="input" placeholder="VAT-STD" required /></div>
          <div><label class="label">Name</label><input v-model="version.name" class="input" placeholder="Standard VAT" required /></div>
          <div>
            <label class="label">Category</label>
            <select v-model="version.category" class="input">
              <option v-for="c in ['VAT_OUTPUT', 'VAT_INPUT', 'WHT', 'PAYROLL', 'OTHER']" :key="c" :value="c">{{ c }}</option>
            </select>
          </div>
          <div><label class="label">Rate %</label><input v-model="version.rate" class="input" inputmode="decimal" required /></div>
          <div><label class="label">Effective from</label><input v-model="version.effectiveFrom" class="input" type="date" required /></div>
          <div><label class="label">Effective to</label><input v-model="version.effectiveTo" class="input" type="date" /></div>
          <div class="sm:col-span-2"><label class="label">Legal reference</label><input v-model="version.legalReference" class="input" placeholder="Act, section, gazette" /></div>
          <div class="sm:col-span-2"><label class="label">Amendment note</label><input v-model="version.amendmentNote" class="input" /></div>
        </div>
        <div class="flex justify-end"><button class="btn-primary">Add version</button></div>
      </form>
    </template>
  </div>
</template>
