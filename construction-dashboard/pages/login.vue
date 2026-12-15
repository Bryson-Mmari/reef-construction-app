<script setup lang="ts">
definePageMeta({ layout: 'plain', middleware: 'guest' });

const auth = useAuthStore();
const phone = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);

const submit = async () => {
  error.value = '';
  busy.value = true;
  try {
    await auth.login(phone.value.trim(), password.value);
    await navigateTo('/');
  } catch (e: any) {
    const msg = e?.response?.errors?.[0]?.message || e?.message;
    error.value = msg || 'Could not sign in. Check your connection.';
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <h2 class="text-lg font-semibold">Sign in</h2>

    <div>
      <label class="label" for="phone">Phone number</label>
      <input
        id="phone"
        v-model="phone"
        class="input"
        type="tel"
        autocomplete="username"
        required
      />
    </div>

    <div>
      <label class="label" for="password">Password</label>
      <input
        id="password"
        v-model="password"
        class="input"
        type="password"
        autocomplete="current-password"
        required
      />
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <button class="btn-primary w-full" :disabled="busy">
      {{ busy ? 'Signing in...' : 'Sign in' }}
    </button>

    <p class="text-center text-sm text-gray-600">
      Have an invitation code?
      <NuxtLink to="/join" class="font-semibold text-charcoal underline">Join your company</NuxtLink>
    </p>
  </form>
</template>
