# Dashboard: Super Admin Section

This guide adds the super admin section to the Nuxt dashboard. It is the platform owner's area: a separate login with an emailed code, a platform overview, the list of all companies, a company screen that opens only after you give a reason, and the audit log of everything a super admin does. It builds on the Super Admin change file, the Biometric Login change file (the emailed code), the Security Guide and the Nuxt Web Dashboard Guide.

The design stays the same as in the change file. You see totals first. Details of one company open only when you choose that company and say why. Every step is logged.

## 1. What this section is, and what it never does

- It lives under `/super`, with its own login page, its own layout and its own token. A normal company login can never open it.
- The overview shows only counts and recent activity. It never lists company data.
- A company opens only after you give a reason. That starts a support session of 60 minutes, and the reason is written to the audit log.
- Changes inside a company, such as suspending it, need an open support session for that company and a written reason.
- It does not show budget amounts. The project fields that hold money are hidden from anyone who is not a company role, and a super admin is not one. Support rarely needs amounts, and not showing them is the safer default.
- It does not create super admins. That is done only with the script on your own computer, as in the change file.

## 2. API additions

The change file gave the API `platformOverview`, `companies`, `companyDetail`, `auditLogs`, `superLogin`, `superVerifyCode` and `setCompanyActive`. The screens need a few small additions.

### 2.1 Type changes

Edit the existing types in the API's GraphQL schema.

```ts
# Add isActive to the existing User type
type User {
  id: ID!
  companyId: ID!
  fullName: String!
  phone: String
  email: String
  role: Role!
  isActive: Boolean!
}

# Add isActive to the existing Company type
type Company {
  id: ID!
  name: String!
  isActive: Boolean!
}

# Add sessionExpiresAt to the existing CompanyDetail type
type CompanyDetail {
  id: ID!
  name: String!
  isActive: Boolean!
  users: [User!]!
  projects: [Project!]!
  sessionId: ID!
  sessionExpiresAt: String!
}

# Replace the AuditEntry type with a richer one
type AuditEntry {
  id: ID!
  action: String!
  companyId: ID
  companyName: String
  superAdminName: String!
  targetType: String
  targetId: String
  details: String
  ipAddress: String
  createdAt: String!
}
```

Change two operations.

```ts
extend type Query {
  auditLogs(
    companyId: ID
    action: String
    hideRoutine: Boolean
    skip: Int
    take: Int
  ): [AuditEntry!]!
}

extend type Mutation {
  setCompanyActive(
    companyId: ID!
    sessionId: ID!
    active: Boolean!
    reason: String!
  ): Company!
  endSupportSession(sessionId: ID!): Boolean!
}
```

The old `setCompanyActive` and `auditLogs` definitions are replaced by these.

### 2.2 Audit entries with names

In `src/graphql/resolvers/superAdmin.ts`, add one helper above the resolvers. It turns audit rows into entries with the super admin's name and the company's name, in two lookups for the whole list.

```ts
const shapeAudit = async (ctx: Context, rows: any[]) => {
  const adminIds = [...new Set(rows.map((r) => r.superAdminId))];
  const companyIds = [...new Set(rows.map((r) => r.companyId).filter(Boolean))] as string[];

  const [admins, companies] = await Promise.all([
    ctx.prisma.superAdmin.findMany({
      where: { id: { in: adminIds } },
      select: { id: true, firstName: true, lastName: true },
    }),
    ctx.prisma.company.findMany({
      where: { id: { in: companyIds } },
      select: { id: true, name: true },
    }),
  ]);
  const adminNames = new Map(admins.map((a) => [a.id, `${a.firstName} ${a.lastName}`]));
  const companyNames = new Map(companies.map((c) => [c.id, c.name]));

  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    companyId: r.companyId,
    companyName: r.companyId ? companyNames.get(r.companyId) ?? null : null,
    superAdminName: adminNames.get(r.superAdminId) ?? 'Unknown',
    targetType: r.targetType,
    targetId: r.targetId,
    details: r.details ? JSON.stringify(r.details) : null,
    ipAddress: r.ipAddress,
    createdAt: r.createdAt.toISOString(),
  }));
};
```

Replace the `auditLogs` resolver, and the `recentActivity` mapping in `platformOverview`, so both use it.

