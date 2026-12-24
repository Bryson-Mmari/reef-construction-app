<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { upload } = useUpload();
const { open: openFile } = useOpenFile();
const auth = useAuthStore();
const canEdit = computed(() => ['OWNER', 'ENGINEER'].includes(auth.role ?? ''));
const canReview = computed(() => ['OWNER', 'ACCOUNTANT'].includes(auth.role ?? ''));

const data = ref<any>(null);
const loading = ref(true);
const busy = ref(false);
const error = ref('');
const notice = ref('');
const jurisdiction = ref('');
const legalEntityId = ref('');
const openReview = ref('');
const evidenceFile = ref<File | null>(null);

const rule = reactive({
  jurisdiction: 'TZ-MAINLAND', legalEntityId: '', code: '', title: '', legalSource: '',
  provision: '', sourceUrl: '', applicability: '', responsibleRole: 'ENGINEER', evidenceType: '',
});
const evidence = reactive({ versionId: '', legalEntityId: '', projectId: '', title: '', notes: '', issuedAt: '', expiresAt: '' });
const review = reactive({ reviewerName: '', credentials: '', note: '' });

const LOAD = `query($jurisdiction: String, $entityId: ID) {
  complianceJurisdictions { id code name }
  legalEntities { id name }
  projects(take: 100) { id name }
  complianceReport(jurisdiction: $jurisdiction, legalEntityId: $entityId) {
    generatedAt totalRules verifiedRules reviewRequired missingEvidence expiredEvidence
    rules {
      id code title legalEntityId jurisdiction { code name }
      versions {
        id version legalSource provision sourceUrl effectiveFrom effectiveTo applicability
        responsibleRole evidenceType reviewStatus lastVerifiedAt
        evidence { id title notes fileKey issuedAt expiresAt status createdAt recordedByName }
        reviews { id reviewerName credentials outcome note reviewedAt }
      }
    }
  }
}`;

