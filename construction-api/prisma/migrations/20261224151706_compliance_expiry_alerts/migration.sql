-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'COMPLIANCE_EVIDENCE_EXPIRING';

-- AlterTable
ALTER TABLE "leg_evidence" ADD COLUMN     "expiryNotifiedAt" TIMESTAMP(3);
