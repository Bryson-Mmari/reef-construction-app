<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, dateTime } = useFormat();
const auth = useAuthStore();

const MINE = `query {
  myApprovalTasks {
    id entityType amount currency status currentStep createdAt
    workflow { code name }
    requestedBy { id firstName lastName }
  }
}`;

const PENDING = `query {
  approvalRequests(status: PENDING, take: 100) {
    id entityType amount currency status currentStep createdAt
    workflow { code name }
    requestedBy { id firstName lastName }
  }
}`;

const mine = ref<any[]>([]);
const pending = ref<any[]>([]);
const loading = ref(true);
const error = ref('');

const load = async () => {
  try {
    const [m, p] = await Promise.all([request(MINE), request(PENDING)]);
    mine.value = m.myApprovalTasks;
    pending.value = p.approvalRequests;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const dlg = reactive({
  open: false,
  id: '',
  title: '',
  approve: true,
  note: '',
  busy: false,
  error: '',
});

const ask = (r: any, approve: boolean) =>
  Object.assign(dlg, {
    open: true,
    id: r.id,
    title: `${approve ? 'Approve' : 'Reject'} ${r.workflow.name} (${r.entityType})`,
    approve,
    note: '',
    busy: false,
    error: '',
  });

const submit = async () => {
  dlg.error = '';
  if (!dlg.approve && dlg.note.trim().length < 3) {
    dlg.error = 'Write a reason for rejecting.';
    return;
  }
  dlg.busy = true;
  try {
    await request(
      `mutation($input: DecideApprovalInput!) {
        decideApproval(input: $input) { id status }
      }`,
      { input: { requestId: dlg.id, approve: dlg.approve, note: dlg.note.trim() || null } }
    );
    dlg.open = false;
    await load();
  } catch (e: any) {
    dlg.error = e.message;
  } finally {
    dlg.busy = false;
  }
};

const nameOf = (u: any) => [u.firstName, u.lastName].filter(Boolean).join(' ');
const isManager = computed(() => auth.canManage);
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Approvals</h1>
      <p class="text-sm text-gray-600">Documents waiting for a decision, newest rules applied.</p>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else>
      <div class="card">
        <h2 class="mb-3 font-semibold">Waiting for me ({{ mine.length }})</h2>
        <EmptyState
          v-if="mine.length === 0"
          title="Nothing to approve"
          text="When a document reaches a step assigned to you, it appears here."
        />
        <ul v-else class="divide-y divide-gray-100 text-sm">
          <li v-for="r in mine" :key="r.id" class="flex flex-wrap items-center gap-3 py-3">
            <div class="min-w-0 flex-1">
              <p class="font-medium">{{ r.workflow.name }} <span class="text-xs text-gray-500">({{ r.workflow.code }})</span></p>
              <p class="text-xs text-gray-500">
                {{ r.entityType }} · {{ nameOf(r.requestedBy) }} · step {{ r.currentStep }} ·
                {{ dateTime(r.createdAt) }}
              </p>
            </div>
            <span class="font-semibold">{{ money(r.amount, r.currency) }}</span>
            <div class="flex gap-2">
              <button class="btn-ghost" @click="ask(r, false)">Reject</button>
              <button class="btn-primary" @click="ask(r, true)">Approve</button>
            </div>
          </li>
        </ul>
      </div>

      <div v-if="isManager" class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">All pending ({{ pending.length }})</h2>
        <EmptyState v-if="pending.length === 0" title="No pending requests" />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr>
              <th class="py-2">Workflow</th>
              <th class="py-2">Document</th>
              <th class="py-2">Asked by</th>
              <th class="py-2 text-right">Amount</th>
              <th class="py-2 text-right">Step</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in pending" :key="r.id">
              <td class="py-2 font-medium">{{ r.workflow.name }}</td>
              <td class="py-2">{{ r.entityType }}</td>
              <td class="py-2">{{ nameOf(r.requestedBy) }}</td>
              <td class="py-2 text-right">{{ money(r.amount, r.currency) }}</td>
              <td class="py-2 text-right">{{ r.currentStep }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <FormDialog
      :open="dlg.open"
      :title="dlg.title"
      :submit-label="dlg.approve ? 'Approve' : 'Reject'"
      :busy="dlg.busy"
      :error="dlg.error"
      @submit="submit"
      @close="dlg.open = false"
    >
      <p class="text-sm text-gray-600">
        {{ dlg.approve
          ? 'The request moves to the next step, or is fully approved.'
          : 'The request is closed as rejected and the requester is told why.' }}
      </p>
      <div>
        <label class="label">{{ dlg.approve ? 'Note (optional)' : 'Reason' }}</label>
        <textarea v-model="dlg.note" class="input" rows="3" />
      </div>
    </FormDialog>
  </div>
</template>
