-- RefreshToken carries companyId directly, so it gets the same tenant isolation
-- as the other company-scoped tables.
ALTER TABLE "RefreshToken" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "refresh_token_tenant_isolation" ON "RefreshToken"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());
