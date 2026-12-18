-- CreateEnum
CREATE TYPE "BoqStatus" AS ENUM ('DRAFT', 'APPROVED', 'SUPERSEDED');

-- CreateTable
CREATE TABLE "boq_boq" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "BoqStatus" NOT NULL DEFAULT 'DRAFT',
    "currencyId" TEXT,
    "total" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "boq_boq_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boq_section" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "boqId" TEXT NOT NULL,
    "parentId" TEXT,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "boq_section_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boq_item" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "boqId" TEXT NOT NULL,
    "sectionId" TEXT,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "uom" TEXT NOT NULL DEFAULT 'unit',
    "quantity" DECIMAL(20,6) NOT NULL,
    "rate" DECIMAL(19,4) NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "measuredQty" DECIMAL(20,6) NOT NULL DEFAULT 0,
    "certifiedQty" DECIMAL(20,6) NOT NULL DEFAULT 0,
    "costCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "boq_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "boq_boq_companyId_projectId_idx" ON "boq_boq"("companyId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "boq_boq_projectId_version_key" ON "boq_boq"("projectId", "version");

-- CreateIndex
CREATE INDEX "boq_section_companyId_boqId_idx" ON "boq_section"("companyId", "boqId");

-- CreateIndex
CREATE UNIQUE INDEX "boq_section_boqId_code_key" ON "boq_section"("boqId", "code");

-- CreateIndex
CREATE INDEX "boq_item_companyId_boqId_idx" ON "boq_item"("companyId", "boqId");

-- CreateIndex
CREATE UNIQUE INDEX "boq_item_boqId_code_key" ON "boq_item"("boqId", "code");

-- AddForeignKey
ALTER TABLE "boq_boq" ADD CONSTRAINT "boq_boq_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_boq" ADD CONSTRAINT "boq_boq_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_section" ADD CONSTRAINT "boq_section_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_section" ADD CONSTRAINT "boq_section_boqId_fkey" FOREIGN KEY ("boqId") REFERENCES "boq_boq"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_section" ADD CONSTRAINT "boq_section_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "boq_section"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_item" ADD CONSTRAINT "boq_item_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_item" ADD CONSTRAINT "boq_item_boqId_fkey" FOREIGN KEY ("boqId") REFERENCES "boq_boq"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_item" ADD CONSTRAINT "boq_item_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "boq_section"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for the BOQ tables.
ALTER TABLE "boq_boq" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "boq_boq_tenant_isolation" ON "boq_boq"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "boq_section" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "boq_section_tenant_isolation" ON "boq_section"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "boq_item" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "boq_item_tenant_isolation" ON "boq_item"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
