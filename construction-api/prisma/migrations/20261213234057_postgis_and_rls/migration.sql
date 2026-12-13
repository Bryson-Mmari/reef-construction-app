-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "sitePoint" geography(Point, 4326);

-- AlterTable
ALTER TABLE "ProgressReport" ADD COLUMN     "capturePoint" geography(Point, 4326);


-- ---------------------------------------------------------------------------
-- PostGIS location points
--
-- `sitePoint` and `capturePoint` are declared in schema.prisma as
-- Unsupported("geography(Point, 4326)"), so Prisma creates the columns but
-- cannot query them. Distance checks use $queryRaw with ST_Distance.
-- ---------------------------------------------------------------------------

-- Backfill the geography points from the latitude/longitude columns.
UPDATE "Project"
SET "sitePoint" = ST_SetSRID(ST_MakePoint("siteLng", "siteLat"), 4326)::geography
WHERE "sitePoint" IS NULL;

UPDATE "ProgressReport"
SET "capturePoint" = ST_SetSRID(ST_MakePoint("captureLng", "captureLat"), 4326)::geography
WHERE "capturePoint" IS NULL;

-- GiST indexes make distance / bounding-box queries fast.
CREATE INDEX "Project_sitePoint_gist_idx"
  ON "Project" USING GIST ("sitePoint");

CREATE INDEX "ProgressReport_capturePoint_gist_idx"
  ON "ProgressReport" USING GIST ("capturePoint");

-- ---------------------------------------------------------------------------
-- Row-level security (second lock behind the server-side company filter)
--
-- Policies read the tenant from the `app.company_id` session setting, which a
-- request-scoped transaction sets with:
--
--   SET LOCAL app.company_id = '<company uuid>';
--
-- The API's database role must be a non-owner role for RLS to apply (owners
-- and superusers bypass RLS unless FORCE ROW LEVEL SECURITY is set). The dev
-- PostgreSQL user is the schema owner, so RLS stays dormant in local
-- development; the server must still filter every query by ctx.user.companyId.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_company_id() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.company_id', true), '')::uuid;
$$;

-- Company: a tenant can only see and change its own company row.
ALTER TABLE "Company" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "company_tenant_isolation" ON "Company"
  USING ("id" = app_company_id())
  WITH CHECK ("id" = app_company_id());

-- Every table below carries companyId directly.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_tenant_isolation" ON "User"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "Client" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "client_tenant_isolation" ON "Client"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "Invitation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "invitation_tenant_isolation" ON "Invitation"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "Project" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "project_tenant_isolation" ON "Project"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "Document" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "document_tenant_isolation" ON "Document"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "BudgetLine" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "budget_line_tenant_isolation" ON "BudgetLine"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "BudgetChange" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "budget_change_tenant_isolation" ON "BudgetChange"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "Expense" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "expense_tenant_isolation" ON "Expense"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "Stage" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "stage_tenant_isolation" ON "Stage"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "Task" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "task_tenant_isolation" ON "Task"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "ProgressReport" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "progress_report_tenant_isolation" ON "ProgressReport"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "Media" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "media_tenant_isolation" ON "Media"
  USING ("companyId" = app_company_id())
  WITH CHECK ("companyId" = app_company_id());

-- ProjectMember has no companyId; scope it through its project.
ALTER TABLE "ProjectMember" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "project_member_tenant_isolation" ON "ProjectMember"
  USING (
    EXISTS (
      SELECT 1 FROM "Project" p
      WHERE p."id" = "ProjectMember"."projectId"
        AND p."companyId" = app_company_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "Project" p
      WHERE p."id" = "ProjectMember"."projectId"
        AND p."companyId" = app_company_id()
    )
  );