```ts
auditLogs: async (
  _: unknown,
  { companyId, action, hideRoutine, skip = 0, take = 50 }: any,
  ctx: Context
) => {
  requireSuperAdmin(ctx);
  const logs = await ctx.prisma.auditLog.findMany({
    where: {
      AND: [
        companyId ? { companyId } : {},
        action ? { action } : {},
        // Routine reads stay in the log, they are only hidden from the default view
        hideRoutine ? { action: { notIn: ['VIEW_OVERVIEW', 'LIST_COMPANIES'] } } : {},
      ],
    },
    orderBy: { createdAt: 'desc' },
    skip,
    take: Math.min(take, 100),
  });
  return shapeAudit(ctx, logs);
},
```

In `platformOverview`, change the last part of the return to `recentActivity: await shapeAudit(ctx, recent)`.

Everything is still logged. The `hideRoutine` option only keeps the screen readable, because the overview and the company list are opened often.

### 2.3 The session limit on changes

The change file let `setCompanyActive` run without checking that a support session was open. Replace it, so every change is tied to an open session for that same company.

```ts
setCompanyActive: async (
  _: unknown,
  { companyId, sessionId, active, reason }: any,
  ctx: Context
) => {
  const sa = requireSuperAdmin(ctx);
  if (!reason?.trim()) throw new GraphQLError('A reason is required');

  const session = await ctx.prisma.supportSession.findFirst({
    where: {
      id: sessionId,
      superAdminId: sa.id,
      companyId,
      endedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
  if (!session) {
    throw new GraphQLError('Your support session for this company has ended. Open the company again.');
  }

  const before = await ctx.prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const after = await ctx.prisma.company.update({
    where: { id: companyId },
    data: { isActive: active },
  });

  await writeAudit(ctx, {
    action: active ? 'ENABLE_COMPANY' : 'DISABLE_COMPANY',
    companyId,
    sessionId,
    targetType: 'Company',
    targetId: companyId,
    details: { reason, before: before.isActive, after: after.isActive },
  });
  return after;
},

endSupportSession: async (_: unknown, { sessionId }: any, ctx: Context) => {
  const sa = requireSuperAdmin(ctx);
  const session = await ctx.prisma.supportSession.findFirst({
    where: { id: sessionId, superAdminId: sa.id, endedAt: null },
  });
  if (!session) return false;
  await ctx.prisma.supportSession.update({
    where: { id: sessionId },
    data: { endedAt: new Date() },
  });
  await writeAudit(ctx, {
    action: 'END_SUPPORT_SESSION',
    companyId: session.companyId,
    sessionId,
  });
  return true;
},
```

In `companyDetail`, add the expiry to the returned object.

```ts
return {
  id: company.id,
  name: company.name,
  isActive: company.isActive,
  users,
  projects,
  sessionId: session.id,
  sessionExpiresAt: session.expiresAt.toISOString(),
};
```

### 2.4 Make a suspension take effect at once

Suspending a company must stop its people immediately, not only at their next login. Add one check where every request is built. In `src/context.ts`, load the company with the user.

```ts
const dbUser = await prisma.user.findFirst({
  where: { id: payload.userId, companyId: payload.companyId, isActive: true },
  include: {
    projectMembers: { select: { projectId: true } },
    company: { select: { isActive: true } },
  },
});
if (!dbUser || !dbUser.company.isActive) return { prisma, user: null, ability: null, superAdmin, requestInfo };
```

Keep the `superAdmin` and `requestInfo` values the context already builds. Do the same in `login`, `loginWithGoogle` and `joinWithCode`, with a clear message, so a suspended company's people see why they cannot sign in.

```ts
const company = await ctx.prisma.company.findUnique({ where: { id: user.companyId } });
if (!company?.isActive) throw fail('This company account is suspended. Please contact support.', 'FORBIDDEN');
```

The `refreshSession` resolver from the biometric change file already checks this.

### 2.5 Last activity in the company list

In the `companies` resolver, replace the placeholder `lastActivityAt: null` with the time of the company's latest report, found in one extra query for the whole page.

```ts
const last = await ctx.prisma.progressReport.groupBy({
  by: ['companyId'],
  where: { companyId: { in: list.map((c) => c.id) } },
  _max: { receivedAt: true },
});
const lastMap = new Map(last.map((l) => [l.companyId, l._max.receivedAt]));

// then in the returned object
lastActivityAt: lastMap.get(c.id)?.toISOString() ?? null,
```

### 2.6 Only from places you trust (optional, recommended)

If you work from a few fixed places, such as your office and home, let the super admin token work only from those addresses. In `src/context.ts`, where the super token is read, add a check.

