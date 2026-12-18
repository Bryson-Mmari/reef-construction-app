-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('LUMPSUM', 'UNIT_RATE', 'COST_PLUS', 'OTHER');

-- CreateEnum
CREATE TYPE "ContractStatus" AS ENUM ('DRAFT', 'ACTIVE', 'COMPLETED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "VariationStatus" AS ENUM ('DRAFT', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CertificateStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'INVOICED');

-- CreateTable
CREATE TABLE "contract_contract" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT,
    "clientId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "ContractType" NOT NULL DEFAULT 'LUMPSUM',
    "status" "ContractStatus" NOT NULL DEFAULT 'DRAFT',
    "currencyId" TEXT,
    "value" DECIMAL(19,4) NOT NULL,
    "retentionPct" DECIMAL(9,4) NOT NULL DEFAULT 0,
    "advanceAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "startDate" DATE,
    "endDate" DATE,
    "signedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_contract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_variation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "status" "VariationStatus" NOT NULL DEFAULT 'DRAFT',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_variation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_certificate" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "projectId" TEXT,
    "number" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "grossAmount" DECIMAL(19,4) NOT NULL,
    "retentionAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "advanceRecovery" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "netAmount" DECIMAL(19,4) NOT NULL,
    "status" "CertificateStatus" NOT NULL DEFAULT 'DRAFT',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "invoiceId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_certificate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_certificate_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "certificateId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,6),
    "rate" DECIMAL(19,4),
    "amount" DECIMAL(19,4) NOT NULL,

    CONSTRAINT "contract_certificate_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contract_contract_companyId_status_idx" ON "contract_contract"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "contract_contract_companyId_number_key" ON "contract_contract"("companyId", "number");

-- CreateIndex
CREATE INDEX "contract_variation_companyId_idx" ON "contract_variation"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "contract_variation_contractId_number_key" ON "contract_variation"("contractId", "number");

-- CreateIndex
CREATE INDEX "contract_certificate_companyId_status_idx" ON "contract_certificate"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "contract_certificate_companyId_number_key" ON "contract_certificate"("companyId", "number");

-- CreateIndex
CREATE INDEX "contract_certificate_line_certificateId_idx" ON "contract_certificate_line"("certificateId");

-- AddForeignKey
ALTER TABLE "contract_contract" ADD CONSTRAINT "contract_contract_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_contract" ADD CONSTRAINT "contract_contract_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_contract" ADD CONSTRAINT "contract_contract_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_contract" ADD CONSTRAINT "contract_contract_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_variation" ADD CONSTRAINT "contract_variation_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contract_contract"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_variation" ADD CONSTRAINT "contract_variation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_certificate" ADD CONSTRAINT "contract_certificate_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contract_contract"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_certificate" ADD CONSTRAINT "contract_certificate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_certificate_line" ADD CONSTRAINT "contract_certificate_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_certificate_line" ADD CONSTRAINT "contract_certificate_line_certificateId_fkey" FOREIGN KEY ("certificateId") REFERENCES "contract_certificate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for contract tables.
ALTER TABLE "contract_contract" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contract_contract_tenant_isolation" ON "contract_contract"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "contract_variation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contract_variation_tenant_isolation" ON "contract_variation"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "contract_certificate" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contract_certificate_tenant_isolation" ON "contract_certificate"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "contract_certificate_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contract_certificate_line_tenant_isolation" ON "contract_certificate_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
