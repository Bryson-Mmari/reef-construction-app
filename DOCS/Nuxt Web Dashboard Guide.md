# Nuxt Web Dashboard Guide

This guide builds the web dashboard for the construction platform with Nuxt, Vue and Tailwind. It talks to the same GraphQL API as the mobile app. It has three areas: the company dashboard for owners, engineers and accountants, an optional read-only client view, and the separate super admin section. This is part one: setup, brand design, the API connection, and login. Later parts add the screens.

## 1. What the dashboard is for

- **Company dashboard**: projects, the report review queue, budgets and expenses, documents, team and invitations, and PDF reports.
- **Client view**: a read-only page where a client sees the progress and approved photos of their own projects.
- **Super admin**: platform overview, companies, and the audit log, on its own login page.

Workers do their daily work in the Flutter app. The dashboard is for people who plan, review and report, usually on a laptop.

## 2. Create the project

Use Node 20 or newer.

```bash
npm create nuxt@latest construction-dashboard
cd construction-dashboard
npm install
```

Choose the minimal template when asked. Then add the packages.

```bash
npm install @nuxtjs/tailwindcss @pinia/nuxt pinia @vueuse/nuxt
npm install graphql graphql-request
npm install @headlessui/vue @heroicons/vue
npm install chart.js vue-chartjs
npm install leaflet
npm install -D @types/leaflet
```

- **@nuxtjs/tailwindcss**: Tailwind styling.
- **pinia**: shared state, such as the logged-in user.
- **@vueuse/nuxt**: small helpers for storage and screen size.
- **graphql-request**: a light client for sending GraphQL queries. It is simpler than a full client, and enough for a dashboard.
- **headlessui and heroicons**: accessible menus, dialogs and icons.
- **chart.js**: charts for budgets and progress.
- **leaflet**: the map that shows the site and photo positions on the review screen.

## 3. Settings

Create `.env` in the project root.

```bash
NUXT_PUBLIC_API_URL="http://localhost:4000"
```

In production this is your real HTTPS address, such as `https://api.yourdomain.com`.

Replace `nuxt.config.ts`.

```ts
export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  devtools: { enabled: true },
  modules: ['@nuxtjs/tailwindcss', '@pinia/nuxt', '@vueuse/nuxt'],
  css: ['leaflet/dist/leaflet.css'],
  runtimeConfig: {
    public: {
      apiUrl: process.env.NUXT_PUBLIC_API_URL || 'http://localhost:4000',
    },
  },
  app: {
    head: {
      title: 'Construction Platform',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    },
  },
  // The dashboard is used behind a login, so it renders in the browser
  ssr: false,
});
```

The dashboard runs in the browser only, with `ssr` off. This is simpler and safer for a logged-in tool, because tokens never pass through a rendering server. It also makes hosting easy, since the built site is plain files.

Remember to add your dashboard's web address to `ALLOWED_ORIGINS` on the API, or the browser will block the calls.

## 4. Brand colours in Tailwind

The palette from the plan becomes Tailwind colours, so the whole dashboard uses the same look as the app. Create `tailwind.config.ts` in the project root.

```ts
import type { Config } from 'tailwindcss';

export default <Partial<Config>>{
  content: [],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#FFB400',
          dark: '#E09F00',
          light: '#FFF3D1',
        },
        charcoal: {
          DEFAULT: '#2B2B2B',
          soft: '#3A3A3A',
        },
        surface: '#FFFFFF',
        canvas: '#F5F5F2',
        ink: '#1F1F1F',
        success: '#2E9E4F',
        warning: '#F57C00',
        danger: '#D32F2F',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
};
```

Create `assets/css/main.css` with a few shared component styles, and add it to the `css` list in `nuxt.config.ts`.

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  body { @apply bg-canvas text-ink; }
}

@layer components {
  .btn { @apply inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed; }
  .btn-primary { @apply btn bg-brand text-charcoal hover:bg-brand-dark; }
  .btn-dark { @apply btn bg-charcoal text-white hover:bg-charcoal-soft; }
  .btn-ghost { @apply btn border border-gray-300 bg-white text-ink hover:bg-gray-50; }
  .btn-danger { @apply btn bg-danger text-white hover:opacity-90; }
  .card { @apply rounded-xl bg-surface p-5 shadow-sm border border-gray-200; }
  .input { @apply w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40; }
  .label { @apply mb-1 block text-sm font-medium text-gray-700; }
  .badge { @apply inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium; }
}
```

Then update the config so the file loads.

```ts
css: ['~/assets/css/main.css', 'leaflet/dist/leaflet.css'],
```

Use amber for the main action on a screen, charcoal for structure, and green and red only for status, exactly as the plan says.

## 5. Folder structure

```text
construction-dashboard/
  assets/css/main.css
  components/
    AppShell.vue          sidebar and top bar
    StatCard.vue          small number cards
    StatusBadge.vue       coloured status labels
    ConfirmDialog.vue     are you sure dialogs
    EmptyState.vue        friendly empty lists
  composables/
    useApi.ts             sends GraphQL requests
    useAuth.ts            login state and actions
    useFormat.ts          money, dates, names
  layouts/
    default.vue           company dashboard layout
    super.vue             super admin layout
    plain.vue             login pages
  middleware/
    auth.ts               company users only
    guest.ts              sends logged-in users onward
    super.ts              super admins only
  pages/
    login.vue
    join.vue              join with an invitation code
    index.vue             company overview
    projects/
    reviews/
    team/
    super/
  stores/
    auth.ts               logged-in user and tokens
  nuxt.config.ts
```

Pages for projects, reviews, team and super admin are added in the next parts.

## 6. The API connection

Create `composables/useApi.ts`. It sends every request with the access token. If the token has expired, it refreshes once using the refresh token and repeats the request, which matches the session design in the API.

```ts
import { GraphQLClient, ClientError } from 'graphql-request';

let refreshing: Promise<boolean> | null = null;