```ts
const allowed = (process.env.SUPER_ALLOWED_IPS || '').split(',').map((s) => s.trim()).filter(Boolean);
const ip = requestInfo.ip?.split(',')[0].trim() ?? '';
const ipOk = allowed.length === 0 || allowed.includes(ip);

if (superPayload && ipOk) { /* load the super admin as before */ }
```

Add the list to `.env`, for example `SUPER_ALLOWED_IPS="41.59.0.10,102.213.0.5"`. Leave it empty while you travel or while your address changes often. This only works when `TRUST_PROXY` is set correctly, since otherwise the API sees the proxy's address.

## 3. A composable for super admin calls

Every call here sends the super token in its own header, through the `super` option of `useApi`. Create `composables/useSuper.ts`.

```ts
export const useSuper = () => {
  const { request } = useApi();
  const call = <T = any>(query: string, variables: Record<string, unknown> = {}) =>
    request<T>(query, variables, { super: true });

  const overview = () =>
    call(`query {
      platformOverview {
        totalCompanies activeCompanies totalUsers totalProjects activeProjects
        reportsToday newCompaniesThisMonth
        recentActivity { id action companyName superAdminName createdAt }
      }
    }`);

  const companies = (search: string | null, skip: number, take: number) =>
    call(
      `query($search: String, $skip: Int, $take: Int) {
        companies(search: $search, skip: $skip, take: $take) {
          id name isActive userCount projectCount lastActivityAt
        }
      }`,
      { search: search || null, skip, take }
    );

  const openCompany = (companyId: string, reason: string) =>
    call(
      `query($companyId: ID!, $reason: String) {
        companyDetail(companyId: $companyId, reason: $reason) {
          id name isActive sessionId sessionExpiresAt
          users { id fullName phone email role isActive }
          projects { id name type phase progressPercent client { name } }
        }
      }`,
      { companyId, reason }
    );

  const setActive = (companyId: string, sessionId: string, active: boolean, reason: string) =>
    call(
      `mutation($companyId: ID!, $sessionId: ID!, $active: Boolean!, $reason: String!) {
        setCompanyActive(companyId: $companyId, sessionId: $sessionId, active: $active, reason: $reason) {
          id isActive
        }
      }`,
      { companyId, sessionId, active, reason }
    );

  const endSession = (sessionId: string) =>
    call(`mutation($sessionId: ID!) { endSupportSession(sessionId: $sessionId) }`, { sessionId });

  const audit = (f: {
    companyId?: string | null; action?: string | null;
    hideRoutine?: boolean; skip?: number; take?: number;
  }) =>
    call(
      `query($companyId: ID, $action: String, $hideRoutine: Boolean, $skip: Int, $take: Int) {
        auditLogs(companyId: $companyId, action: $action, hideRoutine: $hideRoutine, skip: $skip, take: $take) {
          id action companyId companyName superAdminName targetType targetId
          details ipAddress createdAt
        }
      }`,
      {
        companyId: f.companyId || null, action: f.action || null,
        hideRoutine: f.hideRoutine ?? false, skip: f.skip ?? 0, take: f.take ?? 51,
      }
    );

  return { overview, companies, openCompany, setActive, endSession, audit };
};
```

The lists ask for one more row than they show. If the extra row comes back, there is a next page. This avoids a separate count query.

A small helper turns action codes into plain words. Create `composables/useAuditText.ts`.

```ts
export const useAuditText = () => {
  const labels: Record<string, string> = {
    SUPER_LOGIN: 'Signed in',
    SUPER_LOGIN_CODE_SENT: 'Login code sent',
    VIEW_OVERVIEW: 'Viewed the platform overview',
    LIST_COMPANIES: 'Browsed the company list',
    VIEW_COMPANY: 'Opened a company',
    DISABLE_COMPANY: 'Suspended a company',
    ENABLE_COMPANY: 'Reactivated a company',
    END_SUPPORT_SESSION: 'Ended a support session',
  };
  const text = (action: string) => labels[action] ?? action;

  // Changes stand out from reads
  const isChange = (action: string) => ['DISABLE_COMPANY', 'ENABLE_COMPANY'].includes(action);

  return { text, isChange, actions: Object.keys(labels) };
};
```

## 4. The super admin layout

The layout looks clearly different from the company dashboard, with a red band on top, so nobody mistakes which area they are in. It also shows when the two-hour token ends. Create `layouts/super.vue`.

