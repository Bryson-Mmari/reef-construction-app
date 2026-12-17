<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();

const ME = `query { me { id firstName lastName email emailVerified mfaEnabled } }`;

const me = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const setup = ref<{ secret: string; otpauthUrl: string } | null>(null);
const code = ref('');
const busy = ref(false);

const disable = reactive({ open: false, password: '', code: '', busy: false, error: '' });

const verifyCode = ref('');
const verifyBusy = ref(false);
const requestVerify = async () => {
  error.value = '';
  verifyBusy.value = true;
  try {
    await request(`mutation { requestEmailVerification }`);
    notice.value = 'A code was sent to your email.';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    verifyBusy.value = false;
  }
};
const verifyEmail = async () => {
  error.value = '';
  verifyBusy.value = true;
  try {
    await request(`mutation($code: String!) { verifyEmail(code: $code) }`, {
      code: verifyCode.value.trim(),
    });
    verifyCode.value = '';
    notice.value = 'Your email is verified.';
    await load();
  } catch (e: any) {
    error.value = e.message;
  } finally {
    verifyBusy.value = false;
  }
};

const load = async () => {
  try {
    me.value = (await request(ME)).me;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const startSetup = async () => {
  error.value = '';
  notice.value = '';
  busy.value = true;
  try {
    setup.value = (await request(`mutation { mfaSetup { secret otpauthUrl } }`)).mfaSetup;
    code.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};

const enable = async () => {
  error.value = '';
  busy.value = true;
  try {
    await request(`mutation($code: String!) { mfaEnable(code: $code) }`, { code: code.value.trim() });
    setup.value = null;
    code.value = '';
    notice.value = 'Two-factor authentication is on.';
    await load();
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};

const askDisable = () =>
  Object.assign(disable, { open: true, password: '', code: '', busy: false, error: '' });

const submitDisable = async () => {
  disable.error = '';
  disable.busy = true;
  try {
    await request(
      `mutation($password: String!, $code: String) { mfaDisable(password: $password, code: $code) }`,
      { password: disable.password, code: disable.code.trim() || null }
    );
    disable.open = false;
    notice.value = 'Two-factor authentication is off.';
    await load();
  } catch (e: any) {
    disable.error = e.message;
  } finally {
    disable.busy = false;
  }
};
</script>

<template>
  <div class="max-w-2xl space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Security</h1>
      <p class="text-sm text-gray-600">Your sign-in and two-factor authentication.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <div v-else-if="me" class="card space-y-4">
      <div class="flex items-center justify-between gap-3">
        <div>
          <h2 class="font-semibold">Authenticator app</h2>
          <p class="text-sm text-gray-600">
            {{ me.mfaEnabled
              ? 'On. You enter a six-digit code when you sign in.'
              : 'Off. Add a second step to protect your account.' }}
          </p>
        </div>
        <span
          class="badge"
          :class="me.mfaEnabled ? 'bg-green-100 text-success' : 'bg-gray-200 text-gray-600'"
        >
          {{ me.mfaEnabled ? 'On' : 'Off' }}
        </span>
      </div>

      <template v-if="!me.mfaEnabled">
        <button v-if="!setup" class="btn-primary" :disabled="busy" @click="startSetup">
          Set up authenticator
        </button>

        <div v-else class="space-y-4 rounded-lg border border-gray-200 p-4">
          <p class="text-sm text-gray-600">
            Add this account in Google Authenticator, Microsoft Authenticator or any TOTP app.
            Enter the key by hand if you cannot scan.
          </p>
          <div>
            <p class="text-xs uppercase text-gray-500">Setup key</p>
            <p class="select-all break-all font-mono text-sm font-semibold">{{ setup.secret }}</p>
          </div>
          <a :href="setup.otpauthUrl" class="text-sm font-semibold text-charcoal underline">
            Open in an authenticator app
          </a>
          <div>
            <label class="label" for="code">Six-digit code from the app</label>
            <input
              id="code"
              v-model="code"
              class="input text-center font-mono text-xl tracking-[0.3em]"
              inputmode="numeric"
              maxlength="6"
              autocomplete="one-time-code"
            />
          </div>
          <div class="flex justify-end gap-2">
            <button class="btn-ghost" @click="setup = null">Cancel</button>
            <button class="btn-primary" :disabled="busy || code.length !== 6" @click="enable">
              Turn on
            </button>
          </div>
        </div>
      </template>

      <button v-else class="btn-ghost" @click="askDisable">Turn off</button>
    </div>

    <div v-if="me" class="card space-y-3">
      <div class="flex items-center justify-between gap-3">
        <div>
          <h2 class="font-semibold">Email</h2>
          <p class="text-sm text-gray-600">{{ me.email || 'No email on file' }}</p>
        </div>
        <span
          class="badge"
          :class="me.emailVerified ? 'bg-green-100 text-success' : 'bg-gray-200 text-gray-600'"
        >
          {{ me.emailVerified ? 'Verified' : 'Not verified' }}
        </span>
      </div>

      <template v-if="me.email && !me.emailVerified">
        <div class="flex flex-wrap items-end gap-2">
          <button class="btn-ghost" :disabled="verifyBusy" @click="requestVerify">Send code</button>
          <div>
            <label class="label" for="verify">Code</label>
            <input id="verify" v-model="verifyCode" class="input" inputmode="numeric" maxlength="6" />
          </div>
          <button class="btn-primary" :disabled="verifyBusy || verifyCode.length !== 6" @click="verifyEmail">
            Verify
          </button>
        </div>
      </template>
    </div>

    <FormDialog
      :open="disable.open"
      title="Turn off two-factor authentication"
      submit-label="Turn off"
      :busy="disable.busy"
      :error="disable.error"
      @submit="submitDisable"
      @close="disable.open = false"
    >
      <div>
        <label class="label">Password</label>
        <input v-model="disable.password" class="input" type="password" autocomplete="current-password" />
      </div>
      <div>
        <label class="label">Code from your authenticator</label>
        <input v-model="disable.code" class="input" inputmode="numeric" maxlength="6" />
      </div>
    </FormDialog>
  </div>
</template>