export const useApi = () => {
  const config = useRuntimeConfig();
  const auth = useAuthStore();
  const endpoint = `${config.public.apiUrl}/graphql`;

  const send = async <T = any>(
    query: string,
    variables: Record<string, unknown> = {},
    opts: { super?: boolean } = {}
  ): Promise<T> => {
    const headers: Record<string, string> = {};
    if (opts.super) {
      if (auth.superToken) headers['x-super-authorization'] = `Bearer ${auth.superToken}`;
    } else if (auth.token) {
      headers['authorization'] = `Bearer ${auth.token}`;
    }
    const client = new GraphQLClient(endpoint, { headers });
    return client.request<T>(query, variables);
  };

  const request = async <T = any>(
    query: string,
    variables: Record<string, unknown> = {},
    opts: { super?: boolean } = {}
  ): Promise<T> => {
    try {
      return await send<T>(query, variables, opts);
    } catch (err) {
      const code = (err as ClientError).response?.errors?.[0]?.extensions?.code;

      // An expired access token: refresh once, then repeat the request
      if (code === 'UNAUTHENTICATED' && !opts.super && auth.refreshToken) {
        refreshing ??= auth.refresh().finally(() => { refreshing = null; });
        const ok = await refreshing;
        if (ok) return send<T>(query, variables, opts);
        await auth.logout(false);
        await navigateTo('/login');
      }
      if (code === 'UNAUTHENTICATED' && opts.super) {
        auth.clearSuper();
        await navigateTo('/super/login');
      }
      throw toFriendlyError(err);
    }
  };

  return { request };
};

// Turns API errors into a short message for the screen
export const toFriendlyError = (err: unknown): Error => {
  const e = err as ClientError;
  const first = e.response?.errors?.[0];
  if (first?.extensions?.code === 'RATE_LIMITED') {
    return new Error('Too many attempts. Please wait a few minutes and try again.');
  }
  if (first?.message) return new Error(first.message);
  return new Error('Could not reach the server. Check your connection.');
};
```

The `refreshing` variable makes sure that if several requests fail at once, only one refresh happens, and the others wait for it. Without this, the API would see the same refresh token used twice and treat it as theft.

## 7. Auth store

Create `stores/auth.ts`. The company session keeps the access token in memory only, and the refresh token in the browser's local storage. The super admin token lives in session storage, so it disappears when the tab closes, which suits its higher risk.

```ts
import { defineStore } from 'pinia';
import { GraphQLClient } from 'graphql-request';

const LOGIN = `mutation($phone: String!, $password: String!, $device: DeviceInput!) {
  login(phone: $phone, password: $password, device: $device) {
    token refreshToken user { id companyId fullName role }
  }
}`;

const REFRESH = `mutation($refreshToken: String!, $device: DeviceInput!) {
  refreshSession(refreshToken: $refreshToken, device: $device) {
    token refreshToken user { id companyId fullName role }
  }
}`;

const LOGOUT = `mutation($refreshToken: String!) { logout(refreshToken: $refreshToken) }`;

type User = { id: string; companyId: string; fullName: string; role: string };

// A random ID for this browser, made once
const deviceId = () => {
  let id = localStorage.getItem('device_id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('device_id', id);
  }
  return id;
};

const device = () => ({ deviceId: deviceId(), deviceName: 'Web dashboard' });

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as User | null,
    token: null as string | null,
    refreshToken: (typeof localStorage !== 'undefined'
      ? localStorage.getItem('refresh_token')
      : null) as string | null,
    superToken: (typeof sessionStorage !== 'undefined'
      ? sessionStorage.getItem('super_token')
      : null) as string | null,
    superName: (typeof sessionStorage !== 'undefined'
      ? sessionStorage.getItem('super_name')
      : null) as string | null,
    ready: false,
  }),

  getters: {
    isLoggedIn: (s) => !!s.user,
    isSuper: (s) => !!s.superToken,
    role: (s) => s.user?.role ?? null,
    isStaff: (s) => ['OWNER', 'ENGINEER', 'ACCOUNTANT', 'SUPERVISOR'].includes(s.user?.role ?? ''),
    canSeeMoney: (s) => ['OWNER', 'ENGINEER', 'ACCOUNTANT'].includes(s.user?.role ?? ''),
    canManage: (s) => ['OWNER', 'ENGINEER'].includes(s.user?.role ?? ''),
  },

  actions: {
    client() {
      return new GraphQLClient(`${useRuntimeConfig().public.apiUrl}/graphql`);
    },

    setSession(p: { token: string; refreshToken: string; user: User }) {
      this.token = p.token;
      this.refreshToken = p.refreshToken;
      this.user = p.user;
      localStorage.setItem('refresh_token', p.refreshToken);
    },

    async login(phone: string, password: string) {
      const res: any = await this.client().request(LOGIN, { phone, password, device: device() });
      this.setSession(res.login);
    },

    // Called when the page opens, and when the access token expires
    async refresh(): Promise<boolean> {
      if (!this.refreshToken) return false;
      try {
        const res: any = await this.client().request(REFRESH, {
          refreshToken: this.refreshToken, device: device(),
        });
        this.setSession(res.refreshSession);
        return true;
      } catch {
        this.token = null;
        this.user = null;
        this.refreshToken = null;
        localStorage.removeItem('refresh_token');
        return false;
      }
    },

    async restore() {
      if (!this.user && this.refreshToken) await this.refresh();
      this.ready = true;
    },

    async logout(callApi = true) {
      if (callApi && this.refreshToken) {
        try { await this.client().request(LOGOUT, { refreshToken: this.refreshToken }); } catch {}
      }
      this.user = null;
      this.token = null;
      this.refreshToken = null;
      localStorage.removeItem('refresh_token');
    },

    setSuper(token: string, name: string) {
      this.superToken = token;
      this.superName = name;
      sessionStorage.setItem('super_token', token);
      sessionStorage.setItem('super_name', name);
    },

    clearSuper() {
      this.superToken = null;
      this.superName = null;
      sessionStorage.removeItem('super_token');
      sessionStorage.removeItem('super_name');
    },
  },
});
```

The store above uses `fullName`. If you applied the first and last name change in the API, ask for `firstName` and `lastName` in these queries and join them for display with a helper in `useFormat`.

A note on storing tokens in a browser. Local storage can be read by any script running on the page, so the dashboard must never load outside scripts it does not trust, and must never show user-written text as raw HTML. Vue escapes text by default, so avoid `v-html` on anything a user typed. A later hardening step is to move the refresh token into a secure cookie that scripts cannot read, which needs a small change on the API.

## 8. Route guards

Create three small files in `middleware/`.

`middleware/auth.ts` lets only logged-in company users through.

```ts
export default defineNuxtRouteMiddleware(async () => {
  const auth = useAuthStore();
  if (!auth.ready) await auth.restore();
  if (!auth.isLoggedIn) return navigateTo('/login');
});
```

`middleware/guest.ts` keeps logged-in users away from the login page.

```ts
export default defineNuxtRouteMiddleware(async () => {
  const auth = useAuthStore();
  if (!auth.ready) await auth.restore();
  if (auth.isLoggedIn) return navigateTo('/');
});
```

`middleware/super.ts` lets only a logged-in super admin through.

```ts
export default defineNuxtRouteMiddleware(() => {
  const auth = useAuthStore();
  if (!auth.isSuper) return navigateTo('/super/login');
});
```

These guards only decide what the screen shows. The real protection is the API, which checks every request. A person who tricks the guard would still get empty or refused answers.

## 9. The login page

Create `layouts/plain.vue`.

```vue
<template>
  <div class="flex min-h-screen items-center justify-center bg-charcoal p-4">
    <div class="w-full max-w-md">
      <div class="mb-6 text-center">
        <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand text-2xl font-black text-charcoal">C</div>
        <h1 class="text-xl font-bold text-white">Construction Platform</h1>
      </div>
      <div class="card"><slot /></div>
    </div>
  </div>
