<script setup lang="ts">
const props = defineProps<{ projectId: string }>();

const { request } = useApi();
const { dateTime } = useFormat();

const LOAD = `query($id: ID!) {
  comments(entityType: "Project", entityId: $id, take: 50) {
    id body createdAt
    author { firstName lastName }
    mentions { id firstName }
    replies {
      id body createdAt
      author { firstName lastName }
    }
  }
  activityFeed(entityType: "Project", entityId: $id, take: 30) {
    id action createdAt after
    actor { firstName lastName }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const load = async () => {
  try {
    data.value = await request(LOAD, { id: props.projectId });
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const body = ref('');
const replyTo = ref<{ id: string; name: string } | null>(null);

const send = async () => {
  error.value = '';
  notice.value = '';
  if (!body.value.trim()) return;
  try {
    await request(
      `mutation($input: AddCommentInput!) { addComment(input: $input) { id } }`,
      {
        input: {
          entityType: 'Project',
          entityId: props.projectId,
          body: body.value.trim(),
          parentId: replyTo.value?.id ?? null,
        },
      }
    );
    body.value = '';
    replyTo.value = null;
    notice.value = 'Comment added.';
    await load();
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || e.message;
  }
};
</script>

<template>
  <div class="space-y-4">
    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="card space-y-3">
        <h2 class="font-semibold">Comments</h2>
        <p v-if="replyTo" class="rounded bg-canvas p-2 text-xs text-gray-600">
          Replying to {{ replyTo.name }}
          <button class="ml-2 underline" @click="replyTo = null">cancel</button>
        </p>
        <form class="space-y-2" @submit.prevent="send">
          <textarea v-model="body" class="input" rows="3" placeholder="Write a comment. Teammates on this project can read it." required />
          <div class="flex justify-end"><button class="btn-primary">Send</button></div>
        </form>

        <EmptyState v-if="data.comments.length === 0" title="No comments yet" />
        <ul v-else class="space-y-3">
          <li v-for="c in data.comments" :key="c.id" class="rounded-lg border border-gray-200 p-3">
            <p class="text-sm">{{ c.body }}</p>
            <p class="mt-1 text-xs text-gray-500">
              {{ c.author.firstName }} {{ c.author.lastName }} · {{ dateTime(c.createdAt) }}
              <button class="ml-2 underline" @click="replyTo = { id: c.id, name: c.author.firstName }">reply</button>
            </p>
            <ul v-if="c.replies.length" class="mt-2 space-y-2 border-l-2 border-gray-100 pl-3">
              <li v-for="r in c.replies" :key="r.id">
                <p class="text-sm">{{ r.body }}</p>
                <p class="text-xs text-gray-500">{{ r.author.firstName }} {{ r.author.lastName }} · {{ dateTime(r.createdAt) }}</p>
              </li>
            </ul>
          </li>
        </ul>
      </div>

      <div class="card">
        <h2 class="mb-3 font-semibold">Activity</h2>
        <ul class="divide-y divide-gray-100 text-sm">
          <li v-for="a in data.activityFeed" :key="a.id" class="py-2">
            <p>{{ a.action }}</p>
            <p class="text-xs text-gray-500">
              {{ a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : 'System' }} · {{ dateTime(a.createdAt) }}
            </p>
          </li>
          <li v-if="data.activityFeed.length === 0" class="py-2 text-gray-500">Nothing recorded yet.</li>
        </ul>
      </div>
    </template>
  </div>
</template>
