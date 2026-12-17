<script setup lang="ts">
definePageMeta({ layout: 'plain', middleware: 'guest' });

const { request } = useApi();
const route = useRoute();

const code = ref(String(route.query.code ?? ''));
const password = ref('');
const confirm = ref('');
const busy = ref(false);
const error = ref('');

const submit = async () => {
  error.value = '';
  if (password.value !== confirm.value) {
    error.value = 'The two passwords are not the same.';
    return;
  }
  busy.value = true;
  try {
    await request(
      `mutation($code: String!, $newPassword: String!) { resetPassword(code: $code, newPassword: $newPassword) }`,
      { code: code.value.trim(), newPassword: password.value }
    );
    await navigateTo('/login');
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <h2 class="text-lg font-semibold">Choose a new password</h2>

    <div>
      <label class="label" for="code">Six-digit code</label>
      <input
        id="code"
        v-model="code"
        class="input text-center font-mono text-xl tracking-[0.3em]"
        inputmode="numeric"
        maxlength="6"
        required
      />
    </div>
    <div>
      <label class="label" for="password">New password</label>
      <input id="password" v-model="password" class="input" type="password" autocomplete="new-password" minlength="8" required />
    </div>
    <div>
      <label class="label" for="confirm">Repeat the password</label>
      <input id="confirm" v-model="confirm" class="input" type="password" autocomplete="new-password" minlength="8" required />
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <button class="btn-primary w-full" :disabled="busy">
      {{ busy ? 'Saving...' : 'Set the new password' }}
    </button>

    <p class="text-center text-sm text-gray-600">
      <NuxtLink to="/login" class="font-semibold underline">Back to sign in</NuxtLink>
    </p>
  </form>
</template>