```vue
<script setup lang="ts">
const auth = useAuthStore();
const route = useRoute();

const links = [
  { to: '/super', label: 'Overview' },
  { to: '/super/companies', label: 'Companies' },
  { to: '/super/audit', label: 'Audit log' },
];
const isActive = (to: string) => (to === '/super' ? route.path === '/super' : route.path.startsWith(to));

// Read the end time from the token itself, only to tell the person
const expiresAt = computed<number | null>(() => {
  try {
    const part = auth.superToken!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part)).exp * 1000;
  } catch {
    return null;
  }
});

const now = ref(Date.now());
const timer = setInterval(() => (now.value = Date.now()), 30_000);
onBeforeUnmount(() => clearInterval(timer));

const minutesLeft = computed(() =>
  expiresAt.value ? Math.max(0, Math.round((expiresAt.value - now.value) / 60_000)) : null
);

const signOut = async () => {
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
            v-for="l in links" :key="l.to" :to="l.to"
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
```

## 5. The login page with the emailed code

Login has two steps. The password goes first, then the server emails a six-digit code that lasts ten minutes. Create `pages/super/login.vue`.

```vue
<script setup lang="ts">
definePageMeta({ layout: 'plain' });

const auth = useAuthStore();
if (auth.isSuper) await navigateTo('/super');

const STEP1 = `mutation($email: String!, $password: String!) {
  superLogin(email: $email, password: $password) { loginId message }
}`;
const STEP2 = `mutation($loginId: ID!, $code: String!) {
  superVerifyCode(loginId: $loginId, code: $code) { token firstName lastName }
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
      email: email.value.trim(), password: password.value,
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
      loginId: loginId.value, code: code.value.trim(),
    });
    const p = res.superVerifyCode;
    auth.setSuper(p.token, `${p.firstName} ${p.lastName}`);
    password.value = ''; // the password is no longer needed in memory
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
          v-model="code" class="input text-center font-mono text-2xl tracking-[0.4em]"
          inputmode="numeric" maxlength="6" autocomplete="one-time-code" required
        />
      </div>
      <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
      <button class="btn-primary w-full" :disabled="busy || code.length !== 6">{{ busy ? 'Checking...' : 'Sign in' }}</button>
      <div class="flex items-center justify-between text-sm">
        <button type="button" class="underline" @click="back">Back</button>
        <button type="button" class="underline disabled:opacity-50" :disabled="secondsLeft > 0 || busy" @click="sendCode">
          {{ secondsLeft > 0 ? `Send again in ${secondsLeft}s` : 'Send a new code' }}
        </button>
      </div>
    </form>
  </div>
</template>
```

The password stays in memory only until the code step finishes, so a new code can be requested without typing it again. It is cleared on success and when going back. The API locks a code after five wrong tries and expires it after ten minutes, and the login attempts are rate limited, as in the Security Guide.

The page says the same thing for a wrong password and an unknown email, as the API does, so it reveals nothing about which emails exist.

## 6. The overview page

Create `pages/super/index.vue`. Only counts and recent activity.

```vue
<script setup lang="ts">
definePageMeta({ layout: 'super', middleware: 'super' });

const sup = useSuper();
const { dateTime } = useFormat();
const { text, isChange } = useAuditText();

const data = ref<any>(null);
const error = ref('');

onMounted(async () => {
  try {
    data.value = (await sup.overview()).platformOverview;
  } catch (e: any) {
    error.value = e.message;
  }
});
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Platform overview</h1>
      <p class="text-sm text-gray-500">Totals only. Open a company to see its details.</p>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-else-if="!data" class="text-sm text-gray-500">Loading...</p>

    <template v-else>
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Companies" :value="data.totalCompanies" :hint="`${data.activeCompanies} active`" />
        <StatCard label="Users" :value="data.totalUsers" />
        <StatCard label="Projects" :value="data.totalProjects" :hint="`${data.activeProjects} in construction`" />
        <StatCard label="Reports today" :value="data.reportsToday" />
        <StatCard label="New companies this month" :value="data.newCompaniesThisMonth" />
      </div>

      <div class="card">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="font-semibold">Recent activity</h2>
          <NuxtLink to="/super/audit" class="text-sm font-semibold underline">Full audit log</NuxtLink>
        </div>
        <ul class="divide-y divide-gray-100 text-sm">
          <li v-for="a in data.recentActivity" :key="a.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <span :class="isChange(a.action) ? 'font-semibold text-danger' : ''">
              {{ text(a.action) }}<span v-if="a.companyName"> - {{ a.companyName }}</span>
            </span>
            <span class="text-xs text-gray-500">{{ a.superAdminName }} - {{ dateTime(a.createdAt) }}</span>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
