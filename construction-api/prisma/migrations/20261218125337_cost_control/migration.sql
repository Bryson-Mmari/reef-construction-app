-- AlterTable
ALTER TABLE "BudgetLine" ADD COLUMN     "costCodeId" TEXT;

-- CreateTable
CREATE TABLE "cost_code" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "parentId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cost_code_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_commitment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "costCodeId" TEXT,
    "sourceType" TEXT NOT NULL DEFAULT 'MANUAL',
    "sourceId" TEXT,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'TZS',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cost_commitment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cost_forecast" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "costToComplete" DECIMAL(19,4) NOT NULL,
    "note" TEXT,
    "updatedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cost_forecast_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cost_code_companyId_idx" ON "cost_code"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "cost_code_companyId_code_key" ON "cost_code"("companyId", "code");

-- CreateIndex
CREATE INDEX "cost_commitment_companyId_projectId_status_idx" ON "cost_commitment"("companyId", "projectId", "status");

-- CreateIndex
CREATE INDEX "cost_forecast_companyId_projectId_createdAt_idx" ON "cost_forecast"("companyId", "projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "cost_code" ADD CONSTRAINT "cost_code_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_code" ADD CONSTRAINT "cost_code_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "cost_code"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_commitment" ADD CONSTRAINT "cost_commitment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_commitment" ADD CONSTRAINT "cost_commitment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_commitment" ADD CONSTRAINT "cost_commitment_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_code"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_forecast" ADD CONSTRAINT "cost_forecast_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cost_forecast" ADD CONSTRAINT "cost_forecast_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetLine" ADD CONSTRAINT "BudgetLine_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_code"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for cost control tables.
ALTER TABLE "cost_code" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cost_code_tenant_isolation" ON "cost_code"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "cost_commitment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cost_commitment_tenant_isolation" ON "cost_commitment"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "cost_forecast" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cost_forecast_tenant_isolation" ON "cost_forecast"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
