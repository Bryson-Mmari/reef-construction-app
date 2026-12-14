-- CreateEnum
CREATE TYPE "LocationFlag" AS ENUM ('OUTSIDE_RADIUS', 'MOCK_LOCATION', 'POOR_ACCURACY', 'OLD_CAPTURE', 'CLOCK_MISMATCH', 'NO_LOCATION');

-- DropIndex
DROP INDEX "ProgressReport_capturePoint_gist_idx";

-- DropIndex
DROP INDEX "ProgressReport_projectId_idx";

-- AlterTable
ALTER TABLE "Media" DROP COLUMN "fileUrl",
DROP COLUMN "thumbUrl",
ADD COLUMN     "fileKey" TEXT NOT NULL,
ADD COLUMN     "lat" DOUBLE PRECISION,
ADD COLUMN     "lng" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "ProgressReport" DROP COLUMN "capturePoint",
ADD COLUMN     "accuracyM" DOUBLE PRECISION,
ADD COLUMN     "clientReportId" TEXT,
ADD COLUMN     "flags" "LocationFlag"[] NOT NULL,
ADD COLUMN     "progressPercent" INTEGER,
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" TEXT,
ALTER COLUMN "captureLat" DROP NOT NULL,
ALTER COLUMN "captureLng" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "priority" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "progressPercent" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "ProgressReport_projectId_status_idx" ON "ProgressReport"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProgressReport_authorId_clientReportId_key" ON "ProgressReport"("authorId", "clientReportId");

