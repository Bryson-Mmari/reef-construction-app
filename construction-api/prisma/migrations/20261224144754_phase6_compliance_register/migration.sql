-- CreateEnum
CREATE TYPE "ComplianceReviewStatus" AS ENUM ('LEGAL_REVIEW_REQUIRED', 'UNDER_REVIEW', 'VERIFIED', 'RETIRED');

-- CreateEnum
CREATE TYPE "ComplianceReviewOutcome" AS ENUM ('VERIFIED', 'LEGAL_REVIEW_REQUIRED');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'HSE_INCIDENT_REPORTED';

-- CreateTable
CREATE TABLE "leg_jurisdiction" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leg_jurisdiction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leg_rule" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "jurisdictionId" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leg_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leg_rule_version" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "legalSource" TEXT,
    "provision" TEXT,
    "sourceUrl" TEXT,
    "publicationDate" TIMESTAMP(3),
    "effectiveFrom" TIMESTAMP(3),
    "effectiveTo" TIMESTAMP(3),
    "applicability" JSONB,
    "responsibleRole" "Role" NOT NULL,
    "evidenceType" TEXT NOT NULL,
    "workflowCode" TEXT,
    "reviewStatus" "ComplianceReviewStatus" NOT NULL DEFAULT 'LEGAL_REVIEW_REQUIRED',
    "lastVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leg_rule_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leg_evidence" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "legalEntityId" TEXT NOT NULL,
    "projectId" TEXT,
    "fileKey" TEXT,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "issuedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leg_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leg_review" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "reviewerId" TEXT,
    "reviewerName" TEXT NOT NULL,
    "credentials" TEXT,
    "outcome" "ComplianceReviewOutcome" NOT NULL,
    "note" TEXT NOT NULL,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leg_review_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "leg_jurisdiction_code_key" ON "leg_jurisdiction"("code");

-- CreateIndex
CREATE INDEX "leg_rule_companyId_legalEntityId_jurisdictionId_idx" ON "leg_rule"("companyId", "legalEntityId", "jurisdictionId");

-- CreateIndex
CREATE UNIQUE INDEX "leg_rule_companyId_jurisdictionId_code_key" ON "leg_rule"("companyId", "jurisdictionId", "code");

-- CreateIndex
CREATE INDEX "leg_rule_version_companyId_reviewStatus_effectiveFrom_effec_idx" ON "leg_rule_version"("companyId", "reviewStatus", "effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE UNIQUE INDEX "leg_rule_version_ruleId_version_key" ON "leg_rule_version"("ruleId", "version");

-- CreateIndex
CREATE INDEX "leg_evidence_companyId_legalEntityId_expiresAt_idx" ON "leg_evidence"("companyId", "legalEntityId", "expiresAt");

-- CreateIndex
CREATE INDEX "leg_evidence_companyId_versionId_createdAt_idx" ON "leg_evidence"("companyId", "versionId", "createdAt");

-- CreateIndex
CREATE INDEX "leg_review_companyId_versionId_reviewedAt_idx" ON "leg_review"("companyId", "versionId", "reviewedAt");

-- AddForeignKey
ALTER TABLE "leg_rule" ADD CONSTRAINT "leg_rule_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_rule" ADD CONSTRAINT "leg_rule_jurisdictionId_fkey" FOREIGN KEY ("jurisdictionId") REFERENCES "leg_jurisdiction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_rule" ADD CONSTRAINT "leg_rule_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "org_legal_entity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_rule" ADD CONSTRAINT "leg_rule_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_rule_version" ADD CONSTRAINT "leg_rule_version_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_rule_version" ADD CONSTRAINT "leg_rule_version_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "leg_rule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_evidence" ADD CONSTRAINT "leg_evidence_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_evidence" ADD CONSTRAINT "leg_evidence_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "leg_rule_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_evidence" ADD CONSTRAINT "leg_evidence_legalEntityId_fkey" FOREIGN KEY ("legalEntityId") REFERENCES "org_legal_entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_evidence" ADD CONSTRAINT "leg_evidence_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_evidence" ADD CONSTRAINT "leg_evidence_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_review" ADD CONSTRAINT "leg_review_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_review" ADD CONSTRAINT "leg_review_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "leg_rule_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leg_review" ADD CONSTRAINT "leg_review_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
