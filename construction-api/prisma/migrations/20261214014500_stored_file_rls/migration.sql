-- StoredFile carries companyId directly, so it gets the same tenant isolation
-- as the other company-scoped tables.
ALTER TABLE "StoredFile" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "stored_file_tenant_isolation" ON "StoredFile"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());
