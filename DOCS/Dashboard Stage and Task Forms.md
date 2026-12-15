# Dashboard: Stage and Task Forms

This guide adds the forms for stages and tasks to the Nuxt dashboard. It builds on the Nuxt Web Dashboard Guide, which already has the layout, the API connection, the shared components and the project detail page. Engineers and owners add and edit stages. Engineers, owners and supervisors add and assign tasks. Workers see only their own tasks and cannot use these forms.

## 1. What is added

- An Add stage form on the project's Stages tab.
- Stage actions: rename, mark done, with a clear message when tasks are still open.
- An Add task form inside each stage, with an assignee list limited to project members.
- Task actions: assign or reassign, change status, and mark done.
- Friendly messages for the rules the API enforces, such as no tasks before construction starts.

## 2. Rules the forms follow

The API enforces these rules, and the forms explain them early so nobody is surprised.

- Tasks can be added only when the project is in construction or handover.
- A task can be given only to a member of the project.
- A stage can be marked done only when all its tasks are done.
- Workers can start their own tasks, but only a supervisor or engineer marks a task done.
- Stages are numbered, and a new stage goes to the end unless a position is given.

The buttons are hidden for roles that cannot use them. This is a convenience only, because the API checks every request.

## 3. A reusable dialog for forms

The confirm dialog from the main guide asks yes or no. These forms need a dialog that holds fields. Create `components/FormDialog.vue`.

```vue
<script setup lang="ts">
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';

defineProps<{
  open: boolean;
  title: string;
  submitLabel?: string;
  busy?: boolean;
  error?: string;
}>();
const emit = defineEmits<{ (e: 'submit'): void; (e: 'close'): void }>();
</script>

<template>
  <Dialog :open="open" class="relative z-50" @close="emit('close')">
    <div class="fixed inset-0 bg-black/40" aria-hidden="true" />
    <div class="fixed inset-0 flex items-center justify-center overflow-y-auto p-4">
      <DialogPanel class="card w-full max-w-lg">
        <DialogTitle class="text-lg font-semibold">{{ title }}</DialogTitle>

        <form class="mt-4 space-y-4" @submit.prevent="emit('submit')">
          <slot />

          <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn-ghost" @click="emit('close')">Cancel</button>
            <button class="btn-primary" :disabled="busy">
              {{ busy ? 'Saving...' : submitLabel ?? 'Save' }}
            </button>
          </div>
        </form>
      </DialogPanel>
    </div>
  </Dialog>
</template>
```

## 4. A composable for stage and task actions

Keeping the API calls in one place keeps the page short. Create `composables/useWork.ts`.

```ts
export const useWork = () => {
  const { request } = useApi();

  const createStage = (input: {
    projectId: string; name: string; position?: number | null;
    startDate?: string | null; endDate?: string | null;
  }) =>
    request(
      `mutation($input: StageInput!) { createStage(input: $input) { id } }`,
      { input }
    );

  const updateStage = (id: string, patch: { name?: string; status?: string }) =>
    request(
      `mutation($id: ID!, $name: String, $status: WorkStatus) {
        updateStage(id: $id, name: $name, status: $status) { id name status }
      }`,
      { id, ...patch }
    );

  const createTask = (input: {
    stageId: string; title: string; description?: string | null;
    assigneeId?: string | null; priority?: number; dueDate?: string | null;
  }) =>
    request(
      `mutation($input: TaskInput!) { createTask(input: $input) { id } }`,
      { input }
    );

  const assignTask = (id: string, assigneeId: string | null) =>
    request(
      `mutation($id: ID!, $assigneeId: ID) {
        assignTask(id: $id, assigneeId: $assigneeId) { id }
      }`,
      { id, assigneeId }
    );

  const setTaskStatus = (id: string, status: string) =>
    request(
      `mutation($id: ID!, $status: WorkStatus!) {
        updateTaskStatus(id: $id, status: $status) { id status }
      }`,
      { id, status }
    );

  return { createStage, updateStage, createTask, assignTask, setTaskStatus };
};
```

## 5. The stages panel

The Stages tab on the project page grows, so move it into its own component. Create `components/StagesPanel.vue`. It receives the project and its stages, and the list of members for the assignee choice, and asks the page to reload after every change.

