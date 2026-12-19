-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('DRAFT', 'APPROVED', 'POSTED');

-- AlterTable
ALTER TABLE "hr_employee" ADD COLUMN     "hourlyRate" DECIMAL(19,4);

-- CreateTable
CREATE TABLE "hr_payroll_run" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT',
    "totalGross" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "totalDeductions" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "totalNet" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "journalEntryId" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "postedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_payroll_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_payslip" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "payrollRunId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "hours" DECIMAL(9,2) NOT NULL DEFAULT 0,
    "overtimeHours" DECIMAL(9,2) NOT NULL DEFAULT 0,
    "basicAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "overtimeAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "allowancesAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "deductionsAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "grossAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "netAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "note" TEXT,

    CONSTRAINT "hr_payslip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_payroll_run_companyId_status_idx" ON "hr_payroll_run"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_payroll_run_companyId_periodStart_periodEnd_key" ON "hr_payroll_run"("companyId", "periodStart", "periodEnd");

-- CreateIndex
CREATE INDEX "hr_payslip_companyId_employeeId_idx" ON "hr_payslip"("companyId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "hr_payslip_payrollRunId_employeeId_key" ON "hr_payslip"("payrollRunId", "employeeId");

-- AddForeignKey
ALTER TABLE "hr_payroll_run" ADD CONSTRAINT "hr_payroll_run_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_payslip" ADD CONSTRAINT "hr_payslip_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_payslip" ADD CONSTRAINT "hr_payslip_payrollRunId_fkey" FOREIGN KEY ("payrollRunId") REFERENCES "hr_payroll_run"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_payslip" ADD CONSTRAINT "hr_payslip_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "hr_employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for payroll.
ALTER TABLE "hr_payroll_run" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hr_payroll_run_tenant_isolation" ON "hr_payroll_run"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "hr_payslip" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hr_payslip_tenant_isolation" ON "hr_payslip"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
