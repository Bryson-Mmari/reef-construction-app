# Dashboard: Team and Invitations

This guide adds the team page to the Nuxt dashboard: the list of people in the company, invitation codes and links, adding members to projects, deactivating people who leave, and the owner's switch that gives an accountant company-wide access. It builds on the Nuxt Web Dashboard Guide, the Authentication Guide, the CASL Permissions Guide and the change file for clients.

Owners manage the whole team. Engineers can invite and add people only to their own projects. Everyone else never sees this page, and the API refuses their calls anyway.

## 1. What the screens do

- A People tab: everyone in the company with role, projects and status.
- An Invitations tab: invitations that are waiting, used, cancelled or expired, with a Cancel button for the waiting ones.
- An Invite dialog that creates a code and a link, shows them once, and shares them by WhatsApp in English or Swahili.
- An Add member dialog on each project, so an engineer can put people on the project's team.
- A switch, for owners only, that gives an accountant access to every project with its amounts.
- Deactivate and reactivate, for owners only, which cuts a person off at once.

## 2. Who can do what

| Action | Owner | Engineer | Others |
| --- | --- | --- | --- |
| See the team page | All people, full details | All active people, contacts only for shared projects | No |
| Invite engineer or accountant | Yes | No | No |
| Invite supervisor, worker or client | Yes | Yes, into their own projects only | No |
| Invite an owner | Nobody can | Nobody can | No |
| Add a member to a project | Yes | Yes, own projects | No |
| Switch company-wide access on or off | Yes, accountants only | No | No |
| Deactivate or reactivate a person | Yes, not themselves | No | No |
| Cancel an invitation | All | Only their own | No |

These rules live in the API. The screens hide what a role cannot use, which is a convenience, not protection.

## 3. API additions

The Authentication Guide already has `createInvitation`, `cancelInvitation` and `joinWithCode`, and the CASL guide has `setCompanyWideAccess`. The core features guide has `addProjectMember` and `removeProjectMember`. Four additions complete the team page.

### 3.1 Types

In the API's GraphQL types.

```ts
type ProjectRef {
  id: ID!
  name: String!
}

type TeamMember {
  id: ID!
  fullName: String!
  role: Role!
  phone: String
  email: String
  isActive: Boolean!
  companyWideAccess: Boolean!
  projects: [ProjectRef!]!
}

type InvitationRow {
  id: ID!
  role: Role!
  status: String!
  maxUses: Int!
  usedCount: Int!
  expiresAt: String!
  createdAt: String!
  projectName: String
  clientName: String
}

extend type Query {
  team: [TeamMember!]!
  invitations: [InvitationRow!]!
}

extend type Mutation {
  setUserActive(userId: ID!, active: Boolean!): Boolean!
}
```

The `CreateInvitationInput` already has `role`, `projectId`, `maxUses` and `daysValid`, and the clients change file added `clientId`. A code is never returned again after it is created, because only its hash is stored. That is why the invite dialog shows it once.

### 3.2 Resolvers

Create `src/graphql/resolvers/team.ts`.

