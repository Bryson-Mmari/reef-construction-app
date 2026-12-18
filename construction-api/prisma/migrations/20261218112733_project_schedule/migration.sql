-- CreateTable
CREATE TABLE "project_milestone" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dueDate" DATE,
    "completedAt" TIMESTAMP(3),
    "weight" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_wbs_node" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "parentId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_wbs_node_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_activity" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "wbsNodeId" TEXT,
    "milestoneId" TEXT,
    "name" TEXT NOT NULL,
    "startDate" DATE,
    "endDate" DATE,
    "durationDays" INTEGER,
    "progressPct" INTEGER NOT NULL DEFAULT 0,
    "status" "WorkStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "weight" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_activity_dependency" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "predecessorId" TEXT NOT NULL,
    "successorId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'FS',
    "lagDays" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "project_activity_dependency_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "project_milestone_companyId_projectId_idx" ON "project_milestone"("companyId", "projectId");

-- CreateIndex
CREATE INDEX "project_wbs_node_companyId_projectId_idx" ON "project_wbs_node"("companyId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "project_wbs_node_projectId_code_key" ON "project_wbs_node"("projectId", "code");

-- CreateIndex
CREATE INDEX "project_activity_companyId_projectId_idx" ON "project_activity"("companyId", "projectId");

-- CreateIndex
CREATE INDEX "project_activity_dependency_companyId_idx" ON "project_activity_dependency"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "project_activity_dependency_predecessorId_successorId_key" ON "project_activity_dependency"("predecessorId", "successorId");

-- AddForeignKey
ALTER TABLE "project_milestone" ADD CONSTRAINT "project_milestone_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_milestone" ADD CONSTRAINT "project_milestone_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_wbs_node" ADD CONSTRAINT "project_wbs_node_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_wbs_node" ADD CONSTRAINT "project_wbs_node_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_wbs_node" ADD CONSTRAINT "project_wbs_node_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "project_wbs_node"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_activity" ADD CONSTRAINT "project_activity_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_activity" ADD CONSTRAINT "project_activity_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_activity" ADD CONSTRAINT "project_activity_wbsNodeId_fkey" FOREIGN KEY ("wbsNodeId") REFERENCES "project_wbs_node"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_activity" ADD CONSTRAINT "project_activity_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "project_milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_activity_dependency" ADD CONSTRAINT "project_activity_dependency_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_activity_dependency" ADD CONSTRAINT "project_activity_dependency_predecessorId_fkey" FOREIGN KEY ("predecessorId") REFERENCES "project_activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_activity_dependency" ADD CONSTRAINT "project_activity_dependency_successorId_fkey" FOREIGN KEY ("successorId") REFERENCES "project_activity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for the schedule tables.
ALTER TABLE "project_milestone" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "project_milestone_tenant_isolation" ON "project_milestone"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "project_wbs_node" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "project_wbs_node_tenant_isolation" ON "project_wbs_node"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "project_activity" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "project_activity_tenant_isolation" ON "project_activity"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "project_activity_dependency" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "project_activity_dependency_tenant_isolation" ON "project_activity_dependency"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