</template>
```

Create `pages/login.vue`.

```vue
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
    const msg = e?.response?.errors?.[0]?.message;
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
      <input id="phone" v-model="phone" class="input" type="tel" autocomplete="username" required />
    </div>

    <div>
      <label class="label" for="password">Password</label>
      <input id="password" v-model="password" class="input" type="password" autocomplete="current-password" required />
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
```

The API answers wrong password and unknown phone with the same message, so the login page never reveals which phone numbers are registered.

## 10. Join with a code

Create `pages/join.vue`. A person who received a code from their company fills this in, and lands in the right company with the right role.

```vue
<script setup lang="ts">
definePageMeta({ layout: 'plain', middleware: 'guest' });

const auth = useAuthStore();
const form = reactive({ code: '', fullName: '', phone: '', password: '' });
const error = ref('');
const busy = ref(false);

const JOIN = `mutation($input: JoinWithCodeInput!) {
  joinWithCode(input: $input) {
    token refreshToken user { id companyId fullName role }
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
    const res: any = await auth.client().request(JOIN, {
      input: {
        code: form.code.trim().toUpperCase(),
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        password: form.password,
        device: { deviceId: localStorage.getItem('device_id') || crypto.randomUUID(), deviceName: 'Web dashboard' },
      },
    });
    auth.setSession(res.joinWithCode);
    await navigateTo('/');
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || 'Could not join. Check the code and try again.';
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
    <div>
      <label class="label">Full name</label>
      <input v-model="form.fullName" class="input" required />
    </div>
    <div>
      <label class="label">Phone number</label>
      <input v-model="form.phone" class="input" type="tel" required />
    </div>
    <div>
      <label class="label">Password</label>
      <input v-model="form.password" class="input" type="password" autocomplete="new-password" required />
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <button class="btn-primary w-full" :disabled="busy">{{ busy ? 'Joining...' : 'Join' }}</button>

    <p class="text-center text-sm text-gray-600">
      Already have an account?
      <NuxtLink to="/login" class="font-semibold text-charcoal underline">Sign in</NuxtLink>
    </p>
  </form>
</template>
```

A new company owner registers through a separate page that calls `registerCompany`. That page is added in a later part, together with a short onboarding checklist.

## 11. Format helpers

Create `composables/useFormat.ts`, used on every screen.

```ts
export const useFormat = () => {
  const money = (value: string | number | null | undefined, currency = 'TZS') => {
    if (value === null || value === undefined) return '-';
    return `${currency} ${Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  };

  const date = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

  const dateTime = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleString('en-GB', {
          day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
        })
      : '-';

  const words = (s?: string | null) =>
    s ? s.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '-';

  return { money, date, dateTime, words };
};
```

Money comes from the API as text so no precision is lost, and is converted only when shown.

## 12. Run it

```bash
npm run dev
```

Open `http://localhost:3000/login`. With the API running, sign in with the owner you registered during the authentication tests. If the browser reports a cross-origin error, add `http://localhost:3000` to `ALLOWED_ORIGINS` in the API's `.env` and restart the API.

## 13. Test part one

1. Sign in with a correct phone and password. You are sent to the overview page, which does not exist yet and shows a Nuxt not found page for now.
2. Sign in with a wrong password. The red message shows and no page change happens.
3. Press the browser refresh. You stay signed in, because the refresh token restores the session.
4. Wait for the access token to expire, 15 minutes, or shorten its life on the API temporarily, then use any request. The dashboard refreshes quietly and repeats the request.
5. Open the login page while signed in. You are sent onward.
6. Create an invitation on the API, then use the join page with the code. You land signed in, with the right company and role.
7. Try five wrong passwords quickly, then more. After the API limit, the friendly rate limit message shows.

## 14. What comes next

Part two adds the layout with sidebar and top bar, the company overview with summary cards, and the projects list and project detail screens. Later parts add the report review queue with the map, budgets and expenses, documents, team and invitations, PDF downloads, and the super admin section. Each part is added to this same document.

## 15. Part two: layout and company overview

This part adds the main layout with a sidebar and top bar, a few small shared components, and the company overview page. The next parts add the projects screens.

## 16. Small shared components

Create `components/StatusBadge.vue`. It turns a status word from the API into a coloured label, using green only for done and approved, red only for delayed and rejected, as the brand rules say.

