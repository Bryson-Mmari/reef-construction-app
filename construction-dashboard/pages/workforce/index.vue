<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const { request } = useApi();
const { money, date } = useFormat();
const auth = useAuthStore();

const canWrite = computed(() => ['OWNER', 'ENGINEER'].includes(auth.role ?? ''));

const from = ref('');
const to = ref('');

const LOAD = `query($from: String, $to: String) {
  employees(take: 100) { id employeeNo firstName lastName position status basicSalary }
  attendance(from: $from, to: $to, take: 100) {
    id date checkIn checkOut hours overtimeHours
    employee { firstName lastName }
    project { name }
  }
  timesheets(take: 100) {
    id periodStart periodEnd status totalHours overtimeHours
    employee { firstName lastName }
  }
  projects(take: 100) { id name }
}`;

const data = ref<any>(null);
const loading = ref(true);
const error = ref('');
const notice = ref('');
const tab = ref<'employees' | 'attendance' | 'timesheets'>('employees');

const load = async () => {
  try {
    data.value = await request(LOAD, { from: from.value || null, to: to.value || null });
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

// ---------- Employee ----------
const emp = reactive({ employeeNo: '', firstName: '', lastName: '', phone: '', position: '', basicSalary: '' });
const createEmployee = () =>
  run(
    () =>
      request(
        `mutation($input: EmployeeInput!) { createEmployee(input: $input) { id } }`,
        {
          input: {
            employeeNo: emp.employeeNo,
            firstName: emp.firstName,
            lastName: emp.lastName,
            phone: emp.phone || null,
            position: emp.position || null,
            basicSalary: emp.basicSalary || null,
          },
        }
      ),
    'Employee added.'
  ).then(() => Object.assign(emp, { employeeNo: '', firstName: '', lastName: '', phone: '', position: '', basicSalary: '' }));

// ---------- Attendance ----------
const att = reactive({ employeeId: '', projectId: '', date: new Date().toISOString().slice(0, 10), hours: '8', overtimeHours: '' });
const recordAttendance = () =>
  run(
    () =>
      request(
        `mutation($input: AttendanceInput!) { recordAttendance(input: $input) { id } }`,
        {
          input: {
            employeeId: att.employeeId,
            projectId: att.projectId || null,
            date: att.date,
            hours: att.hours || null,
            overtimeHours: att.overtimeHours || null,
          },
        }
      ),
    'Attendance saved (one record per person per day).'
  );

// ---------- Timesheet ----------
const ts = reactive({
  employeeId: '',
  periodStart: '',
  periodEnd: '',
  lines: [{ date: '', projectId: '', hours: '8', overtimeHours: '' }],
});
const createTimesheet = () =>
  run(
    () =>
      request(
        `mutation($input: TimesheetInput!) { createTimesheet(input: $input) { id } }`,
        {
          input: {
            employeeId: ts.employeeId,
            periodStart: ts.periodStart,
            periodEnd: ts.periodEnd,
            lines: ts.lines.map((l) => ({
              date: l.date,
              projectId: l.projectId || null,
              hours: l.hours,
              overtimeHours: l.overtimeHours || null,
            })),
          },
        }
      ),
    'Timesheet created.'
  ).then(() => Object.assign(ts, { employeeId: '', periodStart: '', periodEnd: '', lines: [{ date: '', projectId: '', hours: '8', overtimeHours: '' }] }));

const tsAction = (name: string, id: string) =>
  run(() => request(`mutation($id: ID!) { ${name}(id: $id) { id } }`, { id }), 'Done.');
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Workforce</h1>
      <p class="text-sm text-gray-600">Employees, attendance and timesheets.</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-green-50 p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="error" class="rounded-lg bg-red-50 p-3 text-sm text-danger">{{ error }}</p>
    <p v-if="loading" class="text-sm text-gray-500">Loading...</p>

    <template v-else-if="data">
      <div class="flex flex-wrap gap-2 border-b border-gray-200">
        <button
          v-for="t in [{ key: 'employees', label: 'Employees' }, { key: 'attendance', label: 'Attendance' }, { key: 'timesheets', label: 'Timesheets' }]"
          :key="t.key"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium"
          :class="tab === t.key ? 'border-brand text-charcoal' : 'border-transparent text-gray-500'"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Employees -->
      <template v-if="tab === 'employees'">
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">No.</th><th class="py-2">Name</th><th class="py-2">Position</th><th class="py-2">Status</th><th class="py-2 text-right">Salary</th></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="e in data.employees" :key="e.id">
                <td class="py-2 font-mono text-xs">{{ e.employeeNo }}</td>
                <td class="py-2 font-medium">{{ e.firstName }} {{ e.lastName }}</td>
                <td class="py-2">{{ e.position || '-' }}</td>
                <td class="py-2"><StatusBadge :status="e.status" /></td>
                <td class="py-2 text-right">{{ e.basicSalary ? money(e.basicSalary) : '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="createEmployee">
          <h2 class="font-semibold">New employee</h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <div><label class="label">Employee number</label><input v-model="emp.employeeNo" class="input" required /></div>
            <div><label class="label">First name</label><input v-model="emp.firstName" class="input" required /></div>
            <div><label class="label">Last name</label><input v-model="emp.lastName" class="input" required /></div>
            <div><label class="label">Phone</label><input v-model="emp.phone" class="input" /></div>
            <div><label class="label">Position</label><input v-model="emp.position" class="input" /></div>
            <div><label class="label">Basic salary</label><input v-model="emp.basicSalary" class="input" inputmode="decimal" /></div>
          </div>
          <div class="flex justify-end"><button class="btn-primary">Add employee</button></div>
        </form>
      </template>

      <!-- Attendance -->
      <template v-else-if="tab === 'attendance'">
        <div class="card space-y-3">
          <div class="flex flex-wrap items-end gap-2">
            <div><label class="label">From</label><input v-model="from" class="input" type="date" /></div>
            <div><label class="label">To</label><input v-model="to" class="input" type="date" /></div>
            <button class="btn-ghost" @click="load">Filter</button>
          </div>
          <div class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead class="text-left text-xs uppercase text-gray-500">
                <tr><th class="py-2">Date</th><th class="py-2">Employee</th><th class="py-2">Project</th><th class="py-2">In</th><th class="py-2">Out</th><th class="py-2 text-right">Hours</th><th class="py-2 text-right">Overtime</th></tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-for="a in data.attendance" :key="a.id">
                  <td class="py-2">{{ date(a.date) }}</td>
                  <td class="py-2">{{ a.employee.firstName }} {{ a.employee.lastName }}</td>
                  <td class="py-2">{{ a.project?.name || '-' }}</td>
                  <td class="py-2">{{ a.checkIn || '-' }}</td>
                  <td class="py-2">{{ a.checkOut || '-' }}</td>
                  <td class="py-2 text-right">{{ a.hours || '-' }}</td>
                  <td class="py-2 text-right">{{ a.overtimeHours }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <form v-if="canWrite" class="grid items-end gap-3 sm:grid-cols-6" @submit.prevent="recordAttendance">
            <div class="sm:col-span-2">
              <label class="label">Employee</label>
              <select v-model="att.employeeId" class="input" required>
                <option value="">Choose</option>
                <option v-for="e in data.employees" :key="e.id" :value="e.id">{{ e.firstName }} {{ e.lastName }}</option>
              </select>
            </div>
            <div>
              <label class="label">Project</label>
              <select v-model="att.projectId" class="input">
                <option value="">None</option>
                <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </div>
            <div><label class="label">Date</label><input v-model="att.date" class="input" type="date" required /></div>
            <div><label class="label">Hours</label><input v-model="att.hours" class="input" inputmode="decimal" /></div>
            <div><label class="label">Overtime</label><input v-model="att.overtimeHours" class="input" inputmode="decimal" /></div>
            <div class="sm:col-span-6 flex justify-end"><button class="btn-primary">Save attendance</button></div>
          </form>
        </div>
      </template>

      <!-- Timesheets -->
      <template v-else>
        <div class="card overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead class="text-left text-xs uppercase text-gray-500">
              <tr><th class="py-2">Employee</th><th class="py-2">Period</th><th class="py-2">Status</th><th class="py-2 text-right">Hours</th><th class="py-2 text-right">Overtime</th><th class="py-2" /></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="t in data.timesheets" :key="t.id">
                <td class="py-2 font-medium">{{ t.employee.firstName }} {{ t.employee.lastName }}</td>
                <td class="py-2">{{ t.periodStart }} to {{ t.periodEnd }}</td>
                <td class="py-2"><StatusBadge :status="t.status" /></td>
                <td class="py-2 text-right">{{ t.totalHours }}</td>
                <td class="py-2 text-right">{{ t.overtimeHours }}</td>
                <td class="py-2 text-right">
                  <div class="flex justify-end gap-1">
                    <button v-if="canWrite && t.status === 'DRAFT'" class="btn-ghost" @click="tsAction('submitTimesheet', t.id)">Submit</button>
                    <button v-if="canWrite && t.status === 'SUBMITTED'" class="btn-primary" @click="tsAction('approveTimesheet', t.id)">Approve</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <form v-if="canWrite" class="card space-y-3" @submit.prevent="createTimesheet">
          <h2 class="font-semibold">New timesheet</h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label class="label">Employee</label>
              <select v-model="ts.employeeId" class="input" required>
                <option value="">Choose</option>
                <option v-for="e in data.employees" :key="e.id" :value="e.id">{{ e.firstName }} {{ e.lastName }}</option>
              </select>
            </div>
            <div><label class="label">Period start</label><input v-model="ts.periodStart" class="input" type="date" required /></div>
            <div><label class="label">Period end</label><input v-model="ts.periodEnd" class="input" type="date" required /></div>
          </div>

          <div class="space-y-2">
            <div v-for="(l, i) in ts.lines" :key="i" class="grid items-end gap-2 sm:grid-cols-[140px_1fr_90px_90px_auto]">
              <div><label class="label">Date</label><input v-model="l.date" class="input" type="date" required /></div>
              <div>
                <label class="label">Project</label>
                <select v-model="l.projectId" class="input">
                  <option value="">None</option>
                  <option v-for="p in data.projects" :key="p.id" :value="p.id">{{ p.name }}</option>
                </select>
              </div>
              <div><label class="label">Hours</label><input v-model="l.hours" class="input" inputmode="decimal" /></div>
              <div><label class="label">Overtime</label><input v-model="l.overtimeHours" class="input" inputmode="decimal" /></div>
              <button type="button" class="btn-ghost" @click="ts.lines.length > 1 && ts.lines.splice(i, 1)">×</button>
            </div>
            <button type="button" class="btn-ghost" @click="ts.lines.push({ date: '', projectId: '', hours: '8', overtimeHours: '' })">Add line</button>
          </div>

          <div class="flex justify-end"><button class="btn-primary">Create timesheet</button></div>
        </form>
      </template>
    </template>
  </div>
</template>
