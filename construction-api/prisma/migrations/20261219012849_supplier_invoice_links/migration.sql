-- AlterTable
ALTER TABLE "fin_supplier_invoice" ADD COLUMN     "grnId" TEXT,
ADD COLUMN     "purchaseOrderId" TEXT;

-- CreateIndex
CREATE INDEX "fin_supplier_invoice_companyId_purchaseOrderId_idx" ON "fin_supplier_invoice"("companyId", "purchaseOrderId");

-- AddForeignKey
ALTER TABLE "fin_supplier_invoice" ADD CONSTRAINT "fin_supplier_invoice_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "proc_purchase_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_invoice" ADD CONSTRAINT "fin_supplier_invoice_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "proc_grn"("id") ON DELETE SET NULL ON UPDATE CASCADE;