```vue
<script setup lang="ts">
const props = defineProps<{ status: string }>();
const { words } = useFormat();

const colours: Record<string, string> = {
  DONE: 'bg-green-100 text-success',
  APPROVED: 'bg-green-100 text-success',
  SIGNED: 'bg-green-100 text-success',
  COMPLETED: 'bg-green-100 text-success',
  IN_PROGRESS: 'bg-brand-light text-charcoal',
  CONSTRUCTION: 'bg-brand-light text-charcoal',
  PENDING_REVIEW: 'bg-orange-100 text-warning',
  SENT: 'bg-orange-100 text-warning',
  DELAYED: 'bg-red-100 text-danger',
  REJECTED: 'bg-red-100 text-danger',
};

const cls = computed(() => colours[props.status] ?? 'bg-gray-100 text-gray-700');
</script>

<template>
  <span class="badge" :class="cls">{{ words(status) }}</span>
</template>
```

Create `components/StatCard.vue`, the small number cards used on the overview.

```vue
<script setup lang="ts">
defineProps<{ label: string; value: string | number; hint?: string }>();
</script>

<template>
  <div class="card">
    <p class="text-sm text-gray-500">{{ label }}</p>
    <p class="mt-1 text-2xl font-bold text-charcoal">{{ value }}</p>
    <p v-if="hint" class="mt-1 text-xs text-gray-500">{{ hint }}</p>
  </div>
</template>
```

Create `components/EmptyState.vue`, for lists with nothing in them yet.

```vue
<script setup lang="ts">
defineProps<{ title: string; text?: string }>();
</script>

<template>
  <div class="rounded-xl border border-dashed border-gray-300 p-10 text-center">
    <p class="font-semibold text-charcoal">{{ title }}</p>
    <p v-if="text" class="mt-1 text-sm text-gray-500">{{ text }}</p>
    <div class="mt-4"><slot /></div>
  </div>
</template>
```

Create `components/ConfirmDialog.vue`, used before anything that cannot be undone.

```vue
<script setup lang="ts">
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';

defineProps<{ open: boolean; title: string; text?: string; confirmLabel?: string; danger?: boolean }>();
const emit = defineEmits<{ (e: 'confirm'): void; (e: 'cancel'): void }>();
</script>

<template>
  <Dialog :open="open" class="relative z-50" @close="emit('cancel')">
    <div class="fixed inset-0 bg-black/40" aria-hidden="true" />
    <div class="fixed inset-0 flex items-center justify-center p-4">
      <DialogPanel class="card w-full max-w-md">
        <DialogTitle class="text-lg font-semibold">{{ title }}</DialogTitle>
        <p v-if="text" class="mt-2 text-sm text-gray-600">{{ text }}</p>
        <div class="mt-5 flex justify-end gap-2">
          <button class="btn-ghost" @click="emit('cancel')">Cancel</button>
          <button :class="danger ? 'btn-danger' : 'btn-primary'" @click="emit('confirm')">
            {{ confirmLabel ?? 'Confirm' }}
          </button>
        </div>
      </DialogPanel>
    </div>
  </Dialog>
</template>
```

## 17. The main layout

The sidebar shows only the links a role may use. This is for convenience only, because the API still checks every request.

Create `layouts/default.vue`.

```vue
<script setup lang="ts">
import {
  HomeIcon, FolderIcon, ClipboardDocumentCheckIcon,
  UsersIcon, BellIcon, ArrowRightOnRectangleIcon, Bars3Icon, XMarkIcon,
} from '@heroicons/vue/24/outline';

const auth = useAuthStore();
const route = useRoute();
const open = ref(false);

const links = computed(() => {
  const all = [
    { to: '/', label: 'Overview', icon: HomeIcon, show: true },
    { to: '/projects', label: 'Projects', icon: FolderIcon, show: true },
    { to: '/reviews', label: 'Review queue', icon: ClipboardDocumentCheckIcon, show: ['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? '') },
    { to: '/team', label: 'Team', icon: UsersIcon, show: auth.canManage },
    { to: '/notifications', label: 'Notifications', icon: BellIcon, show: true },
  ];
  return all.filter((l) => l.show);
});

const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to));

const signOut = async () => {
  await auth.logout();
  await navigateTo('/login');
};

watch(() => route.path, () => (open.value = false));
</script>

<template>
  <div class="min-h-screen lg:flex">
    <!-- Sidebar -->
    <aside
      class="fixed inset-y-0 left-0 z-40 w-64 transform bg-charcoal text-white transition lg:static lg:translate-x-0"
      :class="open ? 'translate-x-0' : '-translate-x-full'"
    >
      <div class="flex h-16 items-center gap-3 px-5">
        <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-brand font-black text-charcoal">C</div>
        <span class="font-semibold">Construction</span>
      </div>

      <nav class="mt-4 space-y-1 px-3">
        <NuxtLink
          v-for="l in links" :key="l.to" :to="l.to"
          class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition"
          :class="isActive(l.to) ? 'bg-brand text-charcoal' : 'text-gray-300 hover:bg-charcoal-soft'"
        >
          <component :is="l.icon" class="h-5 w-5" />
          {{ l.label }}
        </NuxtLink>
      </nav>
    </aside>

    <div v-if="open" class="fixed inset-0 z-30 bg-black/40 lg:hidden" @click="open = false" />

    <!-- Main area -->
    <div class="flex min-w-0 flex-1 flex-col">
      <header class="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4">
        <button class="lg:hidden" aria-label="Menu" @click="open = !open">
          <component :is="open ? XMarkIcon : Bars3Icon" class="h-6 w-6" />
        </button>
        <div class="hidden lg:block" />
        <div class="flex items-center gap-4">
          <div class="text-right">
            <p class="text-sm font-semibold">{{ auth.user?.fullName }}</p>
            <p class="text-xs text-gray-500">{{ auth.role?.toLowerCase() }}</p>
          </div>
          <button class="btn-ghost" @click="signOut">
            <ArrowRightOnRectangleIcon class="mr-1 h-4 w-4" /> Sign out
          </button>
        </div>
      </header>

      <main class="flex-1 p-4 lg:p-8"><slot /></main>
    </div>
  </div>
</template>
```

## 18. Data for the overview

The overview needs a few numbers across projects. The API already has the `projects` query with progress and, for the right roles, budget amounts. Add one small query to the API so the overview does not need many requests.

In the API's GraphQL types.

```ts
type CompanyOverview {
  activeProjects: Int!
  pendingReviews: Int!
  unverifiedReports: Int!
  overdueTasks: Int!
  reportsThisWeek: Int!
}

extend type Query {
  companyOverview: CompanyOverview!
}
```

