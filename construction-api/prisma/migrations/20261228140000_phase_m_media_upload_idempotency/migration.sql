ALTER TABLE "StoredFile" ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "StoredFile_companyId_uploadedBy_idempotencyKey_key"
  ON "StoredFile"("companyId", "uploadedBy", "idempotencyKey");
