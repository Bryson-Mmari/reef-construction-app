-- CreateEnum
CREATE TYPE "IamScopeType" AS ENUM ('COMPANY', 'BRANCH', 'DEPARTMENT', 'PROJECT');

-- CreateTable
CREATE TABLE "iam_role" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iam_role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iam_permission" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "conditions" JSONB,

    CONSTRAINT "iam_permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iam_role_assignment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "scopeType" "IamScopeType" NOT NULL,
    "scopeId" TEXT NOT NULL,
    "maxApprovalAmount" DECIMAL(19,4),
    "currency" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iam_role_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iam_role_companyId_idx" ON "iam_role"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "iam_role_companyId_code_key" ON "iam_role"("companyId", "code");

-- CreateIndex
CREATE INDEX "iam_permission_companyId_idx" ON "iam_permission"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "iam_permission_roleId_action_subject_key" ON "iam_permission"("roleId", "action", "subject");

-- CreateIndex
CREATE INDEX "iam_role_assignment_companyId_userId_idx" ON "iam_role_assignment"("companyId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "iam_role_assignment_userId_roleId_scopeType_scopeId_key" ON "iam_role_assignment"("userId", "roleId", "scopeType", "scopeId");

-- AddForeignKey
ALTER TABLE "iam_role" ADD CONSTRAINT "iam_role_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iam_permission" ADD CONSTRAINT "iam_permission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "iam_role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iam_role_assignment" ADD CONSTRAINT "iam_role_assignment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iam_role_assignment" ADD CONSTRAINT "iam_role_assignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iam_role_assignment" ADD CONSTRAINT "iam_role_assignment_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "iam_role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Every company starts with the six built-in roles.
-- ---------------------------------------------------------------------------
INSERT INTO "iam_role" ("id", "companyId", "code", "name", "isSystem")
SELECT gen_random_uuid()::text, c."id", r.code, r.name, true
FROM "Company" c
CROSS JOIN (VALUES
  ('OWNER', 'Owner'),
  ('ENGINEER', 'Engineer'),
  ('SUPERVISOR', 'Supervisor'),
  ('ACCOUNTANT', 'Accountant'),
  ('WORKER', 'Worker'),
  ('CLIENT', 'Client')
) AS r(code, name);

-- ---------------------------------------------------------------------------
-- Row-level security for the IAM tables.
-- ---------------------------------------------------------------------------
ALTER TABLE "iam_role" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "iam_role_tenant_isolation" ON "iam_role"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "iam_permission" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "iam_permission_tenant_isolation" ON "iam_permission"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "iam_role_assignment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "iam_role_assignment_tenant_isolation" ON "iam_role_assignment"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