```ts
import { GraphQLError } from 'graphql';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';

const MANAGERS = ['OWNER', 'ENGINEER'];

export const teamResolvers = {
  Query: {
    team: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();
      const isOwner = user.role === 'OWNER';

      const users = await ctx.prisma.user.findMany({
        where: { companyId: user.companyId, ...(isOwner ? {} : { isActive: true }) },
        orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
        include: {
          projectMembers: {
            include: { project: { select: { id: true, name: true } } },
          },
        },
      });

      return users.map((u) => {
        const shared = u.projectMembers.filter((m) => user.projectIds.includes(m.projectId));
        // An engineer sees contact details only for people on a shared project
        const visible = isOwner || shared.length > 0 || u.id === user.userId;
        const projects = (isOwner ? u.projectMembers : shared).map((m) => m.project);
        return {
          id: u.id,
          fullName: u.fullName,
          role: u.role,
          phone: visible ? u.phone : null,
          email: visible ? u.email : null,
          isActive: u.isActive,
          companyWideAccess: u.companyWideAccess,
          projects,
        };
      });
    },

    invitations: async (_: unknown, __: unknown, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!MANAGERS.includes(user.role)) throw forbid();

      const rows = await ctx.prisma.invitation.findMany({
        where: {
          companyId: user.companyId,
          // An engineer sees only the invitations they made
          ...(user.role === 'OWNER' ? {} : { createdById: user.userId }),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { project: { select: { name: true } } },
      });

      const clientIds = [
        ...new Set(rows.map((r: any) => r.clientId).filter(Boolean)),
      ] as string[];
      const clients = await ctx.prisma.client.findMany({
        where: { id: { in: clientIds }, companyId: user.companyId },
        select: { id: true, name: true },
      });
      const clientNames = new Map(clients.map((c) => [c.id, c.name]));

      const now = new Date();
      return rows.map((r: any) => ({
        id: r.id,
        role: r.role,
        status: r.status === 'PENDING' && r.expiresAt < now ? 'EXPIRED' : r.status,
        maxUses: r.maxUses,
        usedCount: r.usedCount,
        expiresAt: r.expiresAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
        projectName: r.project?.name ?? null,
        clientName: r.clientId ? clientNames.get(r.clientId) ?? null : null,
      }));
    },
  },

  Mutation: {
    // Owner only. A deactivated person is cut off on their very next request.
    setUserActive: async (_: unknown, { userId, active }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (user.role !== 'OWNER') throw forbid();
      if (userId === user.userId) throw new GraphQLError('You cannot deactivate yourself');

      const target = await ctx.prisma.user.findFirst({
        where: { id: userId, companyId: user.companyId },
      });
      if (!target) throw new GraphQLError('Person not found');

      // A company must always keep at least one active owner
      if (target.role === 'OWNER' && !active) {
        const others = await ctx.prisma.user.count({
          where: { companyId: user.companyId, role: 'OWNER', isActive: true, id: { not: userId } },
        });
        if (others === 0) throw new GraphQLError('The company needs at least one active owner');
      }

      await ctx.prisma.user.update({ where: { id: userId }, data: { isActive: active } });

      if (!active) {
        // Sign them out of every phone and stop push messages to those phones
        await ctx.prisma.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await ctx.prisma.deviceToken.deleteMany({ where: { userId } });
      }
      return true;
    },
  },
};
```

Merge it into `src/graphql/resolvers/index.ts`, under `Query` and `Mutation`, with the others.

### 3.3 Tighter rules for invitations

The first version of `createInvitation` let owners and engineers invite any role except owner. Tighten it, so an engineer cannot bring in another engineer or an accountant, and invites only into projects they belong to. In `src/graphql/resolvers/auth.ts`, replace the role checks near the top of `createInvitation` with this.

```ts
const { user } = requireUser(ctx);

const OWNER_CAN_INVITE = ['ENGINEER', 'SUPERVISOR', 'ACCOUNTANT', 'WORKER', 'CLIENT'];
const ENGINEER_CAN_INVITE = ['SUPERVISOR', 'WORKER', 'CLIENT'];

if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
const allowed = user.role === 'OWNER' ? OWNER_CAN_INVITE : ENGINEER_CAN_INVITE;
if (!allowed.includes(input.role)) throw forbid();

if (user.role === 'ENGINEER') {
  if (!input.projectId || !user.projectIds.includes(input.projectId)) {
    throw fail('Choose one of your own projects for this invitation');
  }
}

const days = Math.min(Math.max(input.daysValid ?? 3, 1), 14);
const uses = Math.min(Math.max(input.maxUses ?? 1, 1), 10);
```

Then use `days` and `uses` where the invitation is created. Clients keep the rule from the clients change file: a CLIENT invitation must name the client record it belongs to.

