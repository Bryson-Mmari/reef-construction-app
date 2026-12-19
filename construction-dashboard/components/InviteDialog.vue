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
  role: 'WORKER',
  projectId: '',
  clientId: '',
  daysValid: 3,
  maxUses: 1,
});
const busy = ref(false);
const error = ref('');
const result = ref<{ code: string; role: string; expiresAt: string } | null>(null);
const language = ref<'en' | 'sw'>('sw');
const copied = ref('');

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return;
    result.value = null;
    error.value = '';
    Object.assign(form, {
      role: 'WORKER',
      projectId: props.projectId ?? '',
      clientId: '',
      daysValid: 3,
      maxUses: 1,
    });
    try {
      const res: any = await request(`query { projects(take: 100) { id name } clients(partnerType: CUSTOMER, take: 100) { id name } }`);
      projects.value = res.projects;
      clients.value = res.clients;
    } catch (e: any) {
      error.value = e.message;
    }
  }
);

const needsProject = computed(() => !isOwner.value);
const needsClient = computed(() => form.role === 'CLIENT');

const submit = async () => {
  error.value = '';
  if (needsProject.value && !form.projectId)
    return (error.value = 'Choose the project this person will join.');
  if (needsClient.value && !form.clientId)
    return (error.value = 'Choose which client this person represents.');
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

        <form v-if="!result" class="mt-4 space-y-4" @submit.prevent="submit">
          <div>
            <label class="label">Role</label>
            <select v-model="form.role" class="input">
              <option v-for="r in roles" :key="r" :value="r">{{ words(r) }}</option>
            </select>
          </div>

          <div>
            <label class="label">Project {{ needsProject ? '' : '(optional)' }}</label>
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

        <div v-else class="mt-4 space-y-4">
          <p class="rounded-lg bg-orange-50 p-3 text-sm text-warning">
            This code is shown only now. It is not stored in a readable form, so copy or share it before you close this window.
          </p>

          <div class="rounded-xl bg-charcoal p-4 text-center">
            <p class="text-xs uppercase tracking-wide text-gray-400">{{ words(result!.role) }} code</p>
            <p class="mt-1 select-all font-mono text-3xl font-bold tracking-widest text-brand">{{ result!.code }}</p>
            <p class="mt-1 text-xs text-gray-400">Valid until {{ date(result!.expiresAt) }}</p>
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
            <button class="btn-ghost" @click="copy(result!.code, 'code')">{{ copied === 'code' ? 'Copied' : 'Copy code' }}</button>
            <button class="btn-ghost" @click="copy(message, 'message')">{{ copied === 'message' ? 'Copied' : 'Copy message' }}</button>
            <button class="btn-primary" @click="whatsapp">Share on WhatsApp</button>
            <button class="btn-dark" @click="emit('close')">Done</button>
          </div>
        </div>
      </DialogPanel>
    </div>
  </Dialog>
</template>
