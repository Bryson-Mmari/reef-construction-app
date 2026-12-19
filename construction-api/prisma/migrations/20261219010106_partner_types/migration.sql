-- CreateEnum
CREATE TYPE "PartnerType" AS ENUM ('CUSTOMER', 'SUPPLIER', 'SUBCONTRACTOR', 'CONSULTANT');

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "partnerType" "PartnerType" NOT NULL DEFAULT 'CUSTOMER';