Add an automated test for each of these rules, in the same style as the permission tests: an engineer inviting an accountant must fail, an engineer inviting a worker with no project must fail, and an owner inviting an owner must fail.

## 4. A composable for the team

Create `composables/useTeam.ts`.

```ts
export const useTeam = () => {
  const { request } = useApi();

  const people = () =>
    request(`query {
      team {
        id fullName role phone email isActive companyWideAccess
        projects { id name }
      }
    }`);

  const invitations = () =>
    request(`query {
      invitations {
        id role status maxUses usedCount expiresAt createdAt projectName clientName
      }
    }`);

  const invite = (input: {
    role: string; projectId?: string | null; clientId?: string | null;
    daysValid?: number; maxUses?: number;
  }) =>
    request(
      `mutation($input: CreateInvitationInput!) {
        createInvitation(input: $input) { id code role expiresAt }
      }`,
      { input }
    );

  const cancelInvite = (id: string) =>
    request(`mutation($id: ID!) { cancelInvitation(id: $id) }`, { id });

  const setActive = (userId: string, active: boolean) =>
    request(
      `mutation($userId: ID!, $active: Boolean!) { setUserActive(userId: $userId, active: $active) }`,
      { userId, active }
    );

  const setWide = (userId: string, enabled: boolean) =>
    request(
      `mutation($userId: ID!, $enabled: Boolean!) {
        setCompanyWideAccess(userId: $userId, enabled: $enabled) { id }
      }`,
      { userId, enabled }
    );

  const addMember = (projectId: string, userId: string) =>
    request(
      `mutation($projectId: ID!, $userId: ID!) {
        addProjectMember(projectId: $projectId, userId: $userId) { id }
      }`,
      { projectId, userId }
    );

  const removeMember = (projectId: string, userId: string) =>
    request(
      `mutation($projectId: ID!, $userId: ID!) {
        removeProjectMember(projectId: $projectId, userId: $userId)
      }`,
      { projectId, userId }
    );

  return { people, invitations, invite, cancelInvite, setActive, setWide, addMember, removeMember };
};
```

## 5. The invite dialog

Create `components/InviteDialog.vue`. It has two steps. First the form, then the result with the code and the sharing buttons.

```vue
<script setup lang="ts">
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/vue';

const props = defineProps<{ open: boolean; projectId?: string }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'created'): void }>();

const auth = useAuthStore();
const team = useTeam();
const { request } = useApi();
const { words, date } = useFormat();

const isOwner = computed(() => auth.role === 'OWNER');
const roles = computed(() =>
  isOwner.value
    ? ['ENGINEER', 'SUPERVISOR', 'ACCOUNTANT', 'WORKER', 'CLIENT']
    : ['SUPERVISOR', 'WORKER', 'CLIENT']
);

const projects = ref<{ id: string; name: string }[]>([]);
const clients = ref<{ id: string; name: string }[]>([]);

const form = reactive({
  role: 'WORKER', projectId: '', clientId: '', daysValid: 3, maxUses: 1,
});
const busy = ref(false);
const error = ref('');
const result = ref<{ code: string; role: string; expiresAt: string } | null>(null);
const language = ref<'en' | 'sw'>('sw');
const copied = ref('');

watch(() => props.open, async (isOpen) => {
  if (!isOpen) return;
  result.value = null;
  error.value = '';
  Object.assign(form, {
    role: 'WORKER', projectId: props.projectId ?? '', clientId: '', daysValid: 3, maxUses: 1,
  });
  try {
    const res: any = await request(`query { projects { id name } clients { id name } }`);
    projects.value = res.projects;
    clients.value = res.clients;
  } catch (e: any) {
    error.value = e.message;
  }
});

const needsProject = computed(() => !isOwner.value);
const needsClient = computed(() => form.role === 'CLIENT');

const submit = async () => {
  error.value = '';
  if (needsProject.value && !form.projectId) return (error.value = 'Choose the project this person will join.');
  if (needsClient.value && !form.clientId) return (error.value = 'Choose which client this person represents.');
  busy.value = true;
  try {
    const res: any = await team.invite({
      role: form.role,
      projectId: form.projectId || null,
      clientId: needsClient.value ? form.clientId : null,
      daysValid: Number(form.daysValid),
      maxUses: Number(form.maxUses),
    });
    result.value = res.createInvitation;
    emit('created');
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};

// ---------- Sharing ----------
const link = computed(() =>
  result.value ? `${window.location.origin}/join?code=${result.value.code}` : ''
);

const message = computed(() => {
  if (!result.value) return '';
  const until = date(result.value.expiresAt);
  return language.value === 'sw'
    ? `Umealikwa kujiunga na timu yetu kwenye programu ya Construction. Fungua kiungo hiki: ${link.value}\nAu tumia msimbo: ${result.value.code}\nMsimbo huu unaisha tarehe ${until}.`
    : `You are invited to join our team on the Construction app. Open this link: ${link.value}\nOr use the code: ${result.value.code}\nThe code expires on ${until}.`;
});

const copy = async (text: string, what: string) => {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = what;
    setTimeout(() => (copied.value = ''), 2000);
  } catch {
    error.value = 'Could not copy. Select the text and copy it by hand.';
  }
};

const whatsapp = () =>
  window.open(`https://wa.me/?text=${encodeURIComponent(message.value)}`, '_blank');
