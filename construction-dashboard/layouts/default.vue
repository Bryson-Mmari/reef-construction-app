<script setup lang="ts">
import {
  HomeIcon,
  FolderIcon,
  ClipboardDocumentCheckIcon,
  UsersIcon,
  BuildingOffice2Icon,
  CheckCircleIcon,
  ShieldCheckIcon,
  BanknotesIcon,
  CalculatorIcon,
  KeyIcon,
  BookOpenIcon,
  ChartBarIcon,
  DocumentTextIcon,
  BuildingLibraryIcon,
  ArrowsRightLeftIcon,
  BriefcaseIcon,
  DocumentDuplicateIcon,
  ClipboardDocumentListIcon,
  CubeIcon,
  ShoppingCartIcon,
  TruckIcon,
  UserGroupIcon,
  WrenchScrewdriverIcon,
  CurrencyDollarIcon,
  CheckBadgeIcon,
  ShieldExclamationIcon,
  BellIcon,
  DevicePhoneMobileIcon,
  ArrowRightOnRectangleIcon,
  Bars3Icon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';

const auth = useAuthStore();
const route = useRoute();
const { request } = useApi();
const open = ref(false);
const pending = ref(0);

const loadPending = async () => {
  if (!['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? '')) return;
  try {
    pending.value = (await request(`query { companyOverview { pendingReviews } }`)).companyOverview.pendingReviews;
  } catch {
    // keep the last known count
  }
};

const links = computed(() => {
  const all = [
    { to: '/', label: 'Overview', icon: HomeIcon, show: true },
    { to: '/projects', label: 'Projects', icon: FolderIcon, show: true },
    { to: '/crm', label: 'CRM', icon: BriefcaseIcon, show: auth.canManage },
    { to: '/crm/quotations', label: 'Quotations', icon: DocumentDuplicateIcon, show: auth.canManage },
    { to: '/contracts', label: 'Contracts', icon: ClipboardDocumentListIcon, show: auth.canManage },
    { to: '/inventory', label: 'Inventory', icon: CubeIcon, show: auth.isStaff },
    { to: '/procurement', label: 'Procurement', icon: ShoppingCartIcon, show: auth.isStaff },
    { to: '/workforce', label: 'Workforce', icon: UserGroupIcon, show: auth.isStaff },
    { to: '/payroll', label: 'Payroll', icon: CurrencyDollarIcon, show: auth.isStaff },
    { to: '/subcontracts', label: 'Subcontracts', icon: WrenchScrewdriverIcon, show: auth.isStaff },
    { to: '/quality', label: 'Quality', icon: CheckBadgeIcon, show: auth.isStaff },
    { to: '/hse', label: 'Safety (HSE)', icon: ShieldExclamationIcon, show: auth.isStaff },
    { to: '/compliance', label: 'Compliance', icon: ClipboardDocumentListIcon, show: auth.isStaff },
    { to: '/equipment', label: 'Equipment', icon: TruckIcon, show: auth.isStaff },
    { to: '/suppliers', label: 'Suppliers', icon: TruckIcon, show: auth.isStaff },
    {
      to: '/reviews',
      label: 'Review queue',
      icon: ClipboardDocumentCheckIcon,
      show: ['OWNER', 'ENGINEER', 'SUPERVISOR'].includes(auth.role ?? ''),
    },
    { to: '/team', label: 'Team', icon: UsersIcon, show: auth.canManage },
    { to: '/admin/organization', label: 'Organization', icon: BuildingOffice2Icon, show: auth.canManage },
    { to: '/admin/roles', label: 'Roles and access', icon: KeyIcon, show: auth.canManage },
    { to: '/admin/mobile-sync', label: 'Mobile sync', icon: DevicePhoneMobileIcon, show: auth.role === 'OWNER' },
    { to: '/finance/invoices', label: 'Invoices and bills', icon: DocumentTextIcon, show: auth.canSeeMoney },
    { to: '/finance/notes', label: 'Credit and debit notes', icon: ArrowsRightLeftIcon, show: auth.canSeeMoney },
    { to: '/finance/banking', label: 'Bank and mobile money', icon: BuildingLibraryIcon, show: auth.canSeeMoney },
    { to: '/finance/journal', label: 'Journal', icon: BookOpenIcon, show: auth.canSeeMoney },
    { to: '/finance/reports', label: 'Finance reports', icon: ChartBarIcon, show: auth.canSeeMoney },
    { to: '/reports', label: 'Reports', icon: ChartBarIcon, show: true },
    { to: '/reports/kpi-reconciliation', label: 'KPI reconciliation', icon: ChartBarIcon, show: auth.canSeeMoney },
    { to: '/reports/material-reconciliation', label: 'Material reconciliation', icon: ChartBarIcon, show: auth.isStaff },
    { to: '/reports/schedules', label: 'Scheduled reports', icon: ChartBarIcon, show: ['OWNER', 'ACCOUNTANT'].includes(auth.role ?? '') },
    { to: '/admin/accounting', label: 'Accounting settings', icon: BanknotesIcon, show: auth.canSeeMoney },
    { to: '/admin/tax', label: 'Tax settings', icon: CalculatorIcon, show: auth.canSeeMoney },
    { to: '/approvals', label: 'Approvals', icon: CheckCircleIcon, show: true },
    { to: '/settings/security', label: 'Security', icon: ShieldCheckIcon, show: true },
    { to: '/notifications', label: 'Notifications', icon: BellIcon, show: true },
  ];
  return all.filter((l) => l.show);
});

const isActive = (to: string) =>
  to === '/' || to === '/reports' ? route.path === to : route.path.startsWith(to);

const signOut = async () => {
  await auth.logout();
  await navigateTo('/login');
};

onMounted(() => {
  loadPending();
  setInterval(loadPending, 60_000); // refresh every minute
});

watch(
  () => route.path,
  () => {
    open.value = false;
    loadPending();
  }
);
</script>

<template>
  <div class="min-h-screen lg:flex">
    <!-- Sidebar -->
    <aside
      class="fixed inset-y-0 left-0 z-40 w-64 transform bg-charcoal text-white transition lg:static lg:translate-x-0"
      :class="open ? 'translate-x-0' : '-translate-x-full'"
    >
      <div class="flex h-16 items-center gap-3 px-5">
        <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-brand font-black text-charcoal">
          C
        </div>
        <span class="font-semibold">Construction</span>
      </div>

      <nav class="mt-4 space-y-1 px-3">
        <NuxtLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition"
          :class="isActive(l.to) ? 'bg-brand text-charcoal' : 'text-gray-300 hover:bg-charcoal-soft'"
        >
          <component :is="l.icon" class="h-5 w-5" />
          <span class="flex-1">{{ l.label }}</span>
          <span
            v-if="l.to === '/reviews' && pending > 0"
            class="rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-white"
          >
            {{ pending }}
          </span>
        </NuxtLink>
      </nav>
    </aside>

    <div v-if="open" class="fixed inset-0 z-30 bg-black/40 lg:hidden" @click="open = false" />

    <!-- Main area -->
    <div class="flex min-w-0 flex-1 flex-col">
      <header class="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4">
        <button class="lg:hidden" aria-label="Menu" @click="open = !open">
          <component :is="open ? XMarkIcon : Bars3Icon" class="h-6 w-6" />
        </button>
        <div class="hidden lg:block" />
        <div class="flex items-center gap-4">
          <div class="text-right">
            <p class="text-sm font-semibold">{{ auth.fullName || 'User' }}</p>
            <p class="text-xs text-gray-500">{{ (auth.role || '').toLowerCase() }}</p>
          </div>
          <button class="btn-ghost" @click="signOut">
            <ArrowRightOnRectangleIcon class="mr-1 h-4 w-4" /> Sign out
          </button>
        </div>
      </header>

      <main class="flex-1 p-4 lg:p-8"><slot /></main>
    </div>
  </div>
</template>
