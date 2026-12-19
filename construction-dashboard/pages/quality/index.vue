<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { date } = useFormat();
const auth = useAuthStore();
const canWrite = computed(() => ['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? ''));

const projectId = ref('');
const tab = ref<'checklists' | 'inspections' | 'ncrs' | 'actions'>('inspections');

const LOAD = `query($projectId: ID) {
  projects(take: 100) { id name }
  qualityChecklists(take: 100) { id title items { id question weight } }
  qualityInspections(projectId: $projectId, take: 100) {
    id number status score performedAt notes
    project { name }
    checklist { title items { id question } }
  }
  qualityNcrs(projectId: $projectId, take: 100) {
    id number title severity status dueAt closeNote
    project { name }
    actions { id description status }
  }
  correctiveActions(take: 100) { id sourceType sourceId description status dueAt }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const load = async () => {
  try {
    data.value = await request(LOAD, { projectId: projectId.value || null });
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

// ---------- Checklist ----------
const checklist = reactive({ title: '', items: [{ question: '', weight: 1 }] });
const createChecklist = () =>
  run(
    () =>
      request(
        `mutation($input: QualityChecklistInput!) { createQualityChecklist(input: $input) { id } }`,
        { input: { title: checklist.title, items: checklist.items.filter((i) => i.question.trim()) } }
      ),
    'Checklist created.'
  ).then(() => Object.assign(checklist, { title: '', items: [{ question: '', weight: 1 }] }));

// ---------- Inspection ----------
const inspectReq = reactive({ projectId: '', checklistId: '' });
const requestInspection = () =>
  run(
    () =>
      request(
        `mutation($input: InspectionRequestInput!) { requestInspection(input: $input) { id } }`,
        { input: { projectId: inspectReq.projectId, checklistId: inspectReq.checklistId } }
      ),
    'Inspection requested.'
  );

const perform = reactive({
  open: false,
  id: '',
  notes: '',
  rows: [] as { itemId: string; question: string; passed: boolean; note: string }[],
});
const askPerform = (i: any) =>
  Object.assign(perform, {
    open: true,
    id: i.id,
    notes: '',
    rows: i.checklist.items.map((x: any) => ({ itemId: x.id, question: x.question, passed: true, note: '' })),
  });
const savePerform = () =>
  run(
    () =>
      request(
        `mutation($input: PerformInspectionInput!) { performInspection(input: $input) { id } }`,
        {
          input: {
            id: perform.id,
            notes: perform.notes || null,
            answers: perform.rows.map((r) => ({ itemId: r.itemId, passed: r.passed, note: r.note || null })),
          },
        }
      ),
    'Inspection saved.'
  ).then(() => (perform.open = false));

// ---------- NCR ----------
const ncr = reactive({ projectId: '', title: '', description: '', severity: 'MEDIUM' });
const raiseNcr = () =>
  run(
    () =>
      request(
        `mutation($input: NcrInput!) { raiseNcr(input: $input) { id } }`,
        {
          input: {
            projectId: ncr.projectId,
            title: ncr.title,
            description: ncr.description,
            severity: ncr.severity,
          },
        }
      ),
    'NCR raised.'
  ).then(() => Object.assign(ncr, { title: '', description: '', severity: 'MEDIUM' }));

const closeNcr = (id: string) => {
  const note = prompt('How was it closed?');
  if (!note) return;
  run(
    () => request(`mutation($input: CloseNcrInput!) { closeNcr(input: $input) { id } }`, { input: { id, note } }),
    'NCR closed.'
  );
};

// ---------- Action ----------
const action = reactive({ open: false, sourceType: 'NCR', sourceId: '', description: '', dueAt: '' });
const addAction = (sourceType: string, sourceId: string) =>
  Object.assign(action, { open: true, sourceType, sourceId, description: '', dueAt: '' });
const saveAction = () =>
  run(
    () =>
      request(
        `mutation($input: CorrectiveActionInput!) { addCorrectiveAction(input: $input) { id } }`,
        {
          input: {
            sourceType: action.sourceType,
            sourceId: action.sourceId,
            description: action.description,
            dueAt: action.dueAt || null,
          },
        }
      ),
    'Action added.'
  ).then(() => (action.open = false));

const completeAction = (id: string) => {
  const note = prompt('What was done? (optional)') || null;
  run(
    () => request(`mutation($input: CompleteActionInput!) { completeCorrectiveAction(input: $input) { id } }`, { input: { id, note } }),
    'Action completed.'
  );
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Quality</h1>
      <p class="text-sm text-gray-600">Checklists, inspections, non-conformance and corrective actions.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="flex flex-wrap items-end gap-3">
        <div>
          <label class="label">Project filter</label>
          <select v-model="projectId" class="input w-64" @change="load">
            <option value="">All projects</option>
            <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </div>
      </div>

      <div class="flex flex-wrap gap-2 border-b border-gray-200">
        <button
          v-for="t in [
            { key: 'inspections', label: 'Inspections' },
            { key: 'checklists', label: 'Checklists' },
            { key: 'ncrs', label: 'NCRs' },
            { key: 'actions', label: 'Actions' },
          ]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Inspections -->
      <template v-if="tab === 'inspections'">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Number</th><th class="py-2">Project</th><th class="py-2">Checklist</th><th class="py-2">Status</th><th class="py-2 text-right">Score</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="i in data.qualityInspections" :key="i.id">
                <td class="py-2 font-medium">{{ i.number }}</td>
                <td class="py-2">{{ i.project.name }}</td>
                <td class="py-2">{{ i.checklist.title }}</td>
                <td class="py-2"><StatusBadge :status="i.status" /></td>
                <td class="py-2 text-right">{{ i.score ?? '-' }}</td>
                <td class="py-2 text-right">
                  <button v-if="canWrite && i.status === 'REQUESTED'" class="btn-ghost" @click="askPerform(i)">Perform</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card flex flex-wrap items-end gap-3" @submit.prevent="requestInspection">
          <div>
            <label class="label">Project</label>
            <select v-model="inspectReq.projectId" class="input" required>
              <option value="">Choose</option>
              <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Checklist</label>
            <select v-model="inspectReq.checklistId" class="input" required>
              <option value="">Choose</option>
              <option v-for="c in data.qualityChecklists" :key="c.id" :value="c.id">{{ c.title }}</option>
            </select>
          </div>
          <button class="btn-primary">Request inspection</button>
        </form>
      </template>

      <!-- Checklists -->
      <template v-else-if="tab === 'checklists'">
        <div class="card">
          <h2 class="mb-3 font-semibold">Checklists</h2>
          <ul class="divide-y divide-gray-100 text-sm">
            <li v-for="c in data.qualityChecklists" :key="c.id" class="py-2">
              <p class="font-medium">{{ c.title }}</p>
              <p class="text-xs text-gray-500">{{ c.items.length }} items · weights {{ c.items.map((i: any) => i.weight).join(', ') }}</p>
            </li>
            <li v-if="data.qualityChecklists.length === 0" class="py-2 text-gray-500">None yet.</li>
          </ul>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="createChecklist">
          <h2 class="font-semibold">New checklist</h2>
          <div><label class="label">Title</label><input v-model="checklist.title" class="input" required /></div>
          <div class="space-y-2">
            <div v-for="(i, idx) in checklist.items" :key="idx" class="grid items-end gap-2 sm:grid-cols-[1fr_100px_auto]">
              <div><label class="label">Question</label><input v-model="i.question" class="input" /></div>
              <div><label class="label">Weight</label><input v-model.number="i.weight" class="input" type="number" min="1" max="100" /></div>
              <button type="button" class="btn-ghost" @click="checklist.items.length > 1 && checklist.items.splice(idx, 1)">×</button>
            </div>
            <button type="button" class="btn-ghost" @click="checklist.items.push({ question: '', weight: 1 })">Add item</button>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Create checklist</button></div>
        </form>
      </template>

      <!-- NCRs -->
      <template v-else-if="tab === 'ncrs'">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Number</th><th class="py-2">Title</th><th class="py-2">Severity</th><th class="py-2">Status</th><th class="py-2">Actions</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="n in data.qualityNcrs" :key="n.id">
                <td class="py-2 font-medium">{{ n.number }}</td>
                <td class="py-2">{{ n.title }}<span v-if="n.closeNote" class="block text-xs text-gray-500">{{ n.closeNote }}</span></td>
                <td class="py-2"><StatusBadge :status="n.severity" /></td>
                <td class="py-2"><StatusBadge :status="n.status" /></td>
                <td class="py-2 text-xs">
                  {{ n.actions.filter((a: any) => a.status === 'OPEN').length }} open /
                  {{ n.actions.length }} total
                </td>
                <td class="py-2 text-right">
                  <template v-if="canWrite && n.status === 'OPEN'">
                    <button class="btn-ghost" @click="addAction('NCR', n.id)">Add action</button>
                    <button class="btn-primary ml-2" @click="closeNcr(n.id)">Close</button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="raiseNcr">
          <h2 class="font-semibold">Raise an NCR</h2>
          <div class="grid gap-3 sm:grid-cols-4">
            <div>
              <label class="label">Project</label>
              <select v-model="ncr.projectId" class="input" required>
                <option value="">Choose</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div class="sm:col-span-3"><label class="label">Title</label><input v-model="ncr.title" class="input" required /></div>
            <div class="sm:col-span-3"><label class="label">Description</label><input v-model="ncr.description" class="input" required /></div>
            <div>
              <label class="label">Severity</label>
              <select v-model="ncr.severity" class="input">
                <option v-for="s in ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']" :key="s" :value="s">{{ s }}</option>
              </select>
            </div>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Raise NCR</button></div>
        </form>
      </template>

      <!-- Actions -->
      <template v-else>
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Source</th><th class="py-2">Description</th><th class="py-2">Due</th><th class="py-2">Status</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="a in data.correctiveActions" :key="a.id">
                <td class="py-2">{{ a.sourceType }}</td>
                <td class="py-2">{{ a.description }}</td>
                <td class="py-2 text-xs text-gray-500">{{ a.dueAt ? date(a.dueAt) : '-' }}</td>
                <td class="py-2"><StatusBadge :status="a.status" /></td>
                <td class="py-2 text-right">
                  <button v-if="canWrite && a.status === 'OPEN'" class="btn-ghost" @click="completeAction(a.id)">Done</button>
                </td>
              </tr>
              <tr v-if="data.correctiveActions.length === 0"><td colspan="5" class="py-6 text-center text-gray-500">No actions yet.</td></tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>

    <!-- Perform inspection -->
    <FormDialog
      :open="perform.open"
      title="Inspection result"
      submit-label="Save result"
      @submit="savePerform"
      @close="perform.open = false"
    >
      <div v-for="r in perform.rows" :key="r.itemId" class="space-y-1 border-b border-gray-100 pb-2">
        <p class="text-sm font-medium">{{ r.question }}</p>
        <div class="flex items-center gap-3">
          <select v-model="r.passed" class="input w-32">
            <option :value="true">Pass</option>
            <option :value="false">Fail</option>
          </select>
          <input v-model="r.note" class="input flex-1" placeholder="Note (needed when failing)" />
        </div>
      </div>
      <div><label class="label">Notes</label><input v-model="perform.notes" class="input" /></div>
    </FormDialog>

    <!-- Add action -->
    <FormDialog
      :open="action.open"
      title="Add a corrective action"
      submit-label="Add action"
      @submit="saveAction"
      @close="action.open = false"
    >
      <div><label class="label">Description</label><input v-model="action.description" class="input" required /></div>
      <div><label class="label">Due</label><input v-model="action.dueAt" class="input" type="date" /></div>
    </FormDialog>
  </div>
</template>