</script>

<template>
  <Dialog :open="open" class="relative z-50" @close="emit('close')">
    <div class="fixed inset-0 bg-black/40" aria-hidden="true" />
    <div class="fixed inset-0 flex items-center justify-center overflow-y-auto p-4">
      <DialogPanel class="card w-full max-w-lg">
        <DialogTitle class="text-lg font-semibold">
          {{ result ? 'Invitation ready' : 'Invite someone' }}
        </DialogTitle>

        <!-- Step 1: the form -->
        <form v-if="!result" class="mt-4 space-y-4" @submit.prevent="submit">
          <div>
            <label class="label">Role</label>
            <select v-model="form.role" class="input">
              <option v-for="r in roles" :key="r" :value="r">{{ words(r) }}</option>
            </select>
          </div>

          <div>
            <label class="label">
              Project {{ needsProject ? '' : '(optional)' }}
            </label>
            <select v-model="form.projectId" class="input" :disabled="!!projectId">
              <option value="">{{ needsProject ? 'Choose a project' : 'No project, company level' }}</option>
              <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
            <p class="mt-1 text-xs text-gray-500">
              With a project, the person joins that project's team and sees only that project.
            </p>
          </div>

          <div v-if="needsClient">
            <label class="label">Client this person represents</label>
            <select v-model="form.clientId" class="input">
              <option value="">Choose a client</option>
              <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </div>

          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="label">Valid for (days)</label>
              <input v-model.number="form.daysValid" class="input" type="number" min="1" max="14" />
            </div>
            <div>
              <label class="label">Number of people</label>
              <input v-model.number="form.maxUses" class="input" type="number" min="1" max="10" />
            </div>
          </div>

          <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

          <div class="flex justify-end gap-2">
            <button type="button" class="btn-ghost" @click="emit('close')">Cancel</button>
            <button class="btn-primary" :disabled="busy">{{ busy ? 'Creating...' : 'Create invitation' }}</button>
          </div>
        </form>

        <!-- Step 2: the result -->
        <div v-else class="mt-4 space-y-4">
          <p class="rounded-lg bg-orange-50 p-3 text-sm text-warning">
            This code is shown only now. It is not stored in a readable form, so copy or share it before you close this window.
          </p>

          <div class="rounded-xl bg-charcoal p-4 text-center">
            <p class="text-xs uppercase tracking-wide text-gray-400">{{ words(result.role) }} code</p>
            <p class="mt-1 select-all font-mono text-3xl font-bold tracking-widest text-brand">{{ result.code }}</p>
            <p class="mt-1 text-xs text-gray-400">Valid until {{ date(result.expiresAt) }}</p>
          </div>

          <div>
            <div class="mb-1 flex items-center justify-between">
              <label class="label !mb-0">Message</label>
              <select v-model="language" class="rounded border border-gray-300 px-2 py-1 text-xs">
                <option value="sw">Swahili</option>
                <option value="en">English</option>
              </select>
            </div>
            <textarea :value="message" class="input" rows="5" readonly />
          </div>

          <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

          <div class="flex flex-wrap justify-end gap-2">
            <button class="btn-ghost" @click="copy(result.code, 'code')">{{ copied === 'code' ? 'Copied' : 'Copy code' }}</button>
            <button class="btn-ghost" @click="copy(message, 'message')">{{ copied === 'message' ? 'Copied' : 'Copy message' }}</button>
            <button class="btn-primary" @click="whatsapp">Share on WhatsApp</button>
            <button class="btn-dark" @click="emit('close')">Done</button>
          </div>
        </div>
      </DialogPanel>
    </div>
  </Dialog>
