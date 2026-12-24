-- CreateEnum
CREATE TYPE "HseSafetyInspectionStatus" AS ENUM ('PASSED', 'ACTION_REQUIRED');

-- CreateEnum
CREATE TYPE "HsePpeStatus" AS ENUM ('ISSUED', 'RETURNED');

-- CreateEnum
CREATE TYPE "HseEnvironmentCategory" AS ENUM ('AIR', 'WATER', 'NOISE', 'WASTE', 'OTHER');

-- CreateTable
CREATE TABLE "hse_safety_inspection" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "inspectedAt" TIMESTAMP(3) NOT NULL,
    "status" "HseSafetyInspectionStatus" NOT NULL,
    "notes" TEXT,
    "answers" JSONB NOT NULL,
    "inspectorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hse_safety_inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hse_ppe_issue" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "recipientName" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "expectedReturnAt" TIMESTAMP(3),
    "returnedAt" TIMESTAMP(3),
    "returnCondition" TEXT,
    "status" "HsePpeStatus" NOT NULL DEFAULT 'ISSUED',
    "notes" TEXT,
    "issuedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hse_ppe_issue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hse_environment_reading" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "category" "HseEnvironmentCategory" NOT NULL,
    "metric" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "unit" TEXT,
    "measuredAt" TIMESTAMP(3) NOT NULL,
    "location" TEXT,
    "notes" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hse_environment_reading_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hse_safety_inspection_companyId_projectId_inspectedAt_idx" ON "hse_safety_inspection"("companyId", "projectId", "inspectedAt");

-- CreateIndex
CREATE UNIQUE INDEX "hse_safety_inspection_companyId_number_key" ON "hse_safety_inspection"("companyId", "number");

-- CreateIndex
CREATE INDEX "hse_ppe_issue_companyId_projectId_status_issuedAt_idx" ON "hse_ppe_issue"("companyId", "projectId", "status", "issuedAt");

-- CreateIndex
CREATE INDEX "hse_environment_reading_companyId_projectId_category_measur_idx" ON "hse_environment_reading"("companyId", "projectId", "category", "measuredAt");

-- AddForeignKey
ALTER TABLE "hse_safety_inspection" ADD CONSTRAINT "hse_safety_inspection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_safety_inspection" ADD CONSTRAINT "hse_safety_inspection_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_safety_inspection" ADD CONSTRAINT "hse_safety_inspection_inspectorId_fkey" FOREIGN KEY ("inspectorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_ppe_issue" ADD CONSTRAINT "hse_ppe_issue_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_ppe_issue" ADD CONSTRAINT "hse_ppe_issue_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_ppe_issue" ADD CONSTRAINT "hse_ppe_issue_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_environment_reading" ADD CONSTRAINT "hse_environment_reading_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_environment_reading" ADD CONSTRAINT "hse_environment_reading_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_environment_reading" ADD CONSTRAINT "hse_environment_reading_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "hse_safety_inspection" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hse_safety_inspection_tenant_isolation" ON "hse_safety_inspection"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "hse_ppe_issue" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hse_ppe_issue_tenant_isolation" ON "hse_ppe_issue"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "hse_environment_reading" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hse_environment_reading_tenant_isolation" ON "hse_environment_reading"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
