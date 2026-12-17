-- CreateEnum
CREATE TYPE "TaxRulePackStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "TaxCodeCategory" AS ENUM ('VAT_OUTPUT', 'VAT_INPUT', 'WHT', 'PAYROLL', 'OTHER');

-- CreateTable
CREATE TABLE "plt_tax_rule_pack" (
    "id" TEXT NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sourceLegislation" TEXT,
    "sourceUrl" TEXT,
    "publishedAt" TIMESTAMP(3),
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "reviewStatus" "TaxRulePackStatus" NOT NULL DEFAULT 'DRAFT',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plt_tax_rule_pack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plt_tax_code" (
    "id" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "TaxCodeCategory" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "plt_tax_code_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plt_tax_code_version" (
    "id" TEXT NOT NULL,
    "taxCodeId" TEXT NOT NULL,
    "rate" DECIMAL(9,4) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "legalReference" TEXT,
    "amendmentNote" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plt_tax_code_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_tax_profile" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "packId" TEXT,
    "taxpayerType" TEXT,
    "vatRegistered" BOOLEAN NOT NULL DEFAULT false,
    "elections" JSONB,
    "effectiveFrom" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_tax_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_tax_registration" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "taxProfileId" TEXT,
    "kind" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "effectiveFrom" DATE,
    "effectiveTo" DATE,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "org_tax_registration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plt_tax_rule_pack_jurisdiction_reviewStatus_idx" ON "plt_tax_rule_pack"("jurisdiction", "reviewStatus");

-- CreateIndex
CREATE UNIQUE INDEX "plt_tax_rule_pack_jurisdiction_code_version_key" ON "plt_tax_rule_pack"("jurisdiction", "code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "plt_tax_code_packId_code_key" ON "plt_tax_code"("packId", "code");

-- CreateIndex
CREATE INDEX "plt_tax_code_version_effectiveFrom_effectiveTo_idx" ON "plt_tax_code_version"("effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE UNIQUE INDEX "plt_tax_code_version_taxCodeId_effectiveFrom_key" ON "plt_tax_code_version"("taxCodeId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "org_tax_profile_companyId_idx" ON "org_tax_profile"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "org_tax_profile_legalEntityId_jurisdiction_key" ON "org_tax_profile"("legalEntityId", "jurisdiction");

-- CreateIndex
CREATE INDEX "org_tax_registration_companyId_idx" ON "org_tax_registration"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "org_tax_registration_legalEntityId_kind_key" ON "org_tax_registration"("legalEntityId", "kind");

-- AddForeignKey
ALTER TABLE "plt_tax_code" ADD CONSTRAINT "plt_tax_code_packId_fkey" FOREIGN KEY ("packId") REFERENCES "plt_tax_rule_pack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plt_tax_code_version" ADD CONSTRAINT "plt_tax_code_version_taxCodeId_fkey" FOREIGN KEY ("taxCodeId") REFERENCES "plt_tax_code"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_tax_profile" ADD CONSTRAINT "org_tax_profile_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_tax_profile" ADD CONSTRAINT "org_tax_profile_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "org_legal_entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_tax_registration" ADD CONSTRAINT "org_tax_registration_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_tax_registration" ADD CONSTRAINT "org_tax_registration_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "org_legal_entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_tax_registration" ADD CONSTRAINT "org_tax_registration_taxProfileId_fkey" FOREIGN KEY ("taxProfileId") REFERENCES "org_tax_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Row-level security for tenant tax tables. Platform packs have no tenant.
-- ---------------------------------------------------------------------------
ALTER TABLE "org_tax_profile" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_tax_profile_tenant_isolation" ON "org_tax_profile"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_tax_registration" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_tax_registration_tenant_isolation" ON "org_tax_registration"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
