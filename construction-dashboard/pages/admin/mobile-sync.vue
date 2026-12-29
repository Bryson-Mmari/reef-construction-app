<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'owner'] });

const { request } = useApi();
const devices = ref<any[]>([]);
const loading = ref(true);
const error = ref('');

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    devices.value = (await request(`query {
      mobileSyncDevices {
        deviceId deviceName appVersion userName lastSeenAt lastSequence
      }
    }`)).mobileSyncDevices;
  } catch (e: any) {
    error.value = e.message || 'Could not load mobile sync devices';
  } finally {
    loading.value = false;
  }
};

const shortId = (id: string) => `${id.slice(0, 8)}…${id.slice(-4)}`;
onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold">Mobile sync</h1>
        <p class="text-sm text-gray-500">Registered field devices and their last acknowledged change cursor.</p>
      </div>
      <button class="btn-ghost" :disabled="loading" @click="load">Refresh</button>
    </div>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading devices…</p>
    <EmptyState v-else-if="!devices.length" title="No mobile devices yet" text="A device appears after the app completes its first sync pull." />
    <div v-else class="card overflow-x-auto p-0">
      <table class="min-w-full divide-y divide-gray-200 text-left text-sm">
        <thead class="bg-gray-50 text-xs uppercase text-gray-500">
          <tr>
            <th class="px-4 py-3">User</th>
            <th class="px-4 py-3">Device</th>
            <th class="px-4 py-3">App version</th>
            <th class="px-4 py-3">Last seen</th>
            <th class="px-4 py-3">Acknowledged sequence</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="device in devices" :key="device.deviceId">
            <td class="px-4 py-3 font-medium">{{ device.userName }}</td>
            <td class="px-4 py-3" :title="device.deviceId">{{ device.deviceName || 'Mobile device' }} · {{ shortId(device.deviceId) }}</td>
            <td class="px-4 py-3">{{ device.appVersion || '—' }}</td>
            <td class="px-4 py-3">{{ new Date(device.lastSeenAt).toLocaleString() }}</td>
            <td class="px-4 py-3 font-mono">{{ device.lastSequence }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