```vue
<script setup lang="ts">
const props = defineProps<{
  project: { id: string; phase: string };
  stages: any[];
  members: { id: string; role: string; user: { id: string; fullName: string } }[];
}>();
const emit = defineEmits<{ (e: 'changed'): void }>();

const auth = useAuthStore();
const work = useWork();
const { words, date } = useFormat();

const canEditStages = computed(() => auth.canManage);
const canEditTasks = computed(() => ['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? ''));
const tasksAllowed = computed(() => ['CONSTRUCTION', 'HANDOVER'].includes(props.project.phase));

// Only people who can do the work may be chosen as assignees
const assignable = computed(() =>
  props.members.filter((m) => ['WORKER', 'SUPERVISOR', 'ENGINEER'].includes(m.role))
);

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
  open: false, stageId: '', stageName: '',
  title: '', description: '', assigneeId: '', priority: 2, dueDate: '',
  busy: false, error: '',
});

const openTask = (s: any) => {
  Object.assign(taskDialog, {
    open: true, stageId: s.id, stageName: s.name,
    title: '', description: '', assigneeId: '', priority: 2, dueDate: '',
    busy: false, error: '',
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

const PRIORITY = { 1: 'High', 2: 'Normal', 3: 'Low' } as Record<number, string>;
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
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
        <div class="flex items-center gap-2 text-sm">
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
              {{ PRIORITY[t.priority] }} priority - due {{ date(t.dueDate) }} - {{ t.progressPercent }}%
            </p>
          </div>

          <select
            v-if="canEditTasks"
            class="input w-44"
            :value="t.assignee?.id ?? ''"
            @change="changeAssignee(t, $event)"
          >
            <option value="">Unassigned</option>
            <option v-for="m in assignable" :key="m.user.id" :value="m.user.id">{{ m.user.fullName }}</option>
          </select>
          <span v-else class="text-gray-500">{{ t.assignee?.fullName ?? 'Unassigned' }}</span>

          <select
            v-if="canEditTasks"
            class="input w-36"
            :value="t.status"
            @change="changeStatus(t, $event)"
          >
            <option v-for="st in ['NOT_STARTED','IN_PROGRESS','DONE','DELAYED']" :key="st" :value="st">{{ words(st) }}</option>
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
        <input v-model="taskDialog.title" class="input" minlength="2" placeholder="Dig trenches for the foundation" required />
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
              {{ m.user.fullName }} ({{ words(m.role) }})
            </option>
          </select>
          <p v-if="assignable.length === 0" class="mt-1 text-xs text-gray-500">
            Add team members to the project first.
          </p>
        </div>
        <div>
          <label class="label">Priority</label>
          <select v-model="taskDialog.priority" class="input">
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
```

The component uses `fullName`. If you applied the first and last name change, ask the API for both names and show them joined.

## 6. Connect the panel to the project page

In `pages/projects/[id].vue`, add the assignee's ID to the stages query, so the dropdown can show the current assignee.

```ts
tasks { id title status priority dueDate progressPercent assignee { id fullName } }
```

Then replace the whole Stages tab block with the new component.

```vue
<StagesPanel
  v-else-if="tab === 'stages'"
  :project="data.project"
  :stages="data.stages"
  :members="data.project.members"
  @changed="load"
/>
```

After every change the panel asks the page to reload, so numbers like done counts and progress stay correct without any extra code.

## 7. Messages people will see

The API returns plain messages for each rule, and the forms show them as they are.

| Situation | Message from the API |
| --- | --- |
| Adding a task before construction | Tasks can be added once construction has started |
| Giving a task to a non-member | This person is not a member of the project |
| Marking a stage done with open tasks | 2 task(s) are not finished yet |
| A worker marking a task done | A supervisor or engineer marks the task done |
| A role without permission | You do not have permission |

If you want the messages in Swahili later, map the API's error codes to translated texts in one place, instead of changing the API.

## 8. Adding people to the project

The assignee list shows only project members, so a new project has nobody to choose until the team is added. Team management with invitations comes in a later part, which adds a button on the project's overview tab to add members. For now, test by adding members with the API's `addProjectMember` mutation.

## 9. Test it

1. As an owner, open a project in the planning phase. The Add task buttons are disabled with a hint, and Add stage works.
2. Add three stages. They are numbered one to three, in order.
3. Move the project to construction, with a signed contract in place. Add a task to the first stage, and assign it to a project member.
4. Try to assign a task to a person who is not on the project. The choice is not offered in the list, and the API refuses it if you try by hand.
5. Mark the stage done while a task is open. The red message says how many tasks are not finished.
6. Finish the task, then mark the stage done. It works, and the stage's badge turns green.
7. Reopen the stage. It returns to in progress.
8. Sign in as a worker. The forms and action buttons are gone, and only that worker's own tasks are listed.
9. As a supervisor, add and assign a task. Adding stages is not offered, because only owners and engineers do that.
10. Reload the page after each step to confirm the changes were saved.

## 10. What comes next

The next document covers the report review queue with the map, where supervisors and engineers approve or reject reports and see photos with their capture positions.
