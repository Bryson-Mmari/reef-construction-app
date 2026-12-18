-- CreateEnum
CREATE TYPE "WarehouseType" AS ENUM ('CENTRAL', 'PROJECT', 'SITE');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('OPENING', 'RECEIPT', 'ISSUE', 'TRANSFER_OUT', 'TRANSFER_IN', 'RETURN', 'ADJUSTMENT', 'CONSUMPTION');

-- CreateTable
CREATE TABLE "inv_material_category" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "parentId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inv_material_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inv_warehouse" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "projectId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "WarehouseType" NOT NULL DEFAULT 'CENTRAL',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inv_warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inv_item" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "categoryId" TEXT,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "baseUom" TEXT NOT NULL DEFAULT 'unit',
    "valuationMethod" TEXT NOT NULL DEFAULT 'WEIGHTED_AVERAGE',
    "reorderLevel" DECIMAL(20,6),
    "isStocked" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inv_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inv_stock_balance" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL DEFAULT 0,
    "value" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "averageCost" DECIMAL(19,4) NOT NULL DEFAULT 0,

    CONSTRAINT "inv_stock_balance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inv_stock_movement" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "unitCost" DECIMAL(19,4) NOT NULL,
    "value" DECIMAL(19,4) NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "projectId" TEXT,
    "boqItemId" TEXT,
    "costCodeId" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "transferGroupId" TEXT,
    "reversalOfId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inv_stock_movement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inv_material_category_companyId_idx" ON "inv_material_category"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "inv_material_category_companyId_code_key" ON "inv_material_category"("companyId", "code");

-- CreateIndex
CREATE INDEX "inv_warehouse_companyId_idx" ON "inv_warehouse"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "inv_warehouse_companyId_code_key" ON "inv_warehouse"("companyId", "code");

-- CreateIndex
CREATE INDEX "inv_item_companyId_idx" ON "inv_item"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "inv_item_companyId_sku_key" ON "inv_item"("companyId", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "inv_stock_balance_warehouseId_itemId_key" ON "inv_stock_balance"("warehouseId", "itemId");

-- CreateIndex
CREATE INDEX "inv_stock_movement_companyId_itemId_warehouseId_occurredAt_idx" ON "inv_stock_movement"("companyId", "itemId", "warehouseId", "occurredAt");

-- CreateIndex
CREATE INDEX "inv_stock_movement_sourceType_sourceId_idx" ON "inv_stock_movement"("sourceType", "sourceId");

-- AddForeignKey
ALTER TABLE "inv_material_category" ADD CONSTRAINT "inv_material_category_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_material_category" ADD CONSTRAINT "inv_material_category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "inv_material_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_warehouse" ADD CONSTRAINT "inv_warehouse_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_warehouse" ADD CONSTRAINT "inv_warehouse_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "org_branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_warehouse" ADD CONSTRAINT "inv_warehouse_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_item" ADD CONSTRAINT "inv_item_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_item" ADD CONSTRAINT "inv_item_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "inv_material_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_balance" ADD CONSTRAINT "inv_stock_balance_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_balance" ADD CONSTRAINT "inv_stock_balance_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "inv_warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_balance" ADD CONSTRAINT "inv_stock_balance_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "inv_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_movement" ADD CONSTRAINT "inv_stock_movement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_movement" ADD CONSTRAINT "inv_stock_movement_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "inv_warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_movement" ADD CONSTRAINT "inv_stock_movement_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "inv_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_movement" ADD CONSTRAINT "inv_stock_movement_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_movement" ADD CONSTRAINT "inv_stock_movement_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "boq_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inv_stock_movement" ADD CONSTRAINT "inv_stock_movement_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_code"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for inventory tables.
ALTER TABLE "inv_material_category" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inv_material_category_tenant_isolation" ON "inv_material_category"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "inv_warehouse" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inv_warehouse_tenant_isolation" ON "inv_warehouse"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "inv_item" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inv_item_tenant_isolation" ON "inv_item"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "inv_stock_balance" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inv_stock_balance_tenant_isolation" ON "inv_stock_balance"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "inv_stock_movement" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inv_stock_movement_tenant_isolation" ON "inv_stock_movement"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

-- Movements are the stock history: never edited or deleted. A correction is
-- a new opposite movement.
CREATE OR REPLACE FUNCTION inv_stock_movement_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Stock movements cannot be changed; record a reversal';
END $$ LANGUAGE plpgsql;

CREATE TRIGGER inv_stock_movement_immutable
BEFORE UPDATE OR DELETE ON "inv_stock_movement"
FOR EACH ROW EXECUTE FUNCTION inv_stock_movement_immutable();
