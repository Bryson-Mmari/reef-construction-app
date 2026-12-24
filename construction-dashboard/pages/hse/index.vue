<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { date } = useFormat();
const auth = useAuthStore();
const canWrite = computed(() => ['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? ''));

const projectId = ref('');
const tab = ref<'risks' | 'toolbox' | 'incidents' | 'safety' | 'ppe' | 'environment'>('incidents');

const LOAD = `query($projectId: ID) {
  projects(take: 100) { id name }
  hseRisks(projectId: $projectId, take: 100) {
    id title activity status hazards { id description likelihood severity residualScore }
  }
  hseToolboxTalks(projectId: $projectId, take: 100) {
    id date topic attendance { id name }
  }
  hseIncidents(projectId: $projectId, take: 100) {
    id number type severity occurredAt description status closeNote
    project { name }
    actions { id description status }
  }
  hseSafetyInspections(projectId: $projectId, take: 100) { id number title inspectedAt status notes answers { question passed note } inspectorName }
  hsePpeIssues(projectId: $projectId, take: 100) { id item quantity recipientName issuedAt expectedReturnAt returnedAt returnCondition status notes }
  hseEnvironmentReadings(projectId: $projectId, take: 100) { id category metric value unit measuredAt location notes recordedByName }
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

// ---------- Risk ----------
const risk = reactive({
  projectId: '',
  title: '',
  activity: '',
  hazards: [{ description: '', likelihood: 3, severity: 3, controls: '' }],
});
const createRisk = () =>
  run(
    () =>
      request(
        `mutation($input: HseRiskInput!) { createRiskAssessment(input: $input) { id } }`,
        { input: { ...risk, projectId: risk.projectId || null } }
      ),
    'Risk assessment saved.'
  ).then(() => Object.assign(risk, { title: '', activity: '', hazards: [{ description: '', likelihood: 3, severity: 3, controls: '' }] }));

const approveRisk = (id: string) =>
  run(() => request(`mutation($id: ID!) { approveRiskAssessment(id: $id) { id } }`, { id }), 'Risk assessment approved.');

// ---------- Toolbox ----------
const talk = reactive({ projectId: '', date: new Date().toISOString().slice(0, 10), topic: '', names: '' });
const recordTalk = () =>
  run(
    () =>
      request(
        `mutation($input: HseToolboxInput!) { recordToolboxTalk(input: $input) { id } }`,
        {
          input: {
            projectId: talk.projectId,
            date: talk.date,
            topic: talk.topic,
            attendees: talk.names
              .split(',')
              .map((n) => n.trim())
              .filter(Boolean)
              .map((name) => ({ name })),
          },
        }
      ),
    'Toolbox talk recorded.'
  ).then(() => Object.assign(talk, { topic: '', names: '' }));

// ---------- Incident ----------
const incident = reactive({
  projectId: '',
  type: 'NEAR_MISS',
  severity: 'MINOR',
  occurredAt: new Date().toISOString().slice(0, 10),
  description: '',
});
const report = () =>
  run(
    () =>
      request(
        `mutation($input: HseIncidentInput!) { reportIncident(input: $input) { id } }`,
        { input: incident }
      ),
    'Incident reported.'
  ).then(() => Object.assign(incident, { description: '' }));

const investigate = (id: string) =>
  run(() => request(`mutation($id: ID!) { investigateIncident(id: $id) { id } }`, { id }), 'Investigation started.');

const close = (id: string) => {
  const note = prompt('How was it resolved?');
  if (!note) return;
  run(
    () => request(`mutation($input: CloseIncidentInput!) { closeIncident(input: $input) { id } }`, { input: { id, note } }),
    'Incident closed.'
  );
};

const addAction = (sourceId: string) => {
  const description = prompt('What must be done?');
  if (!description) return;
  run(
    () =>
      request(
        `mutation($input: CorrectiveActionInput!) { addCorrectiveAction(input: $input) { id } }`,
        { input: { sourceType: 'INCIDENT', sourceId, description } }
      ),
    'Action added.'
  );
};

const doneAction = (id: string) =>
  run(
    () =>
      request(
        `mutation($input: CompleteActionInput!) { completeCorrectiveAction(input: $input) { id } }`,
        { input: { id } }
      ),
    'Action completed.'
  );

// ---------- Safety inspection ----------
const safety = reactive({
  projectId: '', title: '', inspectedAt: new Date().toISOString().slice(0, 10), notes: '',
  answers: [{ question: 'Work area access is clear', passed: true, note: '' }],
});
const recordSafety = () => run(
  () => request(`mutation($input: HseSafetyInspectionInput!) { recordHseSafetyInspection(input: $input) { id } }`, { input: safety }),
  'Safety inspection recorded.',
).then(() => Object.assign(safety, { title: '', notes: '', answers: [{ question: '', passed: true, note: '' }] }));

// ---------- PPE issue and return ----------
const ppe = reactive({ projectId: '', item: '', quantity: 1, recipientName: '', issuedAt: new Date().toISOString().slice(0, 10), expectedReturnAt: '', notes: '' });
const issuePpe = () => run(
  () => request(`mutation($input: HsePpeIssueInput!) { issuePpe(input: $input) { id } }`, { input: { ...ppe, expectedReturnAt: ppe.expectedReturnAt || null } }),
  'PPE issue recorded.',
).then(() => Object.assign(ppe, { item: '', quantity: 1, recipientName: '', expectedReturnAt: '', notes: '' }));
const returnPpe = (id: string) => {
  const returnCondition = prompt('Describe the condition of the returned PPE');
  if (!returnCondition?.trim()) return;
  run(() => request(`mutation($input: HsePpeReturnInput!) { returnPpe(input: $input) { id } }`, { input: { id, returnCondition } }), 'PPE return recorded.');
};

// ---------- Environmental observation ----------
const environment = reactive({ projectId: '', category: 'OTHER', metric: '', value: '', unit: '', measuredAt: new Date().toISOString().slice(0, 10), location: '', notes: '' });
const recordEnvironment = () => run(
  () => request(`mutation($input: HseEnvironmentReadingInput!) { recordEnvironmentalMonitoring(input: $input) { id } }`, { input: { ...environment, unit: environment.unit || null, location: environment.location || null, notes: environment.notes || null } }),
  'Environmental observation recorded.',
).then(() => Object.assign(environment, { metric: '', value: '', unit: '', location: '', notes: '' }));
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Health, safety and environment</h1>
      <p class="text-sm text-gray-600">Risks, inspections, PPE, environmental observations, toolbox talks and incidents.</p>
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

      <div class="flex gap-2 border-b border-gray-200">
        <button
          v-for="t in [{ key: 'incidents', label: 'Incidents' }, { key: 'risks', label: 'Risks' }, { key: 'safety', label: 'Safety inspections' }, { key: 'ppe', label: 'PPE' }, { key: 'environment', label: 'Environment' }, { key: 'toolbox', label: 'Toolbox talks' }]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Incidents -->
      <template v-if="tab === 'incidents'">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Number</th><th class="py-2">What</th><th class="py-2">Severity</th><th class="py-2">Status</th><th class="py-2">Actions</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="i in data.hseIncidents" :key="i.id">
                <td class="py-2 font-medium">{{ i.number }}</td>
                <td class="py-2">
                  {{ i.type.replace('_', ' ') }}
                  <span class="block text-xs text-gray-500">{{ i.description }}</span>
                  <span v-if="i.closeNote" class="block text-xs text-success">{{ i.closeNote }}</span>
                </td>
                <td class="py-2"><StatusBadge :status="i.severity" /></td>
                <td class="py-2"><StatusBadge :status="i.status" /></td>
                <td class="py-2 text-xs">
                  <p v-for="a in i.actions" :key="a.id" class="flex items-center gap-2">
                    <span :class="a.status === 'DONE' ? 'text-success line-through' : ''">{{ a.description }}</span>
                    <button v-if="canWrite && a.status === 'OPEN'" class="underline" @click="doneAction(a.id)">done</button>
                  </p>
                  <span v-if="i.actions.length === 0" class="text-gray-500">none</span>
                </td>
                <td class="py-2 text-right">
                  <template v-if="canWrite && i.status !== 'CLOSED'">
                    <button class="btn-ghost" @click="addAction(i.id)">Action</button>
                    <button v-if="i.status === 'OPEN'" class="btn-ghost ml-2" @click="investigate(i.id)">Investigate</button>
                    <button class="btn-primary ml-2" @click="close(i.id)">Close</button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="report">
          <h2 class="font-semibold">Report an incident</h2>
          <div class="grid gap-3 sm:grid-cols-4">
            <div>
              <label class="label">Project</label>
              <select v-model="incident.projectId" class="input" required>
                <option value="">Choose</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div>
              <label class="label">Type</label>
              <select v-model="incident.type" class="input">
                <option v-for="t in ['NEAR_MISS', 'INJURY', 'PROPERTY', 'ENVIRONMENT']" :key="t" :value="t">{{ t.replace('_', ' ') }}</option>
              </select>
            </div>
            <div>
              <label class="label">Severity</label>
              <select v-model="incident.severity" class="input">
                <option v-for="t in ['MINOR', 'MODERATE', 'SERIOUS', 'FATAL']" :key="t" :value="t">{{ t }}</option>
              </select>
            </div>
            <div><label class="label">Date</label><input v-model="incident.occurredAt" class="input" type="date" required /></div>
            <div class="sm:col-span-4"><label class="label">What happened</label><input v-model="incident.description" class="input" required /></div>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Report</button></div>
        </form>
      </template>

      <!-- Risks -->
      <template v-else-if="tab === 'risks'">
        <div class="card">
          <h2 class="mb-3 font-semibold">Risk assessments</h2>
          <ul class="divide-y divide-gray-100 text-sm">
            <li v-for="r in data.hseRisks" :key="r.id" class="py-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="font-medium">{{ r.title }} <span class="text-xs text-gray-500">{{ r.activity }}</span></p>
                  <p class="text-xs text-gray-500">
                    {{ r.hazards.map((h: any) => `${h.description} (${h.residualScore})`).join(' · ') }}
                  </p>
                </div>
                <div class="flex items-center gap-2">
                  <StatusBadge :status="r.status" />
                  <button v-if="canWrite && r.status === 'DRAFT'" class="btn-ghost" @click="approveRisk(r.id)">Approve</button>
                </div>
              </div>
            </li>
            <li v-if="data.hseRisks.length === 0" class="py-2 text-gray-500">None yet.</li>
          </ul>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="createRisk">
          <h2 class="font-semibold">New risk assessment</h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label class="label">Project</label>
              <select v-model="risk.projectId" class="input">
                <option value="">Company-wide</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div><label class="label">Title</label><input v-model="risk.title" class="input" required /></div>
            <div><label class="label">Activity</label><input v-model="risk.activity" class="input" /></div>
          </div>

          <div class="space-y-2">
            <div v-for="(h, i) in risk.hazards" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_90px_90px_1fr_auto]">
              <div><label class="label">Hazard</label><input v-model="h.description" class="input" /></div>
              <div><label class="label">Likelihood</label><input v-model.number="h.likelihood" class="input" type="number" min="1" max="5" /></div>
              <div><label class="label">Severity</label><input v-model.number="h.severity" class="input" type="number" min="1" max="5" /></div>
              <div><label class="label">Controls</label><input v-model="h.controls" class="input" /></div>
              <button type="button" class="btn-ghost" @click="risk.hazards.length > 1 && risk.hazards.splice(i, 1)">×</button>
            </div>
            <button type="button" class="btn-ghost" @click="risk.hazards.push({ description: '', likelihood: 3, severity: 3, controls: '' })">Add hazard</button>
          </div>

          <div class="flex justify-end"><button class="btn-primary">Save assessment</button></div>
        </form>
      </template>

      <!-- Safety inspections -->
      <template v-else-if="tab === 'safety'">
        <div class="card overflow-x-auto">
          <h2 class="mb-3 font-semibold">Safety inspection history</h2>
          <table class="min-w-full text-sm"><thead class="text-left text-xs uppercase text-gray-500"><tr><th class="py-2">Number</th><th class="py-2">Inspection</th><th class="py-2">Result</th><th class="py-2">Inspector</th></tr></thead>
            <tbody class="divide-y divide-gray-100"><tr v-for="i in data.hseSafetyInspections" :key="i.id"><td class="py-2">{{ i.number }}</td><td class="py-2"><strong>{{ i.title }}</strong><ul class="text-xs text-gray-600"><li v-for="a in i.answers" :key="a.question">{{ a.passed ? '✓' : 'Needs action' }} · {{ a.question }}<span v-if="a.note"> — {{ a.note }}</span></li></ul></td><td class="py-2"><StatusBadge :status="i.status" /></td><td class="py-2">{{ i.inspectorName }}</td></tr><tr v-if="data.hseSafetyInspections.length === 0"><td colspan="4" class="py-3 text-gray-500">No inspections recorded.</td></tr></tbody>
          </table>
        </div>
        <form v-if="canWrite" class="card space-y-3" @submit.prevent="recordSafety">
          <h2 class="font-semibold">Record a safety inspection</h2>
          <div class="grid gap-3 sm:grid-cols-3"><label><span class="label">Project</span><select v-model="safety.projectId" class="input" required><option value="">Choose</option><option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option></select></label><label><span class="label">Inspection title</span><input v-model="safety.title" class="input" required /></label><label><span class="label">Date</span><input v-model="safety.inspectedAt" class="input" type="date" required /></label></div>
          <div v-for="(a, i) in safety.answers" :key="i" class="grid items-end gap-2 sm:grid-cols-[1fr_130px_1fr_auto]"><label><span class="label">Check</span><input v-model="a.question" class="input" required /></label><label class="flex items-center gap-2 pb-2"><input v-model="a.passed" type="checkbox" /> Pass</label><label><span class="label">Note</span><input v-model="a.note" class="input" /></label><button type="button" class="btn-ghost" @click="safety.answers.length > 1 && safety.answers.splice(i, 1)">Remove</button></div>
          <button type="button" class="btn-ghost" @click="safety.answers.push({ question: '', passed: true, note: '' })">Add check</button>
          <label><span class="label">Inspection notes</span><textarea v-model="safety.notes" class="input" /></label><div class="flex justify-end"><button class="btn-primary">Save inspection</button></div>
        </form>
      </template>

      <!-- PPE -->
      <template v-else-if="tab === 'ppe'">
        <div class="card overflow-x-auto"><h2 class="mb-3 font-semibold">PPE issue register</h2><table class="min-w-full text-sm"><thead class="text-left text-xs uppercase text-gray-500"><tr><th class="py-2">Item</th><th class="py-2">Recipient</th><th class="py-2">Qty</th><th class="py-2">Issued / expected return</th><th class="py-2">Status</th><th /></tr></thead><tbody class="divide-y divide-gray-100"><tr v-for="i in data.hsePpeIssues" :key="i.id"><td class="py-2">{{ i.item }}</td><td class="py-2">{{ i.recipientName }}</td><td class="py-2">{{ i.quantity }}</td><td class="py-2">{{ i.issuedAt }}<span v-if="i.expectedReturnAt"> / {{ i.expectedReturnAt }}</span></td><td class="py-2"><StatusBadge :status="i.status" /></td><td class="py-2 text-right"><button v-if="canWrite && i.status === 'ISSUED'" class="btn-ghost" @click="returnPpe(i.id)">Record return</button><span v-if="i.returnCondition" class="text-xs text-gray-500">{{ i.returnCondition }}</span></td></tr><tr v-if="data.hsePpeIssues.length === 0"><td colspan="6" class="py-3 text-gray-500">No PPE issue records.</td></tr></tbody></table></div>
        <form v-if="canWrite" class="card space-y-3" @submit.prevent="issuePpe"><h2 class="font-semibold">Issue PPE</h2><div class="grid gap-3 sm:grid-cols-3"><label><span class="label">Project</span><select v-model="ppe.projectId" class="input" required><option value="">Choose</option><option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option></select></label><label><span class="label">Item</span><input v-model="ppe.item" class="input" required /></label><label><span class="label">Recipient</span><input v-model="ppe.recipientName" class="input" required /></label><label><span class="label">Quantity</span><input v-model.number="ppe.quantity" class="input" type="number" min="1" required /></label><label><span class="label">Issued</span><input v-model="ppe.issuedAt" class="input" type="date" required /></label><label><span class="label">Expected return (optional)</span><input v-model="ppe.expectedReturnAt" class="input" type="date" /></label></div><label><span class="label">Notes</span><input v-model="ppe.notes" class="input" /></label><div class="flex justify-end"><button class="btn-primary">Record issue</button></div></form>
      </template>

      <!-- Environmental monitoring -->
      <template v-else-if="tab === 'environment'">
        <div class="card overflow-x-auto"><h2 class="mb-3 font-semibold">Environmental observations</h2><p class="mb-3 text-xs text-gray-500">Values are recorded as observed; the system does not apply unverified legal thresholds.</p><table class="min-w-full text-sm"><thead class="text-left text-xs uppercase text-gray-500"><tr><th class="py-2">Date</th><th class="py-2">Category / metric</th><th class="py-2">Value</th><th class="py-2">Location</th><th class="py-2">Recorded by</th></tr></thead><tbody class="divide-y divide-gray-100"><tr v-for="r in data.hseEnvironmentReadings" :key="r.id"><td class="py-2">{{ r.measuredAt }}</td><td class="py-2">{{ r.category }} · {{ r.metric }}</td><td class="py-2">{{ r.value }} {{ r.unit }}</td><td class="py-2">{{ r.location || '—' }}</td><td class="py-2">{{ r.recordedByName }}</td></tr><tr v-if="data.hseEnvironmentReadings.length === 0"><td colspan="5" class="py-3 text-gray-500">No environmental observations.</td></tr></tbody></table></div>
        <form v-if="canWrite" class="card space-y-3" @submit.prevent="recordEnvironment"><h2 class="font-semibold">Record an environmental observation</h2><div class="grid gap-3 sm:grid-cols-3"><label><span class="label">Project</span><select v-model="environment.projectId" class="input" required><option value="">Choose</option><option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option></select></label><label><span class="label">Category</span><select v-model="environment.category" class="input"><option v-for="c in ['AIR','WATER','NOISE','WASTE','OTHER']" :key="c">{{ c }}</option></select></label><label><span class="label">Metric</span><input v-model="environment.metric" class="input" required /></label><label><span class="label">Value</span><input v-model="environment.value" class="input" required /></label><label><span class="label">Unit</span><input v-model="environment.unit" class="input" /></label><label><span class="label">Measured at</span><input v-model="environment.measuredAt" class="input" type="date" required /></label><label><span class="label">Location</span><input v-model="environment.location" class="input" /></label></div><label><span class="label">Notes</span><textarea v-model="environment.notes" class="input" /></label><div class="flex justify-end"><button class="btn-primary">Save observation</button></div></form>
      </template>

      <!-- Toolbox -->
      <template v-else>
        <div class="card">
          <h2 class="mb-3 font-semibold">Toolbox talks</h2>
          <ul class="divide-y divide-gray-100 text-sm">
            <li v-for="t in data.hseToolboxTalks" :key="t.id" class="py-2">
              <p class="font-medium">{{ t.topic }} <span class="text-xs text-gray-500">{{ date(t.date) }}</span></p>
              <p class="text-xs text-gray-500">{{ t.attendance.length }} attended: {{ t.attendance.map((a: any) => a.name).join(', ') }}</p>
            </li>
            <li v-if="data.hseToolboxTalks.length === 0" class="py-2 text-gray-500">None yet.</li>
          </ul>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="recordTalk">
          <h2 class="font-semibold">Record a toolbox talk</h2>
          <div class="grid gap-3 sm:grid-cols-4">
            <div>
              <label class="label">Project</label>
              <select v-model="talk.projectId" class="input" required>
                <option value="">Choose</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div><label class="label">Date</label><input v-model="talk.date" class="input" type="date" required /></div>
            <div><label class="label">Topic</label><input v-model="talk.topic" class="input" required /></div>
            <div><label class="label">Attendees (comma separated)</label><input v-model="talk.names" class="input" required /></div>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Record</button></div>
        </form>
      </template>
    </template>
  </div>
</template>
