<script setup lang="ts">
const props = defineProps<{ projectId: string }>();

const { request } = useApi();
const { date } = useFormat();

const LOAD = `query($id: ID!) {
  projectMilestones(projectId: $id) { id name dueDate completedAt weight activityCount }
  projectWbs(projectId: $id) { id code name parent { id name } }
  projectActivities(projectId: $id) {
    id name startDate endDate progressPct status
    wbsNode { id name } milestone { id name }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const load = async () => {
  try {
    data.value = await request(LOAD, { id: props.projectId });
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

// ---------- Milestones ----------
const milestone = reactive({ name: '', dueDate: '' });
const addMilestone = () =>
  run(
    () =>
      request(
        `mutation($input: MilestoneInput!) { createProjectMilestone(input: $input) { id } }`,
        { input: { projectId: props.projectId, name: milestone.name, dueDate: milestone.dueDate || null } }
      ),
    'Milestone added.'
  ).then(() => Object.assign(milestone, { name: '', dueDate: '' }));

const toggleMilestone = (m: any) =>
  run(
    () =>
      request(
        `mutation($id: ID!, $done: Boolean!) { completeProjectMilestone(id: $id, done: $done) { id } }`,
        { id: m.id, done: !m.completedAt }
      ),
    'Milestone updated.'
  );

// ---------- WBS ----------
const wbs = reactive({ code: '', name: '', parentId: '' });
const addWbs = () =>
  run(
    () =>
      request(
        `mutation($input: WbsNodeInput!) { createWbsNode(input: $input) { id } }`,
        { input: { projectId: props.projectId, code: wbs.code, name: wbs.name, parentId: wbs.parentId || null } }
      ),
    'WBS node added.'
  ).then(() => Object.assign(wbs, { code: '', name: '', parentId: '' }));

// ---------- Activities ----------
const activity = reactive({
  name: '',
  startDate: '',
  endDate: '',
  wbsNodeId: '',
  milestoneId: '',
});
const addActivity = () =>
  run(
    () =>
      request(
        `mutation($input: ProjectActivityInput!) { createProjectActivity(input: $input) { id } }`,
        {
          input: {
            projectId: props.projectId,
            name: activity.name,
            startDate: activity.startDate || null,
            endDate: activity.endDate || null,
            wbsNodeId: activity.wbsNodeId || null,
            milestoneId: activity.milestoneId || null,
          },
        }
      ),
    'Activity added.'
  ).then(() => Object.assign(activity, { name: '', startDate: '', endDate: '', wbsNodeId: '', milestoneId: '' }));

const saveProgress = (a: any) =>
  run(
    () =>
      request(
        `mutation($id: ID!, $input: ProjectActivityUpdateInput!) {
          updateProjectActivity(id: $id, input: $input) { id }
        }`,
        { id: a.id, input: { progressPct: Number(a.progressPct), status: a.status } }
      ),
    'Progress saved.'
  );
</script>

<template>
  <div class="space-y-4">
    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <!-- Milestones -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Milestones</h2>
        <EmptyState v-if="data.projectMilestones.length === 0" title="No milestones yet" />
        <ul v-else class="divide-y divide-gray-100 text-sm">
          <li v-for="m in data.projectMilestones" :key="m.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <span :class="m.completedAt ? 'text-gray-500 line-through' : ''">
              {{ m.name }}
              <span class="text-xs text-gray-500">· {{ m.dueDate ? date(m.dueDate) : 'no date' }} · {{ m.activityCount }} activities</span>
            </span>
            <button class="btn-ghost" @click="toggleMilestone(m)">{{ m.completedAt ? 'Reopen' : 'Complete' }}</button>
          </li>
        </ul>
        <form class="mt-3 flex flex-wrap items-end gap-2" @submit.prevent="addMilestone">
          <div class="min-w-48 flex-1"><label class="label">Name</label><input v-model="milestone.name" class="input" required /></div>
          <div><label class="label">Due</label><input v-model="milestone.dueDate" class="input" type="date" /></div>
          <button class="btn-primary">Add milestone</button>
        </form>
      </div>

      <!-- WBS -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Work breakdown</h2>
        <EmptyState v-if="data.projectWbs.length === 0" title="No WBS yet" />
        <ul v-else class="divide-y divide-gray-100 text-sm">
          <li v-for="w in data.projectWbs" :key="w.id" class="flex items-center gap-3 py-2">
            <span class="font-mono text-xs text-gray-500">{{ w.code }}</span>
            <span class="font-medium">{{ w.name }}</span>
            <span v-if="w.parent" class="text-xs text-gray-500">under {{ w.parent.name }}</span>
          </li>
        </ul>
        <form class="mt-3 flex flex-wrap items-end gap-2" @submit.prevent="addWbs">
          <div><label class="label">Code</label><input v-model="wbs.code" class="input w-24" placeholder="1.2" required /></div>
          <div class="min-w-48 flex-1"><label class="label">Name</label><input v-model="wbs.name" class="input" required /></div>
          <div>
            <label class="label">Parent</label>
            <select v-model="wbs.parentId" class="input">
              <option value="">None</option>
              <option v-for="w in data.projectWbs" :key="w.id" :value="w.id">{{ w.code }} {{ w.name }}</option>
            </select>
          </div>
          <button class="btn-primary">Add node</button>
        </form>
      </div>

      <!-- Activities -->
      <div class="card overflow-x-auto">
        <h2 class="mb-3 font-semibold">Activities</h2>
        <EmptyState v-if="data.projectActivities.length === 0" title="No activities yet" />
        <table v-else class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Activity</th><th class="py-2">Dates</th><th class="py-2">WBS</th><th class="py-2">Milestone</th><th class="py-2">Progress</th><th class="py-2">Status</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="a in data.projectActivities" :key="a.id">
              <td class="py-2 font-medium">{{ a.name }}</td>
              <td class="py-2 text-xs text-gray-600">{{ a.startDate || '-' }} → {{ a.endDate || '-' }}</td>
              <td class="py-2">{{ a.wbsNode?.name || '-' }}</td>
              <td class="py-2">{{ a.milestone?.name || '-' }}</td>
              <td class="py-2">
                <input v-model.number="a.progressPct" class="input w-20" type="number" min="0" max="100" />
              </td>
              <td class="py-2">
                <select v-model="a.status" class="input w-36">
                  <option v-for="x in ['NOT_STARTED', 'IN_PROGRESS', 'DONE', 'DELAYED']" :key="x" :value="x">{{ x.replace('_', ' ') }}</option>
                </select>
              </td>
              <td class="py-2 text-right"><button class="btn-ghost" @click="saveProgress(a)">Save</button></td>
            </tr>
          </tbody>
        </table>

        <form class="mt-3 grid gap-3 sm:grid-cols-3" @submit.prevent="addActivity">
          <div class="sm:col-span-3"><label class="label">Name</label><input v-model="activity.name" class="input" required /></div>
          <div><label class="label">Start</label><input v-model="activity.startDate" class="input" type="date" /></div>
          <div><label class="label">End</label><input v-model="activity.endDate" class="input" type="date" /></div>
          <div>
            <label class="label">WBS</label>
            <select v-model="activity.wbsNodeId" class="input">
              <option value="">None</option>
              <option v-for="w in data.projectWbs" :key="w.id" :value="w.id">{{ w.code }} {{ w.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Milestone</label>
            <select v-model="activity.milestoneId" class="input">
              <option value="">None</option>
              <option v-for="m in data.projectMilestones" :key="m.id" :value="m.id">{{ m.name }}</option>
            </select>
          </div>
          <div class="sm:col-span-3 flex justify-end"><button class="btn-primary">Add activity</button></div>
        </form>
      </div>
    </template>
  </div>
</template>