In the API, create the resolver in `src/graphql/resolvers/overview.ts`. It counts only what the caller can see, by reusing the permission filters.

```ts
import { accessibleBy } from '@casl/prisma';
import { Context } from '../../context.js';
import { requireUser } from '../../abilities/guard.js';

export const overviewResolvers = {
  Query: {
    companyOverview: async (_: unknown, __: unknown, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const projects = accessibleBy(ability, 'read').Project;
      const reports = accessibleBy(ability, 'read').ProgressReport;
      const tasks = accessibleBy(ability, 'read').Task;

      const [activeProjects, pendingReviews, unverifiedReports, overdueTasks, reportsThisWeek] =
        await Promise.all([
          ctx.prisma.project.count({ where: { AND: [projects, { phase: 'CONSTRUCTION' }] } }),
          ctx.prisma.progressReport.count({ where: { AND: [reports, { status: 'PENDING_REVIEW' }] } }),
          ctx.prisma.progressReport.count({
            where: { AND: [reports, { status: 'PENDING_REVIEW', locationVerified: false }] },
          }),
          ctx.prisma.task.count({
            where: { AND: [tasks, { dueDate: { lt: new Date() }, status: { in: ['NOT_STARTED', 'IN_PROGRESS', 'DELAYED'] } }] },
          }),
          ctx.prisma.progressReport.count({
            where: { AND: [reports, { capturedAt: { gte: weekAgo } }] },
          }),
        ]);

      return { activeProjects, pendingReviews, unverifiedReports, overdueTasks, reportsThisWeek };
    },
  },
};
```

Merge it into the API's resolvers index with the others, under `Query`.

## 19. The overview page

Create `pages/index.vue`. It shows the five numbers, then the projects that need attention.

```vue
<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { words } = useFormat();
const auth = useAuthStore();

const OVERVIEW = `query {
  companyOverview { activeProjects pendingReviews unverifiedReports overdueTasks reportsThisWeek }
  projects { id name type phase progressPercent client { name } }
}`;

const data = ref<any>(null);
const error = ref('');
const loading = ref(true);

const load = async () => {
  loading.value = true;
  error.value = '';
  try {
    data.value = await request(OVERVIEW);
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

onMounted(load);

const recent = computed(() => (data.value?.projects ?? []).slice(0, 6));
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Welcome, {{ auth.user?.fullName?.split(' ')[0] }}</h1>
      <p class="text-sm text-gray-500">Here is what needs your attention today.</p>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">
      {{ error }} <button class="underline" @click="load">Try again</button>
    </p>

    <div v-if="loading" class="text-sm text-gray-500">Loading...</div>

    <template v-else-if="data">
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Active projects" :value="data.companyOverview.activeProjects" />
        <StatCard label="Reports to review" :value="data.companyOverview.pendingReviews" />
        <StatCard
          label="Unverified location"
          :value="data.companyOverview.unverifiedReports"
          hint="Need a closer look"
        />
        <StatCard label="Overdue tasks" :value="data.companyOverview.overdueTasks" />
        <StatCard label="Reports this week" :value="data.companyOverview.reportsThisWeek" />
      </div>

      <div class="card">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="font-semibold">Projects</h2>
          <NuxtLink to="/projects" class="text-sm font-semibold underline">See all</NuxtLink>
        </div>

        <EmptyState
          v-if="recent.length === 0"
          title="No projects yet"
          text="Create your first project to start tracking work."
        >
          <NuxtLink v-if="auth.canManage" to="/projects/new" class="btn-primary">New project</NuxtLink>
        </EmptyState>

        <ul v-else class="divide-y divide-gray-100">
          <li v-for="p in recent" :key="p.id">
            <NuxtLink :to="`/projects/${p.id}`" class="flex items-center gap-4 py-3 hover:bg-gray-50">
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium">{{ p.name }}</p>
                <p class="text-xs text-gray-500">{{ p.client.name }} - {{ words(p.type) }}</p>
              </div>
              <StatusBadge :status="p.phase" />
              <div class="hidden w-40 sm:block">
                <div class="h-2 rounded-full bg-gray-200">
                  <div class="h-2 rounded-full bg-brand" :style="{ width: p.progressPercent + '%' }" />
                </div>
                <p class="mt-1 text-right text-xs text-gray-500">{{ p.progressPercent }}%</p>
              </div>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
```

The overview asks for everything in one request. A client or worker who opens this page sees only their own projects and numbers, because the API applies the same permission filters to both queries.

## 20. Test this part

1. Sign in as the owner. The sidebar shows Overview, Projects, Review queue, Team and Notifications, and the five number cards show zeros on a new company.
2. Sign in as a worker. The sidebar hides Review queue and Team.
3. Create a project and a report from the API tests, then reload the overview. The numbers and the project list update.
4. Shrink the browser window. The sidebar collapses and the menu button opens it.
5. Stop the API and reload. The red message appears with a Try again button, and starting the API again and pressing it loads the page.

## 21. What comes next

The next part adds the projects list and the new project form. After that, the project detail page with stages, tasks, budget and documents, then the report review queue with the map, the team page, PDF downloads, and the super admin section.

## 22. Part three: the projects screens

This part adds the projects list with search and filters, the new project form with a map to choose the site, and the project detail page with its tabs. The detail page starts with the overview and stages tabs here. Budget, documents and reports tabs come in the next parts.

## 23. Projects list

Create `pages/projects/index.vue`. It loads the projects the caller may read, and filters them in the browser, which is fine for the first few hundred projects.

