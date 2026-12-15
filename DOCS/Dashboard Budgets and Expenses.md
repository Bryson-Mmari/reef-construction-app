# Dashboard: Budgets and Expenses

This guide adds the money screens to the Nuxt dashboard: the budget tab on a project, planned against spent per category with a chart, adding and changing budget lines with reasons, recording expenses with receipts, and the change history. It builds on the Nuxt Web Dashboard Guide and the Core Features Guide, which already has the API for budget lines, changes and expenses.

Only owners, engineers and accountants may open these screens, and an accountant sees only the projects assigned to them, unless the owner gave company-wide access. The API enforces all of this, and the screens simply hide what a role cannot use.

## 1. What the screens do

- A summary at the top: total budget, planned, spent, remaining, and the part of the budget not yet planned.
- A chart of planned against spent for each budget line, so overspending is visible at a glance.
- A table of budget lines with their spent amount and what remains, in red when a line is over.
- A form to add a budget line, and a form to change its planned amount with a required reason.
- An expenses list with receipts, and a form to record a new expense.
- A history of budget changes, showing the old amount, the new amount, who changed it and why.

## 2. API additions

The Core Features Guide has `budgetSummary`, `createBudgetLine`, `changeBudgetLine`, `expenses` and `addExpense`. Two small additions complete the screens.

First, the change history. In the API's GraphQL types.

```ts
type BudgetChange {
  id: ID!
  budgetLineId: ID!
  category: String!
  oldAmount: String!
  newAmount: String!
  reason: String!
  changedByName: String!
  createdAt: String!
}

extend type Query {
  budgetChanges(projectId: ID!, take: Int): [BudgetChange!]!
}
```

The resolver goes in `src/graphql/resolvers/budget.ts`. It uses the same permission check as the summary.

```ts
budgetChanges: async (_: unknown, { projectId, take = 50 }: any, ctx: Context) => {
  const { ability } = requireUser(ctx);
  const project = await loadProject(ctx, projectId);
  if (!ability.can('read', subject('BudgetLine', {
    companyId: project.companyId, projectId: project.id,
  } as any))) throw forbid();

  const rows = await ctx.prisma.budgetChange.findMany({
    where: { companyId: project.companyId, budgetLine: { projectId: project.id } },
    orderBy: { createdAt: 'desc' },
    take: Math.min(take, 100),
    include: { budgetLine: { select: { category: true } } },
  });

  const people = await ctx.prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.changedBy))] } },
    select: { id: true, fullName: true },
  });
  const names = new Map(people.map((p) => [p.id, p.fullName]));

  return rows.map((r) => ({
    id: r.id,
    budgetLineId: r.budgetLineId,
    category: r.budgetLine.category,
    oldAmount: r.oldAmount.toString(),
    newAmount: r.newAmount.toString(),
    reason: r.reason,
    changedByName: names.get(r.changedBy) ?? 'Unknown',
    createdAt: r.createdAt.toISOString(),
  }));
},
```

Second, a receipt shown in the list needs the stored file key. The `expenses` query already returns `receiptUrl`, which holds that key, so nothing more is needed there. Add the resolver to the `Query` object in the resolvers index.

One detail from the Core Features Guide matters here. After `changeBudgetLine`, the response carries placeholder spent and remaining values, so the dashboard always reloads the summary after any change, and never trusts those two fields from the mutation.

## 3. Budget data and actions in one place

Create `composables/useBudget.ts`. It keeps the queries and mutations together, so the page stays short.

```ts
export const useBudget = () => {
  const { request } = useApi();

  const load = (projectId: string) =>
    request(
      `query($id: ID!) {
        budgetSummary(projectId: $id) {
          totalBudget totalPlanned totalSpent unallocated
          lines { id category description plannedAmount spentAmount remaining stageId }
        }
        expenses(projectId: $id, take: 100) {
          id amount description receiptUrl spentOn budgetLineId
        }
        budgetChanges(projectId: $id, take: 50) {
          id category oldAmount newAmount reason changedByName createdAt
        }
        stages(projectId: $id) { id name }
      }`,
      { id: projectId }
    );

  const addLine = (input: {
    projectId: string; category: string; description?: string | null;
    plannedAmount: string; stageId?: string | null;
  }) =>
    request(
      `mutation($input: BudgetLineInput!) { createBudgetLine(input: $input) { id } }`,
      { input }
    );

  const changeLine = (id: string, newAmount: string, reason: string) =>
    request(
      `mutation($id: ID!, $newAmount: String!, $reason: String!) {
        changeBudgetLine(id: $id, newAmount: $newAmount, reason: $reason) { id }
      }`,
      { id, newAmount, reason }
    );

  const addExpense = (input: {
    projectId: string; budgetLineId?: string | null; amount: string;
    description: string; receiptUrl?: string | null; spentOn: string;
  }) =>
    request(
      `mutation($input: ExpenseInput!) { addExpense(input: $input) { id } }`,
      { input }
    );

  return { load, addLine, changeLine, addExpense };
};
```

