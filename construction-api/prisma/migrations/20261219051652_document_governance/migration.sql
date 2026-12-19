-- CreateTable
CREATE TABLE "doc_version" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "signedAt" TIMESTAMP(3),
    "signedById" TEXT,
    "signedNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doc_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doc_approval" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "approverId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "note" TEXT,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doc_approval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doc_signature" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "signerId" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'IN_APP',
    "hashSha256" TEXT NOT NULL,
    "evidence" JSONB,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doc_signature_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "doc_version_companyId_documentId_idx" ON "doc_version"("companyId", "documentId");

-- CreateIndex
CREATE UNIQUE INDEX "doc_version_documentId_version_key" ON "doc_version"("documentId", "version");

-- CreateIndex
CREATE INDEX "doc_approval_versionId_idx" ON "doc_approval"("versionId");

-- CreateIndex
CREATE INDEX "doc_signature_versionId_idx" ON "doc_signature"("versionId");

-- AddForeignKey
ALTER TABLE "doc_version" ADD CONSTRAINT "doc_version_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc_version" ADD CONSTRAINT "doc_version_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc_approval" ADD CONSTRAINT "doc_approval_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc_approval" ADD CONSTRAINT "doc_approval_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "doc_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc_signature" ADD CONSTRAINT "doc_signature_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doc_signature" ADD CONSTRAINT "doc_signature_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "doc_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Every existing document becomes its first version.
INSERT INTO "doc_version"
  ("id", "companyId", "documentId", "version", "fileUrl", "uploadedById",
   "status", "signedAt", "signedById", "signedNote", "createdAt")
SELECT
  gen_random_uuid()::text, d."companyId", d.id, d.version, d."fileUrl",
  d."uploadedBy", d.status, d."signedAt", d."signedById", d."signedNote",
  d."createdAt"
FROM "Document" d;

-- Row-level security for document governance.
ALTER TABLE "doc_version" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_version_tenant_isolation" ON "doc_version"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "doc_approval" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_approval_tenant_isolation" ON "doc_approval"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "doc_signature" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "doc_signature_tenant_isolation" ON "doc_signature"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