```vue
<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { words, money } = useFormat();
const auth = useAuthStore();

const LIST = `query {
  projects {
    id name type phase progressPercent totalBudget spentTotal endDate
    client { name }
  }
}`;

const projects = ref<any[]>([]);
const loading = ref(true);
const error = ref('');

const search = ref('');
const phase = ref('');
const type = ref('');

onMounted(async () => {
  try {
    projects.value = (await request(LIST)).projects;
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
});

const filtered = computed(() =>
  projects.value.filter((p) => {
    const text = `${p.name} ${p.client.name}`.toLowerCase();
    return (
      text.includes(search.value.toLowerCase()) &&
      (!phase.value || p.phase === phase.value) &&
      (!type.value || p.type === type.value)
    );
  })
);
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold">Projects</h1>
      <NuxtLink v-if="auth.canManage" to="/projects/new" class="btn-primary">New project</NuxtLink>
    </div>

    <div class="grid gap-3 sm:grid-cols-3">
      <input v-model="search" class="input" placeholder="Search by project or client" />
      <select v-model="phase" class="input">
        <option value="">All phases</option>
        <option v-for="p in ['PLANNING','SIGNING','CONSTRUCTION','HANDOVER','COMPLETED']" :key="p" :value="p">{{ words(p) }}</option>
      </select>
      <select v-model="type" class="input">
        <option value="">All types</option>
        <option v-for="t in ['HOUSE','ROAD','COMMERCIAL','OTHER']" :key="t" :value="t">{{ words(t) }}</option>
      </select>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <EmptyState
      v-else-if="filtered.length === 0"
      title="No projects found"
      text="Try a different search, or create a new project."
    />

    <div v-else class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table class="min-w-full text-sm">
        <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th class="px-4 py-3">Project</th>
            <th class="px-4 py-3">Client</th>
            <th class="px-4 py-3">Phase</th>
            <th class="px-4 py-3">Progress</th>
            <th v-if="auth.canSeeMoney" class="px-4 py-3 text-right">Budget</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="p in filtered" :key="p.id" class="hover:bg-gray-50">
            <td class="px-4 py-3">
              <NuxtLink :to="`/projects/${p.id}`" class="font-medium underline-offset-2 hover:underline">{{ p.name }}</NuxtLink>
              <p class="text-xs text-gray-500">{{ words(p.type) }}</p>
            </td>
            <td class="px-4 py-3">{{ p.client.name }}</td>
            <td class="px-4 py-3"><StatusBadge :status="p.phase" /></td>
            <td class="w-48 px-4 py-3">
              <div class="h-2 rounded-full bg-gray-200">
                <div class="h-2 rounded-full bg-brand" :style="{ width: p.progressPercent + '%' }" />
              </div>
              <p class="mt-1 text-xs text-gray-500">{{ p.progressPercent }}%</p>
            </td>
            <td v-if="auth.canSeeMoney" class="px-4 py-3 text-right">
              <p>{{ money(p.totalBudget) }}</p>
              <p class="text-xs text-gray-500">spent {{ money(p.spentTotal) }}</p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
```

## 24. A map picker for the site

The site position decides the location check for every report, so choosing it carefully matters. A small map component lets the engineer click the exact spot, or type the coordinates. Create `components/SiteMap.vue`.

```vue
<script setup lang="ts">
import L from 'leaflet';

const props = defineProps<{
  lat: number | null;
  lng: number | null;
  radius?: number;
  editable?: boolean;
  points?: { lat: number; lng: number; label?: string; ok?: boolean }[];
}>();
const emit = defineEmits<{ (e: 'pick', v: { lat: number; lng: number }): void }>();

const el = ref<HTMLDivElement>();
let map: L.Map;
let marker: L.Marker | null = null;
let circle: L.Circle | null = null;
let pointLayer: L.LayerGroup;

// Default view: Dar es Salaam
const DEFAULT: [number, number] = [-6.8, 39.28];

const icon = L.divIcon({
  className: '',
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#FFB400;border:3px solid #2B2B2B"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const draw = () => {
  if (marker) { map.removeLayer(marker); marker = null; }
  if (circle) { map.removeLayer(circle); circle = null; }
  if (props.lat != null && props.lng != null) {
    marker = L.marker([props.lat, props.lng], { icon }).addTo(map);
    if (props.radius) {
      circle = L.circle([props.lat, props.lng], {
        radius: props.radius, color: '#FFB400', fillOpacity: 0.12,
      }).addTo(map);
    }
  }
  pointLayer.clearLayers();
  for (const p of props.points ?? []) {
    L.circleMarker([p.lat, p.lng], {
      radius: 7,
      color: p.ok ? '#2E9E4F' : '#D32F2F',
      fillOpacity: 0.8,
    }).bindTooltip(p.label ?? '').addTo(pointLayer);
  }
};

onMounted(() => {
  const start: [number, number] = props.lat != null && props.lng != null ? [props.lat, props.lng] : DEFAULT;
  map = L.map(el.value!).setView(start, props.lat != null ? 17 : 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);
  pointLayer = L.layerGroup().addTo(map);

  if (props.editable) {
    map.on('click', (e: L.LeafletMouseEvent) => emit('pick', { lat: e.latlng.lat, lng: e.latlng.lng }));
  }
  draw();
});

watch(() => [props.lat, props.lng, props.radius, props.points], () => {
  if (!map) return;
  draw();
  if (props.lat != null && props.lng != null) map.setView([props.lat, props.lng], Math.max(map.getZoom(), 16));
}, { deep: true });

onBeforeUnmount(() => map?.remove());
</script>

<template>
  <div ref="el" class="h-72 w-full rounded-lg border border-gray-300" />
</template>
```

The map tiles come from the free OpenStreetMap servers, which is fine for a dashboard with light use and carries the required credit line. For heavy use later, switch to a paid tile service.

## 25. New project form

Create `pages/projects/new.vue`. Only owners and engineers can open it. The form loads the company's clients, lets the engineer create a new client on the spot, and sends the budget as text so no precision is lost.

