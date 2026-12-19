-- CreateEnum
CREATE TYPE "HseRiskStatus" AS ENUM ('DRAFT', 'APPROVED');

-- CreateEnum
CREATE TYPE "HseIncidentType" AS ENUM ('NEAR_MISS', 'INJURY', 'PROPERTY', 'ENVIRONMENT');

-- CreateEnum
CREATE TYPE "HseSeverity" AS ENUM ('MINOR', 'MODERATE', 'SERIOUS', 'FATAL');

-- CreateEnum
CREATE TYPE "HseIncidentStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'CLOSED');

-- CreateTable
CREATE TABLE "hse_risk_assessment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT,
    "title" TEXT NOT NULL,
    "activity" TEXT,
    "status" "HseRiskStatus" NOT NULL DEFAULT 'DRAFT',
    "preparedById" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hse_risk_assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hse_hazard" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "likelihood" INTEGER NOT NULL,
    "severity" INTEGER NOT NULL,
    "controls" TEXT,
    "residualScore" INTEGER,

    CONSTRAINT "hse_hazard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hse_toolbox_talk" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "topic" TEXT NOT NULL,
    "presenterId" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hse_toolbox_talk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hse_toolbox_attendance" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "talkId" TEXT NOT NULL,
    "employeeId" TEXT,
    "name" TEXT,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hse_toolbox_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hse_incident" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "type" "HseIncidentType" NOT NULL,
    "severity" "HseSeverity" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "reportedById" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "HseIncidentStatus" NOT NULL DEFAULT 'OPEN',
    "regulatoryNotified" BOOLEAN NOT NULL DEFAULT false,
    "investigatedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "closeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hse_incident_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hse_risk_assessment_companyId_projectId_idx" ON "hse_risk_assessment"("companyId", "projectId");

-- CreateIndex
CREATE INDEX "hse_hazard_assessmentId_idx" ON "hse_hazard"("assessmentId");

-- CreateIndex
CREATE INDEX "hse_toolbox_talk_companyId_projectId_date_idx" ON "hse_toolbox_talk"("companyId", "projectId", "date");

-- CreateIndex
CREATE INDEX "hse_toolbox_attendance_talkId_idx" ON "hse_toolbox_attendance"("talkId");

-- CreateIndex
CREATE INDEX "hse_incident_companyId_projectId_status_idx" ON "hse_incident"("companyId", "projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hse_incident_companyId_number_key" ON "hse_incident"("companyId", "number");

-- AddForeignKey
ALTER TABLE "hse_risk_assessment" ADD CONSTRAINT "hse_risk_assessment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_risk_assessment" ADD CONSTRAINT "hse_risk_assessment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_hazard" ADD CONSTRAINT "hse_hazard_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_hazard" ADD CONSTRAINT "hse_hazard_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "hse_risk_assessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_toolbox_talk" ADD CONSTRAINT "hse_toolbox_talk_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_toolbox_talk" ADD CONSTRAINT "hse_toolbox_talk_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_toolbox_attendance" ADD CONSTRAINT "hse_toolbox_attendance_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_toolbox_attendance" ADD CONSTRAINT "hse_toolbox_attendance_talkId_fkey" FOREIGN KEY ("talkId") REFERENCES "hse_toolbox_talk"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_toolbox_attendance" ADD CONSTRAINT "hse_toolbox_attendance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "hr_employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_incident" ADD CONSTRAINT "hse_incident_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hse_incident" ADD CONSTRAINT "hse_incident_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for HSE tables.
ALTER TABLE "hse_risk_assessment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hse_risk_assessment_tenant_isolation" ON "hse_risk_assessment"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "hse_hazard" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hse_hazard_tenant_isolation" ON "hse_hazard"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "hse_toolbox_talk" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hse_toolbox_talk_tenant_isolation" ON "hse_toolbox_talk"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "hse_toolbox_attendance" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hse_toolbox_attendance_tenant_isolation" ON "hse_toolbox_attendance"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "hse_incident" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hse_incident_tenant_isolation" ON "hse_incident"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
