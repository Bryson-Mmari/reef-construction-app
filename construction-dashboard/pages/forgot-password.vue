<script setup lang="ts">
definePageMeta({ layout: 'plain', middleware: 'guest' });

const { request } = useApi();

const identifier = ref('');
const busy = ref(false);
const result = ref<{ sent: boolean; message: string } | null>(null);
const error = ref('');

const submit = async () => {
  error.value = '';
  result.value = null;
  busy.value = true;
  try {
    const res: any = await request(
      `mutation($identifier: String!) {
        requestPasswordReset(identifier: $identifier) { sent message }
      }`,
      { identifier: identifier.value.trim() }
    );
    result.value = res.requestPasswordReset;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <div class="space-y-4">
    <h2 class="text-lg font-semibold">Forgot your password?</h2>

    <template v-if="!result?.sent">
      <p class="text-sm text-gray-600">
        Enter your email or phone. We check it against our records and send a six-digit code.
      </p>
      <form class="space-y-4" @submit.prevent="submit">
        <div>
          <label class="label" for="identifier">Email or phone</label>
          <input id="identifier" v-model="identifier" class="input" required />
        </div>
        <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
        <p v-if="result && !result.sent" class="rounded-lg bg-red-50 p-3 text-sm text-danger">
          {{ result.message }}
        </p>
        <button class="btn-primary w-full" :disabled="busy">
          {{ busy ? 'Checking...' : 'Send me a code' }}
        </button>
      </form>
    </template>

    <template v-else>
      <p class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ result.message }}</p>
      <NuxtLink to="/reset-password" class="btn-primary w-full">I have the code</NuxtLink>
    </template>

    <p class="text-center text-sm text-gray-600">
      <NuxtLink to="/login" class="font-semibold underline">Back to sign in</NuxtLink>
    </p>
  </div>
</template>
