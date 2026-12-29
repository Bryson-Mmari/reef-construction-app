CREATE TABLE "org_idempotency_key" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "fieldName" TEXT NOT NULL,
    "response" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "org_idempotency_key_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "org_idempotency_key_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "org_idempotency_key_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "org_idempotency_key_companyId_userId_key_key" ON "org_idempotency_key"("companyId", "userId", "key");
CREATE INDEX "org_idempotency_key_companyId_expiresAt_idx" ON "org_idempotency_key"("companyId", "expiresAt");

ALTER TABLE "org_idempotency_key" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "org_idempotency_key" FORCE ROW LEVEL SECURITY;
CREATE POLICY "org_idempotency_key_tenant_policy" ON "org_idempotency_key"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
