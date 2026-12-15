<script setup lang="ts">
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';

defineProps<{
  open: boolean;
  title: string;
  text?: string;
  confirmLabel?: string;
  danger?: boolean;
}>();
const emit = defineEmits<{ (e: 'confirm'): void; (e: 'cancel'): void }>();
</script>

<template>
  <Dialog :open="open" class="relative z-50" @close="emit('cancel')">
    <div class="fixed inset-0 bg-black/40" aria-hidden="true" />
    <div class="fixed inset-0 flex items-center justify-center p-4">
      <DialogPanel class="card w-full max-w-md">
        <DialogTitle class="text-lg font-semibold">{{ title }}</DialogTitle>
        <p v-if="text" class="mt-2 text-sm text-gray-600">{{ text }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="btn-ghost" @click="emit('cancel')">Cancel</button>
          <button :class="danger ? 'btn-danger' : 'btn-primary'" @click="emit('confirm')">
            {{ confirmLabel ?? 'Confirm' }}
          </button>
        </div>
      </DialogPanel>
    </div>
  </Dialog>
</template>
