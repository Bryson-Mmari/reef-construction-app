-- CreateEnum
CREATE TYPE "RequisitionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateTable
CREATE TABLE "proc_requisition" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT,
    "departmentId" TEXT,
    "number" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "status" "RequisitionStatus" NOT NULL DEFAULT 'DRAFT',
    "neededBy" DATE,
    "currencyId" TEXT,
    "notes" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proc_requisition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proc_requisition_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "requisitionId" TEXT NOT NULL,
    "itemId" TEXT,
    "boqItemId" TEXT,
    "costCodeId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "uom" TEXT NOT NULL DEFAULT 'unit',
    "estimatedPrice" DECIMAL(19,4),
    "amount" DECIMAL(19,4),

    CONSTRAINT "proc_requisition_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proc_purchase_order" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT,
    "supplierId" TEXT NOT NULL,
    "requisitionId" TEXT,
    "number" TEXT NOT NULL,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "currencyId" TEXT,
    "orderDate" DATE NOT NULL,
    "expectedAt" DATE,
    "notes" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proc_purchase_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proc_po_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "itemId" TEXT,
    "boqItemId" TEXT,
    "costCodeId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "uom" TEXT NOT NULL DEFAULT 'unit',
    "unitPrice" DECIMAL(19,4) NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "taxAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "receivedQty" DECIMAL(20,6) NOT NULL DEFAULT 0,

    CONSTRAINT "proc_po_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "proc_requisition_companyId_status_idx" ON "proc_requisition"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "proc_requisition_companyId_number_key" ON "proc_requisition"("companyId", "number");

-- CreateIndex
CREATE INDEX "proc_requisition_line_requisitionId_idx" ON "proc_requisition_line"("requisitionId");

-- CreateIndex
CREATE INDEX "proc_purchase_order_companyId_status_idx" ON "proc_purchase_order"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "proc_purchase_order_companyId_number_key" ON "proc_purchase_order"("companyId", "number");

-- CreateIndex
CREATE INDEX "proc_po_line_purchaseOrderId_idx" ON "proc_po_line"("purchaseOrderId");

-- AddForeignKey
ALTER TABLE "proc_requisition" ADD CONSTRAINT "proc_requisition_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition" ADD CONSTRAINT "proc_requisition_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition" ADD CONSTRAINT "proc_requisition_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "org_department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition" ADD CONSTRAINT "proc_requisition_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition" ADD CONSTRAINT "proc_requisition_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition_line" ADD CONSTRAINT "proc_requisition_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition_line" ADD CONSTRAINT "proc_requisition_line_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "proc_requisition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition_line" ADD CONSTRAINT "proc_requisition_line_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "inv_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition_line" ADD CONSTRAINT "proc_requisition_line_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "boq_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_requisition_line" ADD CONSTRAINT "proc_requisition_line_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_code"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_purchase_order" ADD CONSTRAINT "proc_purchase_order_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_purchase_order" ADD CONSTRAINT "proc_purchase_order_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_purchase_order" ADD CONSTRAINT "proc_purchase_order_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_purchase_order" ADD CONSTRAINT "proc_purchase_order_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "proc_requisition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_purchase_order" ADD CONSTRAINT "proc_purchase_order_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_po_line" ADD CONSTRAINT "proc_po_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_po_line" ADD CONSTRAINT "proc_po_line_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "proc_purchase_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_po_line" ADD CONSTRAINT "proc_po_line_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "inv_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_po_line" ADD CONSTRAINT "proc_po_line_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "boq_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proc_po_line" ADD CONSTRAINT "proc_po_line_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "cost_code"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for procurement tables.
ALTER TABLE "proc_requisition" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proc_requisition_tenant_isolation" ON "proc_requisition"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "proc_requisition_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proc_requisition_line_tenant_isolation" ON "proc_requisition_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "proc_purchase_order" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proc_purchase_order_tenant_isolation" ON "proc_purchase_order"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "proc_po_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proc_po_line_tenant_isolation" ON "proc_po_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
