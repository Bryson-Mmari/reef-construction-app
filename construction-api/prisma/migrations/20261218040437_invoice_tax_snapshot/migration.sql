-- AlterTable
ALTER TABLE "fin_customer_invoice" ADD COLUMN     "taxCodeVersionId" TEXT,
ADD COLUMN     "taxRate" DECIMAL(9,4);

-- AlterTable
ALTER TABLE "fin_supplier_invoice" ADD COLUMN     "taxCodeVersionId" TEXT,
ADD COLUMN     "taxRate" DECIMAL(9,4);
