<script setup lang="ts">
definePageMeta({ layout: 'plain', middleware: 'guest' });

const auth = useAuthStore();
const route = useRoute();
const form = reactive({
  code: ((route.query.code as string) ?? '').toUpperCase(),
  firstName: '',
  lastName: '',
  phone: '',
  password: '',
});
const error = ref('');
const busy = ref(false);

onMounted(() => {
  if (route.query.code) navigateTo('/join', { replace: true });
});

const JOIN = `mutation($input: JoinWithCodeInput!) {
  joinWithCode(input: $input) {
    token
    refreshToken
    user { id companyId firstName lastName role }
  }
}`;

const submit = async () => {
  error.value = '';
  if (form.password.length < 8) {
    error.value = 'Use a password of at least 8 characters.';
    return;
  }
  busy.value = true;
  try {
    const deviceId = localStorage.getItem('device_id') || crypto.randomUUID();
    localStorage.setItem('device_id', deviceId);
    const res: any = await auth.client().request(JOIN, {
      input: {
        code: form.code.trim().toUpperCase(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || null,
        password: form.password,
        device: { deviceId, deviceName: 'Web dashboard' },
      },
    });
    auth.setSession(res.joinWithCode);
    await navigateTo('/');
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || e?.message || 'Could not join. Check the code and try again.';
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <h2 class="text-lg font-semibold">Join your company</h2>
    <p class="text-sm text-gray-600">Enter the code you received, then your details.</p>

    <div>
      <label class="label">Invitation code</label>
      <input v-model="form.code" class="input uppercase tracking-widest" maxlength="8" required />
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label class="label">First name</label>
        <input v-model="form.firstName" class="input" required />
      </div>
      <div>
        <label class="label">Last name</label>
        <input v-model="form.lastName" class="input" required />
      </div>
    </div>
    <div>
      <label class="label">Phone number</label>
      <input v-model="form.phone" class="input" type="tel" required />
    </div>
    <div>
      <label class="label">Password</label>
      <input
        v-model="form.password"
        class="input"
        type="password"
        autocomplete="new-password"
        required
      />
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <button class="btn-primary w-full" :disabled="busy">{{ busy ? 'Joining...' : 'Join' }}</button>

    <p class="text-center text-sm text-gray-600">
      Already have an account?
      <NuxtLink to="/login" class="font-semibold text-charcoal underline">Sign in</NuxtLink>
    </p>
  </form>
</template>
