-- CreateTable
CREATE TABLE "proc_grn" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedById" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proc_grn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proc_grn_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "grnId" TEXT NOT NULL,
    "poLineId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "unitCost" DECIMAL(19,4) NOT NULL,
    "stockMovementId" TEXT,

    CONSTRAINT "proc_grn_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "proc_grn_companyId_purchaseOrderId_idx" ON "proc_grn"("companyId", "purchaseOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "proc_grn_companyId_number_key" ON "proc_grn"("companyId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "proc_grn_line_stockMovementId_key" ON "proc_grn_line"("stockMovementId");

-- CreateIndex
CREATE INDEX "proc_grn_line_grnId_idx" ON "proc_grn_line"("grnId");

-- AddForeignKey
ALTER TABLE "proc_grn" ADD CONSTRAINT "proc_grn_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_grn" ADD CONSTRAINT "proc_grn_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "proc_purchase_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_grn" ADD CONSTRAINT "proc_grn_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "inv_warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_grn" ADD CONSTRAINT "proc_grn_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_grn_line" ADD CONSTRAINT "proc_grn_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_grn_line" ADD CONSTRAINT "proc_grn_line_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "proc_grn"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_grn_line" ADD CONSTRAINT "proc_grn_line_poLineId_fkey" FOREIGN KEY ("poLineId") REFERENCES "proc_po_line"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_grn_line" ADD CONSTRAINT "proc_grn_line_stockMovementId_fkey" FOREIGN KEY ("stockMovementId") REFERENCES "inv_stock_movement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for goods received notes.
ALTER TABLE "proc_grn" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proc_grn_tenant_isolation" ON "proc_grn"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "proc_grn_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proc_grn_line_tenant_isolation" ON "proc_grn_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
