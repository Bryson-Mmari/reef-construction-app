<script setup lang="ts">
const props = defineProps<{ project: { id: string; phase: string } }>();
const emit = defineEmits<{ (e: 'changed'): void }>();

const auth = useAuthStore();
const docs = useDocuments();
const { upload } = useUpload();
const { open } = useOpenFile();
const { words, date } = useFormat();

const items = ref<any[]>([]);
const loading = ref(true);
const error = ref('');

const reload = async () => {
  try {
    items.value = (await docs.list(props.project.id)).documents;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(reload);

const canManage = computed(() => auth.canManage);
const isClient = computed(() => auth.role === 'CLIENT');

const CATEGORIES = ['BLUEPRINT', 'MEASUREMENT', 'QUOTATION', 'BUDGET', 'CONTRACT', 'PERMIT', 'OTHER'];

const grouped = computed(() =>
  CATEGORIES.map((c) => ({
    category: c,
    items: items.value.filter((d) => d.category === c),
  })).filter((g) => g.items.length > 0)
);

const hasSignedContract = computed(() =>
  items.value.some((d) => d.category === 'CONTRACT' && d.status === 'SIGNED' && d.isCurrent)
);

const run = async (fn: () => Promise<unknown>) => {
  error.value = '';
  try {
    await fn();
    await reload();
    emit('changed');
  } catch (e: any) {
    error.value = e.message;
  }
};

const view = async (key: string) => {
  const msg = await open(key);
  if (msg) error.value = msg;
};

// ---------- Upload ----------
const up = reactive({
  open: false,
  category: 'BLUEPRINT',
  title: '',
  file: null as File | null,
  busy: false,
  error: '',
  replacing: false,
});

const openUpload = (d?: any) => {
  Object.assign(up, {
    open: true,
    category: d?.category ?? 'BLUEPRINT',
    title: d?.title ?? '',
    file: null,
    busy: false,
    error: '',
    replacing: !!d,
  });
};

const saveUpload = async () => {
  up.error = '';
  if (!up.file) {
    up.error = 'Choose a file.';
    return;
  }
  if (up.file.size > 25 * 1024 * 1024) {
    up.error = 'The file is larger than 25 MB.';
    return;
  }
  up.busy = true;
  try {
    const key = await upload(up.file, 'document', props.project.id);
    await docs.save({
      projectId: props.project.id,
      category: up.category,
      title: up.title.trim(),
      fileUrl: key,
    });
    up.open = false;
    await reload();
    emit('changed');
  } catch (e: any) {
    up.error = e.message;
  } finally {
    up.busy = false;
  }
};

// ---------- Status changes ----------
const sendForSigning = (d: any) => run(() => docs.setStatus(d.id, 'SENT'));
const backToDraft = (d: any) => run(() => docs.setStatus(d.id, 'DRAFT'));

const sign = reactive({ open: false, doc: null as any, approve: true, note: '', busy: false, error: '' });

const openSign = (d: any, approve: boolean) => {
  Object.assign(sign, { open: true, doc: d, approve, note: '', busy: false, error: '' });
};

const submitSign = async () => {
  sign.error = '';
  const needNote = !sign.approve || !isClient.value;
  if (needNote && !sign.note.trim()) {
    sign.error = sign.approve
      ? 'Write how the client agreed, for example a signed paper copy.'
      : 'Write why the document is rejected.';
    return;
  }
  sign.busy = true;
  try {
    await docs.setStatus(sign.doc.id, sign.approve ? 'SIGNED' : 'REJECTED', sign.note.trim() || null);
    sign.open = false;
    await reload();
    emit('changed');
  } catch (e: any) {
    sign.error = e.message;
  } finally {
    sign.busy = false;
  }
};

// ---------- Versions ----------
const hist = reactive({ open: false, title: '', rows: [] as any[], error: '' });

const showVersions = async (d: any) => {
  hist.title = d.title;
  hist.rows = [];
  hist.error = '';
  hist.open = true;
  try {
    hist.rows = (await docs.versions(props.project.id, d.category, d.title)).documentVersions;
  } catch (e: any) {
    hist.error = e.message;
  }
};
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p
        class="rounded-lg px-3 py-2 text-sm"
        :class="hasSignedContract ? 'bg-green-50 text-success' : 'bg-orange-50 text-warning'"
      >
        {{
          hasSignedContract
            ? 'A contract is signed. Construction can start.'
            : 'No signed contract yet. Construction can start only after one is signed.'
        }}
      </p>
      <button v-if="canManage" class="btn-primary" @click="openUpload()">Upload document</button>
    </div>

    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <EmptyState
      v-else-if="items.length === 0"
      title="No documents yet"
      text="Upload blueprints, measurements, quotations and contracts for this project."
    />

    <div v-for="g in grouped" :key="g.category" class="card">
      <h3 class="mb-2 font-semibold">{{ words(g.category) }}</h3>
      <ul class="divide-y divide-gray-100 text-sm">
        <li v-for="d in g.items" :key="d.id" class="flex flex-wrap items-center gap-3 py-3">
          <div class="min-w-0 flex-1">
            <button class="truncate text-left font-medium underline-offset-2 hover:underline" @click="view(d.fileUrl)">
              {{ d.title }}
            </button>
            <p class="text-xs text-gray-500">
              Version {{ d.version }} - added {{ date(d.createdAt) }}
              <template v-if="d.status === 'SIGNED'">
                - signed {{ date(d.signedAt) }}<template v-if="d.signedByName"> by {{ d.signedByName }}</template>
              </template>
            </p>
            <p v-if="d.signedNote" class="text-xs text-gray-500">Note: {{ d.signedNote }}</p>
          </div>

          <StatusBadge :status="d.status" />

          <div class="flex flex-wrap gap-2">
            <button class="btn-ghost" @click="showVersions(d)">Versions</button>

            <template v-if="canManage">
              <button v-if="d.status !== 'SIGNED'" class="btn-ghost" @click="openUpload(d)">New version</button>
              <button
                v-if="d.status === 'DRAFT' && ['QUOTATION', 'CONTRACT'].includes(d.category)"
                class="btn-dark"
                @click="sendForSigning(d)"
              >
                Send for signing
              </button>
              <button v-if="d.status === 'SENT'" class="btn-ghost" @click="backToDraft(d)">Withdraw</button>
              <button v-if="d.status === 'SENT'" class="btn-primary" @click="openSign(d, true)">Record signature</button>
              <button v-if="d.status === 'REJECTED'" class="btn-ghost" @click="backToDraft(d)">Back to draft</button>
            </template>

            <template v-if="isClient && d.status === 'SENT'">
              <button class="btn-ghost" @click="openSign(d, false)">Reject</button>
              <button class="btn-primary" @click="openSign(d, true)">Sign</button>
            </template>
          </div>
        </li>
      </ul>
    </div>

    <!-- Upload dialog -->
    <FormDialog
      :open="up.open"
      :title="up.replacing ? 'Upload a new version' : 'Upload document'"
      :busy="up.busy"
      :error="up.error"
      @submit="saveUpload"
      @close="up.open = false"
    >
      <div>
        <label class="label">Category</label>
        <select v-model="up.category" class="input" :disabled="up.replacing">
          <option v-for="c in CATEGORIES" :key="c" :value="c">{{ words(c) }}</option>
        </select>
      </div>
      <div>
        <label class="label">Title</label>
        <input
          v-model="up.title"
          class="input"
          minlength="2"
          placeholder="Ground floor plan"
          :readonly="up.replacing"
          required
        />
        <p class="mt-1 text-xs text-gray-500">
          Using the same title and category as an existing document makes this the next version.
        </p>
      </div>
      <div>
        <label class="label">File (PDF, photo, Word or Excel, up to 25 MB)</label>
        <input type="file" class="input" @change="up.file = ($event.target as HTMLInputElement).files?.[0] ?? null" />
      </div>
    </FormDialog>

    <!-- Sign or reject dialog -->
    <FormDialog
      :open="sign.open"
      :title="sign.approve ? 'Sign document' : 'Reject document'"
      :submit-label="sign.approve ? 'Confirm signature' : 'Reject'"
      :busy="sign.busy"
      :error="sign.error"
      @submit="submitSign"
      @close="sign.open = false"
    >
      <p class="text-sm">
        <strong>{{ sign.doc?.title }}</strong>, version {{ sign.doc?.version }}
      </p>
      <p v-if="sign.approve && isClient" class="text-sm text-gray-600">
        By signing, you agree to this document. Open and read it first. A signed document cannot be changed.
      </p>
      <div v-if="!sign.approve || !isClient">
        <label class="label">{{ sign.approve ? 'How did the client agree' : 'Reason' }}</label>
        <textarea
          v-model="sign.note"
          class="input"
          rows="3"
          :placeholder="sign.approve ? 'Client signed the paper copy on 20 December' : 'The price in section 3 is not what we agreed'"
        />
      </div>
    </FormDialog>

    <!-- Versions dialog -->
    <FormDialog
      :open="hist.open"
      :title="`Versions of ${hist.title}`"
      submit-label="Close"
      @submit="hist.open = false"
      @close="hist.open = false"
    >
      <p v-if="hist.error" class="text-sm text-danger">{{ hist.error }}</p>
      <ul class="divide-y divide-gray-100 text-sm">
        <li v-for="v in hist.rows" :key="v.id" class="flex items-center gap-3 py-2">
          <div class="flex-1">
            <button class="font-medium underline-offset-2 hover:underline" @click="view(v.fileUrl)">
              Version {{ v.version }}<span v-if="v.isCurrent" class="ml-2 text-xs text-success">current</span>
            </button>
            <p class="text-xs text-gray-500">{{ v.uploadedByName }} - {{ date(v.createdAt) }}</p>
          </div>
          <StatusBadge :status="v.status" />
        </li>
      </ul>
    </FormDialog>
  </div>
</template>
