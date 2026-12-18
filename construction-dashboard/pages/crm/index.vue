<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();

const canManage = computed(() => auth.canManage);

const LOAD = `query {
  crmLeads(take: 100) {
    id name contactName phone email title value stage createdAt
    client { name }
    convertedOpportunity { id title }
  }
  crmOpportunities(take: 100) {
    id title value stage probability expectedCloseAt wonAt lostReason
    client { name }
  }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const tab = ref<'leads' | 'opportunities'>('leads');

const load = async () => {
  try {
    data.value = await request(LOAD);
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const run = async (fn: () => Promise<unknown>, message: string) => {
  error.value = '';
  notice.value = '';
  try {
    await fn();
    await load();
    notice.value = message;
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || e.message;
  }
};

// ---------- Leads ----------
const lead = reactive({
  name: '',
  contactName: '',
  phone: '',
  email: '',
  title: '',
  value: '',
  source: '',
});
const createLead = () =>
  run(
    () =>
      request(
        `mutation($input: LeadInput!) { createLead(input: $input) { id } }`,
        {
          input: {
            name: lead.name,
            contactName: lead.contactName || null,
            phone: lead.phone || null,
            email: lead.email || null,
            title: lead.title || null,
            value: lead.value || null,
            source: lead.source || null,
          },
        }
      ),
    'Lead added.'
  ).then(() =>
    Object.assign(lead, { name: '', contactName: '', phone: '', email: '', title: '', value: '', source: '' })
  );

const convert = (l: any) => {
  if (!confirm(`Convert ${l.name} into a client and an opportunity?`)) return;
  run(
    () => request(`mutation($id: ID!) { convertLead(id: $id) { id } }`, { id: l.id }),
    'Lead converted.'
  );
};

// ---------- Opportunities ----------
const lost = reactive({ open: false, id: '', reason: '', busy: false, error: '' });
const askLost = (o: any) => Object.assign(lost, { open: true, id: o.id, reason: '', busy: false, error: '' });
const saveLost = async () => {
  lost.error = '';
  lost.busy = true;
  try {
    await request(
      `mutation($input: OpportunityStageInput!) {
        setOpportunityStage(input: $input) { id }
      }`,
      { input: { id: lost.id, stage: 'LOST', lostReason: lost.reason.trim() } }
    );
    lost.open = false;
    await load();
  } catch (e: any) {
    lost.error = e?.response?.errors?.[0]?.message || e.message;
  } finally {
    lost.busy = false;
  }
};

const win = (o: any) =>
  run(
    () =>
      request(
        `mutation($input: OpportunityStageInput!) { setOpportunityStage(input: $input) { id } }`,
        { input: { id: o.id, stage: 'WON' } }
      ),
    'Marked as won.'
  );
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">CRM</h1>
      <p class="text-sm text-gray-600">Leads, clients and opportunities.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="flex gap-2 border-b border-gray-200">
        <button
          v-for="t in [{ key: 'leads', label: 'Leads' }, { key: 'opportunities', label: 'Opportunities' }]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <template v-if="tab === 'leads'">
        <div class="card overflow-x-auto">
          <EmptyState v-if="data.crmLeads.length === 0" title="No leads yet" text="Add the first person or company who asked about a job." />
          <table v-else class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Name</th><th class="py-2">Contact</th><th class="py-2">Title</th><th class="py-2">Stage</th><th class="py-2 text-right">Value</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="l in data.crmLeads" :key="l.id">
                <td class="py-2 font-medium">
                  {{ l.name }}
                  <span v-if="l.client" class="block text-xs font-normal text-gray-500">Client: {{ l.client.name }}</span>
                </td>
                <td class="py-2 text-gray-600">{{ l.contactName || '-' }}<span class="block text-xs">{{ l.phone || l.email || '' }}</span></td>
                <td class="py-2">{{ l.title || '-' }}</td>
                <td class="py-2"><StatusBadge :status="l.stage" /></td>
                <td class="py-2 text-right">{{ l.value ? money(l.value) : '-' }}</td>
                <td class="py-2 text-right">
                  <button
                    v-if="canManage && !['CONVERTED', 'LOST'].includes(l.stage)"
                    class="btn-ghost"
                    @click="convert(l)"
                  >
                    Convert
                  </button>
                  <span v-else-if="l.convertedOpportunity" class="text-xs text-gray-500">→ {{ l.convertedOpportunity.title }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canManage" class="card space-y-3" @submit.prevent="createLead">
          <h2 class="font-semibold">New lead</h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <div><label class="label">Name / company</label><input v-model="lead.name" class="input" required minlength="2" /></div>
            <div><label class="label">Contact person</label><input v-model="lead.contactName" class="input" /></div>
            <div><label class="label">Phone</label><input v-model="lead.phone" class="input" /></div>
            <div><label class="label">Email</label><input v-model="lead.email" class="input" type="email" /></div>
            <div><label class="label">What they want</label><input v-model="lead.title" class="input" placeholder="New warehouse" /></div>
            <div><label class="label">Estimated value</label><input v-model="lead.value" class="input" inputmode="decimal" /></div>
            <div><label class="label">Source</label><input v-model="lead.source" class="input" placeholder="Referral, walk-in..." /></div>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Add lead</button></div>
        </form>
      </template>

      <template v-else>
        <div class="card overflow-x-auto">
          <EmptyState v-if="data.crmOpportunities.length === 0" title="No opportunities yet" text="Convert a lead or add one from a client." />
          <table v-else class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Title</th><th class="py-2">Client</th><th class="py-2">Stage</th><th class="py-2 text-right">Probability</th><th class="py-2 text-right">Value</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="o in data.crmOpportunities" :key="o.id">
                <td class="py-2 font-medium">
                  {{ o.title }}
                  <span v-if="o.lostReason" class="block text-xs font-normal text-danger">{{ o.lostReason }}</span>
                </td>
                <td class="py-2">{{ o.client?.name || '-' }}</td>
                <td class="py-2"><StatusBadge :status="o.stage" /></td>
                <td class="py-2 text-right">{{ o.probability }}%</td>
                <td class="py-2 text-right">{{ o.value ? money(o.value) : '-' }}</td>
                <td class="py-2 text-right">
                  <template v-if="canManage && o.stage === 'OPEN'">
                    <button class="btn-ghost" @click="askLost(o)">Lost</button>
                    <button class="btn-primary ml-2" @click="win(o)">Won</button>
                  </template>
                  <span v-else-if="o.wonAt" class="text-xs text-success">Won {{ date(o.wonAt) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>

    <FormDialog
      :open="lost.open"
      title="Why was it lost?"
      submit-label="Mark lost"
      :busy="lost.busy"
      :error="lost.error"
      @submit="saveLost"
      @close="lost.open = false"
    >
      <div>
        <label class="label">Reason</label>
        <textarea v-model="lost.reason" class="input" rows="3" required />
      </div>
    </FormDialog>
  </div>
</template>
