<script setup lang="ts">
const props = defineProps<{ fileKey: string; alt?: string }>();
const { load } = useProtectedImage();

const src = ref<string | null>(null);
const failed = ref(false);

const fetchIt = async () => {
  src.value = null;
  failed.value = false;
  const url = await load(props.fileKey);
  if (url) src.value = url;
  else failed.value = true;
};

onMounted(fetchIt);
watch(() => props.fileKey, fetchIt);
</script>

<template>
  <div class="flex h-full w-full items-center justify-center bg-gray-100">
    <img v-if="src" :src="src" :alt="alt ?? 'Site photo'" class="h-full w-full object-cover" />
    <span v-else-if="failed" class="p-2 text-center text-xs text-gray-500">Photo unavailable</span>
    <span v-else class="text-xs text-gray-400">Loading...</span>
  </div>
</template>
