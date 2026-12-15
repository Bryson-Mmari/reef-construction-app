# Dashboard: Documents and Signing

This guide adds the documents screen to the Nuxt dashboard: the library with categories and versions, uploading files, sending a quotation or contract for signing, and the step where the client signs or rejects. It builds on the Nuxt Web Dashboard Guide, the Core Features Guide and the File Storage Guide, which already have the API for documents and uploads.

Owners and engineers manage documents. Clients see and sign only what was sent to them. Supervisors and workers see the documents of their projects, read only.

## 1. What the screens do

- A library on the project's Documents tab, grouped by category: blueprints, measurements, quotations, budgets, contracts, permits and other.
- Upload with a title and category. Uploading the same title again creates the next version, and the older one stops being current.
- A version history for each document, so everyone can see which blueprint is the current one.
- Send for signing: a draft quotation or contract moves to sent, and the client users of the project are notified.
- Sign or reject by the client, and a record of when it was signed.
- A clear message that construction can start only after a contract is signed.

## 2. The document life

| Status | Meaning | Who moves it on |
| --- | --- | --- |
| Draft | Prepared, not yet shared with the client | Owner or engineer sends it |
| Sent | Waiting for the client | Client signs or rejects. Staff can also sign on the client's behalf |
| Signed | Agreed and locked | Nobody, it cannot be replaced |
| Rejected | The client declined | Owner or engineer returns it to draft and uploads a new version |

A signed document cannot be replaced. If something must change after signing, upload a new document with a new title, such as Contract amendment one, and send that for signing.

## 3. API additions

The Core Features Guide has `documents`, `uploadDocument` and `changeDocumentStatus`. Three small additions make the screens complete.

First, the version history of one document. In the API's GraphQL types.

```ts
type DocumentVersion {
  id: ID!
  version: Int!
  status: DocumentStatus!
  fileUrl: String!
  isCurrent: Boolean!
  uploadedByName: String!
  signedAt: String
  createdAt: String!
}

extend type Query {
  documentVersions(projectId: ID!, category: DocumentCategory!, title: String!): [DocumentVersion!]!
}
```

The resolver goes in `src/graphql/resolvers/documents.ts`.

```ts
documentVersions: async (
  _: unknown,
  { projectId, category, title }: any,
  ctx: Context
) => {
  const { ability } = requireUser(ctx);
  const project = await loadProject(ctx, projectId);

  const docs = await ctx.prisma.document.findMany({
    where: {
      AND: [
        { projectId: project.id, category, title },
        accessibleBy(ability, 'read').Document,
      ],
    },
    orderBy: { version: 'desc' },
  });

  const people = await ctx.prisma.user.findMany({
    where: { id: { in: [...new Set(docs.map((d) => d.uploadedBy))] } },
    select: { id: true, fullName: true },
  });
  const names = new Map(people.map((p) => [p.id, p.fullName]));

  return docs.map((d) => ({
    id: d.id,
    version: d.version,
    status: d.status,
    fileUrl: d.fileUrl,
    isCurrent: d.isCurrent,
    uploadedByName: names.get(d.uploadedBy) ?? 'Unknown',
    signedAt: d.signedAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(),
  }));
},
```

Second, signing needs to record who signed and from where, since a signature is worth little without that. Add two fields to the `Document` model in the Prisma schema.

```prisma
model Document {
  // existing fields stay the same
  signedById   String?
  signedNote   String?   // for example: signed on paper, scan attached
}
```

```bash
npx prisma migrate dev --name document_signed_by
```

In `changeDocumentStatus`, when the status becomes SIGNED, save the signer.

```ts
const d = await ctx.prisma.document.update({
  where: { id },
  data: {
    status,
    signedAt: status === 'SIGNED' ? new Date() : null,
    signedById: status === 'SIGNED' ? user.userId : null,
    signedNote: status === 'SIGNED' ? (note ?? null) : null,
  },
});
```

Add an optional `note: String` argument to the mutation in the types, and read it in the resolver arguments. A staff member signing for a client must write a note, for example that the client signed a paper copy, which is stored in the same place.

```ts
const isClient = user.role === 'CLIENT';
if (status === 'SIGNED' && !isClient && !note?.trim()) {
  throw new GraphQLError('Write a note on how the client agreed, for example a signed paper copy');
}
```

In the GraphQL types, add `signedByName: String` and `signedNote: String` to the `Document` type, and a field resolver that looks the name up.

Third, to download a file the dashboard needs only the key, which `fileUrl` already holds.

Add the new query to the `Query` object in the resolvers index.

## 4. A composable for documents

Create `composables/useDocuments.ts`.

```ts
export const useDocuments = () => {
  const { request } = useApi();

  const list = (projectId: string) =>
    request(
      `query($id: ID!) {
        documents(projectId: $id) {
          id category title version fileUrl status isCurrent
          signedAt signedByName signedNote createdAt
        }
      }`,
      { id: projectId }
    );

  const versions = (projectId: string, category: string, title: string) =>
    request(
      `query($projectId: ID!, $category: DocumentCategory!, $title: String!) {
        documentVersions(projectId: $projectId, category: $category, title: $title) {
          id version status fileUrl isCurrent uploadedByName signedAt createdAt
        }
      }`,
      { projectId, category, title }
    );

  const save = (input: {
    projectId: string; category: string; title: string; fileUrl: string;
  }) =>
    request(
      `mutation($input: DocumentInput!) { uploadDocument(input: $input) { id version } }`,
      { input }
    );

  const setStatus = (id: string, status: string, note?: string | null) =>
    request(
      `mutation($id: ID!, $status: DocumentStatus!, $note: String) {
        changeDocumentStatus(id: $id, status: $status, note: $note) { id status }
      }`,
      { id, status, note: note ?? null }
    );

  return { list, versions, save, setStatus };
};
```

