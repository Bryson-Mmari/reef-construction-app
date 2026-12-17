-- CreateEnum
CREATE TYPE "ResetCodeKind" AS ENUM ('PASSWORD_RESET', 'EMAIL_VERIFY');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "iam_reset_code" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "ResetCodeKind" NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iam_reset_code_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iam_reset_code_userId_kind_createdAt_idx" ON "iam_reset_code"("userId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "iam_reset_code_codeHash_idx" ON "iam_reset_code"("codeHash");

-- AddForeignKey
ALTER TABLE "iam_reset_code" ADD CONSTRAINT "iam_reset_code_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for the reset/verification codes.
ALTER TABLE "iam_reset_code" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "iam_reset_code_tenant_isolation" ON "iam_reset_code"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
