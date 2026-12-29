<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();

const LOAD = `query {
  iamRoles(take: 100) { id code name description isSystem permissions { id action subject } }
  roleAssignments(take: 100) {
    id user { id firstName lastName } role { id code name }
    scopeType scopeId maxApprovalAmount currency startsAt endsAt
  }
  team(take: 100) { id fullName isActive }
  branches { id name }
  departments { id name }
  projects(take: 100) { id name }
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

const scopeOptions = computed(() => {
  if (!data.value) return [];
  switch (assign.scopeType) {
    case 'COMPANY':
      return [{ id: auth.user?.companyId ?? '', name: 'Whole company' }];
    case 'BRANCH':
      return data.value.branches;
    case 'DEPARTMENT':
      return data.value.departments;
    default:
      return data.value.projects;
  }
});

const scopeName = (type: string, id: string) => {
  if (type === 'COMPANY') return 'Whole company';
  const list =
    type === 'BRANCH' ? data.value?.branches : type === 'DEPARTMENT' ? data.value?.departments : data.value?.projects;
  return list?.find((x: any) => x.id === id)?.name ?? id;
};

// ---------- Permissions ----------
const ACTIONS = ['read', 'create', 'update', 'delete', 'manage'];
const SUBJECTS = [
  'Project', 'Document', 'Stage', 'Task', 'ProgressReport', 'Media',
  'BudgetLine', 'Expense', 'Invitation', 'User', 'Client',
];
const selectedRoleId = ref('');
const selectedRole = computed(
  () => data.value?.iamRoles.find((r: any) => r.id === selectedRoleId.value) ?? null
);
const draftPerms = ref<{ action: string; subject: string }[]>([]);
const pick = reactive({ action: 'read', subject: 'Project' });

const pickRole = (r: any) => {
  selectedRoleId.value = r.id;
  draftPerms.value = (r.permissions ?? []).map((p: any) => ({ action: p.action, subject: p.subject }));
};
const removePerm = (index: number) => {
  draftPerms.value.splice(index, 1);
};
const addPerm = () => {
  if (!draftPerms.value.some((p) => p.action === pick.action && p.subject === pick.subject)) {
    draftPerms.value.push({ action: pick.action, subject: pick.subject });
  }
};
const savePerms = () =>
  run(
    () =>
      request(
        `mutation($input: SetRolePermissionsInput!) {
          setRolePermissions(input: $input) { id }
        }`,
        { input: { roleId: selectedRoleId.value, permissions: draftPerms.value } }
      ),
    'Permissions saved.'
  );

// ---------- Create role ----------
const role = reactive({ code: '', name: '', description: '' });
const createRole = () =>
  run(
    () =>
      request(
        `mutation($input: IamRoleInput!) { createIamRole(input: $input) { id } }`,
        { input: { code: role.code, name: role.name, description: role.description || null } }
      ),
    'Role created.'
  ).then(() => Object.assign(role, { code: '', name: '', description: '' }));

// ---------- Assign ----------
const assign = reactive({
  userId: '',
  roleId: '',
  scopeType: 'PROJECT',
  scopeId: '',
  maxApprovalAmount: '',
});
const assignRole = () =>
  run(
    () =>
      request(
        `mutation($input: AssignRoleInput!) { assignRole(input: $input) { id } }`,
        {
          input: {
            userId: assign.userId,
            roleId: assign.roleId,
            scopeType: assign.scopeType,
            scopeId: assign.scopeId,
            maxApprovalAmount: assign.maxApprovalAmount || null,
          },
        }
      ),
    'Role assigned.'
  );

const revoke = (a: any) => {
  if (!confirm(`Remove ${a.role.name} from ${a.user.firstName}?`)) return;
  run(() => request(`mutation($id: ID!) { revokeRole(id: $id) }`, { id: a.id }), 'Role removed.');
};

watch(
  () => assign.scopeType,
  () => (assign.scopeId = '')
);
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Roles and access</h1>
      <p class="text-sm text-gray-600">
        Extra roles for a person, limited to a company, branch, department or project.
      </p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="grid gap-6 lg:grid-cols-2">
        <div class="card">
          <h2 class="mb-3 font-semibold">Roles</h2>
          <ul class="divide-y divide-gray-100 text-sm">
            <li v-for="r in data.iamRoles" :key="r.id" class="flex items-center justify-between py-2">
              <div>
                <span class="font-medium">{{ r.name }}</span>
                <span class="ml-2 text-xs text-gray-500">{{ r.code }}</span>
              </div>
              <div class="flex items-center gap-2">
                <span v-if="r.isSystem" class="badge bg-gray-100 text-gray-600">Built-in</span>
                <button class="btn-ghost" @click="pickRole(r)">Permissions</button>
              </div>
            </li>
          </ul>

          <div v-if="selectedRole" class="mt-4 space-y-3 border-t border-gray-100 pt-4">
            <div class="flex items-center justify-between">
              <h3 class="font-medium">Permissions of {{ selectedRole.name }}</h3>
              <button class="text-xs underline" @click="selectedRoleId = ''">Close</button>
            </div>
            <p v-if="selectedRole.isSystem" class="text-xs text-gray-500">
              This is a built-in role. Its abilities are fixed by the system.
            </p>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="(p, i) in draftPerms"
                :key="`${p.action}-${p.subject}`"
                class="badge bg-brand-light text-charcoal"
              >
                {{ p.action }} {{ p.subject }}
                <button v-if="!selectedRole.isSystem" class="ml-2 font-bold" @click="removePerm(i)">×</button>
              </span>
              <span v-if="draftPerms.length === 0" class="text-sm text-gray-500">No permissions yet.</span>
            </div>
            <div v-if="!selectedRole.isSystem" class="flex flex-wrap items-end gap-2">
              <div>
                <label class="label">Action</label>
                <select v-model="pick.action" class="input">
                  <option v-for="a in ACTIONS" :key="a" :value="a">{{ a }}</option>
                </select>
              </div>
              <div>
                <label class="label">Subject</label>
                <select v-model="pick.subject" class="input">
                  <option v-for="x in SUBJECTS" :key="x" :value="x">{{ x }}</option>
                </select>
              </div>
              <button type="button" class="btn-ghost" @click="addPerm">Add</button>
              <button type="button" class="btn-primary" @click="savePerms">Save permissions</button>
            </div>
          </div>

          <form v-if="isOwner" class="mt-4 space-y-3 border-t border-gray-100 pt-4" @submit.prevent="createRole">
            <h3 class="font-medium">Add a role</h3>
            <div class="grid gap-3 sm:grid-cols-2">
              <div><label class="label">Code</label><input v-model="role.code" class="input" placeholder="QS" required /></div>
              <div><label class="label">Name</label><input v-model="role.name" class="input" placeholder="Quantity surveyor" required /></div>
              <div class="sm:col-span-2"><label class="label">Description</label><input v-model="role.description" class="input" /></div>
            </div>
            <div class="flex justify-end"><button class="btn-primary">Add role</button></div>
          </form>
        </div>

        <div class="card">
          <h2 class="mb-3 font-semibold">Assignments</h2>
          <EmptyState v-if="data.roleAssignments.length === 0" title="No extra roles yet" />
          <ul v-else class="divide-y divide-gray-100 text-sm">
            <li v-for="a in data.roleAssignments" :key="a.id" class="flex items-center justify-between gap-3 py-2">
              <div class="min-w-0">
                <p class="font-medium">{{ a.user.firstName }} {{ a.user.lastName }} - {{ a.role.name }}</p>
                <p class="text-xs text-gray-500">
                  {{ a.scopeType }}: {{ scopeName(a.scopeType, a.scopeId) }}
                  <span v-if="a.maxApprovalAmount">- limit {{ a.maxApprovalAmount }} {{ a.currency || '' }}</span>
                </p>
              </div>
              <button v-if="isOwner" class="btn-ghost" @click="revoke(a)">Remove</button>
            </li>
          </ul>

          <form v-if="isOwner" class="mt-4 space-y-3 border-t border-gray-100 pt-4" @submit.prevent="assignRole">
            <h3 class="font-medium">Give someone a role</h3>
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label">Person</label>
                <select v-model="assign.userId" class="input" required>
                  <option value="">Choose</option>
                  <option v-for="p in data.team.filter((x: any) => x.isActive)" :key="p.id" :value="p.id">{{ p.fullName }}</option>
                </select>
              </div>
              <div>
                <label class="label">Role</label>
                <select v-model="assign.roleId" class="input" required>
                  <option value="">Choose</option>
                  <option v-for="r in data.iamRoles" :key="r.id" :value="r.id">{{ r.name }}</option>
                </select>
              </div>
              <div>
                <label class="label">Applies to</label>
                <select v-model="assign.scopeType" class="input">
                  <option v-for="t in ['COMPANY', 'BRANCH', 'DEPARTMENT', 'PROJECT']" :key="t" :value="t">{{ t }}</option>
                </select>
              </div>
              <div>
                <label class="label">Scope</label>
                <select v-model="assign.scopeId" class="input" required>
                  <option value="">Choose</option>
                  <option v-for="o in scopeOptions" :key="o.id" :value="o.id">{{ o.name }}</option>
                </select>
              </div>
              <div class="sm:col-span-2">
                <label class="label">Approval limit (optional)</label>
                <input v-model="assign.maxApprovalAmount" class="input" inputmode="decimal" placeholder="5000000" />
              </div>
            </div>
            <div class="flex justify-end"><button class="btn-primary">Assign role</button></div>
          </form>
        </div>
      </div>

      <p class="text-xs text-gray-500">
        Scope enforcement: company, branch, department and project assignments all apply.
        Branch and department scopes cover the projects that belong to them.
      </p>
    </template>
  </div>
</template>
