-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'SENT', 'ACCEPTED', 'REJECTED');

-- CreateTable
CREATE TABLE "crm_quotation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "opportunityId" TEXT,
    "number" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "QuotationStatus" NOT NULL DEFAULT 'DRAFT',
    "currencyId" TEXT,
    "subtotal" DECIMAL(19,4) NOT NULL,
    "taxAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "total" DECIMAL(19,4) NOT NULL,
    "validUntil" DATE,
    "notes" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crm_quotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crm_quotation_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "unitPrice" DECIMAL(19,4) NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,

    CONSTRAINT "crm_quotation_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "crm_quotation_companyId_status_idx" ON "crm_quotation"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "crm_quotation_companyId_number_version_key" ON "crm_quotation"("companyId", "number", "version");

-- CreateIndex
CREATE INDEX "crm_quotation_line_quotationId_idx" ON "crm_quotation_line"("quotationId");

-- AddForeignKey
ALTER TABLE "crm_quotation" ADD CONSTRAINT "crm_quotation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_quotation" ADD CONSTRAINT "crm_quotation_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_quotation" ADD CONSTRAINT "crm_quotation_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "crm_opportunity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_quotation" ADD CONSTRAINT "crm_quotation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crm_quotation_line" ADD CONSTRAINT "crm_quotation_line_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "crm_quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for quotations.
ALTER TABLE "crm_quotation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "crm_quotation_tenant_isolation" ON "crm_quotation"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "crm_quotation_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "crm_quotation_line_tenant_isolation" ON "crm_quotation_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
