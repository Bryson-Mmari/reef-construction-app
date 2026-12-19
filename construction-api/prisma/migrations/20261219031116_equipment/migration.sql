-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('AVAILABLE', 'ALLOCATED', 'MAINTENANCE', 'RETIRED');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('SCHEDULED', 'DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "eq_equipment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "ownership" TEXT NOT NULL DEFAULT 'OWNED',
    "registrationNo" TEXT,
    "purchaseDate" DATE,
    "purchaseCost" DECIMAL(19,4),
    "status" "EquipmentStatus" NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eq_equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eq_allocation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eq_allocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eq_usage_log" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "projectId" TEXT,
    "date" DATE NOT NULL,
    "hours" DECIMAL(9,2) NOT NULL,
    "km" DECIMAL(12,2),
    "note" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eq_usage_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eq_maintenance" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cost" DECIMAL(19,4),
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eq_maintenance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "eq_equipment_companyId_status_idx" ON "eq_equipment"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "eq_equipment_companyId_code_key" ON "eq_equipment"("companyId", "code");

-- CreateIndex
CREATE INDEX "eq_allocation_companyId_equipmentId_idx" ON "eq_allocation"("companyId", "equipmentId");

-- CreateIndex
CREATE INDEX "eq_usage_log_companyId_equipmentId_date_idx" ON "eq_usage_log"("companyId", "equipmentId", "date");

-- CreateIndex
CREATE INDEX "eq_maintenance_companyId_equipmentId_status_idx" ON "eq_maintenance"("companyId", "equipmentId", "status");

-- AddForeignKey
ALTER TABLE "eq_equipment" ADD CONSTRAINT "eq_equipment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eq_allocation" ADD CONSTRAINT "eq_allocation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eq_allocation" ADD CONSTRAINT "eq_allocation_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "eq_equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eq_allocation" ADD CONSTRAINT "eq_allocation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eq_usage_log" ADD CONSTRAINT "eq_usage_log_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eq_usage_log" ADD CONSTRAINT "eq_usage_log_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "eq_equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eq_usage_log" ADD CONSTRAINT "eq_usage_log_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eq_maintenance" ADD CONSTRAINT "eq_maintenance_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eq_maintenance" ADD CONSTRAINT "eq_maintenance_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "eq_equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for equipment tables.
ALTER TABLE "eq_equipment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "eq_equipment_tenant_isolation" ON "eq_equipment"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "eq_allocation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "eq_allocation_tenant_isolation" ON "eq_allocation"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "eq_usage_log" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "eq_usage_log_tenant_isolation" ON "eq_usage_log"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "eq_maintenance" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "eq_maintenance_tenant_isolation" ON "eq_maintenance"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
