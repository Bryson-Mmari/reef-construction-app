-- CreateEnum
CREATE TYPE "ApprovalMode" AS ENUM ('ANY', 'ALL');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ApprovalDecision" AS ENUM ('APPROVE', 'REJECT', 'DELEGATE');

-- CreateEnum
CREATE TYPE "ApprovalAssigneeStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'DELEGATED', 'SKIPPED');

-- CreateTable
CREATE TABLE "org_approval_workflow" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_approval_workflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_approval_step" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "role" "Role" NOT NULL,
    "minAmount" DECIMAL(19,4),
    "maxAmount" DECIMAL(19,4),
    "approvalMode" "ApprovalMode" NOT NULL DEFAULT 'ANY',
    "dueAfterHours" INTEGER,
    "escalateToRole" "Role",

    CONSTRAINT "org_approval_step_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_approval_request" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "workflowVersion" INTEGER NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'TZS',
    "payload" JSONB,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT NOT NULL,
    "currentStep" INTEGER NOT NULL,
    "dueAt" TIMESTAMP(3),
    "escalatedAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_approval_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_approval_assignee" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "stepPosition" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "ApprovalAssigneeStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_approval_assignee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_approval_action" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "stepPosition" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "decision" "ApprovalDecision" NOT NULL,
    "note" TEXT,
    "delegatedFromId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_approval_action_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "org_approval_workflow_companyId_code_isActive_idx" ON "org_approval_workflow"("companyId", "code", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "org_approval_workflow_companyId_code_version_key" ON "org_approval_workflow"("companyId", "code", "version");

-- CreateIndex
CREATE INDEX "org_approval_step_companyId_idx" ON "org_approval_step"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "org_approval_step_workflowId_position_key" ON "org_approval_step"("workflowId", "position");

-- CreateIndex
CREATE INDEX "org_approval_request_companyId_status_idx" ON "org_approval_request"("companyId", "status");

-- CreateIndex
CREATE INDEX "org_approval_request_entityType_entityId_idx" ON "org_approval_request"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "org_approval_assignee_companyId_userId_status_idx" ON "org_approval_assignee"("companyId", "userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "org_approval_assignee_requestId_stepPosition_userId_key" ON "org_approval_assignee"("requestId", "stepPosition", "userId");

-- CreateIndex
CREATE INDEX "org_approval_action_requestId_createdAt_idx" ON "org_approval_action"("requestId", "createdAt");

-- AddForeignKey
ALTER TABLE "org_approval_workflow" ADD CONSTRAINT "org_approval_workflow_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_step" ADD CONSTRAINT "org_approval_step_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "org_approval_workflow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_request" ADD CONSTRAINT "org_approval_request_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_request" ADD CONSTRAINT "org_approval_request_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "org_approval_workflow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_request" ADD CONSTRAINT "org_approval_request_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_assignee" ADD CONSTRAINT "org_approval_assignee_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "org_approval_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_assignee" ADD CONSTRAINT "org_approval_assignee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_action" ADD CONSTRAINT "org_approval_action_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "org_approval_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_action" ADD CONSTRAINT "org_approval_action_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_approval_action" ADD CONSTRAINT "org_approval_action_delegatedFromId_fkey" FOREIGN KEY ("delegatedFromId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Row-level security for the approval tables.
-- ---------------------------------------------------------------------------
ALTER TABLE "org_approval_workflow" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_approval_workflow_tenant_isolation" ON "org_approval_workflow"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_approval_step" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_approval_step_tenant_isolation" ON "org_approval_step"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_approval_request" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_approval_request_tenant_isolation" ON "org_approval_request"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_approval_assignee" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_approval_assignee_tenant_isolation" ON "org_approval_assignee"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_approval_action" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_approval_action_tenant_isolation" ON "org_approval_action"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
