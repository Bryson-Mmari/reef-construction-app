-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "TimesheetStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED');

-- CreateTable
CREATE TABLE "hr_employee" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "departmentId" TEXT,
    "userId" TEXT,
    "employeeNo" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "position" TEXT,
    "hireDate" DATE,
    "status" "EmployeeStatus" NOT NULL DEFAULT 'ACTIVE',
    "basicSalary" DECIMAL(19,4),
    "currencyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_attendance" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "projectId" TEXT,
    "date" DATE NOT NULL,
    "checkIn" TEXT,
    "checkOut" TEXT,
    "hours" DECIMAL(9,2),
    "overtimeHours" DECIMAL(9,2) NOT NULL DEFAULT 0,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "recordedById" TEXT NOT NULL,
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_timesheet" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "status" "TimesheetStatus" NOT NULL DEFAULT 'DRAFT',
    "totalHours" DECIMAL(9,2) NOT NULL DEFAULT 0,
    "overtimeHours" DECIMAL(9,2) NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_timesheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_timesheet_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "timesheetId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "projectId" TEXT,
    "costCodeId" TEXT,
    "hours" DECIMAL(9,2) NOT NULL,
    "overtimeHours" DECIMAL(9,2) NOT NULL DEFAULT 0,
    "description" TEXT,

    CONSTRAINT "hr_timesheet_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_userId_key" ON "hr_employee"("userId");

-- CreateIndex
CREATE INDEX "hr_employee_companyId_status_idx" ON "hr_employee"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_companyId_employeeNo_key" ON "hr_employee"("companyId", "employeeNo");

-- CreateIndex
CREATE INDEX "hr_attendance_companyId_projectId_date_idx" ON "hr_attendance"("companyId", "projectId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_attendance_employeeId_date_key" ON "hr_attendance"("employeeId", "date");

-- CreateIndex
CREATE INDEX "hr_timesheet_companyId_status_idx" ON "hr_timesheet"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_timesheet_employeeId_periodStart_periodEnd_key" ON "hr_timesheet"("employeeId", "periodStart", "periodEnd");

-- CreateIndex
CREATE INDEX "hr_timesheet_line_timesheetId_idx" ON "hr_timesheet_line"("timesheetId");

-- AddForeignKey
ALTER TABLE "hr_employee" ADD CONSTRAINT "hr_employee_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_employee" ADD CONSTRAINT "hr_employee_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "org_branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_employee" ADD CONSTRAINT "hr_employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "org_department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_employee" ADD CONSTRAINT "hr_employee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_attendance" ADD CONSTRAINT "hr_attendance_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_attendance" ADD CONSTRAINT "hr_attendance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "hr_employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_attendance" ADD CONSTRAINT "hr_attendance_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_timesheet" ADD CONSTRAINT "hr_timesheet_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_timesheet" ADD CONSTRAINT "hr_timesheet_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "hr_employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_timesheet" ADD CONSTRAINT "hr_timesheet_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_timesheet_line" ADD CONSTRAINT "hr_timesheet_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_timesheet_line" ADD CONSTRAINT "hr_timesheet_line_timesheetId_fkey" FOREIGN KEY ("timesheetId") REFERENCES "hr_timesheet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_timesheet_line" ADD CONSTRAINT "hr_timesheet_line_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_timesheet_line" ADD CONSTRAINT "hr_timesheet_line_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_code"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for workforce tables.
ALTER TABLE "hr_employee" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hr_employee_tenant_isolation" ON "hr_employee"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "hr_attendance" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hr_attendance_tenant_isolation" ON "hr_attendance"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "hr_timesheet" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hr_timesheet_tenant_isolation" ON "hr_timesheet"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "hr_timesheet_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hr_timesheet_line_tenant_isolation" ON "hr_timesheet_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