```

## 7. The companies list

Create `pages/super/companies/index.vue`. It searches by name and pages through the companies.

```vue
<script setup lang="ts">
definePageMeta({ layout: 'super', middleware: 'super' });

const sup = useSuper();
const { date } = useFormat();

const PAGE = 20;
const rows = ref<any[]>([]);
const search = ref('');
const page = ref(0);
const hasNext = ref(false);
const loading = ref(true);
const error = ref('');

const load = async () => {
  loading.value = true;
  try {
    const res = (await sup.companies(search.value, page.value * PAGE, PAGE + 1)).companies;
    hasNext.value = res.length > PAGE;
    rows.value = res.slice(0, PAGE);
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

// Wait for the person to stop typing before asking the server
let wait: ReturnType<typeof setTimeout>;
watch(search, () => {
  clearTimeout(wait);
  wait = setTimeout(() => { page.value = 0; load(); }, 400);
});
watch(page, load);
</script>

<template>
  <div class="space-y-6">
    <h1 class="text-2xl font-bold">Companies</h1>
    <input v-model="search" class="input max-w-sm" placeholder="Search by company name" />

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <EmptyState v-else-if="rows.length === 0" title="No companies found" />

    <div v-else class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table class="min-w-full text-sm">
        <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th class="px-4 py-3">Company</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Users</th>
            <th class="px-4 py-3 text-right">Projects</th>
            <th class="px-4 py-3">Last report</th>
            <th class="px-4 py-3" />
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="c in rows" :key="c.id" class="hover:bg-gray-50">
            <td class="px-4 py-3 font-medium">{{ c.name }}</td>
            <td class="px-4 py-3">
              <span class="badge" :class="c.isActive ? 'bg-green-100 text-success' : 'bg-red-100 text-danger'">
                {{ c.isActive ? 'Active' : 'Suspended' }}
              </span>
            </td>
            <td class="px-4 py-3 text-right">{{ c.userCount }}</td>
            <td class="px-4 py-3 text-right">{{ c.projectCount }}</td>
            <td class="px-4 py-3 text-xs text-gray-500">{{ c.lastActivityAt ? date(c.lastActivityAt) : 'No reports yet' }}</td>
            <td class="px-4 py-3 text-right">
              <NuxtLink :to="`/super/companies/${c.id}`" class="btn-ghost">Open</NuxtLink>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="flex items-center justify-between text-sm">
      <button class="btn-ghost" :disabled="page === 0" @click="page--">Previous</button>
      <span class="text-gray-500">Page {{ page + 1 }}</span>
      <button class="btn-ghost" :disabled="!hasNext" @click="page++">Next</button>
    </div>
  </div>
</template>
```

The list shows only counts and status, so opening this page reveals no company data. Pressing Open leads to the screen that asks for a reason.

## 8. One company, behind a reason

Create `pages/super/companies/[id].vue`. It has two stages. First a short form that asks why you are opening the company. Then, only after that, the details load, which is the moment the API starts the support session and writes the log.

```vue
<script setup lang="ts">
import { onBeforeRouteLeave } from 'vue-router';

definePageMeta({ layout: 'super', middleware: 'super' });

const route = useRoute();
const sup = useSuper();
const { words, dateTime } = useFormat();
const { text, isChange } = useAuditText();

const id = route.params.id as string;

// ---------- Stage one: the reason ----------
const REASONS = ['Support request', 'Billing or plan', 'Security check', 'Other'];
const reasonKind = ref(REASONS[0]);
const reasonText = ref('');
const reasonError = ref('');

const detail = ref<any>(null);
const history = ref<any[]>([]);
const error = ref('');
const busy = ref(false);

const open = async () => {
  reasonError.value = '';
  if (reasonKind.value === 'Other' && reasonText.value.trim().length < 5) {
    return (reasonError.value = 'Please describe the reason.');
  }
  const reason = reasonText.value.trim()
    ? `${reasonKind.value}: ${reasonText.value.trim()}`
    : reasonKind.value;

  busy.value = true;
  try {
    detail.value = (await sup.openCompany(id, reason)).companyDetail;
    await loadHistory();
  } catch (e: any) {
    reasonError.value = e.message;
  } finally {
    busy.value = false;
  }
};

const loadHistory = async () => {
  history.value = (await sup.audit({ companyId: id, take: 20 })).auditLogs;
};

// ---------- Stage two: working inside the company ----------
const expired = computed(
  () => detail.value && new Date(detail.value.sessionExpiresAt).getTime() < Date.now()
);

const dlg = reactive({ open: false, active: false, reason: '', busy: false, error: '' });

const askSuspend = (active: boolean) =>
  Object.assign(dlg, { open: true, active, reason: '', busy: false, error: '' });

const saveStatus = async () => {
  dlg.error = '';
  if (dlg.reason.trim().length < 5) return (dlg.error = 'Write a reason of a few words.');
  dlg.busy = true;
  try {
    const res = (await sup.setActive(id, detail.value.sessionId, dlg.active, dlg.reason.trim())).setCompanyActive;
    detail.value.isActive = res.isActive;
    dlg.open = false;
    await loadHistory();
  } catch (e: any) {
    dlg.error = e.message;
  } finally {
    dlg.busy = false;
  }
};

const endSession = async () => {
  if (!detail.value) return;
  try { await sup.endSession(detail.value.sessionId); } catch {}
};

const finish = async () => {
  await endSession();
  detail.value = null;
  await navigateTo('/super/companies');
};

// Leaving the page also ends the session
onBeforeRouteLeave(async () => { await endSession(); });
</script>

<template>
  <div class="space-y-6">
    <NuxtLink to="/super/companies" class="text-sm text-gray-500 underline">Companies</NuxtLink>

    <!-- Stage one -->
    <form v-if="!detail" class="card mx-auto max-w-lg space-y-4" @submit.prevent="open">
      <h1 class="text-xl font-bold">Open this company</h1>
      <p class="text-sm text-gray-600">
        You are about to see a company's users and projects. Your reason is written to the audit log, and a support session of 60 minutes starts.
      </p>
      <div>
        <label class="label">Reason</label>
        <select v-model="reasonKind" class="input">
          <option v-for="r in REASONS" :key="r" :value="r">{{ r }}</option>
        </select>
      </div>
      <div>
        <label class="label">Details {{ reasonKind === 'Other' ? '' : '(optional)' }}</label>
        <textarea v-model="reasonText" class="input" rows="3" placeholder="For example: the owner asked us to check why reports are not arriving" />
      </div>
      <p v-if="reasonError" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ reasonError }}</p>
      <button class="btn-primary w-full" :disabled="busy">{{ busy ? 'Opening...' : 'Open company' }}</button>
    </form>

    <!-- Stage two -->
    <template v-else>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-2xl font-bold">{{ detail.name }}</h1>
          <span class="badge mt-1" :class="detail.isActive ? 'bg-green-100 text-success' : 'bg-red-100 text-danger'">
            {{ detail.isActive ? 'Active' : 'Suspended' }}
          </span>
        </div>
        <div class="flex gap-2">
          <button v-if="detail.isActive" class="btn-danger" :disabled="expired" @click="askSuspend(false)">Suspend company</button>
          <button v-else class="btn-primary" :disabled="expired" @click="askSuspend(true)">Reactivate company</button>
          <button class="btn-dark" @click="finish">End session</button>
        </div>
      </div>

      <p class="rounded-lg px-3 py-2 text-sm" :class="expired ? 'bg-red-50 text-danger' : 'bg-orange-50 text-warning'">
        {{ expired
          ? 'Your support session has ended. Go back and open the company again to make changes.'
          : `Support session open until ${dateTime(detail.sessionExpiresAt)}. Everything you do here is recorded.` }}
      </p>

      <div class="grid gap-6 lg:grid-cols-2">
        <div class="card">
          <h2 class="mb-3 font-semibold">People ({{ detail.users.length }})</h2>
          <div class="max-h-96 overflow-y-auto">
            <table class="min-w-full text-sm">
              <tbody class="divide-y divide-gray-100">
                <tr v-for="u in detail.users" :key="u.id" :class="u.isActive ? '' : 'opacity-60'">
                  <td class="py-2">
                    <p class="font-medium">{{ u.fullName }}</p>
                    <p class="text-xs text-gray-500">{{ u.phone ?? '' }} {{ u.email ?? '' }}</p>
                  </td>
                  <td class="py-2 text-right text-xs text-gray-600">{{ words(u.role) }}<span v-if="!u.isActive"> (off)</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h2 class="mb-3 font-semibold">Projects ({{ detail.projects.length }})</h2>
          <div class="max-h-96 overflow-y-auto">
            <ul class="divide-y divide-gray-100 text-sm">
              <li v-for="p in detail.projects" :key="p.id" class="flex items-center justify-between gap-3 py-2">
                <div class="min-w-0">
                  <p class="truncate font-medium">{{ p.name }}</p>
                  <p class="text-xs text-gray-500">{{ p.client.name }} - {{ words(p.type) }}</p>
                </div>
                <div class="flex items-center gap-2">
                  <span class="text-xs text-gray-500">{{ p.progressPercent }}%</span>
                  <StatusBadge :status="p.phase" />
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div class="card">
        <h2 class="mb-3 font-semibold">Recent audit history for this company</h2>
        <p v-if="history.length === 0" class="text-sm text-gray-500">Nothing yet.</p>
        <ul v-else class="divide-y divide-gray-100 text-sm">
          <li v-for="a in history" :key="a.id" class="flex flex-wrap justify-between gap-2 py-2">
            <span :class="isChange(a.action) ? 'font-semibold text-danger' : ''">{{ text(a.action) }}</span>
            <span class="text-xs text-gray-500">{{ a.superAdminName }} - {{ dateTime(a.createdAt) }}</span>
          </li>
        </ul>
      </div>
    </template>

    <FormDialog
      :open="dlg.open"
      :title="dlg.active ? 'Reactivate this company' : 'Suspend this company'"
      :submit-label="dlg.active ? 'Reactivate' : 'Suspend'"
      :busy="dlg.busy"
      :error="dlg.error"
      @submit="saveStatus"
      @close="dlg.open = false"
    >
      <p class="text-sm text-gray-600">
        {{ dlg.active
          ? 'The company\'s people will be able to sign in and use the app again.'
          : 'Everyone in this company is blocked at their next request, on the app and the web. Nothing is deleted.' }}
      </p>
      <div>
        <label class="label">Reason</label>
        <textarea v-model="dlg.reason" class="input" rows="3" required />
        <p class="mt-1 text-xs text-gray-500">The reason is written to the audit log with your name.</p>
      </div>
    </FormDialog>
  </div>
