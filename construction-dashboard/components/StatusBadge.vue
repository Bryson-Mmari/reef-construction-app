<script setup lang="ts">
const props = defineProps<{ status: string }>();
const { words } = useFormat();

const colours: Record<string, string> = {
  DONE: 'bg-green-100 text-success',
  APPROVED: 'bg-green-100 text-success',
  VERIFIED: 'bg-green-100 text-success',
  SIGNED: 'bg-green-100 text-success',
  COMPLETED: 'bg-green-100 text-success',
  IN_PROGRESS: 'bg-brand-light text-charcoal',
  CONSTRUCTION: 'bg-brand-light text-charcoal',
  PENDING_REVIEW: 'bg-orange-100 text-warning',
  UNDER_REVIEW: 'bg-orange-100 text-warning',
  LEGAL_REVIEW_REQUIRED: 'bg-orange-100 text-warning',
  CURRENT: 'bg-green-100 text-success',
  SENT: 'bg-orange-100 text-warning',
  PLANNING: 'bg-gray-100 text-gray-700',
  SIGNING: 'bg-blue-100 text-blue-700',
  HANDOVER: 'bg-blue-100 text-blue-700',
  DELAYED: 'bg-red-100 text-danger',
  REJECTED: 'bg-red-100 text-danger',
  EXPIRED: 'bg-red-100 text-danger',
  NOT_STARTED: 'bg-gray-100 text-gray-700',
};

const cls = computed(() => colours[props.status] ?? 'bg-gray-100 text-gray-700');
</script>

<template>
  <span class="badge" :class="cls">{{ words(status) }}</span>
</template>
