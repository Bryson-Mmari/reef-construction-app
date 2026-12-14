-- ClientUser carries companyId directly, so it gets the same tenant isolation as
-- the tables in the postgis_and_rls migration.
ALTER TABLE "ClientUser" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "client_user_tenant_isolation" ON "ClientUser"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());