## 5. Opening a file

The download route needs the login header, so a normal link cannot open a file. Create `composables/useOpenFile.ts`. It downloads the file and opens it in a new tab.

```ts
export const useOpenFile = () => {
  const auth = useAuthStore();
  const config = useRuntimeConfig();

  const open = async (key: string): Promise<string | null> => {
    const res = await fetch(
      `${config.public.apiUrl}/files/download?key=${encodeURIComponent(key)}`,
      { headers: { authorization: `Bearer ${auth.token}` } }
    );
    if (!res.ok) return 'Could not open the file.';
    const url = URL.createObjectURL(await res.blob());
    window.open(url, '_blank');
    // The new tab keeps its own copy, so the address can be freed shortly after
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return null;
  };

  return { open };
};
```

The API sends the correct content type, so a PDF opens in the browser's viewer and an image opens as an image.

## 6. The documents panel

Create `components/DocumentsPanel.vue`. It receives the project and lists documents by category.

```vue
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
  open: false, category: 'BLUEPRINT', title: '', file: null as File | null,
  busy: false, error: '', replacing: false,
});

const openUpload = (d?: any) => {
  Object.assign(up, {
    open: true,
    category: d?.category ?? 'BLUEPRINT',
    title: d?.title ?? '',
    file: null, busy: false, error: '',
    replacing: !!d,
  });
};

const saveUpload = async () => {
  up.error = '';
  if (!up.file) return (up.error = 'Choose a file.');
  if (up.file.size > 25 * 1024 * 1024) return (up.error = 'The file is larger than 25 MB.');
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
        {{ hasSignedContract
          ? 'A contract is signed. Construction can start.'
          : 'No signed contract yet. Construction can start only after one is signed.' }}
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
        <input v-model="up.title" class="input" minlength="2" placeholder="Ground floor plan" :readonly="up.replacing" required />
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
        <textarea v-model="sign.note" class="input" rows="3"
          :placeholder="sign.approve ? 'Client signed the paper copy on 20 December' : 'The price in section 3 is not what we agreed'" />
      </div>
    </FormDialog>

    <!-- Versions dialog -->
    <FormDialog :open="hist.open" :title="`Versions of ${hist.title}`" submit-label="Close" @submit="hist.open = false" @close="hist.open = false">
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
```

The panel shows only the actions that fit the person's role and the document's status. A client sees Sign and Reject on documents that were sent to them, and nothing else. Owners and engineers see the full set. The API checks every one of these actions again.

A note on the signing step. This signature is an agreement recorded by the system: who, when, and which version. It is not the same as an electronic signature that a court would recognise in every case. For large contracts, keep a signed paper or PDF copy as well, upload it with a note, and ask a local lawyer how electronic agreements should be handled in your market.

## 7. Connect the panel to the project page

In `pages/projects/[id].vue`, add the Documents tab next to the others.

```vue
<DocumentsPanel
  v-else-if="tab === 'documents'"
  :project="data.project"
  @changed="load"
/>
```

When a contract is signed, the project reloads, and the button to move to construction on the project header works.

## 8. What a client sees

When a client opens a project, the API already limits the documents to sent and signed ones, as fixed in the Core Features Guide. The client's screen is therefore short and clear.

- A document waiting for them, with Sign and Reject buttons, and a link to read it.
- Documents they have signed, with the date.

The client never sees drafts, other versions, or documents of other projects. If you want clients to use the web dashboard, add a simple sidebar for them with only Projects and Notifications, which the layout already does through role checks.

## 9. Habits that protect everyone

- Give documents clear, stable titles, such as Ground floor plan or Main contract, so new versions stay together.
- Send a contract for signing only after the client has had the file for review, and keep the discussion record somewhere safe.
- Rejections must come with a reason, so the next version fixes the right thing.
- Never overwrite a signed contract. Changes after signing are new documents that reference the old one.
- Keep a signed paper copy of important contracts, uploaded as a scan with a note.

## 10. Test it

Prepare a project in the planning phase, with an owner, an engineer assigned, and a client user linked to the project's client.

1. As the engineer, open the Documents tab and upload a blueprint named Ground floor plan. It appears under Blueprint, version 1.
2. Upload another file with the same title and category. It becomes version 2, and Versions shows both, with version 2 marked current.
3. Upload a contract named Main contract. Press Send for signing. The status becomes sent, and the client receives a notification.
4. Sign in as the client. The contract shows with Sign and Reject. The blueprint draft is not visible to the client if it was never sent.
5. As the client, press Reject without a reason. The form asks for one. Reject with a reason. The status becomes rejected.
6. As the engineer, move it back to draft, upload version 2, and send it again. Sign in as the client and press Sign. The status becomes signed, with the date and name.
7. As the engineer, try New version on the signed contract. The button is gone, and the API would refuse it too.
8. Move the project to Signing, then to Construction. It now works, because a signed contract exists.
9. As an owner, use Record signature on a sent quotation. The form asks how the client agreed. The note is saved and shown under the document.
10. Sign in as a worker. The tab shows documents read only, without upload or signing buttons.
11. Sign in as a user of another company and open the document address. It is not found, and the file cannot be downloaded.
12. Try uploading a text file renamed to PDF. The upload is refused as an unsupported type.

## 11. What comes next

The next document covers the team page: listing people, creating invitation codes and links, adding members to projects, and the owner's switch for company-wide accountant access.