</template>
```

The Swahili message is a plain starting text. Ask a Swahili speaker on your team to improve the wording before real use.

## 6. The join page reads the code

The link carries the code, so the join page should fill it in. In `pages/join.vue`, read the code from the address and then remove it from the address bar, so it does not stay in the browser history.

```ts
const route = useRoute();
const form = reactive({
  code: ((route.query.code as string) ?? '').toUpperCase(),
  fullName: '', phone: '', password: '',
});

onMounted(() => {
  if (route.query.code) navigateTo('/join', { replace: true });
});
```

This replaces the first line that created the form. Codes expire and work only once for staff, so a code seen in a history entry is a small risk, and removing it makes it smaller still.

When the mobile app exists, the same link can open the app directly through a deep link, and fall back to this page for people without the app.

## 7. The team page

Create `pages/team/index.vue`.

```vue
<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const auth = useAuthStore();
if (!auth.canManage) await navigateTo('/');

const team = useTeam();
const { words, date } = useFormat();

const tab = ref<'people' | 'invites'>('people');
const people = ref<any[]>([]);
const invites = ref<any[]>([]);
const loading = ref(true);
const error = ref('');
const search = ref('');
const roleFilter = ref('');
const showInactive = ref(false);

const reload = async () => {
  try {
    const [p, i]: any[] = await Promise.all([team.people(), team.invitations()]);
    people.value = p.team;
    invites.value = i.invitations;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(reload);

const isOwner = computed(() => auth.role === 'OWNER');

const filtered = computed(() =>
  people.value.filter((p) => {
    const text = `${p.fullName} ${p.phone ?? ''} ${p.email ?? ''}`.toLowerCase();
    return (
      text.includes(search.value.toLowerCase()) &&
      (!roleFilter.value || p.role === roleFilter.value) &&
      (showInactive.value || p.isActive)
    );
  })
);

const run = async (fn: () => Promise<unknown>) => {
  error.value = '';
  try {
    await fn();
  } catch (e: any) {
    error.value = e.message;
  } finally {
    await reload();
  }
};

const toggleWide = (p: any, e: Event) =>
  run(() => team.setWide(p.id, (e.target as HTMLInputElement).checked));

const cancelInvite = (i: any) => run(() => team.cancelInvite(i.id));

// ---------- Deactivate with a question first ----------
const confirm = reactive({ open: false, person: null as any, active: false });

const askActive = (p: any, active: boolean) =>
  Object.assign(confirm, { open: true, person: p, active });

const doActive = async () => {
  confirm.open = false;
  await run(() => team.setActive(confirm.person.id, confirm.active));
};

const invite = reactive({ open: false });
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold">Team</h1>
        <p class="text-sm text-gray-500">The people who work with your company.</p>
      </div>
      <button class="btn-primary" @click="invite.open = true">Invite someone</button>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <div class="flex gap-1 border-b border-gray-200">
      <button
        v-for="t in [{ k: 'people', l: 'People' }, { k: 'invites', l: 'Invitations' }]" :key="t.k"
        class="border-b-2 px-4 py-2 text-sm font-medium"
        :class="tab === t.k ? 'border-brand text-charcoal' : 'border-transparent text-gray-500 hover:text-charcoal'"
        @click="tab = t.k as any"
      >
        {{ t.l }}
      </button>
    </div>

    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <!-- People -->
    <template v-else-if="tab === 'people'">
      <div class="flex flex-wrap items-center gap-3">
        <input v-model="search" class="input w-64" placeholder="Search name, phone or email" />
        <select v-model="roleFilter" class="input w-44">
          <option value="">All roles</option>
          <option v-for="r in ['OWNER','ENGINEER','SUPERVISOR','ACCOUNTANT','WORKER','CLIENT']" :key="r" :value="r">{{ words(r) }}</option>
        </select>
        <label v-if="isOwner" class="flex items-center gap-2 text-sm">
          <input v-model="showInactive" type="checkbox" class="h-4 w-4 rounded border-gray-300" />
          Show deactivated
        </label>
      </div>

      <EmptyState v-if="filtered.length === 0" title="Nobody found" text="Invite people with a code, and they will appear here once they join." />

      <div v-else class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table class="min-w-full text-sm">
          <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th class="px-4 py-3">Person</th>
              <th class="px-4 py-3">Role</th>
              <th class="px-4 py-3">Projects</th>
              <th v-if="isOwner" class="px-4 py-3">All projects with amounts</th>
              <th class="px-4 py-3">Status</th>
              <th v-if="isOwner" class="px-4 py-3" />
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="p in filtered" :key="p.id" :class="p.isActive ? '' : 'opacity-60'">
              <td class="px-4 py-3">
                <p class="font-medium">{{ p.fullName }}</p>
                <p class="text-xs text-gray-500">{{ p.phone ?? 'Contact hidden' }}<span v-if="p.email"> - {{ p.email }}</span></p>
              </td>
              <td class="px-4 py-3">{{ words(p.role) }}</td>
              <td class="max-w-xs px-4 py-3 text-xs text-gray-600">
                {{ p.projects.length ? p.projects.map((x: any) => x.name).join(', ') : '-' }}
              </td>
              <td v-if="isOwner" class="px-4 py-3">
                <label v-if="p.role === 'ACCOUNTANT'" class="relative inline-flex cursor-pointer items-center">
                  <input type="checkbox" class="peer sr-only" :checked="p.companyWideAccess" @change="toggleWide(p, $event)" />
                  <span class="h-6 w-11 rounded-full bg-gray-300 transition peer-checked:bg-brand" />
                  <span class="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition peer-checked:translate-x-5" />
                </label>
                <span v-else class="text-xs text-gray-400">-</span>
              </td>
              <td class="px-4 py-3">
                <span class="badge" :class="p.isActive ? 'bg-green-100 text-success' : 'bg-gray-100 text-gray-600'">
                  {{ p.isActive ? 'Active' : 'Deactivated' }}
                </span>
              </td>
              <td v-if="isOwner" class="px-4 py-3 text-right">
                <button v-if="p.id !== auth.user?.id && p.isActive" class="btn-ghost" @click="askActive(p, false)">Deactivate</button>
                <button v-else-if="!p.isActive" class="btn-ghost" @click="askActive(p, true)">Reactivate</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Invitations -->
    <template v-else>
      <EmptyState v-if="invites.length === 0" title="No invitations yet" text="Invite your first team member with the button above." />

      <div v-else class="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table class="min-w-full text-sm">
          <thead class="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th class="px-4 py-3">Role</th>
              <th class="px-4 py-3">For</th>
              <th class="px-4 py-3">Used</th>
              <th class="px-4 py-3">Expires</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3" />
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="i in invites" :key="i.id">
              <td class="px-4 py-3">{{ words(i.role) }}</td>
              <td class="px-4 py-3 text-xs text-gray-600">{{ i.projectName ?? i.clientName ?? 'Company level' }}</td>
              <td class="px-4 py-3">{{ i.usedCount }} of {{ i.maxUses }}</td>
              <td class="px-4 py-3">{{ date(i.expiresAt) }}</td>
              <td class="px-4 py-3"><StatusBadge :status="i.status" /></td>
              <td class="px-4 py-3 text-right">
                <button v-if="i.status === 'PENDING'" class="btn-ghost" @click="cancelInvite(i)">Cancel</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-xs text-gray-500">
        Codes cannot be shown again after they are created. If someone lost their code, cancel it and make a new one.
      </p>
    </template>

    <InviteDialog :open="invite.open" @close="invite.open = false" @created="reload" />

    <ConfirmDialog
      :open="confirm.open"
      :title="confirm.active ? 'Reactivate this person?' : 'Deactivate this person?'"
      :text="confirm.active
        ? 'They will be able to sign in again.'
        : 'They are signed out of every phone right away and cannot sign in again. Their past work and reports stay in the records.'"
      :confirm-label="confirm.active ? 'Reactivate' : 'Deactivate'"
      :danger="!confirm.active"
      @confirm="doActive"
      @cancel="confirm.open = false"
    />
  </div>
</template>
```

The switch for company-wide access shows only for accountants and only for owners. When the owner turns it on, the accountant sees every project and its amounts on the next request, because the API reads the setting from the database each time and does not trust the old login token.

Deactivating a person never deletes anything. Their reports, expenses and approvals stay, with their name, which is how the records stay honest.

The sidebar already shows the Team link for owners and engineers, from the layout in the first guide.

## 8. Add members to a project

The Add member dialog lives on the project's overview tab. Create `components/AddMemberDialog.vue`.

```vue
<script setup lang="ts">
const props = defineProps<{ open: boolean; projectId: string; existingIds: string[] }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'changed'): void }>();