const load = async () => {
  loading.value = true;
  try {
    data.value = await request(LOAD, { jurisdiction: jurisdiction.value || null, entityId: legalEntityId.value || null });
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const run = async (fn: () => Promise<unknown>, message: string) => {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    await fn();
    await load();
    notice.value = message;
  } catch (e: any) {
    error.value = e?.response?.errors?.[0]?.message || e.message;
  } finally {
    busy.value = false;
  }
};

const createRule = () => run(async () => {
  await request(`mutation($input: ComplianceRuleInput!) { createComplianceRule(input: $input) { id } }`, {
    input: {
      ...rule,
      legalEntityId: rule.legalEntityId || null,
      code: rule.code || null,
      legalSource: rule.legalSource || null,
      provision: rule.provision || null,
      sourceUrl: rule.sourceUrl || null,
      applicability: rule.applicability || null,
    },
  });
  Object.assign(rule, { code: '', title: '', legalSource: '', provision: '', sourceUrl: '', applicability: '', evidenceType: '' });
}, 'Compliance rule created and marked for legal review.');

const saveEvidence = () => run(async () => {
  let fileKey: string | null = null;
  if (evidenceFile.value) {
    if (!evidence.projectId) throw new Error('Choose a project before attaching a file.');
    fileKey = await upload(evidenceFile.value, 'document', evidence.projectId);
  }
  await request(`mutation($input: ComplianceEvidenceInput!) { recordComplianceEvidence(input: $input) { id } }`, {
    input: {
      ...evidence,
      projectId: evidence.projectId || null,
      fileKey,
      issuedAt: evidence.issuedAt || null,
      expiresAt: evidence.expiresAt || null,
    },
  });
  evidenceFile.value = null;
  Object.assign(evidence, { title: '', notes: '', issuedAt: '', expiresAt: '' });
}, 'Evidence recorded. Review status remains visible on the rule.');

const submitReview = (versionId: string, outcome: 'VERIFIED' | 'LEGAL_REVIEW_REQUIRED') => run(async () => {
  await request(`mutation($input: ComplianceReviewInput!) { reviewComplianceRule(input: $input) { id } }`, {
    input: { versionId, reviewerName: review.reviewerName, credentials: review.credentials || null, note: review.note, outcome },
  });
  openReview.value = '';
  Object.assign(review, { reviewerName: '', credentials: '', note: '' });
}, outcome === 'VERIFIED' ? 'Rule verified with review evidence.' : 'Rule kept in legal review required status.');

const latest = (row: any) => row.versions?.[0] ?? null;
const viewFile = async (key: string) => {
  const message = await openFile(key);
  if (message) error.value = message;
};
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-2xl font-bold">Jurisdiction compliance</h1>
      <p class="mt-1 text-sm text-gray-600">Track requirements, evidence, expiry and professional review by jurisdiction and legal entity. Unreviewed rules are never shown as compliant.</p>
    </header>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <div class="card flex flex-wrap items-end gap-3">
      <div>
        <label class="label">Jurisdiction</label>
        <select v-model="jurisdiction" class="input" @change="load">
          <option value="">All jurisdictions</option>
          <option v-for="j in data?.complianceJurisdictions" :key="j.id" :value="j.code">{{ j.name }}</option>
        </select>
      </div>
      <div>
        <label class="label">Legal entity</label>
        <select v-model="legalEntityId" class="input" @change="load">
          <option value="">All entities</option>
          <option v-for="e in data?.legalEntities" :key="e.id" :value="e.id">{{ e.name }}</option>
        </select>
      </div>
      <span class="text-xs text-gray-500">Evidence and reports are limited to this company.</span>
    </div>

    <p v-if="loading" class="text-sm text-gray-500">Loading compliance register...</p>
    <template v-else-if="data">
      <section class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Rules" :value="data.complianceReport.totalRules" />
        <StatCard label="Verified with current evidence" :value="data.complianceReport.verifiedRules" />
        <StatCard label="Legal review required" :value="data.complianceReport.reviewRequired" />
        <StatCard label="Missing evidence" :value="data.complianceReport.missingEvidence" />
        <StatCard label="Expired evidence" :value="data.complianceReport.expiredEvidence" />
      </section>

      <form v-if="canEdit" class="card space-y-3" @submit.prevent="createRule">
        <div>
          <h2 class="font-semibold">Add a rule</h2>
          <p class="text-xs text-gray-500">Rule wording and sources must come from your qualified legal reviewer.</p>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label><span class="label">Jurisdiction</span><select v-model="rule.jurisdiction" class="input"><option v-for="j in data.complianceJurisdictions" :key="j.id" :value="j.code">{{ j.name }}</option></select></label>
          <label><span class="label">Legal entity (optional)</span><select v-model="rule.legalEntityId" class="input"><option value="">All entities</option><option v-for="e in data.legalEntities" :key="e.id" :value="e.id">{{ e.name }}</option></select></label>
          <label><span class="label">Rule code (optional)</span><input v-model="rule.code" class="input" maxlength="40" /></label>
          <label class="sm:col-span-2"><span class="label">Requirement title</span><input v-model="rule.title" class="input" required minlength="3" /></label>
          <label><span class="label">Evidence type</span><input v-model="rule.evidenceType" class="input" required placeholder="Permit, certificate, register..." /></label>
          <label><span class="label">Responsible role</span><select v-model="rule.responsibleRole" class="input"><option>OWNER</option><option>ENGINEER</option><option>SUPERVISOR</option><option>ACCOUNTANT</option></select></label>
          <label><span class="label">Legal source</span><input v-model="rule.legalSource" class="input" /></label>
          <label><span class="label">Provision</span><input v-model="rule.provision" class="input" /></label>
          <label><span class="label">Source URL</span><input v-model="rule.sourceUrl" class="input" type="url" /></label>
          <label><span class="label">Applicability note</span><input v-model="rule.applicability" class="input" /></label>
        </div>
        <div class="flex justify-end"><button class="btn-primary" :disabled="busy">Create rule</button></div>
      </form>

      <section class="space-y-3">
        <EmptyState v-if="data.complianceReport.rules.length === 0" title="No compliance rules yet" description="Add requirements supplied by your legal or compliance reviewer." />
        <article v-for="row in data.complianceReport.rules" :key="row.id" class="card space-y-3">
          <header class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="text-xs font-semibold uppercase text-gray-500">{{ row.code }} · {{ row.jurisdiction.name }}</p>
              <h2 class="font-semibold">{{ row.title }}</h2>
              <p v-if="row.legalEntityId" class="text-xs text-gray-500">Entity scoped</p>
            </div>
            <StatusBadge :status="latest(row)?.reviewStatus || 'LEGAL_REVIEW_REQUIRED'" />
          </header>
          <template v-if="latest(row)">
            <div class="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <p><span class="text-gray-500">Version:</span> {{ latest(row).version }}</p>
              <p><span class="text-gray-500">Responsible:</span> {{ latest(row).responsibleRole }}</p>
              <p><span class="text-gray-500">Evidence:</span> {{ latest(row).evidenceType }}</p>
              <p><span class="text-gray-500">Effective:</span> {{ latest(row).effectiveFrom || 'Not set' }}{{ latest(row).effectiveTo ? ` to ${latest(row).effectiveTo}` : '' }}</p>
            </div>
            <div v-if="latest(row).legalSource || latest(row).provision || latest(row).sourceUrl" class="rounded-lg bg-gray-50 p-3 text-sm">
              <p v-if="latest(row).legalSource"><strong>Source:</strong> {{ latest(row).legalSource }}</p>
              <p v-if="latest(row).provision"><strong>Provision:</strong> {{ latest(row).provision }}</p>
              <a v-if="latest(row).sourceUrl" :href="latest(row).sourceUrl" target="_blank" rel="noreferrer" class="text-brand-dark underline">Open source</a>
            </div>
            <div>
              <h3 class="mb-2 text-sm font-semibold">Evidence</h3>
              <EmptyState v-if="latest(row).evidence.length === 0" title="No evidence recorded" />
              <ul v-else class="divide-y divide-gray-100 text-sm">
                <li v-for="item in latest(row).evidence" :key="item.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div><strong>{{ item.title }}</strong><span v-if="item.notes" class="ml-2 text-gray-600">{{ item.notes }}</span><span v-if="item.expiresAt" class="ml-2 text-gray-500">Expires {{ item.expiresAt }}</span></div>
                  <div class="flex items-center gap-3"><StatusBadge :status="item.status" /><button v-if="item.fileKey" class="underline" @click="viewFile(item.fileKey)">Open file</button></div>
                </li>
              </ul>
            </div>
            <div v-if="latest(row).reviews.length" class="text-sm">
              <h3 class="mb-1 font-semibold">Review history</h3>
              <p v-for="r in latest(row).reviews" :key="r.id" class="text-gray-600">{{ r.outcome }} · {{ r.reviewerName }}<span v-if="r.credentials"> ({{ r.credentials }})</span> · {{ r.note }}</p>
            </div>
            <div class="grid gap-3 border-t border-gray-100 pt-3 lg:grid-cols-2">
              <form v-if="canEdit" class="space-y-2" @submit.prevent="saveEvidence">
                <h3 class="text-sm font-semibold">Record evidence</h3>
                <input v-model="evidence.title" class="input" placeholder="Evidence title" required />
                <select v-model="evidence.legalEntityId" class="input" required><option value="">Choose legal entity</option><option v-for="e in data.legalEntities" :key="e.id" :value="e.id">{{ e.name }}</option></select>
                <select v-model="evidence.projectId" class="input"><option value="">Legal entity level evidence</option><option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }} (attach files here)</option></select>
                <input v-model="evidence.notes" class="input" placeholder="Notes" />
                <div class="grid grid-cols-2 gap-2"><label><span class="label">Issued</span><input v-model="evidence.issuedAt" class="input" type="date" /></label><label><span class="label">Expires</span><input v-model="evidence.expiresAt" class="input" type="date" /></label></div>
                <input type="file" class="block w-full text-sm" @change="evidenceFile = ($event.target as HTMLInputElement).files?.[0] || null" />
                <button class="btn-primary" :disabled="busy">Save evidence</button>
              </form>
              <div v-if="canReview" class="space-y-2">
                <h3 class="text-sm font-semibold">Professional review</h3>
                <button v-if="openReview !== latest(row).id" class="btn-ghost" @click="openReview = latest(row).id">Record review</button>
                <form v-else class="space-y-2" @submit.prevent="submitReview(latest(row).id, 'VERIFIED')">
                  <input v-model="review.reviewerName" class="input" placeholder="Reviewer name" required />
                  <input v-model="review.credentials" class="input" placeholder="Reviewer credentials (required to verify)" />
                  <textarea v-model="review.note" class="input" placeholder="Review note" required minlength="3" />
                  <div class="flex gap-2"><button class="btn-primary" :disabled="busy">Verify rule</button><button type="button" class="btn-ghost" :disabled="busy" @click="submitReview(latest(row).id, 'LEGAL_REVIEW_REQUIRED')">Keep review required</button></div>
                </form>
              </div>
            </div>
          </template>
        </article>
      </section>
    </template>
  </div>
</template>
