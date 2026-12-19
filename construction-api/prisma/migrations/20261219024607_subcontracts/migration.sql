-- CreateEnum
CREATE TYPE "SubcontractStatus" AS ENUM ('DRAFT', 'ACTIVE', 'COMPLETED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "ValuationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED');

-- CreateTable
CREATE TABLE "sub_agreement" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "subcontractorId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "value" DECIMAL(19,4) NOT NULL,
    "retentionPct" DECIMAL(9,4) NOT NULL DEFAULT 0,
    "advanceAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "startDate" DATE,
    "endDate" DATE,
    "signedAt" TIMESTAMP(3),
    "status" "SubcontractStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sub_agreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sub_work_package" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "uom" TEXT NOT NULL DEFAULT 'unit',
    "rate" DECIMAL(19,4) NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,

    CONSTRAINT "sub_work_package_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sub_valuation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "grossAmount" DECIMAL(19,4) NOT NULL,
    "retentionAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "advanceRecovery" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "netAmount" DECIMAL(19,4) NOT NULL,
    "status" "ValuationStatus" NOT NULL DEFAULT 'DRAFT',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "journalEntryId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sub_valuation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sub_valuation_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "valuationId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "rate" DECIMAL(19,4) NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,

    CONSTRAINT "sub_valuation_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sub_agreement_companyId_status_idx" ON "sub_agreement"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "sub_agreement_companyId_number_key" ON "sub_agreement"("companyId", "number");

-- CreateIndex
CREATE INDEX "sub_work_package_companyId_agreementId_idx" ON "sub_work_package"("companyId", "agreementId");

-- CreateIndex
CREATE UNIQUE INDEX "sub_work_package_agreementId_code_key" ON "sub_work_package"("agreementId", "code");

-- CreateIndex
CREATE INDEX "sub_valuation_companyId_status_idx" ON "sub_valuation"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "sub_valuation_companyId_number_key" ON "sub_valuation"("companyId", "number");

-- CreateIndex
CREATE INDEX "sub_valuation_line_valuationId_idx" ON "sub_valuation_line"("valuationId");

-- AddForeignKey
ALTER TABLE "sub_agreement" ADD CONSTRAINT "sub_agreement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_agreement" ADD CONSTRAINT "sub_agreement_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_agreement" ADD CONSTRAINT "sub_agreement_subcontractorId_fkey" FOREIGN KEY ("subcontractorId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_work_package" ADD CONSTRAINT "sub_work_package_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_work_package" ADD CONSTRAINT "sub_work_package_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "sub_agreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_valuation" ADD CONSTRAINT "sub_valuation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_valuation" ADD CONSTRAINT "sub_valuation_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "sub_agreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_valuation_line" ADD CONSTRAINT "sub_valuation_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_valuation_line" ADD CONSTRAINT "sub_valuation_line_valuationId_fkey" FOREIGN KEY ("valuationId") REFERENCES "sub_valuation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_valuation_line" ADD CONSTRAINT "sub_valuation_line_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "sub_work_package"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for subcontract tables.
ALTER TABLE "sub_agreement" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sub_agreement_tenant_isolation" ON "sub_agreement"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "sub_work_package" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sub_work_package_tenant_isolation" ON "sub_work_package"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "sub_valuation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sub_valuation_tenant_isolation" ON "sub_valuation"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "sub_valuation_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sub_valuation_line_tenant_isolation" ON "sub_valuation_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