```vue
<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const auth = useAuthStore();
const { words } = useFormat();

if (!auth.canManage) await navigateTo('/projects');

const clients = ref<{ id: string; name: string; type: string }[]>([]);
const error = ref('');
const busy = ref(false);

const form = reactive({
  clientId: '',
  name: '',
  type: 'HOUSE',
  description: '',
  siteLat: null as number | null,
  siteLng: null as number | null,
  siteRadiusM: 200,
  totalBudget: '',
  startDate: '',
  endDate: '',
});

const newClient = reactive({ show: false, name: '', type: 'PERSON', phone: '' });

const loadClients = async () => {
  clients.value = (await request(`query { clients { id name type } }`)).clients;
};
onMounted(loadClients);

const addClient = async () => {
  error.value = '';
  try {
    const res: any = await request(
      `mutation($input: ClientInput!) { createClient(input: $input) { id name type } }`,
      { input: { type: newClient.type, name: newClient.name.trim(), phone: newClient.phone || null } }
    );
    await loadClients();
    form.clientId = res.createClient.id;
    Object.assign(newClient, { show: false, name: '', phone: '' });
  } catch (e: any) {
    error.value = e.message;
  }
};

const pick = (p: { lat: number; lng: number }) => {
  form.siteLat = Number(p.lat.toFixed(6));
  form.siteLng = Number(p.lng.toFixed(6));
};

const submit = async () => {
  error.value = '';
  if (!form.clientId) return (error.value = 'Choose a client.');
  if (form.siteLat == null || form.siteLng == null) return (error.value = 'Click the site on the map.');
  if (!/^\d+(\.\d{1,2})?$/.test(form.totalBudget)) return (error.value = 'Enter the budget as a number.');

  busy.value = true;
  try {
    const res: any = await request(
      `mutation($input: ProjectInput!) { createProject(input: $input) { id } }`,
      {
        input: {
          clientId: form.clientId,
          name: form.name.trim(),
          type: form.type,
          description: form.description || null,
          siteLat: form.siteLat,
          siteLng: form.siteLng,
          siteRadiusM: Number(form.siteRadiusM),
          totalBudget: form.totalBudget,
          startDate: form.startDate || null,
          endDate: form.endDate || null,
        },
      }
    );
    await navigateTo(`/projects/${res.createProject.id}`);
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <h1 class="text-2xl font-bold">New project</h1>

    <form class="card space-y-5" @submit.prevent="submit">
      <div>
        <label class="label">Client</label>
        <div class="flex gap-2">
          <select v-model="form.clientId" class="input" required>
            <option value="" disabled>Choose a client</option>
            <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }} ({{ words(c.type) }})</option>
          </select>
          <button type="button" class="btn-ghost whitespace-nowrap" @click="newClient.show = !newClient.show">New client</button>
        </div>

        <div v-if="newClient.show" class="mt-3 grid gap-3 rounded-lg bg-canvas p-3 sm:grid-cols-4">
          <input v-model="newClient.name" class="input sm:col-span-2" placeholder="Client name" />
          <select v-model="newClient.type" class="input">
            <option value="PERSON">Person</option>
            <option value="COMPANY">Company</option>
          </select>
          <button type="button" class="btn-dark" :disabled="newClient.name.trim().length < 2" @click="addClient">Add</button>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label">Project name</label>
          <input v-model="form.name" class="input" minlength="2" required />
        </div>
        <div>
          <label class="label">Type</label>
          <select v-model="form.type" class="input">
            <option v-for="t in ['HOUSE','ROAD','COMMERCIAL','OTHER']" :key="t" :value="t">{{ words(t) }}</option>
          </select>
        </div>
      </div>

      <div>
        <label class="label">Description</label>
        <textarea v-model="form.description" class="input" rows="3" />
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <div>
          <label class="label">Total budget (TZS)</label>
          <input v-model="form.totalBudget" class="input" inputmode="decimal" placeholder="150000000" required />
        </div>
        <div>
          <label class="label">Start date</label>
          <input v-model="form.startDate" class="input" type="date" />
        </div>
        <div>
          <label class="label">Planned end</label>
          <input v-model="form.endDate" class="input" type="date" />
        </div>
      </div>

      <div>
        <label class="label">Site location</label>
        <p class="mb-2 text-xs text-gray-500">Click the exact spot of the site. Photos taken far from here are flagged for review.</p>
        <SiteMap :lat="form.siteLat" :lng="form.siteLng" :radius="Number(form.siteRadiusM)" editable @pick="pick" />

        <div class="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label class="label">Latitude</label>
            <input v-model.number="form.siteLat" class="input" type="number" step="any" />
          </div>
          <div>
            <label class="label">Longitude</label>
            <input v-model.number="form.siteLng" class="input" type="number" step="any" />
          </div>
          <div>
            <label class="label">Allowed distance (metres)</label>
            <input v-model.number="form.siteRadiusM" class="input" type="number" min="20" max="5000" />
          </div>
        </div>
        <p class="mt-2 text-xs text-gray-500">A house plot suits 100 to 200 metres. A road needs a larger distance, or several measuring points later.</p>
      </div>

      <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

      <div class="flex justify-end gap-2">
        <NuxtLink to="/projects" class="btn-ghost">Cancel</NuxtLink>
        <button class="btn-primary" :disabled="busy">{{ busy ? 'Creating...' : 'Create project' }}</button>
      </div>
    </form>
  </div>
</template>
```

A road is long, so a single point with one radius does not fit it well. The schema keeps one site point for now. A later improvement is to allow several measuring points per project, and to accept a report near any of them.

## 26. Project detail page

Create `pages/projects/[id].vue`. It shows a header with the phase and actions, then tabs. This part builds the overview and stages tabs, and leaves places for the others.