</template>
```

The suspend button is disabled once the 60 minutes pass, and the API refuses the change too, since it checks the session. The person must open the company again, which gives a fresh session and a fresh log entry.

Suspending is the strongest action on this screen, and it stops a company's work on site. Use it only for clear reasons such as an unpaid plan after notice, a security problem, or the owner's own request, and tell the company owner when you do it.

## 9. The audit log

Create `pages/super/audit.vue`.

```vue
<script setup lang="ts">
definePageMeta({ layout: 'super', middleware: 'super' });

const sup = useSuper();
const { dateTime } = useFormat();
const { text, isChange, actions } = useAuditText();

const PAGE = 50;
const rows = ref<any[]>([]);
const companies = ref<{ id: string; name: string }[]>([]);
const companyId = ref('');
const action = ref('');
const hideRoutine = ref(true);
const page = ref(0);
const hasNext = ref(false);
const loading = ref(true);
const error = ref('');

const load = async () => {
  loading.value = true;
  try {
    const res = (await sup.audit({
      companyId: companyId.value, action: action.value,
      hideRoutine: hideRoutine.value, skip: page.value * PAGE, take: PAGE + 1,
    })).auditLogs;
    hasNext.value = res.length > PAGE;
    rows.value = res.slice(0, PAGE);
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};

onMounted(async () => {
  try {
    companies.value = (await sup.companies(null, 0, 50)).companies;
  } catch {}
  await load();
});

watch([companyId, action, hideRoutine], () => { page.value = 0; load(); });
watch(page, load);

const pretty = (json: string | null) => {
  if (!json) return '';
  try { return JSON.stringify(JSON.parse(json), null, 2); } catch { return json; }
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Audit log</h1>
      <p class="text-sm text-gray-500">Every super admin action, newest first. Entries cannot be edited or deleted here.</p>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <select v-model="companyId" class="input w-56">
        <option value="">All companies</option>
        <option v-for="c in companies" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
      <select v-model="action" class="input w-56">
        <option value="">All actions</option>
        <option v-for="a in actions" :key="a" :value="a">{{ text(a) }}</option>
      </select>
      <label class="flex items-center gap-2 text-sm">
        <input v-model="hideRoutine" type="checkbox" class="h-4 w-4 rounded border-gray-300" />
        Hide routine views
      </label>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>
    <EmptyState v-else-if="rows.length === 0" title="No entries match" />

    <div v-else class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table class="min-w-full text-sm">
        <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th class="px-4 py-3">When</th>
            <th class="px-4 py-3">Who</th>
            <th class="px-4 py-3">What</th>
            <th class="px-4 py-3">Company</th>
            <th class="px-4 py-3">From</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="a in rows" :key="a.id" class="align-top">
            <td class="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{{ dateTime(a.createdAt) }}</td>
            <td class="px-4 py-3">{{ a.superAdminName }}</td>
            <td class="px-4 py-3">
              <span :class="isChange(a.action) ? 'font-semibold text-danger' : ''">{{ text(a.action) }}</span>
              <details v-if="a.details" class="mt-1">
                <summary class="cursor-pointer text-xs text-gray-500">Details</summary>
                <pre class="mt-1 whitespace-pre-wrap rounded bg-canvas p-2 text-xs">{{ pretty(a.details) }}</pre>
              </details>
            </td>
            <td class="px-4 py-3">{{ a.companyName ?? '-' }}</td>
            <td class="px-4 py-3 text-xs text-gray-500">{{ a.ipAddress ?? '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="flex items-center justify-between text-sm">
      <button class="btn-ghost" :disabled="page === 0" @click="page--">Previous</button>
      <span class="text-gray-500">Page {{ page + 1 }}</span>
      <button class="btn-ghost" :disabled="!hasNext" @click="page++">Next</button>
    </div>
  </div>
</template>
```

The company filter lists the first 50 companies. When you have many more, replace it with a search box that calls the same company search. The details of a change, such as the reason and the old and new status, are one click away under Details.

There is no delete or edit button anywhere, and the API has no such mutation either. For the log to be trustworthy, the database account used by the API should also have no right to delete or update rows in the audit table, as the change file advised.

## 10. Habits for the person with this power

- Open a company only when you need to, and write a real reason. The reason is what makes the log useful, to you and to anyone who asks later.
- Prefer asking the company owner to show you the problem on their own screen over looking at their data yourself.
- Do not copy company data out of the system into chats, spreadsheets or emails.
- End the session when you finish. The button does it, and leaving the page does it too.
- Read the audit log weekly. A line you do not remember making is a warning to change your password and look at how your email and computer are protected.
- Keep your super admin email protected with its own strong password and two-step verification, since it receives the login codes. Whoever controls that mailbox and knows the password controls the platform.
- Create a second super admin account for a person you trust deeply, so one lost email does not lock you out of your own platform. Each extra account is more risk, so keep it to one or two.
- Tell customers in your terms that platform staff may open their data for support, and that every access is logged.

## 11. Test it

Prepare two companies with a few users and projects, and your super admin account from the script.

1. Open `/super/login`. Enter a wrong password. The message is the same one you would get for an unknown email.
2. Enter the right password. An email arrives with six digits. Enter a wrong code. It is refused. Five wrong codes lock that code, and sending a new one works after a minute.
3. Enter the right code. You land on the overview with a red band at the top and the minutes left in the header.
4. The overview shows counts only. The recent activity lists your sign in.
5. Open Companies and search for part of a name. Last report dates and counts show, with no personal details.
6. Press Open on a company. The reason form appears first. Pick Other and leave the details empty. It asks for a description. Give a reason, and the company opens with a session banner.
7. Open the audit log. A new entry says Opened a company, with your name, the company, and your reason under Details.
8. Suspend the company with a reason. In another browser, a user of that company is blocked on their very next request, and a login attempt shows the suspended message.
9. Reactivate it. The same user works again.
10. Press End session, then open the company again. A new session and a new log entry appear.
11. Wait until the banner says the session has ended, then try suspending. The button is disabled, and a direct call is refused by the API.
12. In the audit log, tick and untick Hide routine views. Overview and list entries disappear and return, and nothing is deleted.
13. Sign in to the normal dashboard as a company owner and open `/super`. You are sent to the super admin login, and calling the super queries with a company token is refused.
14. Use a company token in the super header. The API refuses it, because the two tokens are signed with different secrets.
15. Close the tab and open the dashboard again. You are signed out of the super admin area, because the token is kept only for the life of the tab.
16. If you set `SUPER_ALLOWED_IPS`, try from a network that is not listed. The token does not work there.

## 12. What comes next

The web dashboard is now complete: the company screens, the team page and the super admin section. The next document starts the Flutter app: project setup, the same brand colours, login with the invitation code and biometrics, the secure token store, and the first screens. After that come the camera with location stamping, the offline queue, and notifications.
