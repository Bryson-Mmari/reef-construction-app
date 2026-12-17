<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();

const LOAD = `query {
  legalEntities { id name }
  taxProfiles { id jurisdiction taxpayerType vatRegistered effectiveFrom legalEntity { id name } pack { id code name } }
  taxRegistrations { id kind number isPrimary }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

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

// ---------- Tax profile ----------
const profile = reactive({
  legalEntityId: '',
  jurisdiction: 'TZ-MAINLAND',
  taxpayerType: '',
  vatRegistered: false,
  effectiveFrom: new Date().toISOString().slice(0, 10),
});
const saveProfile = () =>
  run(
    () =>
      request(
        `mutation($input: TaxProfileInput!) {
          upsertTaxProfile(input: $input) { id }
        }`,
        {
          input: {
            ...profile,
            taxpayerType: profile.taxpayerType || null,
          },
        }
      ),
    'Tax profile saved.'
  );

// ---------- Codes valid on a date ----------
const onDate = ref(new Date().toISOString().slice(0, 10));
const codes = ref<any[]>([]);
const codesLoading = ref(false);
const loadCodes = async () => {
  codesLoading.value = true;
  try {
    codes.value = (
      await request(
        `query($j: String!, $d: String!) {
          applicableTaxCodes(jurisdiction: $j, onDate: $d) {
            id code name category rate effectiveFrom legalReference pack { code name }
          }
        }`,
        { j: profile.jurisdiction, d: onDate.value }
      )
    ).applicableTaxCodes;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    codesLoading.value = false;
  }
};

// ---------- Registrations ----------
const reg = reactive({ legalEntityId: '', kind: 'TIN', number: '', isPrimary: false });
const addReg = () =>
  run(
    () =>
      request(
        `mutation($input: TaxRegistrationInput!) { addTaxRegistration(input: $input) { id } }`,
        { input: { ...reg } }
      ),
    'Registration saved.'
  );
const removeReg = (r: any) => {
  if (!confirm(`Remove the ${r.kind} registration?`)) return;
  run(() => request(`mutation($id: ID!) { removeTaxRegistration(id: $id) }`, { id: r.id }), 'Registration removed.');
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Tax settings</h1>
      <p class="text-sm text-gray-600">
        Tax jurisdiction, registrations and the codes that apply on a date.
      </p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="card">
        <h2 class="mb-3 font-semibold">Profiles</h2>
        <EmptyState v-if="data.taxProfiles.length === 0" title="No tax profile yet" />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Legal entity</th><th class="py-2">Jurisdiction</th><th class="py-2">VAT</th><th class="py-2">Pack</th><th class="py-2">From</th></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="p in data.taxProfiles" :key="p.id">
              <td class="py-2 font-medium">{{ p.legalEntity.name }}</td>
              <td class="py-2">{{ p.jurisdiction }}</td>
              <td class="py-2">{{ p.vatRegistered ? 'Registered' : 'Not registered' }}</td>
              <td class="py-2">{{ p.pack?.name || '-' }}</td>
              <td class="py-2 text-gray-600">{{ p.effectiveFrom }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <form v-if="isOwner" class="card space-y-3" @submit.prevent="saveProfile">
        <h2 class="font-semibold">Set a profile</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="label">Legal entity</label>
            <select v-model="profile.legalEntityId" class="input" required>
              <option value="">Choose</option>
              <option v-for="e in data.legalEntities" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Jurisdiction</label>
            <select v-model="profile.jurisdiction" class="input">
              <option value="TZ-MAINLAND">Tanzania - Mainland</option>
              <option value="TZ-ZANZIBAR">Tanzania - Zanzibar</option>
              <option value="OTHER">Other (configured later)</option>
            </select>
          </div>
          <div>
            <label class="label">Taxpayer type</label>
            <input v-model="profile.taxpayerType" class="input" placeholder="Company, individual..." />
          </div>
          <div>
            <label class="label">Effective from</label>
            <input v-model="profile.effectiveFrom" class="input" type="date" required />
          </div>
          <label class="flex items-center gap-2 text-sm">
            <input v-model="profile.vatRegistered" type="checkbox" class="h-4 w-4" /> VAT registered
          </label>
        </div>
        <div class="flex justify-end"><button class="btn-primary">Save profile</button></div>
      </form>

      <div class="card space-y-3">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 class="font-semibold">Codes valid on a date</h2>
            <p class="text-xs text-gray-500">Published platform content. Rates are legal data, not app settings.</p>
          </div>
          <div class="flex items-end gap-2">
            <div>
              <label class="label">Date</label>
              <input v-model="onDate" class="input" type="date" />
            </div>
            <button class="btn-ghost" @click="loadCodes">Check</button>
          </div>
        </div>
        <p v-if="codesLoading" class="text-sm text-gray-500">Loading...</p>
        <table v-else-if="codes.length" class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Code</th><th class="py-2">Name</th><th class="py-2">Category</th><th class="py-2 text-right">Rate %</th><th class="py-2">Pack</th><th class="py-2">Reference</th></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="c in codes" :key="c.id">
              <td class="py-2 font-medium">{{ c.code }}</td>
              <td class="py-2">{{ c.name }}</td>
              <td class="py-2">{{ c.category }}</td>
              <td class="py-2 text-right">{{ c.rate }}</td>
              <td class="py-2">{{ c.pack.code }} v{{ c.pack.version ?? '' }}</td>
              <td class="py-2 text-gray-600">{{ c.legalReference || '-' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="text-sm text-gray-500">No published code applies to that date.</p>
      </div>

      <div class="card space-y-3">
        <h2 class="font-semibold">Registrations</h2>
        <table v-if="data.taxRegistrations.length" class="min-w-full text-sm">
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in data.taxRegistrations" :key="r.id">
              <td class="py-2 font-medium">{{ r.kind }}</td>
              <td class="py-2">{{ r.number }}</td>
              <td class="py-2 text-right">
                <button v-if="isOwner" class="btn-ghost" @click="removeReg(r)">Remove</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else class="text-sm text-gray-500">No registrations recorded.</p>

        <form v-if="isOwner" class="grid gap-3 sm:grid-cols-4" @submit.prevent="addReg">
          <div class="sm:col-span-2">
            <label class="label">Legal entity</label>
            <select v-model="reg.legalEntityId" class="input" required>
              <option value="">Choose</option>
              <option v-for="e in data.legalEntities" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Kind</label>
            <input v-model="reg.kind" class="input" placeholder="TIN" required />
          </div>
          <div>
            <label class="label">Number</label>
            <input v-model="reg.number" class="input" required />
          </div>
          <div class="sm:col-span-4 flex justify-end"><button class="btn-primary">Add registration</button></div>
        </form>
      </div>
    </template>
  </div>
</template>
