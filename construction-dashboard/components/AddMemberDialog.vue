<script setup lang="ts">
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';

const props = defineProps<{
  open: boolean;
  projectId: string;
  members: { user: { id: string } }[];
}>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'added'): void }>();

const team = useTeam();
const { words } = useFormat();

const people = ref<any[]>([]);
const userId = ref('');
const busy = ref(false);
const error = ref('');

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return;
    error.value = '';
    userId.value = '';
    try {
      const res: any = await team.people();
      const memberIds = new Set(props.members.map((m) => m.user.id));
      // Only active workers, supervisors and engineers who are not already on the project
      people.value = res.team.filter(
        (u: any) => u.isActive && !memberIds.has(u.id) && u.role !== 'CLIENT'
      );
    } catch (e: any) {
      error.value = e.message;
    }
  }
);

const submit = async () => {
  if (!userId.value) return (error.value = 'Choose a person.');
  busy.value = true;
  error.value = '';
  try {
    await team.addMember(props.projectId, userId.value);
    emit('added');
    emit('close');
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <Dialog :open="open" class="relative z-50" @close="emit('close')">
    <div class="fixed inset-0 bg-black/40" aria-hidden="true" />
    <div class="fixed inset-0 flex items-center justify-center p-4">
      <DialogPanel class="card w-full max-w-md">
        <DialogTitle class="text-lg font-semibold">Add a person to this project</DialogTitle>
        <form class="mt-4 space-y-4" @submit.prevent="submit">
          <div>
            <label class="label">Person</label>
            <select v-model="userId" class="input">
              <option value="">Choose someone</option>
              <option v-for="p in people" :key="p.id" :value="p.id">
                {{ p.fullName }} - {{ words(p.role) }}
              </option>
            </select>
            <p class="mt-1 text-xs text-gray-500">
              If the person is not listed, invite them first on the Team page.
            </p>
          </div>
          <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn-ghost" @click="emit('close')">Cancel</button>
            <button class="btn-primary" :disabled="busy">{{ busy ? 'Adding...' : 'Add to project' }}</button>
          </div>
        </form>
      </DialogPanel>
    </div>
  </Dialog>
</template>