## 4. Uploading a receipt

A receipt is a photo or a PDF. The file goes to the upload route from the storage guide, which returns a key, and the key goes into the expense. Create `composables/useUpload.ts`.

```ts
export const useUpload = () => {
  const config = useRuntimeConfig();
  const auth = useAuthStore();

  const upload = async (
    file: File,
    kind: 'document' | 'receipt' | 'photo' | 'video',
    projectId: string
  ): Promise<string> => {
    const body = new FormData();
    body.append('file', file);
    body.append('kind', kind);
    body.append('projectId', projectId);

    const res = await fetch(`${config.public.apiUrl}/files/upload`, {
      method: 'POST',
      headers: { authorization: `Bearer ${auth.token}` },
      body,
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Upload failed');
    return json.fileUrl as string;
  };

  return { upload };
};
```

The field order matters on the API side: the text fields are sent after the file, and the server reads them all from the same form, so this order is fine.

The same composable is used later for documents. Check the size before sending, to give a friendly message instead of waiting for a refusal.

```ts
const MAX_MB = 25;
if (file.size > MAX_MB * 1024 * 1024) throw new Error(`The file is larger than ${MAX_MB} MB`);
```

## 5. The chart

Create `components/BudgetChart.vue`. It draws planned against spent as paired bars, one pair per budget line. The spent bar turns red when a line is over its plan.

```vue
<script setup lang="ts">
import {
  Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip, Legend,
} from 'chart.js';
import { Bar } from 'vue-chartjs';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const props = defineProps<{
  lines: { category: string; plannedAmount: string; spentAmount: string }[];
}>();

const chartData = computed(() => ({
  labels: props.lines.map((l) => l.category),
  datasets: [
    {
      label: 'Planned',
      data: props.lines.map((l) => Number(l.plannedAmount)),
      backgroundColor: '#2B2B2B',
      borderRadius: 4,
    },
    {
      label: 'Spent',
      data: props.lines.map((l) => Number(l.spentAmount)),
      backgroundColor: props.lines.map((l) =>
        Number(l.spentAmount) > Number(l.plannedAmount) ? '#D32F2F' : '#FFB400'
      ),
      borderRadius: 4,
    },
  ],
}));

const options = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'bottom' as const },
    tooltip: {
      callbacks: {
        label: (ctx: any) =>
          `${ctx.dataset.label}: TZS ${Number(ctx.parsed.y).toLocaleString('en-US')}`,
      },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      ticks: {
        callback: (v: any) => {
          const n = Number(v);
          if (n >= 1_000_000) return `${n / 1_000_000}M`;
          if (n >= 1_000) return `${n / 1_000}k`;
          return n;
        },
      },
    },
  },
};
</script>

<template>
  <div class="h-72">
    <Bar :data="chartData" :options="options" />
  </div>
</template>
```

The y axis shortens large numbers to k for thousands and M for millions, so shilling amounts stay readable.

## 6. The budget panel

Create `components/BudgetPanel.vue`. The project page shows it on the Budget tab. It loads its own data, since only some roles may see it.

```vue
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
  open: false, id: '', category: '', description: '', amount: '', stageId: '',
  reason: '', busy: false, error: '',
});

const openLine = (l?: any) => {
  Object.assign(lineDialog, {
    open: true, id: l?.id ?? '', category: l?.category ?? '',
    description: l?.description ?? '', amount: l ? String(Number(l.plannedAmount)) : '',
    stageId: l?.stageId ?? '', reason: '', busy: false, error: '',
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
    if (lineDialog.id) await budget.changeLine(lineDialog.id, lineDialog.amount, lineDialog.reason.trim());
    else {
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
  open: false, lineId: '', amount: '', description: '',
  spentOn: new Date().toISOString().slice(0, 10),
  file: null as File | null, busy: false, error: '',
});

const openExpense = () => {
  Object.assign(expDialog, {
    open: true, lineId: '', amount: '', description: '',
    spentOn: new Date().toISOString().slice(0, 10),
    file: null, busy: false, error: '',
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
  if (!res.ok) return (error.value = 'Could not open the receipt.');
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
        <StatCard label="Planned" :value="money(data.budgetSummary.totalPlanned)" :hint="`Not yet planned: ${money(data.budgetSummary.unallocated)}`" />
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
                <td class="py-2 text-right" :class="over(l) ? 'font-semibold text-danger' : ''">{{ money(l.remaining) }}</td>
                <td class="py-2 pl-4">
                  <div class="h-2 rounded-full bg-gray-200">
                    <div class="h-2 rounded-full" :class="over(l) ? 'bg-danger' : 'bg-brand'" :style="{ width: percent(l) + '%' }" />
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
            <button v-if="e.receiptUrl" class="text-xs font-semibold underline" @click="openReceipt(e.receiptUrl)">Receipt</button>
            <span class="font-semibold">{{ money(e.amount) }}</span>
          </li>
        </ul>
      </div>

      <!-- Change history -->
      <div class="card">
        <h2 class="mb-3 font-semibold">Budget changes</h2>
        <p v-if="data.budgetChanges.length === 0" class="text-sm text-gray-500">No budget line has been changed yet.</p>
        <ul v-else class="divide-y divide-gray-100 text-sm">
          <li v-for="c in data.budgetChanges" :key="c.id" class="py-2">
            <p>
              <strong>{{ c.category }}</strong>:
              {{ money(c.oldAmount) }} to {{ money(c.newAmount) }}
            </p>
            <p class="text-xs text-gray-500">{{ c.reason }} - {{ c.changedByName }}, {{ dateTime(c.createdAt) }}</p>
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
        <textarea v-model="lineDialog.reason" class="input" rows="3" placeholder="Cement price rose by 10 percent" required />
        <p class="mt-1 text-xs text-gray-500">The old amount, new amount and your reason are kept in the history.</p>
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
          <option v-for="l in data?.budgetSummary.lines ?? []" :key="l.id" :value="l.id">{{ l.category }}</option>
        </select>
      </div>
      <div>
        <label class="label">Receipt (photo or PDF)</label>
        <input type="file" accept="image/jpeg,image/png,application/pdf" class="input" @change="onFile" />
      </div>
    </FormDialog>
  </div>
</template>
```

