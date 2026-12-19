<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money } = useFormat();
const auth = useAuthStore();
const canWrite = computed(() => ['OWNER', 'ACCOUNTANT'].includes(auth.role ?? ''));

const LOAD = `query {
  payrollRuns(take: 50) {
    id periodStart periodEnd status totalGross totalDeductions totalNet approvedAt postedAt
    payslips {
      id hours overtimeHours basicAmount overtimeAmount allowancesAmount
      deductionsAmount grossAmount netAmount note
      employee { employeeNo firstName lastName }
    }
  }
}`;

const runs = ref<any[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const selectedId = ref('');

const load = async () => {
  try {
    runs.value = (await request(LOAD)).payrollRuns;
    if (!selectedId.value && runs.value.length) selectedId.value = runs.value[0].id;
    error.value = '';
  } catch (e: any) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
};
onMounted(load);

const selected = computed(() => runs.value.find((r) => r.id === selectedId.value) ?? null);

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

// ---------- Generate ----------
const period = reactive({ start: '', end: '' });
const generate = () =>
  run(
    () =>
      request(
        `mutation($input: GeneratePayrollInput!) { generatePayrollRun(input: $input) { id } }`,
        { input: { periodStart: period.start, periodEnd: period.end } }
      ),
    'Payroll generated from approved timesheets.'
  );

// ---------- Payslip edit ----------
const save = (p: any) =>
  run(
    () =>
      request(
        `mutation($id: ID!, $input: PayslipUpdateInput!) {
          updatePayslip(id: $id, input: $input) { id }
        }`,
        {
          id: p.id,
          input: {
            allowancesAmount: p.allowancesAmount,
            deductionsAmount: p.deductionsAmount,
          },
        }
      ),
    'Payslip saved.'
  );

const approve = () =>
  run(() => request(`mutation($id: ID!) { approvePayrollRun(id: $id) { id } }`, { id: selected.value.id }), 'Payroll approved.');
const post = () =>
  run(() => request(`mutation($id: ID!) { postPayrollRun(id: $id) { id } }`, { id: selected.value.id }), 'Payroll posted to the ledger.');

const downloadCsv = async () => {
  const csv = (await request(`query($id: ID!) { payrollCsv(payrollRunId: $id) }`, { id: selected.value.id })).payrollCsv;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `payroll-${selected.value.periodEnd}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Payroll</h1>
      <p class="text-sm text-gray-600">
        Built from approved timesheets. Statutory deductions are entered, not calculated here.
      </p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else>
      <div class="card overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead class="text-left text-xs uppercase text-gray-500">
            <tr><th class="py-2">Period</th><th class="py-2">Status</th><th class="py-2 text-right">Gross</th><th class="py-2 text-right">Deductions</th><th class="py-2 text-right">Net</th><th class="py-2" /></tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in runs" :key="r.id" :class="selectedId === r.id ? 'font-semibold' : ''">
              <td class="py-2">{{ r.periodStart }} to {{ r.periodEnd }}</td>
              <td class="py-2"><StatusBadge :status="r.status" /></td>
              <td class="py-2 text-right">{{ money(r.totalGross) }}</td>
              <td class="py-2 text-right">{{ money(r.totalDeductions) }}</td>
              <td class="py-2 text-right">{{ money(r.totalNet) }}</td>
              <td class="py-2 text-right"><button class="btn-ghost" @click="selectedId = r.id">Open</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <template v-if="selected">
        <div class="card space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-semibold">{{ selected.periodStart }} to {{ selected.periodEnd }}</h2>
            <div class="flex gap-2">
              <button class="btn-ghost" @click="downloadCsv">Download CSV</button>
              <button v-if="canWrite && selected.status === 'DRAFT'" class="btn-primary" @click="approve">Approve</button>
              <button v-if="canWrite && selected.status === 'APPROVED'" class="btn-dark" @click="post">Post to ledger</button>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="text-left text-xs uppercase text-gray-500">
                <tr><th class="py-2">Employee</th><th class="py-2 text-right">Hours</th><th class="py-2 text-right">Basic</th><th class="py-2 text-right">Overtime</th><th class="py-2 text-right">Allowances</th><th class="py-2 text-right">Deductions</th><th class="py-2 text-right">Gross</th><th class="py-2 text-right">Net</th><th class="py-2" /></tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-for="p in selected.payslips" :key="p.id">
                  <td class="py-2">{{ p.employee.firstName }} {{ p.employee.lastName }}<span class="block text-xs text-gray-500">{{ p.employee.employeeNo }}</span></td>
                  <td class="py-2 text-right">{{ p.hours }}</td>
                  <td class="py-2 text-right">{{ money(p.basicAmount) }}</td>
                  <td class="py-2 text-right">{{ money(p.overtimeAmount) }}</td>
                  <td class="py-2 text-right">
                    <input v-model="p.allowancesAmount" class="input w-28 text-right" inputmode="decimal" :disabled="selected.status !== 'DRAFT'" />
                  </td>
                  <td class="py-2 text-right">
                    <input v-model="p.deductionsAmount" class="input w-28 text-right" inputmode="decimal" :disabled="selected.status !== 'DRAFT'" />
                  </td>
                  <td class="py-2 text-right">{{ money(p.grossAmount) }}</td>
                  <td class="py-2 text-right font-medium">{{ money(p.netAmount) }}</td>
                  <td class="py-2 text-right">
                    <button v-if="canWrite && selected.status === 'DRAFT'" class="btn-ghost" @click="save(p)">Save</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <form v-if="canWrite" class="card space-y-3" @submit.prevent="generate">
        <h2 class="font-semibold">Generate a payroll run</h2>
        <div class="grid gap-3 sm:grid-cols-3">
          <div><label class="label">Period start</label><input v-model="period.start" class="input" type="date" required /></div>
          <div><label class="label">Period end</label><input v-model="period.end" class="input" type="date" required /></div>
        </div>
        <p class="text-xs text-gray-500">
          Uses approved timesheets fully inside the period, at each employee's hourly rate (overtime ×1.5).
        </p>
        <div class="flex justify-end"><button class="btn-primary">Generate</button></div>
      </form>
    </template>
  </div>
</template>