const team = useTeam();
const { words } = useFormat();

const candidates = ref<any[]>([]);
const selected = ref('');
const error = ref('');
const busy = ref(false);

watch(() => props.open, async (isOpen) => {
  if (!isOpen) return;
  selected.value = '';
  error.value = '';
  try {
    const res: any = await team.people();
    // Clients are linked through their client record, not as project members
    candidates.value = res.team.filter(
      (p: any) => p.isActive && p.role !== 'CLIENT' && !props.existingIds.includes(p.id)
    );
  } catch (e: any) {
    error.value = e.message;
  }
});

const submit = async () => {
  if (!selected.value) return (error.value = 'Choose a person.');
  busy.value = true;
  try {
    await team.addMember(props.projectId, selected.value);
    emit('changed');
    emit('close');
  } catch (e: any) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <FormDialog :open="open" title="Add to the project team" submit-label="Add" :busy="busy" :error="error" @submit="submit" @close="emit('close')">
    <div>
      <label class="label">Person</label>
      <select v-model="selected" class="input">
        <option value="">Choose a person</option>
        <option v-for="p in candidates" :key="p.id" :value="p.id">{{ p.fullName }} ({{ words(p.role) }})</option>
      </select>
      <p v-if="candidates.length === 0" class="mt-2 text-xs text-gray-500">
        Everyone is already on this project. Invite someone new from the Team page.
      </p>
    </div>
  </FormDialog>
</template>
```

Then add it to the Team card in `pages/projects/[id].vue`. In the script, add the dialog state.

```ts
const addMember = ref(false);
const inviteOpen = ref(false);
const removeError = ref('');
const team = useTeam();

const removeMember = async (userId: string) => {
  removeError.value = '';
  try {
    await team.removeMember(id, userId);
    await load();
  } catch (e: any) {
    removeError.value = e.message;
  }
};
```

Replace the Team card in the overview tab with this.

```vue
<div class="card">
  <div class="mb-2 flex items-center justify-between">
    <h2 class="font-semibold">Team</h2>
    <div v-if="auth.canManage" class="flex gap-2">
      <button class="btn-ghost" @click="addMember = true">Add</button>
      <button class="btn-ghost" @click="inviteOpen = true">Invite</button>
    </div>
  </div>
  <p v-if="removeError" class="mb-2 text-xs text-danger">{{ removeError }}</p>
  <ul class="space-y-1 text-sm">
    <li v-for="m in data.project.members" :key="m.id" class="flex items-center justify-between">
      <span>{{ m.user.fullName }}</span>
      <span class="flex items-center gap-2 text-gray-500">
        {{ words(m.role) }}
        <button
          v-if="auth.canManage && m.user.id !== auth.user?.id"
          class="text-xs text-danger underline"
          @click="removeMember(m.user.id)"
        >
          Remove
        </button>
      </span>
    </li>
  </ul>
</div>

<AddMemberDialog
  :open="addMember"
  :project-id="data.project.id"
  :existing-ids="data.project.members.map((m: any) => m.user.id)"
  @close="addMember = false"
  @changed="load"
/>
<InviteDialog :open="inviteOpen" :project-id="data.project.id" @close="inviteOpen = false" @created="load" />
```

The Invite button on a project opens the same invite dialog with the project already chosen, so a new worker lands on exactly this project's team.

Removing a member does not delete their old reports or tasks. Tasks assigned to them stay assigned, so reassign those from the Stages tab. The API stops them from seeing the project from the next request.

## 9. Habits that keep the team safe

- Give each person the lowest role that fits their work. Most site people are workers, and very few need to be owners.
- Invite workers into one project only, so they never see the rest of the company's work.
- Keep invitation validity short. Three days is enough for most people, and a cancelled code stops working at once.
- Prefer single-use codes. A code shared in a group chat can be used by the wrong person.
- When someone leaves, deactivate them the same day. It signs them out of every phone and removes their push messages.
- Review the team page every month, and deactivate anyone who no longer works with you.
- Switch on company-wide access for an accountant only when the job really needs every project, and switch it off when it does not.

## 10. Test it

Prepare a company with an owner, an engineer assigned to Project A, an accountant, a worker, and a second project B that the engineer is not on.

1. As the owner, open Team. Everyone appears, with phones and emails, and projects listed.
2. As the engineer, open Team. Phones and emails show only for people on Project A, and the rest show Contact hidden.
3. As the owner, press Invite someone, choose Worker and Project A. The code appears with the warning that it is shown once. Copy the message and open WhatsApp sharing. The Swahili text is the default.
4. Open the link in a private browser window. The join page has the code filled in, and the code disappears from the address bar. Join. You land signed in, on Project A only.
5. Open the Invitations tab. The invitation shows as used, one of one. Create another and press Cancel. Try joining with it. It fails.
6. As the engineer, press Invite someone. Accountant and Engineer are not offered. Choosing a project is required, and Project B is not in the list.
7. Try creating an engineer invitation as an engineer by calling the API by hand. It must be refused.
8. As the owner, switch on company-wide access for the accountant. As that accountant, reload the projects list. Every project and its budget appears. Switch it off, and the list shrinks again on the next load.
9. As the owner, deactivate the worker. In the worker's other browser, the next request fails and signs out. Reactivate, and sign-in works again.
10. Try deactivating yourself. The API refuses. If you are the only owner, deactivating another owner who is the last active one must also be refused.
11. On Project A, press Add, and choose the worker's colleague. They appear in the project's team and in the task assignee list. Press Remove, and they vanish from both.
12. Sign in as a worker. The Team link is not in the sidebar, and opening the address sends you to the overview.

## 11. What comes next

The next document covers the super admin section of the dashboard: its own login with the emailed code, the platform overview, the company list and the company drill-down, suspending a company, and the audit log. After that comes the Flutter app.
