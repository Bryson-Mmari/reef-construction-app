<script setup lang="ts">
defineProps<{ title: string; text?: string }>();
</script>

<template>
  <div class="rounded-xl border border-dashed border-gray-300 p-10 text-center">
    <p class="font-semibold text-charcoal">{{ title }}</p>
    <p v-if="text" class="mt-1 text-sm text-gray-500">{{ text }}</p>
    <div class="mt-4"><slot /></div>
  </div>
</template>
