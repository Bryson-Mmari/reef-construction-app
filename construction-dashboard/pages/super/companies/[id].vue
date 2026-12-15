<script setup lang="ts">
import { onBeforeRouteLeave } from 'vue-router';

definePageMeta({ layout: 'super', middleware: 'super' });

const route = useRoute();
const sup = useSuper();
const { words, dateTime } = useFormat();
const { text, isChange } = useAuditText();

const id = route.params.id as string;

const REASONS = ['Support request', 'Billing or plan', 'Security check', 'Other'];
const reasonKind = ref(REASONS[0]);
const reasonText = ref('');
const reasonError = ref('');

const detail = ref<any>(null);
const history = ref<any[]>([]);
const busy = ref(false);

const nameOf = (u: any) => [u.firstName, u.lastName].filter(Boolean).join(' ');

const open = async () => {
  reasonError.value = '';
  if (reasonKind.value === 'Other' && reasonText.value.trim().length < 5) {
    reasonError.value = 'Please describe the reason.';
    return;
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

const expired = computed(
  () => detail.value && new Date(detail.value.sessionExpiresAt).getTime() < Date.now()
);

const dlg = reactive({ open: false, active: false, reason: '', busy: false, error: '' });

const askSuspend = (active: boolean) =>
  Object.assign(dlg, { open: true, active, reason: '', busy: false, error: '' });

const saveStatus = async () => {
  dlg.error = '';
  if (dlg.reason.trim().length < 5) {
    dlg.error = 'Write a reason of a few words.';
    return;
  }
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
  try {
    await sup.endSession(detail.value.sessionId);
  } catch {
    // session may already be ended/expired
  }
};

const finish = async () => {
  await endSession();
  detail.value = null;
  await navigateTo('/super/companies');
};

onBeforeRouteLeave(async () => {
  await endSession();
});
</script>

<template>
  <div class="space-y-6">
    <NuxtLink to="/super/companies" class="text-sm text-gray-500 underline">Companies</NuxtLink>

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
        <textarea
          v-model="reasonText"
          class="input"
          rows="3"
          placeholder="For example: the owner asked us to check why reports are not arriving"
        />
      </div>
      <p v-if="reasonError" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ reasonError }}</p>
      <button class="btn-primary w-full" :disabled="busy">{{ busy ? 'Opening...' : 'Open company' }}</button>
    </form>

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
        {{
          expired
            ? 'Your support session has ended. Go back and open the company again to make changes.'
            : `Support session open until ${dateTime(detail.sessionExpiresAt)}. Everything you do here is recorded.`
        }}
      </p>

      <div class="grid gap-6 lg:grid-cols-2">
        <div class="card">
          <h2 class="mb-3 font-semibold">People ({{ detail.users.length }})</h2>
          <div class="max-h-96 overflow-y-auto">
            <table class="min-w-full text-sm">
              <tbody class="divide-y divide-gray-100">
                <tr v-for="u in detail.users" :key="u.id" :class="u.isActive ? '' : 'opacity-60'">
                  <td class="py-2">
                    <p class="font-medium">{{ nameOf(u) }}</p>
                    <p class="text-xs text-gray-500">{{ u.phone ?? '' }} {{ u.email ?? '' }}</p>
                  </td>
                  <td class="py-2 text-right text-xs text-gray-600">
                    {{ words(u.role) }}<span v-if="!u.isActive"> (off)</span>
                  </td>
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
        {{
          dlg.active
            ? "The company's people will be able to sign in and use the app again."
            : 'Everyone in this company is blocked at their next request, on the app and the web. Nothing is deleted.'
        }}
      </p>
      <div>
        <label class="label">Reason</label>
        <textarea v-model="dlg.reason" class="input" rows="3" required />
        <p class="mt-1 text-xs text-gray-500">The reason is written to the audit log with your name.</p>
      </div>
    </FormDialog>
  </div>
</template>
