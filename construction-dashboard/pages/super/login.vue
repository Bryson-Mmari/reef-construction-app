<script setup lang="ts">
definePageMeta({ layout: 'plain' });

const auth = useAuthStore();
if (auth.isSuper) await navigateTo('/super');

const STEP1 = `mutation($email: String!, $password: String!) {
  superLogin(email: $email, password: $password) { loginId message }
}`;
const STEP2 = `mutation($loginId: ID!, $code: String!) {
  superVerifyCode(loginId: $loginId, code: $code) { token firstName lastName expiresAt }
}`;

const step = ref<'password' | 'code'>('password');
const email = ref('');
const password = ref('');
const code = ref('');
const loginId = ref('');
const info = ref('');
const error = ref('');
const busy = ref(false);
const canResendAt = ref(0);
const now = ref(Date.now());
const timer = setInterval(() => (now.value = Date.now()), 1000);
onBeforeUnmount(() => clearInterval(timer));

const message = (e: any) => e?.response?.errors?.[0]?.message || 'Could not reach the server.';

const sendCode = async () => {
  error.value = '';
  busy.value = true;
  try {
    const res: any = await auth.client().request(STEP1, {
      email: email.value.trim(),
      password: password.value,
    });
    loginId.value = res.superLogin.loginId;
    info.value = res.superLogin.message;
    canResendAt.value = Date.now() + 60_000;
    code.value = '';
    step.value = 'code';
  } catch (e: any) {
    error.value = message(e);
  } finally {
    busy.value = false;
  }
};

const verify = async () => {
  error.value = '';
  busy.value = true;
  try {
    const res: any = await auth.client().request(STEP2, {
      loginId: loginId.value,
      code: code.value.trim(),
    });
    const p = res.superVerifyCode;
    auth.setSuper(
      [p.firstName, p.lastName].filter(Boolean).join(' '),
      p.expiresAt
    );
    password.value = '';
    await navigateTo('/super');
  } catch (e: any) {
    error.value = message(e);
  } finally {
    busy.value = false;
  }
};

const back = () => {
  step.value = 'password';
  password.value = '';
  code.value = '';
  error.value = '';
};

const secondsLeft = computed(() => Math.max(0, Math.ceil((canResendAt.value - now.value) / 1000)));
</script>

<template>
  <div>
    <h2 class="text-lg font-semibold">Super admin sign in</h2>

    <form v-if="step === 'password'" class="mt-4 space-y-4" @submit.prevent="sendCode">
      <div>
        <label class="label">Email</label>
        <input v-model="email" class="input" type="email" autocomplete="username" required />
      </div>
      <div>
        <label class="label">Password</label>
        <input v-model="password" class="input" type="password" autocomplete="current-password" required />
      </div>
      <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
      <button class="btn-primary w-full" :disabled="busy">{{ busy ? 'Checking...' : 'Send me a code' }}</button>
    </form>

    <form v-else class="mt-4 space-y-4" @submit.prevent="verify">
      <p class="text-sm text-gray-600">{{ info }}. The code lasts 10 minutes.</p>
      <div>
        <label class="label">Six-digit code</label>
        <input
          v-model="code"
          class="input text-center font-mono text-2xl tracking-[0.4em]"
          inputmode="numeric"
          maxlength="6"
          autocomplete="one-time-code"
          required
        />
      </div>
      <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
      <button class="btn-primary w-full" :disabled="busy || code.length !== 6">{{ busy ? 'Checking...' : 'Sign in' }}</button>
      <div class="flex items-center justify-between text-sm">
        <button type="button" class="underline" @click="back">Back</button>
        <button type="button" class="underline disabled:opacity-50" :disabled="secondsLeft > 0 || busy" @click="sendCode">
          {{ secondsLeft > 0 ? `Send a new code in ${secondsLeft}s` : 'Send a new code' }}
        </button>
      </div>
    </form>
  </div>
</template>