The panel shows amounts as the API sends them, as text, and converts to numbers only to draw bars and compare. The budget line, expense and change forms all reload the summary after saving, so totals are always the server's numbers.

The remaining card subtracts spent from the total budget, which is the money left overall. The planned and not yet planned numbers describe how the budget is split, which is a different question.

## 7. Connect the panel to the project page

In `pages/projects/[id].vue`, add the Budget tab. The tab is already in the tab list for roles that may see money. Add this block next to the other tabs.

```vue
<BudgetPanel
  v-else-if="tab === 'budget' && auth.canSeeMoney"
  :project-id="data.project.id"
  :phase="data.project.phase"
  @changed="load"
/>
```

The `changed` event reloads the project, so the overview tab shows the new spent total as well.

## 8. Rules the screens follow

| Rule | Where it is enforced |
| --- | --- |
| Planned lines cannot add up to more than the project budget | API, on create |
| A change to a budget line needs a reason | API and the form |
| Each change keeps old amount, new amount, reason and author | API, in the change table |
| An expense over a line's plan is still saved | API, since real sites overspend |
| An engineer is told when a line goes over its plan | API, by notification |
| Supervisors and workers see no amounts at all | API, and the hidden tab |
| An accountant sees only assigned projects, unless company-wide | API permission rules |

A line that goes over its plan is shown with the remaining amount in red and a red bar. The engineer also receives a notification at the moment the line crosses its plan, as set up in the notifications guide.

## 9. Money habits worth building in

- Record each expense soon after it happens, with a receipt photo. A budget is only as good as the records behind it.
- Use the same category names across projects, such as materials, labour, equipment, transport and permits, so later reports can compare projects.
- Never edit history. To fix a wrong expense, a later version can add a reversal entry, so the record stays honest.
- When the plan changes, change the budget line with a clear reason, instead of letting spending quietly drift over the line.

The screens do not delete expenses. Deleting money records is risky, and the API has no delete for them. If a mistake is made, record a correcting entry and explain it in the description. A later version can add a proper correction flow with an approval step.

## 10. Test it

Prepare a project with a total budget of 10,000,000 and a company with an owner, an accountant assigned to the project, and a supervisor.

1. As the owner, open the project's Budget tab. The summary shows the total, with planned and spent at zero.
2. Add a materials line of 6,000,000, then a labour line of 3,000,000. Not yet planned shows 1,000,000.
3. Try to add a third line of 2,000,000. The API refuses, because the lines would be more than the budget, and the message shows in the form.
4. As the accountant, record an expense of 1,500,000 linked to materials, with a receipt photo. The chart's spent bar appears, and the line shows its remaining amount.
5. Record more until materials goes over 6,000,000. The bar and remaining amount turn red, and the engineer receives a notification once.
6. Change the materials line to 7,000,000 with a reason. The line updates after the reload, and the history shows the old and new amounts with your reason and name.
7. Try to save the change with no reason. The form asks for one.
8. Press Receipt on an expense. The file opens in a new tab.
9. Sign in as the supervisor. The Budget tab is missing, and the project page shows no amounts.
10. Sign in as an accountant not assigned to the project. Opening the project says not found.
11. Give that accountant company-wide access as the owner, and reload. The project and its budget now open.

## 11. What comes next

The next document covers documents on the dashboard: the library with categories and versions, uploading with the file route, sending a quotation or contract for signing, and the client signing step.
