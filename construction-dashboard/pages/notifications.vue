<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { dateTime, words } = useFormat();
const auth = useAuthStore();

const LIST = `query($unreadOnly: Boolean, $skip: Int, $take: Int) {
  notifications(unreadOnly: $unreadOnly, skip: $skip, take: $take) {
    items { id type title body projectId targetType targetId readAt createdAt }
    unreadCount
  }
}`;

const SETTINGS = `query { notificationSettings { type push } }`;
const SET = `mutation($type: NotificationType!, $push: Boolean!) {
  setNotificationSetting(type: $type, push: $push) { type push }
}`;

const items = ref<any[]>([]);
const unread = ref(0);
const unreadOnly = ref(false);
const loading = ref(true);
const error = ref('');
const settings = ref<{ type: string; push: boolean }[]>([]);
const showSettings = ref(false);

const load = async (more = false) => {
  loading.value = !more;
  try {
    const res: any = await request(LIST, {
      unreadOnly: unreadOnly.value,
      skip: more ? items.value.length : 0,
      take: 30,
    });
    items.value = more ? [...items.value, ...res.notifications.items] : res.notifications.items;
    unread.value = res.notifications.unreadCount;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

watch(unreadOnly, () => load());

const loadSettings = async () => {
  showSettings.value = !showSettings.value;
  if (showSettings.value && settings.value.length === 0) {
    try {
      settings.value = (await request(SETTINGS)).notificationSettings;
    } catch (e: any) {
      error.value = e.message;
    }
  }
};

const setPush = async (row: any) => {
  try {
    const res: any = await request(SET, { type: row.type, push: !row.push });
    row.push = res.setNotificationSetting.push;
  } catch (e: any) {
    error.value = e.message;
  }
};

const markRead = async (n: any) => {
  if (n.readAt) return;
  try {
    await request(`mutation($id: ID!) { markNotificationRead(id: $id) }`, { id: n.id });
    n.readAt = new Date().toISOString();
    unread.value = Math.max(0, unread.value - 1);
  } catch (e: any) {
    error.value = e.message;
  }
};

const markAll = async () => {
  try {
    await request(`mutation { markAllNotificationsRead }`);
    items.value.forEach((n) => (n.readAt = n.readAt ?? new Date().toISOString()));
    unread.value = 0;
  } catch (e: any) {
    error.value = e.message;
  }
};

// Where a notification can take the person, when the screen exists for them.
const linkFor = (n: any) => {
  if (n.targetType === 'ComplianceEvidence') return '/compliance';
  if (n.targetType === 'HseIncident') return '/hse';
  if (n.targetType === 'Project' && n.targetId) return `/projects/${n.targetId}`;
  if (n.projectId && n.targetType === 'Project') return `/projects/${n.projectId}`;
  if (n.targetType === 'Report' && auth.canManage && n.targetId) return `/reviews/${n.targetId}`;
  return null;
};
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold">Notifications</h1>
        <p class="text-sm text-gray-600">{{ unread }} unread</p>
      </div>
      <div class="flex gap-2">
        <button class="btn-ghost" @click="loadSettings">Settings</button>
        <button v-if="unread > 0" class="btn-primary" @click="markAll">Mark all read</button>
      </div>
    </div>

    <div class="flex gap-2 border-b border-gray-200">
      <button
        v-for="t in [{ key: false, label: 'All' }, { key: true, label: 'Unread' }]"
        :key="String(t.key)"
        class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
        :class="unreadOnly === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
        @click="unreadOnly = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <div v-if="showSettings" class="card">
      <h2 class="mb-3 font-semibold">Push notifications</h2>
      <ul class="divide-y divide-gray-100 text-sm">
        <li v-for="row in settings" :key="row.type" class="flex items-center justify-between gap-3 py-2">
          <span>{{ words(row.type) }}</span>
          <button
            class="rounded-full px-3 py-1 text-xs font-semibold"
            :class="row.push ? 'bg-green-100 text-success' : 'bg-gray-200 text-gray-600'"
            @click="setPush(row)"
          >
            {{ row.push ? 'On' : 'Off' }}
          </button>
        </li>
      </ul>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>
    <EmptyState
      v-else-if="items.length === 0"
      :title="unreadOnly ? 'Nothing unread' : 'No notifications yet'"
      text="Updates about your projects, tasks and documents appear here."
    />

    <ul v-else class="card divide-y divide-gray-100">
      <li
        v-for="n in items"
        :key="n.id"
        class="flex flex-wrap items-start gap-3 py-3 text-sm"
        :class="n.readAt ? 'opacity-70' : ''"
      >
        <div class="min-w-0 flex-1">
          <p class="font-medium">
            <component
              :is="linkFor(n) ? 'NuxtLink' : 'span'"
              :to="linkFor(n) || undefined"
              class="underline-offset-2"
              :class="linkFor(n) ? 'hover:underline' : ''"
            >
              {{ n.title }}
            </component>
          </p>
          <p class="text-gray-600">{{ n.body }}</p>
          <p class="mt-1 text-xs text-gray-500">{{ words(n.type) }} - {{ dateTime(n.createdAt) }}</p>
        </div>
        <button v-if="!n.readAt" class="btn-ghost !py-1 text-xs" @click="markRead(n)">Mark read</button>
      </li>
      <li v-if="items.length >= 30" class="py-3 text-center">
        <button class="btn-ghost" @click="load(true)">Load more</button>
      </li>
    </ul>
  </div>
</template>
