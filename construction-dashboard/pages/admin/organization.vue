<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();
const { date } = useFormat();

const LOAD = `query {
  legalEntities(take: 100) { id name code tin vrn currency isActive createdAt }
  branches(take: 100) { id name code address phone isActive legalEntity { id name } createdAt }
  departments(take: 100) { id name code isActive branch { id name } parent { id name } createdAt }
  costCenters(take: 100) { id name code isActive branch { id name } department { id name } createdAt }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const tab = ref<'entity' | 'branches' | 'departments' | 'cost'>('entity');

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

// ---------- Legal entity ----------
const entity = reactive({ id: '', name: '', code: '', tin: '', vrn: '', currency: 'TZS' });
const editEntity = (e: any) =>
  Object.assign(entity, {
    id: e.id, name: e.name, code: e.code, tin: e.tin ?? '', vrn: e.vrn ?? '', currency: e.currency,
  });
const saveEntity = () =>
  run(
    () =>
      request(
        `mutation($id: ID!, $input: LegalEntityInput!) { updateLegalEntity(id: $id, input: $input) { id } }`,
        { id: entity.id, input: { name: entity.name, code: entity.code, tin: entity.tin || null, vrn: entity.vrn || null, currency: entity.currency } }
      ),
    'Legal entity saved.'
  );

// ---------- Branch ----------
const blankBranch = { id: '', legalEntityId: '', name: '', code: '', address: '', phone: '', isActive: true };
const branch = reactive({ ...blankBranch });
const editBranch = (b: any) =>
  Object.assign(branch, {
    id: b.id, legalEntityId: b.legalEntity.id, name: b.name, code: b.code,
    address: b.address ?? '', phone: b.phone ?? '', isActive: b.isActive,
  });
const resetBranch = () => Object.assign(branch, { ...blankBranch });
const saveBranch = () =>
  run(
    () =>
      branch.id
        ? request(
            `mutation($id: ID!, $input: BranchUpdateInput!) { updateBranch(id: $id, input: $input) { id } }`,
            { id: branch.id, input: { name: branch.name, code: branch.code, address: branch.address || null, phone: branch.phone || null, isActive: branch.isActive } }
          )
        : request(
            `mutation($input: BranchInput!) { createBranch(input: $input) { id } }`,
            { input: { legalEntityId: branch.legalEntityId, name: branch.name, code: branch.code, address: branch.address || null, phone: branch.phone || null } }
          ),
    'Branch saved.'
  ).then(resetBranch);

// ---------- Department ----------
const blankDept = { id: '', branchId: '', parentId: '', name: '', code: '', isActive: true };
const dept = reactive({ ...blankDept });
const editDept = (d: any) =>
  Object.assign(dept, {
    id: d.id, branchId: d.branch?.id ?? '', parentId: d.parent?.id ?? '',
    name: d.name, code: d.code, isActive: d.isActive,
  });
const resetDept = () => Object.assign(dept, { ...blankDept });
const saveDept = () =>
  run(
    () =>
      dept.id
        ? request(
            `mutation($id: ID!, $input: DepartmentUpdateInput!) { updateDepartment(id: $id, input: $input) { id } }`,
            { id: dept.id, input: { branchId: dept.branchId || null, parentId: dept.parentId || null, name: dept.name, code: dept.code, isActive: dept.isActive } }
          )
        : request(
            `mutation($input: DepartmentInput!) { createDepartment(input: $input) { id } }`,
            { input: { branchId: dept.branchId || null, parentId: dept.parentId || null, name: dept.name, code: dept.code } }
          ),
    'Department saved.'
  ).then(resetDept);

// ---------- Cost center ----------
const blankCost = { id: '', branchId: '', departmentId: '', name: '', code: '', isActive: true };
const cost = reactive({ ...blankCost });
const editCost = (c: any) =>
  Object.assign(cost, {
    id: c.id, branchId: c.branch?.id ?? '', departmentId: c.department?.id ?? '',
    name: c.name, code: c.code, isActive: c.isActive,
  });
const resetCost = () => Object.assign(cost, { ...blankCost });
const saveCost = () =>
  run(
    () =>
      cost.id
        ? request(
            `mutation($id: ID!, $input: CostCenterUpdateInput!) { updateCostCenter(id: $id, input: $input) { id } }`,
            { id: cost.id, input: { branchId: cost.branchId || null, departmentId: cost.departmentId || null, name: cost.name, code: cost.code, isActive: cost.isActive } }
          )
        : request(
            `mutation($input: CostCenterInput!) { createCostCenter(input: $input) { id } }`,
            { input: { branchId: cost.branchId || null, departmentId: cost.departmentId || null, name: cost.name, code: cost.code } }
          ),
    'Cost center saved.'
  ).then(resetCost);
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Organization</h1>
      <p class="text-sm text-gray-600">Legal entity, branches, departments and cost centers.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="flex flex-wrap gap-2 border-b border-gray-200">
        <button
          v-for="t in [
            { key: 'entity', label: 'Legal entity' },
            { key: 'branches', label: 'Branches' },
            { key: 'departments', label: 'Departments' },
            { key: 'cost', label: 'Cost centers' },
          ]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Legal entity -->
      <div v-if="tab === 'entity'" class="space-y-4">
        <div v-for="e in data.legalEntities" :key="e.id" class="card">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="font-semibold">{{ e.name }} <span class="text-xs text-gray-500">({{ e.code }})</span></h2>
            <button v-if="isOwner" class="btn-ghost" @click="editEntity(e)">Edit</button>
          </div>
          <dl class="grid gap-2 text-sm sm:grid-cols-3">
            <div><dt class="text-xs text-gray-500">TIN</dt><dd>{{ e.tin || '-' }}</dd></div>
            <div><dt class="text-xs text-gray-500">VRN</dt><dd>{{ e.vrn || '-' }}</dd></div>
            <div><dt class="text-xs text-gray-500">Currency</dt><dd>{{ e.currency }}</dd></div>
          </dl>
        </div>

        <form v-if="isOwner && entity.id" class="card space-y-3" @submit.prevent="saveEntity">
          <h2 class="font-semibold">Edit legal entity</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label class="label">Name</label><input v-model="entity.name" class="input" required minlength="2" /></div>
            <div><label class="label">Code</label><input v-model="entity.code" class="input" required /></div>
            <div><label class="label">TIN</label><input v-model="entity.tin" class="input" /></div>
            <div><label class="label">VRN</label><input v-model="entity.vrn" class="input" /></div>
            <div><label class="label">Currency</label><input v-model="entity.currency" class="input" maxlength="3" /></div>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn-ghost" @click="entity.id = ''">Cancel</button>
            <button class="btn-primary">Save</button>
          </div>
        </form>
      </div>

      <!-- Branches -->
      <div v-else-if="tab === 'branches'" class="space-y-4">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Branch</th><th class="py-2">Legal entity</th><th class="py-2">Contact</th><th class="py-2">Status</th><th v-if="isOwner" class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="b in data.branches" :key="b.id">
                <td class="py-2 font-medium">{{ b.name }} <span class="text-xs text-gray-500">({{ b.code }})</span></td>
                <td class="py-2">{{ b.legalEntity.name }}</td>
                <td class="py-2 text-gray-600">{{ b.phone || b.address || '-' }}</td>
                <td class="py-2">{{ b.isActive ? 'Active' : 'Inactive' }}</td>
                <td v-if="isOwner" class="py-2 text-right"><button class="btn-ghost" @click="editBranch(b)">Edit</button></td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="isOwner" class="card space-y-3" @submit.prevent="saveBranch">
          <h2 class="font-semibold">{{ branch.id ? 'Edit branch' : 'Add branch' }}</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div v-if="!branch.id">
              <label class="label">Legal entity</label>
              <select v-model="branch.legalEntityId" class="input" required>
                <option value="">Choose one</option>
                <option v-for="e in data.legalEntities" :key="e.id" :value="e.id">{{ e.name }}</option>
              </select>
            </div>
            <div><label class="label">Name</label><input v-model="branch.name" class="input" required minlength="2" /></div>
            <div><label class="label">Code</label><input v-model="branch.code" class="input" required /></div>
            <div><label class="label">Address</label><input v-model="branch.address" class="input" /></div>
            <div><label class="label">Phone</label><input v-model="branch.phone" class="input" /></div>
          </div>
          <div class="flex justify-end gap-2">
            <button v-if="branch.id" type="button" class="btn-ghost" @click="resetBranch">Cancel</button>
            <button class="btn-primary">{{ branch.id ? 'Save' : 'Add branch' }}</button>
          </div>
        </form>
      </div>

      <!-- Departments -->
      <div v-else-if="tab === 'departments'" class="space-y-4">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Department</th><th class="py-2">Branch</th><th class="py-2">Parent</th><th class="py-2">Status</th><th v-if="isOwner" class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="d in data.departments" :key="d.id">
                <td class="py-2 font-medium">{{ d.name }} <span class="text-xs text-gray-500">({{ d.code }})</span></td>
                <td class="py-2">{{ d.branch?.name || '-' }}</td>
                <td class="py-2">{{ d.parent?.name || '-' }}</td>
                <td class="py-2">{{ d.isActive ? 'Active' : 'Inactive' }}</td>
                <td v-if="isOwner" class="py-2 text-right"><button class="btn-ghost" @click="editDept(d)">Edit</button></td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="isOwner" class="card space-y-3" @submit.prevent="saveDept">
          <h2 class="font-semibold">{{ dept.id ? 'Edit department' : 'Add department' }}</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label class="label">Name</label><input v-model="dept.name" class="input" required minlength="2" /></div>
            <div><label class="label">Code</label><input v-model="dept.code" class="input" required /></div>
            <div>
              <label class="label">Branch</label>
              <select v-model="dept.branchId" class="input">
                <option value="">No branch</option>
                <option v-for="b in data.branches" :key="b.id" :value="b.id">{{ b.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">Parent department</label>
              <select v-model="dept.parentId" class="input">
                <option value="">None</option>
                <option v-for="d in data.departments.filter((x: any) => x.id !== dept.id)" :key="d.id" :value="d.id">{{ d.name }}</option>
              </select>
            </div>
          </div>
          <div class="flex justify-end gap-2">
            <button v-if="dept.id" type="button" class="btn-ghost" @click="resetDept">Cancel</button>
            <button class="btn-primary">{{ dept.id ? 'Save' : 'Add department' }}</button>
          </div>
        </form>
      </div>

      <!-- Cost centers -->
      <div v-else class="space-y-4">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Cost center</th><th class="py-2">Branch</th><th class="py-2">Department</th><th class="py-2">Status</th><th v-if="isOwner" class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="c in data.costCenters" :key="c.id">
                <td class="py-2 font-medium">{{ c.name }} <span class="text-xs text-gray-500">({{ c.code }})</span></td>
                <td class="py-2">{{ c.branch?.name || '-' }}</td>
                <td class="py-2">{{ c.department?.name || '-' }}</td>
                <td class="py-2">{{ c.isActive ? 'Active' : 'Inactive' }}</td>
                <td v-if="isOwner" class="py-2 text-right"><button class="btn-ghost" @click="editCost(c)">Edit</button></td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="isOwner" class="card space-y-3" @submit.prevent="saveCost">
          <h2 class="font-semibold">{{ cost.id ? 'Edit cost center' : 'Add cost center' }}</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label class="label">Name</label><input v-model="cost.name" class="input" required minlength="2" /></div>
            <div><label class="label">Code</label><input v-model="cost.code" class="input" required /></div>
            <div>
              <label class="label">Branch</label>
              <select v-model="cost.branchId" class="input">
                <option value="">No branch</option>
                <option v-for="b in data.branches" :key="b.id" :value="b.id">{{ b.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">Department</label>
              <select v-model="cost.departmentId" class="input">
                <option value="">No department</option>
                <option v-for="d in data.departments" :key="d.id" :value="d.id">{{ d.name }}</option>
              </select>
            </div>
          </div>
          <div class="flex justify-end gap-2">
            <button v-if="cost.id" type="button" class="btn-ghost" @click="resetCost">Cancel</button>
            <button class="btn-primary">{{ cost.id ? 'Save' : 'Add cost center' }}</button>
          </div>
        </form>
      </div>

      <p class="text-xs text-gray-500">
        Structure records are company scoped and were created {{ date(data.legalEntities[0]?.createdAt) }}.
      </p>
    </template>
  </div>
</template>
