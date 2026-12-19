-- AlterTable
ALTER TABLE "boq_item" ADD COLUMN     "consumedQty" DECIMAL(20,6) NOT NULL DEFAULT 0,
ADD COLUMN     "wastedQty" DECIMAL(20,6) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "inv_stock_movement" ADD COLUMN     "wastageQty" DECIMAL(20,6) NOT NULL DEFAULT 0;
