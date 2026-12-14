-- Notification and DeviceToken carry companyId directly, so they get the same
-- tenant isolation as the other company-scoped tables.
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notification_tenant_isolation" ON "Notification"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "DeviceToken" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "device_token_tenant_isolation" ON "DeviceToken"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());
