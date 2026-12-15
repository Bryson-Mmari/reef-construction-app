<script setup lang="ts">
const props = defineProps<{ projectId: string; phase: string }>();
const emit = defineEmits<{ (e: 'changed'): void }>();

const auth = useAuthStore();
const budget = useBudget();
const { upload } = useUpload();
const { money, date, dateTime } = useFormat();

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');

const reload = async () => {
  try {
    data.value = await budget.load(props.projectId);
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(reload);

// Accountants record money. Owners and engineers plan it too.
const canPlan = computed(() => auth.canManage);
const canSpend = computed(() => auth.canSeeMoney);

const lineName = (id: string | null) =>
  data.value?.budgetSummary.lines.find((l: any) => l.id === id)?.category ?? '-';

const over = (l: any) => Number(l.spentAmount) > Number(l.plannedAmount);
const percent = (l: any) =>
  Number(l.plannedAmount) > 0
    ? Math.min(100, Math.round((Number(l.spentAmount) / Number(l.plannedAmount)) * 100))
    : 0;

// ---------- Add or change a budget line ----------
const lineDialog = reactive({
  open: false,
  id: '',
  category: '',
  description: '',
  amount: '',
  stageId: '',
  reason: '',
  busy: false,
  error: '',
});

const openLine = (l?: any) => {
  Object.assign(lineDialog, {
    open: true,
    id: l?.id ?? '',
    category: l?.category ?? '',
    description: l?.description ?? '',
    amount: l ? String(l.plannedAmount) : '',
    stageId: l?.stageId ?? '',
    reason: '',
    busy: false,
    error: '',
  });
};

const saveLine = async () => {
  lineDialog.error = '';
  if (!/^\d+(\.\d{1,2})?$/.test(lineDialog.amount)) {
    lineDialog.error = 'Enter the amount as a number, for example 2500000.';
    return;
  }
  if (lineDialog.id && !lineDialog.reason.trim()) {
    lineDialog.error = 'A reason is required when changing a budget line.';
    return;
  }
  lineDialog.busy = true;
  try {
    if (lineDialog.id) {
      await budget.changeLine(lineDialog.id, lineDialog.amount, lineDialog.reason.trim());
    } else {
      await budget.addLine({
        projectId: props.projectId,
        category: lineDialog.category.trim(),
        description: lineDialog.description.trim() || null,
        plannedAmount: lineDialog.amount,
        stageId: lineDialog.stageId || null,
      });
    }
    lineDialog.open = false;
    await reload();
    emit('changed');
  } catch (e: any) {
    lineDialog.error = e.message;
  } finally {
    lineDialog.busy = false;
  }
};

// ---------- Record an expense ----------
const expDialog = reactive({
  open: false,
  lineId: '',
  amount: '',
  description: '',
  spentOn: new Date().toISOString().slice(0, 10),
  file: null as File | null,
  busy: false,
  error: '',
});

const openExpense = () => {
  Object.assign(expDialog, {
    open: true,
    lineId: '',
    amount: '',
    description: '',
    spentOn: new Date().toISOString().slice(0, 10),
    file: null,
    busy: false,
    error: '',
  });
};

const onFile = (e: Event) => {
  expDialog.file = (e.target as HTMLInputElement).files?.[0] ?? null;
};

const saveExpense = async () => {
  expDialog.error = '';
  if (!/^\d+(\.\d{1,2})?$/.test(expDialog.amount)) {
    expDialog.error = 'Enter the amount as a number, for example 150000.';
    return;
  }
  expDialog.busy = true;
  try {
    let receipt: string | null = null;
    if (expDialog.file) {
      if (expDialog.file.size > 25 * 1024 * 1024) throw new Error('The receipt is larger than 25 MB');
      receipt = await upload(expDialog.file, 'receipt', props.projectId);
    }
    await budget.addExpense({
      projectId: props.projectId,
      budgetLineId: expDialog.lineId || null,
      amount: expDialog.amount,
      description: expDialog.description.trim(),
      receiptUrl: receipt,
      spentOn: new Date(expDialog.spentOn).toISOString(),
    });
    expDialog.open = false;
    await reload();
    emit('changed');
  } catch (e: any) {
    expDialog.error = e.message;
  } finally {
    expDialog.busy = false;
  }
};

// ---------- Open a receipt ----------
const openReceipt = async (key: string) => {
  const config = useRuntimeConfig();
  const res = await fetch(`${config.public.apiUrl}/files/download?key=${encodeURIComponent(key)}`, {
    headers: { authorization: `Bearer ${auth.token}` },
  });
  if (!res.ok) {
    error.value = 'Could not open the receipt.';
    return;
  }
  window.open(URL.createObjectURL(await res.blob()), '_blank');
};
</script>

<template>
  <div class="space-y-6">
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>
    <p v-else-if="error && !data" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

    <template v-else-if="data">
      <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>

      <!-- Summary -->
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total budget" :value="money(data.budgetSummary.totalBudget)" />
        <StatCard
          label="Planned"
          :value="money(data.budgetSummary.totalPlanned)"
          :hint="`Not yet planned: ${money(data.budgetSummary.unallocated)}`"
        />
        <StatCard label="Spent" :value="money(data.budgetSummary.totalSpent)" />
        <StatCard
          label="Remaining"
          :value="money(Number(data.budgetSummary.totalBudget) - Number(data.budgetSummary.totalSpent))"
        />
      </div>

      <!-- Chart -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Planned against spent</h2>
        <EmptyState
          v-if="data.budgetSummary.lines.length === 0"
          title="No budget lines yet"
          text="Split the budget into lines such as materials, labour and equipment."
        />
        <ClientOnly v-else><BudgetChart :lines="data.budgetSummary.lines" /></ClientOnly>
      </div>

      <!-- Budget lines -->
      <div class="card">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="font-semibold">Budget lines</h2>
          <button v-if="canPlan" class="btn-primary" @click="openLine()">Add budget line</button>
        </div>

        <div class="overflow-x-auto">
          <table v-if="data.budgetSummary.lines.length" class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr>
                <th class="py-2">Category</th>
                <th class="py-2 text-right">Planned</th>
                <th class="py-2 text-right">Spent</th>
                <th class="py-2 text-right">Remaining</th>
                <th class="w-32 py-2 pl-4">Used</th>
                <th v-if="canPlan" class="py-2" />
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="l in data.budgetSummary.lines" :key="l.id">
                <td class="py-2">
                  <p class="font-medium">{{ l.category }}</p>
                  <p v-if="l.description" class="text-xs text-gray-500">{{ l.description }}</p>
                </td>
                <td class="py-2 text-right">{{ money(l.plannedAmount) }}</td>
                <td class="py-2 text-right">{{ money(l.spentAmount) }}</td>
                <td class="py-2 text-right" :class="over(l) ? 'font-semibold text-danger' : ''">
                  {{ money(l.remaining) }}
                </td>
                <td class="py-2 pl-4">
                  <div class="h-2 rounded-full bg-gray-200">
                    <div
                      class="h-2 rounded-full"
                      :class="over(l) ? 'bg-danger' : 'bg-brand'"
                      :style="{ width: percent(l) + '%' }"
                    />
                  </div>
                </td>
                <td v-if="canPlan" class="py-2 text-right">
                  <button class="btn-ghost" @click="openLine(l)">Change</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Expenses -->
      <div class="card">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="font-semibold">Expenses</h2>
          <button v-if="canSpend" class="btn-primary" @click="openExpense">Record expense</button>
        </div>

        <EmptyState v-if="data.expenses.length === 0" title="No expenses recorded" />
        <ul v-else class="divide-y divide-gray-100 text-sm">
          <li v-for="e in data.expenses" :key="e.id" class="flex flex-wrap items-center gap-3 py-2">
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium">{{ e.description }}</p>
              <p class="text-xs text-gray-500">{{ date(e.spentOn) }} - {{ lineName(e.budgetLineId) }}</p>
            </div>
            <button
              v-if="e.receiptUrl"
              class="text-xs font-semibold underline"
              @click="openReceipt(e.receiptUrl)"
            >
              Receipt
            </button>
            <span class="font-semibold">{{ money(e.amount) }}</span>
          </li>
        </ul>
      </div>

      <!-- Change history -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Budget changes</h2>
        <p v-if="data.budgetChanges.length === 0" class="text-sm text-gray-500">
          No budget line has been changed yet.
        </p>
        <ul v-else class="divide-y divide-gray-100 text-sm">
          <li v-for="c in data.budgetChanges" :key="c.id" class="py-2">
            <p>
              <strong>{{ c.category }}</strong>:
              {{ money(c.oldAmount) }} to {{ money(c.newAmount) }}
            </p>
            <p class="text-xs text-gray-500">
              {{ c.reason }} - {{ c.changedByName }}, {{ dateTime(c.createdAt) }}
            </p>
          </li>
        </ul>
      </div>
    </template>

    <!-- Line dialog -->
    <FormDialog
      :open="lineDialog.open"
      :title="lineDialog.id ? 'Change budget line' : 'Add budget line'"
      :busy="lineDialog.busy"
      :error="lineDialog.error"
      @submit="saveLine"
      @close="lineDialog.open = false"
    >
      <div v-if="!lineDialog.id">
        <label class="label">Category</label>
        <input v-model="lineDialog.category" class="input" placeholder="Materials" minlength="2" required />
      </div>
      <div v-if="!lineDialog.id">
        <label class="label">Details</label>
        <input v-model="lineDialog.description" class="input" placeholder="Cement, sand, steel bars" />
      </div>
      <div>
        <label class="label">Planned amount (TZS)</label>
        <input v-model="lineDialog.amount" class="input" inputmode="decimal" required />
      </div>
      <div v-if="lineDialog.id">
        <label class="label">Reason for the change</label>
        <textarea
          v-model="lineDialog.reason"
          class="input"
          rows="3"
          placeholder="Cement price rose by 10 percent"
          required
        />
        <p class="mt-1 text-xs text-gray-500">
          The old amount, new amount and your reason are kept in the history.
        </p>
      </div>
    </FormDialog>

    <!-- Expense dialog -->
    <FormDialog
      :open="expDialog.open"
      title="Record expense"
      :busy="expDialog.busy"
      :error="expDialog.error"
      @submit="saveExpense"
      @close="expDialog.open = false"
    >
      <div>
        <label class="label">What was it for</label>
        <input v-model="expDialog.description" class="input" placeholder="50 bags of cement" required />
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="label">Amount (TZS)</label>
          <input v-model="expDialog.amount" class="input" inputmode="decimal" required />
        </div>
        <div>
          <label class="label">Date</label>
          <input v-model="expDialog.spentOn" class="input" type="date" required />
        </div>
      </div>
      <div>
        <label class="label">Budget line</label>
        <select v-model="expDialog.lineId" class="input">
          <option value="">Not linked to a line</option>
          <option v-for="l in data?.budgetSummary.lines ?? []" :key="l.id" :value="l.id">
            {{ l.category }}
          </option>
        </select>
      </div>
      <div>
        <label class="label">Receipt (photo or PDF)</label>
        <input type="file" accept="image/jpeg,image/png,application/pdf" class="input" @change="onFile" />
      </div>
    </FormDialog>
  </div>
</template>
