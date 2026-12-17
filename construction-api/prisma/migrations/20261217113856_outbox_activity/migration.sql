-- CreateTable
CREATE TABLE "outbox_event" (
    "id" TEXT NOT NULL,
    "companyId" TEXT,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "outbox_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "col_activity_event" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "actorId" TEXT,
    "actingRole" TEXT,
    "legalEntityId" TEXT,
    "branchId" TEXT,
    "departmentId" TEXT,
    "projectId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "approvalRequestId" TEXT,
    "correlationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "col_activity_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "outbox_event_status_availableAt_idx" ON "outbox_event"("status", "availableAt");

-- CreateIndex
CREATE INDEX "col_activity_event_companyId_entityType_entityId_createdAt_idx" ON "col_activity_event"("companyId", "entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "col_activity_event_companyId_createdAt_idx" ON "col_activity_event"("companyId", "createdAt");

-- Row-level security for the business activity timeline. The outbox is
-- infrastructure, read by the worker and never exposed to tenants.
ALTER TABLE "col_activity_event" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "col_activity_event_tenant_isolation" ON "col_activity_event"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
