<script setup lang="ts">
const props = defineProps<{
  project: { id: string; phase: string };
  stages: any[];
  members: { id: string; role: string; user: { id: string; firstName?: string; lastName?: string; fullName?: string } }[];
}>();
const emit = defineEmits<{ (e: 'changed'): void }>();

const auth = useAuthStore();
const work = useWork();
const { words, date, fullName } = useFormat();

const canEditStages = computed(() => auth.canManage);
const canEditTasks = computed(() => ['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? ''));
const tasksAllowed = computed(() => ['CONSTRUCTION', 'HANDOVER'].includes(props.project.phase));

// Only people who can do the work may be chosen as assignees.
const assignable = computed(() =>
  props.members.filter((m) => ['WORKER', 'SUPERVISOR', 'ENGINEER'].includes(m.role))
);

const nameOf = (u: any) => fullName(u) || 'Unknown';

// ---------- Stage dialog ----------
const stageDialog = reactive({ open: false, id: '', name: '', busy: false, error: '' });

const openStage = (s?: any) => {
  Object.assign(stageDialog, { open: true, id: s?.id ?? '', name: s?.name ?? '', busy: false, error: '' });
};

const saveStage = async () => {
  stageDialog.busy = true;
  stageDialog.error = '';
  try {
    if (stageDialog.id) await work.updateStage(stageDialog.id, { name: stageDialog.name.trim() });
    else await work.createStage({ projectId: props.project.id, name: stageDialog.name.trim() });
    stageDialog.open = false;
    emit('changed');
  } catch (e: any) {
    stageDialog.error = e.message;
  } finally {
    stageDialog.busy = false;
  }
};

// ---------- Task dialog ----------
const taskDialog = reactive({
  open: false,
  stageId: '',
  stageName: '',
  title: '',
  description: '',
  assigneeId: '',
  priority: 2,
  dueDate: '',
  busy: false,
  error: '',
});

const openTask = (s: any) => {
  Object.assign(taskDialog, {
    open: true,
    stageId: s.id,
    stageName: s.name,
    title: '',
    description: '',
    assigneeId: '',
    priority: 2,
    dueDate: '',
    busy: false,
    error: '',
  });
};

const saveTask = async () => {
  taskDialog.busy = true;
  taskDialog.error = '';
  try {
    await work.createTask({
      stageId: taskDialog.stageId,
      title: taskDialog.title.trim(),
      description: taskDialog.description.trim() || null,
      assigneeId: taskDialog.assigneeId || null,
      priority: Number(taskDialog.priority),
      dueDate: taskDialog.dueDate ? new Date(taskDialog.dueDate).toISOString() : null,
    });
    taskDialog.open = false;
    emit('changed');
  } catch (e: any) {
    taskDialog.error = e.message;
  } finally {
    taskDialog.busy = false;
  }
};

// ---------- Quick actions ----------
const actionError = ref('');

const run = async (fn: () => Promise<unknown>) => {
  actionError.value = '';
  try {
    await fn();
    emit('changed');
  } catch (e: any) {
    actionError.value = e.message;
  }
};

const markStageDone = (s: any) => run(() => work.updateStage(s.id, { status: 'DONE' }));
const reopenStage = (s: any) => run(() => work.updateStage(s.id, { status: 'IN_PROGRESS' }));
const changeAssignee = (t: any, e: Event) =>
  run(() => work.assignTask(t.id, (e.target as HTMLSelectElement).value || null));
const changeStatus = (t: any, e: Event) =>
  run(() => work.setTaskStatus(t.id, (e.target as HTMLSelectElement).value));

const PRIORITY: Record<number, string> = { 1: 'High', 2: 'Normal', 3: 'Low' };
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between gap-3">
      <p v-if="!tasksAllowed" class="text-sm text-gray-500">
        Tasks can be added once the project reaches construction.
      </p>
      <span v-else />
      <button v-if="canEditStages" class="btn-primary" @click="openStage()">Add stage</button>
    </div>

    <p v-if="actionError" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ actionError }}</p>

    <EmptyState
      v-if="stages.length === 0"
      title="No stages yet"
      text="Add stages such as foundation, walls, roofing and finishing."
    >
      <button v-if="canEditStages" class="btn-primary" @click="openStage()">Add the first stage</button>
    </EmptyState>

    <div v-for="s in stages" :key="s.id" class="card">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-semibold">{{ s.position }}. {{ s.name }}</h3>
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <span class="text-gray-500">{{ s.doneCount }} of {{ s.taskCount }} done</span>
          <StatusBadge :status="s.status" />
          <template v-if="canEditTasks">
            <button v-if="s.status !== 'DONE'" class="btn-ghost" @click="markStageDone(s)">Mark done</button>
            <button v-else class="btn-ghost" @click="reopenStage(s)">Reopen</button>
          </template>
          <button v-if="canEditStages" class="btn-ghost" @click="openStage(s)">Rename</button>
          <button
            v-if="canEditTasks"
            class="btn-dark"
            :disabled="!tasksAllowed"
            :title="tasksAllowed ? '' : 'Available once construction starts'"
            @click="openTask(s)"
          >
            Add task
          </button>
        </div>
      </div>

      <p v-if="s.tasks.length === 0" class="mt-3 text-sm text-gray-500">No tasks in this stage yet.</p>

      <ul v-else class="mt-3 divide-y divide-gray-100 text-sm">
        <li v-for="t in s.tasks" :key="t.id" class="flex flex-wrap items-center gap-3 py-2">
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium">{{ t.title }}</p>
            <p class="text-xs text-gray-500">
              {{ PRIORITY[t.priority] || 'Normal' }} priority - due {{ date(t.dueDate) }} - {{ t.progressPercent }}%
            </p>
          </div>

          <select
            v-if="canEditTasks"
            class="input w-44"
            :value="t.assignee?.id ?? ''"
            @change="changeAssignee(t, $event)"
          >
            <option value="">Unassigned</option>
            <option v-for="m in assignable" :key="m.user.id" :value="m.user.id">
              {{ nameOf(m.user) }}
            </option>
          </select>
          <span v-else class="text-gray-500">{{ nameOf(t.assignee) || 'Unassigned' }}</span>

          <select
            v-if="canEditTasks"
            class="input w-36"
            :value="t.status"
            @change="changeStatus(t, $event)"
          >
            <option v-for="st in ['NOT_STARTED', 'IN_PROGRESS', 'DONE', 'DELAYED']" :key="st" :value="st">
              {{ words(st) }}
            </option>
          </select>
          <StatusBadge v-else :status="t.status" />
        </li>
      </ul>
    </div>

    <!-- Stage dialog -->
    <FormDialog
      :open="stageDialog.open"
      :title="stageDialog.id ? 'Rename stage' : 'Add stage'"
      :busy="stageDialog.busy"
      :error="stageDialog.error"
      @submit="saveStage"
      @close="stageDialog.open = false"
    >
      <div>
        <label class="label">Stage name</label>
        <input v-model="stageDialog.name" class="input" minlength="2" placeholder="Foundation" required />
      </div>
    </FormDialog>

    <!-- Task dialog -->
    <FormDialog
      :open="taskDialog.open"
      :title="`Add task to ${taskDialog.stageName}`"
      submit-label="Add task"
      :busy="taskDialog.busy"
      :error="taskDialog.error"
      @submit="saveTask"
      @close="taskDialog.open = false"
    >
      <div>
        <label class="label">Task</label>
        <input
          v-model="taskDialog.title"
          class="input"
          minlength="2"
          placeholder="Dig trenches for the foundation"
          required
        />
      </div>
      <div>
        <label class="label">Details</label>
        <textarea v-model="taskDialog.description" class="input" rows="3" />
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="label">Assign to</label>
          <select v-model="taskDialog.assigneeId" class="input">
            <option value="">Nobody yet</option>
            <option v-for="m in assignable" :key="m.user.id" :value="m.user.id">
              {{ nameOf(m.user) }} ({{ words(m.role) }})
            </option>
          </select>
          <p v-if="assignable.length === 0" class="mt-1 text-xs text-gray-500">
            Add team members to the project first.
          </p>
        </div>
        <div>
          <label class="label">Priority</label>
          <select v-model.number="taskDialog.priority" class="input">
            <option :value="1">High</option>
            <option :value="2">Normal</option>
            <option :value="3">Low</option>
          </select>
        </div>
      </div>
      <div>
        <label class="label">Due date</label>
        <input v-model="taskDialog.dueDate" class="input" type="date" />
      </div>
    </FormDialog>
  </div>
</template>
