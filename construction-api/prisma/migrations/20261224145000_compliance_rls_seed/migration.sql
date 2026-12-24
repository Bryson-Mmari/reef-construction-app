INSERT INTO "leg_jurisdiction" ("id", "code", "name", "isActive")
VALUES
  ('TZ-MAINLAND', 'TZ-MAINLAND', 'Tanzania - Mainland', true),
  ('TZ-ZANZIBAR', 'TZ-ZANZIBAR', 'Tanzania - Zanzibar', true),
  ('OTHER', 'OTHER', 'Other jurisdiction', true)
ON CONFLICT ("code") DO NOTHING;

ALTER TABLE "leg_rule" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "leg_rule_tenant_isolation" ON "leg_rule"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "leg_rule_version" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "leg_rule_version_tenant_isolation" ON "leg_rule_version"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "leg_evidence" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "leg_evidence_tenant_isolation" ON "leg_evidence"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "leg_review" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "leg_review_tenant_isolation" ON "leg_review"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
