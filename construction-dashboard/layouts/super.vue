<script setup lang="ts">
const auth = useAuthStore();
const route = useRoute();

const links = [
  { to: '/super', label: 'Overview' },
  { to: '/super/companies', label: 'Companies' },
  { to: '/super/audit', label: 'Audit log' },
  { to: '/super/tax-rule-packs', label: 'Tax rule packs' },
];
const isActive = (to: string) => (to === '/super' ? route.path === '/super' : route.path.startsWith(to));

const expiresAt = computed<number | null>(() =>
  auth.superExpiresAt ? new Date(auth.superExpiresAt).getTime() : null
);

const now = ref(Date.now());
const timer = setInterval(() => (now.value = Date.now()), 30_000);
onBeforeUnmount(() => clearInterval(timer));

const minutesLeft = computed(() =>
  expiresAt.value ? Math.max(0, Math.round((expiresAt.value - now.value) / 60_000)) : null
);

const { request } = useApi();
const signOut = async () => {
  try {
    await request(`mutation { superLogout }`, {}, { super: true });
  } catch {
    // local sign-out still happens
  }
  auth.clearSuper();
  await navigateTo('/super/login');
};
</script>

<template>
  <div class="min-h-screen">
    <div class="bg-danger px-4 py-1 text-center text-xs font-semibold uppercase tracking-wide text-white">
      Super admin - every action here is recorded
    </div>

    <header class="flex flex-wrap items-center justify-between gap-3 bg-charcoal px-4 py-3 text-white">
      <div class="flex items-center gap-6">
        <span class="font-bold">Platform</span>
        <nav class="flex gap-1">
          <NuxtLink
            v-for="l in links"
            :key="l.to"
            :to="l.to"
            class="rounded-lg px-3 py-1.5 text-sm font-medium"
            :class="isActive(l.to) ? 'bg-brand text-charcoal' : 'text-gray-300 hover:bg-charcoal-soft'"
          >
            {{ l.label }}
          </NuxtLink>
        </nav>
      </div>
      <div class="flex items-center gap-4 text-sm">
        <span v-if="minutesLeft !== null" :class="minutesLeft < 10 ? 'text-brand' : 'text-gray-400'">
          Session ends in {{ minutesLeft }} min
        </span>
        <span>{{ auth.superName }}</span>
        <button class="btn-ghost !py-1 text-charcoal" @click="signOut">Sign out</button>
      </div>
    </header>

    <p v-if="minutesLeft !== null && minutesLeft < 10" class="bg-orange-100 px-4 py-2 text-center text-sm text-warning">
      Your session ends soon. Finish what you are doing. You will sign in again with a new emailed code.
    </p>

    <main class="mx-auto max-w-7xl p-4 lg:p-8"><slot /></main>
  </div>
</template>
