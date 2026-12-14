/*
  Adds a denormalised projectId to tasks and progress reports so CASL rules
  can filter by project without joining through Stage/Task.

  The columns are added nullable, backfilled from the existing relations, then
  made required, so the migration is safe on databases that already have data.
*/

-- AlterTable
ALTER TABLE "ProgressReport" ADD COLUMN     "projectId" TEXT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "projectId" TEXT;

-- Backfill from the existing relations
UPDATE "Task"
SET "projectId" = "Stage"."projectId"
FROM "Stage"
WHERE "Task"."stageId" = "Stage"."id";

UPDATE "ProgressReport"
SET "projectId" = "Task"."projectId"
FROM "Task"
WHERE "ProgressReport"."taskId" = "Task"."id";

-- AlterTable
ALTER TABLE "Task" ALTER COLUMN "projectId" SET NOT NULL;
ALTER TABLE "ProgressReport" ALTER COLUMN "projectId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "ProgressReport_projectId_idx" ON "ProgressReport"("projectId");

-- CreateIndex
CREATE INDEX "Task_projectId_idx" ON "Task"("projectId");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressReport" ADD CONSTRAINT "ProgressReport_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
