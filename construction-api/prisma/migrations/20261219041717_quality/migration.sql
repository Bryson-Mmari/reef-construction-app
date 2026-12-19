-- CreateEnum
CREATE TYPE "NcrSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "NcrStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "InspectionStatus" AS ENUM ('REQUESTED', 'PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "ActionStatus" AS ENUM ('OPEN', 'DONE');

-- CreateTable
CREATE TABLE "qms_checklist" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qms_checklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qms_checklist_item" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "requiresPhoto" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "qms_checklist_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qms_inspection" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "checklistId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "performedById" TEXT,
    "status" "InspectionStatus" NOT NULL DEFAULT 'REQUESTED',
    "scheduledAt" TIMESTAMP(3),
    "performedAt" TIMESTAMP(3),
    "answers" JSONB,
    "score" DECIMAL(5,2),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qms_inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qms_ncr" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "inspectionId" TEXT,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "NcrSeverity" NOT NULL DEFAULT 'MEDIUM',
    "status" "NcrStatus" NOT NULL DEFAULT 'OPEN',
    "raisedById" TEXT NOT NULL,
    "assignedToId" TEXT,
    "dueAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "closeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qms_ncr_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "act_corrective_action" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "ownerId" TEXT,
    "dueAt" TIMESTAMP(3),
    "status" "ActionStatus" NOT NULL DEFAULT 'OPEN',
    "completedAt" TIMESTAMP(3),
    "completionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ncrId" TEXT,

    CONSTRAINT "act_corrective_action_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "qms_checklist_companyId_idx" ON "qms_checklist"("companyId");

-- CreateIndex
CREATE INDEX "qms_checklist_item_checklistId_idx" ON "qms_checklist_item"("checklistId");

-- CreateIndex
CREATE INDEX "qms_inspection_companyId_projectId_status_idx" ON "qms_inspection"("companyId", "projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "qms_inspection_companyId_number_key" ON "qms_inspection"("companyId", "number");

-- CreateIndex
CREATE INDEX "qms_ncr_companyId_projectId_status_idx" ON "qms_ncr"("companyId", "projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "qms_ncr_companyId_number_key" ON "qms_ncr"("companyId", "number");

-- CreateIndex
CREATE INDEX "act_corrective_action_companyId_sourceType_sourceId_idx" ON "act_corrective_action"("companyId", "sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "act_corrective_action_companyId_status_idx" ON "act_corrective_action"("companyId", "status");

-- AddForeignKey
ALTER TABLE "qms_checklist" ADD CONSTRAINT "qms_checklist_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qms_checklist_item" ADD CONSTRAINT "qms_checklist_item_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qms_checklist_item" ADD CONSTRAINT "qms_checklist_item_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "qms_checklist"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qms_inspection" ADD CONSTRAINT "qms_inspection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qms_inspection" ADD CONSTRAINT "qms_inspection_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qms_inspection" ADD CONSTRAINT "qms_inspection_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "qms_checklist"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qms_ncr" ADD CONSTRAINT "qms_ncr_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qms_ncr" ADD CONSTRAINT "qms_ncr_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "act_corrective_action" ADD CONSTRAINT "act_corrective_action_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "act_corrective_action" ADD CONSTRAINT "act_corrective_action_ncrId_fkey" FOREIGN KEY ("ncrId") REFERENCES "qms_ncr"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for quality tables.
ALTER TABLE "qms_checklist" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qms_checklist_tenant_isolation" ON "qms_checklist"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "qms_checklist_item" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qms_checklist_item_tenant_isolation" ON "qms_checklist_item"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "qms_inspection" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qms_inspection_tenant_isolation" ON "qms_inspection"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "qms_ncr" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "qms_ncr_tenant_isolation" ON "qms_ncr"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "act_corrective_action" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "act_corrective_action_tenant_isolation" ON "act_corrective_action"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
