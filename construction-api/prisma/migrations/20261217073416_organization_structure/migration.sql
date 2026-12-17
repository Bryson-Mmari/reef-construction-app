-- CreateTable
CREATE TABLE "org_legal_entity" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL DEFAULT 'HQ',
    "tin" TEXT,
    "vrn" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'TZS',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_legal_entity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_branch" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_department" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "parentId" TEXT,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_cost_center" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "departmentId" TEXT,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_cost_center_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "org_legal_entity_companyId_idx" ON "org_legal_entity"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "org_legal_entity_companyId_code_key" ON "org_legal_entity"("companyId", "code");

-- CreateIndex
CREATE INDEX "org_branch_companyId_idx" ON "org_branch"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "org_branch_companyId_code_key" ON "org_branch"("companyId", "code");

-- CreateIndex
CREATE INDEX "org_department_companyId_idx" ON "org_department"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "org_department_companyId_code_key" ON "org_department"("companyId", "code");

-- CreateIndex
CREATE INDEX "org_cost_center_companyId_idx" ON "org_cost_center"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "org_cost_center_companyId_code_key" ON "org_cost_center"("companyId", "code");

-- AddForeignKey
ALTER TABLE "org_legal_entity" ADD CONSTRAINT "org_legal_entity_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_branch" ADD CONSTRAINT "org_branch_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_branch" ADD CONSTRAINT "org_branch_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "org_legal_entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_department" ADD CONSTRAINT "org_department_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_department" ADD CONSTRAINT "org_department_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "org_branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_department" ADD CONSTRAINT "org_department_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "org_department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_cost_center" ADD CONSTRAINT "org_cost_center_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_cost_center" ADD CONSTRAINT "org_cost_center_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "org_branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_cost_center" ADD CONSTRAINT "org_cost_center_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "org_department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Backfill: every existing company gets one legal entity and a head office.
-- ---------------------------------------------------------------------------
INSERT INTO "org_legal_entity" ("id", "companyId", "name", "code", "currency")
SELECT gen_random_uuid()::text, c."id", c."name", 'HQ', COALESCE(c."currency", 'TZS')
FROM "Company" c;

INSERT INTO "org_branch" ("id", "companyId", "legalEntityId", "name", "code")
SELECT gen_random_uuid()::text, le."companyId", le."id", 'Head office', 'HQ'
FROM "org_legal_entity" le;

-- ---------------------------------------------------------------------------
-- Row-level security, same pattern as the other tenant tables.
-- ---------------------------------------------------------------------------
ALTER TABLE "org_legal_entity" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_legal_entity_tenant_isolation" ON "org_legal_entity"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_branch" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_branch_tenant_isolation" ON "org_branch"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_department" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_department_tenant_isolation" ON "org_department"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_cost_center" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_cost_center_tenant_isolation" ON "org_cost_center"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
