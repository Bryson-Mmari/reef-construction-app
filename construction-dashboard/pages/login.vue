<script setup lang="ts">
definePageMeta({ layout: 'plain', middleware: 'guest' });

const auth = useAuthStore();
const phone = ref('');
const password = ref('');
const mfaCode = ref('');
const mfaNeeded = ref(false);
const error = ref('');
const busy = ref(false);

const submit = async () => {
  error.value = '';
  busy.value = true;
  try {
    await auth.login(
      phone.value.trim(),
      password.value,
      mfaNeeded.value ? mfaCode.value.trim() : undefined
    );
    await navigateTo('/');
  } catch (e: any) {
    const first = e?.response?.errors?.[0];
    if (first?.extensions?.code === 'MFA_REQUIRED') {
      mfaNeeded.value = true;
      error.value = 'Enter the six-digit code from your authenticator app.';
    } else {
      error.value = first?.message || e?.message || 'Could not sign in. Check your connection.';
    }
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

    <p class="text-right text-sm">
      <NuxtLink to="/forgot-password" class="underline">Forgot your password?</NuxtLink>
    </p>

    <div v-if="mfaNeeded">
      <label class="label" for="mfa">Authenticator code</label>
      <input
        id="mfa"
        v-model="mfaCode"
        class="input text-center font-mono text-xl tracking-[0.3em]"
        inputmode="numeric"
        maxlength="6"
        autocomplete="one-time-code"
        required
      />
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <button class="btn-primary w-full" :disabled="busy">
      {{ busy ? 'Signing in...' : mfaNeeded ? 'Verify and sign in' : 'Sign in' }}
    </button>

    <p class="text-center text-sm text-gray-600">
      Have an invitation code?
      <NuxtLink to="/join" class="font-semibold text-charcoal underline">Join your company</NuxtLink>
    </p>
  </form>
</template>