```vue
<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const route = useRoute();
const { request } = useApi();
const { words, money, date } = useFormat();
const auth = useAuthStore();

const id = route.params.id as string;

const PROJECT = `query($id: ID!) {
  project(id: $id) {
    id name type phase description progressPercent
    siteLat siteLng siteRadiusM totalBudget spentTotal
    startDate endDate signedAt
    client { id name phone email }
    members { id role user { id fullName } }
  }
  stages(projectId: $id) {
    id name position status taskCount doneCount
    tasks { id title status priority dueDate progressPercent assignee { fullName } }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const tab = ref('overview');

const load = async () => {
  try {
    data.value = await request(PROJECT, { id });
    if (!data.value.project) error.value = 'Project not found.';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const tabs = computed(() => [
  { key: 'overview', label: 'Overview', show: true },
  { key: 'stages', label: 'Stages and tasks', show: true },
  { key: 'reports', label: 'Reports', show: true },
  { key: 'documents', label: 'Documents', show: true },
  { key: 'budget', label: 'Budget', show: auth.canSeeMoney },
].filter((t) => t.show));

const NEXT_PHASE: Record<string, string> = {
  PLANNING: 'SIGNING', SIGNING: 'CONSTRUCTION',
  CONSTRUCTION: 'HANDOVER', HANDOVER: 'COMPLETED',
};

const advance = async () => {
  error.value = '';
  try {
    await request(
      `mutation($id: ID!, $phase: ProjectPhase!) { changeProjectPhase(id: $id, phase: $phase) { id phase } }`,
      { id, phase: NEXT_PHASE[data.value.project.phase] }
    );
    await load();
  } catch (e: any) {
    error.value = e.message;
  }
};

const pdf = async () => {
  const config = useRuntimeConfig();
  const res = await fetch(`${config.public.apiUrl}/reports/project/${id}/pdf`, {
    headers: { authorization: `Bearer ${auth.token}` },
  });
  if (!res.ok) return (error.value = 'Could not create the PDF report.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `progress-${data.value.project.name}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
};
</script>

<template>
  <div class="space-y-6">
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>
    <p v-else-if="error && !data" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <template v-else-if="data?.project">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <NuxtLink to="/projects" class="text-sm text-gray-500 underline">Projects</NuxtLink>
          <h1 class="text-2xl font-bold">{{ data.project.name }}</h1>
          <div class="mt-1 flex items-center gap-2 text-sm text-gray-600">
            <StatusBadge :status="data.project.phase" />
            <span>{{ data.project.client.name }}</span>
            <span>- {{ words(data.project.type) }}</span>
          </div>
        </div>
        <div class="flex gap-2">
          <button class="btn-ghost" @click="pdf">Download PDF report</button>
          <button
            v-if="auth.canManage && NEXT_PHASE[data.project.phase]"
            class="btn-primary"
            @click="advance"
          >
            Move to {{ words(NEXT_PHASE[data.project.phase]) }}
          </button>
        </div>
      </div>

      <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

      <!-- Tabs -->
      <div class="flex gap-1 overflow-x-auto border-b border-gray-200">
        <button
          v-for="t in tabs" :key="t.key"
          class="whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500 hover:text-charcoal'"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Overview tab -->
      <div v-if="tab === 'overview'" class="grid gap-4 lg:grid-cols-3">
        <div class="card lg:col-span-2 space-y-4">
          <div>
            <p class="text-sm text-gray-500">Overall progress</p>
            <div class="mt-1 h-3 rounded-full bg-gray-200">
              <div class="h-3 rounded-full bg-brand" :style="{ width: data.project.progressPercent + '%' }" />
            </div>
            <p class="mt-1 text-sm font-semibold">{{ data.project.progressPercent }}%</p>
          </div>
          <p v-if="data.project.description" class="text-sm">{{ data.project.description }}</p>
          <dl class="grid grid-cols-2 gap-3 text-sm">
            <div><dt class="text-gray-500">Start</dt><dd>{{ date(data.project.startDate) }}</dd></div>
            <div><dt class="text-gray-500">Planned end</dt><dd>{{ date(data.project.endDate) }}</dd></div>
            <div><dt class="text-gray-500">Contract signed</dt><dd>{{ date(data.project.signedAt) }}</dd></div>
            <div v-if="auth.canSeeMoney"><dt class="text-gray-500">Budget</dt><dd>{{ money(data.project.totalBudget) }}</dd></div>
            <div v-if="auth.canSeeMoney"><dt class="text-gray-500">Spent</dt><dd>{{ money(data.project.spentTotal) }}</dd></div>
          </dl>
        </div>

        <div class="space-y-4">
          <div class="card">
            <h2 class="mb-2 font-semibold">Site</h2>
            <SiteMap :lat="data.project.siteLat" :lng="data.project.siteLng" :radius="data.project.siteRadiusM" />
          </div>
          <div class="card">
            <h2 class="mb-2 font-semibold">Team</h2>
            <ul class="space-y-1 text-sm">
              <li v-for="m in data.project.members" :key="m.id" class="flex justify-between">
                <span>{{ m.user.fullName }}</span>
                <span class="text-gray-500">{{ words(m.role) }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Stages tab -->
      <div v-else-if="tab === 'stages'" class="space-y-4">
        <EmptyState v-if="data.stages.length === 0" title="No stages yet" text="Add stages such as foundation, walls and roofing." />
        <div v-for="s in data.stages" :key="s.id" class="card">
          <div class="flex items-center justify-between">
            <h3 class="font-semibold">{{ s.position }}. {{ s.name }}</h3>
            <div class="flex items-center gap-3 text-sm text-gray-500">
              <span>{{ s.doneCount }} of {{ s.taskCount }} tasks done</span>
              <StatusBadge :status="s.status" />
            </div>
          </div>
          <ul class="mt-3 divide-y divide-gray-100 text-sm">
            <li v-for="t in s.tasks" :key="t.id" class="flex items-center gap-3 py-2">
              <span class="min-w-0 flex-1 truncate">{{ t.title }}</span>
              <span class="hidden text-gray-500 sm:block">{{ t.assignee?.fullName ?? 'Unassigned' }}</span>
              <span class="hidden text-gray-500 md:block">{{ date(t.dueDate) }}</span>
              <StatusBadge :status="t.status" />
            </li>
          </ul>
        </div>
      </div>

      <p v-else class="text-sm text-gray-500">This tab is added in the next part.</p>
    </template>
  </div>
</template>
```

The Move to button calls the same phase mutation as the API tests. If no signed contract exists, the API answers with a clear message, and the page shows it in the red box, so the engineer learns what is missing without anyone writing special code for it.

The PDF button uses a plain request with the login header, because a normal link cannot send the token.

## 27. Test this part

1. As an owner, open Projects and create a client on the fly in the new project form, click the site on the map, and create the project. You land on its detail page.
2. The overview tab shows the site on the map with the amber circle for the allowed distance.
3. Try to move the new project through its phases. Moving to Construction fails with the message about a signed contract until one exists.
4. As a worker or supervisor, open the same project. The Budget tab and the budget numbers are missing.
5. As an engineer not assigned to the project, open its link directly. The page says the project was not found.
6. Press Download PDF report. A PDF file is saved.
7. Search the projects list by client name, and filter by phase.

## 28. What comes next

The next parts add the stages and tasks forms, then the report review queue with the map, then budgets and expenses, documents with upload and signing, the team page with invitations, and finally the super admin section.
