<script setup lang="ts">
definePageMeta({ middleware: ['auth'] });

const auth = useAuthStore();
const team = useTeam();
const { words, dateTime } = useFormat();

const canOpen = computed(() => auth.canManage);

const people = ref<any[]>([]);
const invites = ref<any[]>([]);
const loading = ref(true);
const error = ref('');
const tab = ref<'people' | 'invitations'>('people');
const showInvite = ref(false);
const notice = ref('');

const load = async () => {
  if (!canOpen.value) return;
  loading.value = true;
  error.value = '';
  try {
    const [p, i] = await Promise.all([team.people(), team.invitations()]);
    people.value = (p as any).team;
    invites.value = (i as any).invitations;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const isOwner = computed(() => auth.role === 'OWNER');

const run = async (fn: () => Promise<unknown>, ok = '') => {
  error.value = '';
  notice.value = '';
  try {
    await fn();
    await load();
    notice.value = ok;
  } catch (e: any) {
    error.value = e.message;
  }
};

const toggleActive = (p: any) => {
  const action = p.isActive ? 'deactivate' : 'reactivate';
  if (!confirm(`${action[0].toUpperCase() + action.slice(1)} ${p.fullName}?`)) return;
  run(
    () => team.setActive(p.id, !p.isActive),
    p.isActive ? `${p.fullName} was deactivated.` : `${p.fullName} was reactivated.`
  );
};

const toggleWide = (p: any) =>
  run(() => team.setWide(p.id, !p.companyWideAccess));

const cancel = (id: string) => {
  if (!confirm('Cancel this invitation? The code will stop working.')) return;
  run(() => team.cancelInvite(id), 'Invitation cancelled.');
};
</script>

<template>
  <div>
    <header class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold">Team</h1>
        <p class="text-sm text-gray-600">People in your company and the invitations you sent.</p>
      </div>
      <button v-if="canOpen" class="btn-primary" @click="showInvite = true">Invite someone</button>
    </header>

    <p v-if="!canOpen" class="rounded-lg bg-orange-50 p-4 text-sm text-warning">
      You do not have permission to manage the team.
    </p>

    <template v-else>
      <p v-if="notice" class="mb-3 rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
      <p v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

      <div class="mb-4 flex gap-2 border-b border-gray-200">
        <button
          v-for="t in (['people', 'invitations'] as const)"
          :key="t"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium capitalize"
          :class="tab === t ? 'border-brand text-charcoal' : 'border-transparent text-gray-500 hover:text-charcoal'"
          @click="tab = t"
        >
          {{ t }}
        </button>
      </div>

      <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

      <!-- People -->
      <div v-else-if="tab === 'people'" class="card overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr>
              <th class="py-2">Name</th>
              <th class="py-2">Role</th>
              <th class="py-2">Contact</th>
              <th class="py-2">Projects</th>
              <th class="py-2">Status</th>
              <th v-if="isOwner" class="py-2">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="p in people" :key="p.id">
              <td class="py-3 font-medium">{{ p.fullName }}</td>
              <td class="py-3">{{ words(p.role) }}</td>
              <td class="py-3 text-gray-600">
                <div>{{ p.phone || (p.email ? '' : '-') }}</div>
                <div v-if="p.email" class="text-xs">{{ p.email }}</div>
              </td>
              <td class="py-3 text-gray-600">
                <span v-if="p.companyWideAccess" class="text-xs font-semibold text-brand">All projects</span>
                <span v-else>{{ p.projects.map((x: any) => x.name).join(', ') || '-' }}</span>
              </td>
              <td class="py-3">
                <span
                  class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  :class="p.isActive ? 'bg-green-100 text-success' : 'bg-gray-200 text-gray-600'"
                >
                  {{ p.isActive ? 'Active' : 'Inactive' }}
                </span>
              </td>
              <td v-if="isOwner" class="py-3">
                <div class="flex flex-wrap gap-2">
                  <button
                    v-if="p.role === 'ACCOUNTANT' && p.isActive"
                    class="btn-ghost"
                    @click="toggleWide(p)"
                  >
                    {{ p.companyWideAccess ? 'Limit to projects' : 'Give all projects' }}
                  </button>
                  <button
                    v-if="p.id !== auth.user?.id"
                    class="btn-ghost"
                    :class="p.isActive ? 'text-danger' : ''"
                    @click="toggleActive(p)"
                  >
                    {{ p.isActive ? 'Deactivate' : 'Reactivate' }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Invitations -->
      <div v-else class="card overflow-x-auto">
        <EmptyState
          v-if="invites.length === 0"
          title="No invitations"
          text="Invite someone to give them a code to join."
        />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr>
              <th class="py-2">Role</th>
              <th class="py-2">Project</th>
              <th class="py-2">Uses</th>
              <th class="py-2">Expires</th>
              <th class="py-2">Status</th>
              <th class="py-2" />
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="i in invites" :key="i.id">
              <td class="py-3 font-medium">
                {{ words(i.role) }}
                <span v-if="i.clientName" class="block text-xs font-normal text-gray-500">{{ i.clientName }}</span>
              </td>
              <td class="py-3 text-gray-600">{{ i.projectName || 'Company level' }}</td>
              <td class="py-3">{{ i.usedCount }} / {{ i.maxUses }}</td>
              <td class="py-3 text-gray-600">{{ dateTime(i.expiresAt) }}</td>
              <td class="py-3">
                <StatusBadge :status="i.status" />
              </td>
              <td class="py-3 text-right">
                <button v-if="i.status === 'PENDING'" class="btn-ghost text-danger" @click="cancel(i.id)">
                  Cancel
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <InviteDialog :open="showInvite" @close="showInvite = false" @created="load" />
  </div>
</template>
