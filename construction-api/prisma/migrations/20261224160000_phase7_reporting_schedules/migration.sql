CREATE TYPE "ReportScheduleFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');
CREATE TYPE "ReportScheduleStatus" AS ENUM ('SENT', 'FAILED');

CREATE TABLE "rpt_schedule" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "template" TEXT NOT NULL DEFAULT 'EXECUTIVE_DASHBOARD',
    "recipients" TEXT[] NOT NULL,
    "filters" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "frequency" "ReportScheduleFrequency" NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'CSV',
    "language" TEXT NOT NULL DEFAULT 'en',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "rpt_schedule_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "rpt_schedule_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "rpt_schedule_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "rpt_delivery" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "status" "ReportScheduleStatus" NOT NULL,
    "recipients" TEXT[] NOT NULL,
    "error" TEXT,
    "deliveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rpt_delivery_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "rpt_delivery_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "rpt_delivery_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "rpt_schedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "rpt_schedule_companyId_active_nextRunAt_idx" ON "rpt_schedule"("companyId", "active", "nextRunAt");
CREATE INDEX "rpt_schedule_ownerId_createdAt_idx" ON "rpt_schedule"("ownerId", "createdAt");
CREATE INDEX "rpt_delivery_companyId_deliveredAt_idx" ON "rpt_delivery"("companyId", "deliveredAt");
CREATE INDEX "rpt_delivery_scheduleId_deliveredAt_idx" ON "rpt_delivery"("scheduleId", "deliveredAt");

ALTER TABLE "rpt_schedule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rpt_schedule" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rpt_schedule_tenant_policy" ON "rpt_schedule"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "rpt_delivery" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rpt_delivery" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rpt_delivery_tenant_policy" ON "rpt_delivery"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
