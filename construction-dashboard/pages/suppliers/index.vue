<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();
const canManage = computed(() => auth.canManage);

const LOAD = `query {
  suppliers: clients(partnerType: SUPPLIER, take: 100) {
    id name type phone email address
  }
  others: clients(take: 100) {
    id name type partnerType phone email address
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

const supplier = reactive({ type: 'COMPANY', name: '', phone: '', email: '', address: '' });
const createSupplier = () =>
  run(
    () =>
      request(
        `mutation($input: ClientInput!) { createClient(input: $input) { id } }`,
        {
          input: {
            type: supplier.type,
            partnerType: 'SUPPLIER',
            name: supplier.name,
            phone: supplier.phone || null,
            email: supplier.email || null,
            address: supplier.address || null,
          },
        }
      ),
    'Supplier added.'
  ).then(() =>
    Object.assign(supplier, { type: 'COMPANY', name: '', phone: '', email: '', address: '' })
  );

const setType = (c: any, partnerType: string) =>
  run(
    () =>
      request(
        `mutation($id: ID!, $input: ClientInput!) { updateClient(id: $id, input: $input) { id partnerType } }`,
        {
          id: c.id,
          input: {
            type: c.type,
            partnerType,
            name: c.name,
            phone: c.phone,
            email: c.email,
            address: c.address,
          },
        }
      ),
    partnerType === 'SUPPLIER' ? 'Marked as a supplier.' : 'Supplier tag removed.'
  );
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Suppliers</h1>
      <p class="text-sm text-gray-600">
        Companies and people we buy from. They appear in procurement, bills and payments.
      </p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">Suppliers ({{ data.suppliers.length }})</h2>
        <EmptyState v-if="data.suppliers.length === 0" title="No suppliers yet" text="Add one below, or mark an existing partner as a supplier." />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Name</th><th class="py-2">Type</th><th class="py-2">Phone</th><th class="py-2">Email</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="c in data.suppliers" :key="c.id">
              <td class="py-2 font-medium">{{ c.name }}</td>
              <td class="py-2">{{ c.type }}</td>
              <td class="py-2">{{ c.phone || '-' }}</td>
              <td class="py-2">{{ c.email || '-' }}</td>
              <td class="py-2 text-right">
                <button v-if="canManage" class="btn-ghost" @click="setType(c, 'CUSTOMER')">Not a supplier</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <form v-if="canManage" class="card space-y-3" @submit.prevent="createSupplier">
        <h2 class="font-semibold">New supplier</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="label">Kind</label>
            <select v-model="supplier.type" class="input">
              <option value="COMPANY">Company</option>
              <option value="PERSON">Person</option>
            </select>
          </div>
          <div><label class="label">Name</label><input v-model="supplier.name" class="input" required minlength="2" /></div>
          <div><label class="label">Phone</label><input v-model="supplier.phone" class="input" /></div>
          <div><label class="label">Email</label><input v-model="supplier.email" class="input" type="email" /></div>
          <div class="sm:col-span-2"><label class="label">Address</label><input v-model="supplier.address" class="input" /></div>
        </div>
        <div class="flex justify-end"><button class="btn-primary">Add supplier</button></div>
      </form>

      <div class="card">
        <h2 class="mb-1 font-semibold">Other partners</h2>
        <p class="mb-3 text-xs text-gray-500">
          Clients and others already in the system. Mark the ones you buy from as suppliers.
        </p>
        <ul class="divide-y divide-gray-100 text-sm">
          <li v-for="c in data.others.filter((x: any) => x.partnerType !== 'SUPPLIER')" :key="c.id" class="flex items-center justify-between gap-3 py-2">
            <span>{{ c.name }} <span class="text-xs text-gray-500">· {{ c.partnerType }}</span></span>
            <button v-if="canManage" class="btn-ghost" @click="setType(c, 'SUPPLIER')">Mark as supplier</button>
          </li>
          <li v-if="data.others.filter((x: any) => x.partnerType !== 'SUPPLIER').length === 0" class="py-2 text-gray-500">
            Nothing else yet.
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
