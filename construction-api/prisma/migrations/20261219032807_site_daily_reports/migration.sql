-- CreateEnum
CREATE TYPE "DailyReportStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED');

-- CreateTable
CREATE TABLE "site_daily_report" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "weather" TEXT,
    "labourCount" INTEGER NOT NULL DEFAULT 0,
    "plantCount" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "status" "DailyReportStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_daily_report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_daily_report_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "activityId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,6),
    "uom" TEXT,
    "labourCount" INTEGER NOT NULL DEFAULT 0,
    "equipmentHours" DECIMAL(9,2),
    "note" TEXT,

    CONSTRAINT "site_daily_report_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "site_daily_report_companyId_projectId_date_idx" ON "site_daily_report"("companyId", "projectId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "site_daily_report_projectId_date_key" ON "site_daily_report"("projectId", "date");

-- CreateIndex
CREATE INDEX "site_daily_report_line_reportId_idx" ON "site_daily_report_line"("reportId");

-- AddForeignKey
ALTER TABLE "site_daily_report" ADD CONSTRAINT "site_daily_report_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_daily_report" ADD CONSTRAINT "site_daily_report_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_daily_report_line" ADD CONSTRAINT "site_daily_report_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_daily_report_line" ADD CONSTRAINT "site_daily_report_line_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "site_daily_report"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_daily_report_line" ADD CONSTRAINT "site_daily_report_line_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "project_activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for daily reports.
ALTER TABLE "site_daily_report" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "site_daily_report_tenant_isolation" ON "site_daily_report"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "site_daily_report_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "site_daily_report_line_tenant_isolation" ON "site_daily_report_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
