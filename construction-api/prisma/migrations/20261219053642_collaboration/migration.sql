-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'COMMENT_MENTION';

-- CreateTable
CREATE TABLE "col_comment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "parentId" TEXT,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "col_comment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "col_mention" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "notifiedAt" TIMESTAMP(3),

    CONSTRAINT "col_mention_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "col_comment_companyId_entityType_entityId_createdAt_idx" ON "col_comment"("companyId", "entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "col_mention_companyId_userId_idx" ON "col_mention"("companyId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "col_mention_commentId_userId_key" ON "col_mention"("commentId", "userId");

-- AddForeignKey
ALTER TABLE "col_comment" ADD CONSTRAINT "col_comment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "col_comment" ADD CONSTRAINT "col_comment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "col_comment" ADD CONSTRAINT "col_comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "col_comment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "col_mention" ADD CONSTRAINT "col_mention_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "col_mention" ADD CONSTRAINT "col_mention_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "col_comment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "col_mention" ADD CONSTRAINT "col_mention_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for collaboration.
ALTER TABLE "col_comment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "col_comment_tenant_isolation" ON "col_comment"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "col_mention" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "col_mention_tenant_isolation" ON "col_mention"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
