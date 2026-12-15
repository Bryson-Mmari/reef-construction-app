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
