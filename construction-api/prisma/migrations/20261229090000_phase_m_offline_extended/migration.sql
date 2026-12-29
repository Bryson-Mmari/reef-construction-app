CREATE TABLE "media_upload_session" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "contentType" TEXT,
    "sizeBytes" INTEGER NOT NULL,
    "chunkSize" INTEGER NOT NULL,
    "receivedBytes" INTEGER NOT NULL DEFAULT 0,
    "sha256" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UPLOADING',
    "storedFileKey" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "media_upload_session_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "media_upload_session_companyId_uploadedBy_idempotencyKey_key" ON "media_upload_session"("companyId", "uploadedBy", "idempotencyKey");
CREATE INDEX "media_upload_session_companyId_status_expiresAt_idx" ON "media_upload_session"("companyId", "status", "expiresAt");

ALTER TABLE "media_upload_session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "media_upload_session" FORCE ROW LEVEL SECURITY;
CREATE POLICY "media_upload_session_tenant_policy" ON "media_upload_session"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

CREATE TABLE "rpt_read_model" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "modelName" TEXT NOT NULL,
    "grainKey" TEXT NOT NULL,
    "values" JSONB NOT NULL,
    "refreshedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rpt_read_model_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "rpt_read_model_companyId_modelName_grainKey_key" ON "rpt_read_model"("companyId", "modelName", "grainKey");
CREATE INDEX "rpt_read_model_companyId_modelName_idx" ON "rpt_read_model"("companyId", "modelName");

ALTER TABLE "rpt_read_model" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rpt_read_model" FORCE ROW LEVEL SECURITY;
CREATE POLICY "rpt_read_model_tenant_policy" ON "rpt_read_model"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

CREATE OR REPLACE FUNCTION sync_capture_change() RETURNS trigger AS $$
DECLARE
  row_data JSONB;
  company_id TEXT;
  row_id TEXT;
  project_id TEXT;
  entity_type TEXT;
  delete_payload JSONB;
BEGIN
  IF TG_OP = 'DELETE' THEN
    row_data := to_jsonb(OLD);
  ELSE
    row_data := to_jsonb(NEW);
  END IF;
  company_id := row_data ->> 'companyId';
  row_id := row_data ->> 'id';
  entity_type := CASE TG_TABLE_NAME
    WHEN 'inv_warehouse' THEN 'Warehouse'
    WHEN 'inv_item' THEN 'StockItem'
    WHEN 'inv_stock_balance' THEN 'StockBalance'
    WHEN 'hr_employee' THEN 'Employee'
    WHEN 'qms_inspection' THEN 'Inspection'
    ELSE TG_TABLE_NAME
  END;
  IF TG_TABLE_NAME = 'Project' THEN
    project_id := row_id;
  ELSE
    project_id := row_data ->> 'projectId';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF TG_TABLE_NAME = 'Project' THEN
      SELECT jsonb_build_object(
        'memberIds', COALESCE(jsonb_agg(pm."userId"), '[]'::jsonb)
      ) INTO delete_payload
      FROM "ProjectMember" pm
      WHERE pm."projectId" = row_id;
    ELSE
      delete_payload := NULL;
    END IF;
  ELSE
    delete_payload := row_data;
  END IF;
  INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "projectId", "operation", "payload")
    VALUES (
      company_id,
      entity_type,
      row_id,
      project_id,
      CASE WHEN TG_OP = 'DELETE' THEN 'DELETE' ELSE 'UPSERT' END,
      delete_payload
    );
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "inv_warehouse_sync_change" AFTER INSERT OR UPDATE OR DELETE ON "inv_warehouse"
  FOR EACH ROW EXECUTE FUNCTION sync_capture_change();
CREATE TRIGGER "inv_item_sync_change" AFTER INSERT OR UPDATE OR DELETE ON "inv_item"
  FOR EACH ROW EXECUTE FUNCTION sync_capture_change();
CREATE TRIGGER "inv_stock_balance_sync_change" AFTER INSERT OR UPDATE OR DELETE ON "inv_stock_balance"
  FOR EACH ROW EXECUTE FUNCTION sync_capture_change();
CREATE TRIGGER "hr_employee_sync_change" AFTER INSERT OR UPDATE OR DELETE ON "hr_employee"
  FOR EACH ROW EXECUTE FUNCTION sync_capture_change();
CREATE TRIGGER "qms_inspection_sync_change" AFTER INSERT OR UPDATE OR DELETE ON "qms_inspection"
  FOR EACH ROW EXECUTE FUNCTION sync_capture_change();

INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "projectId", "operation", "payload")
  SELECT "companyId", 'Warehouse', "id", "projectId", 'UPSERT', to_jsonb(w) FROM "inv_warehouse" w;
INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "projectId", "operation", "payload")
  SELECT "companyId", 'StockItem', "id", NULL, 'UPSERT', to_jsonb(i) FROM "inv_item" i;
INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "projectId", "operation", "payload")
  SELECT "companyId", 'StockBalance', "id", NULL, 'UPSERT', to_jsonb(b) FROM "inv_stock_balance" b;
INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "projectId", "operation", "payload")
  SELECT "companyId", 'Employee', "id", NULL, 'UPSERT', to_jsonb(e) - 'basicSalary' - 'hourlyRate' FROM "hr_employee" e;
INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "projectId", "operation", "payload")
  SELECT "companyId", 'Inspection', "id", "projectId", 'UPSERT', to_jsonb(q) FROM "qms_inspection" q;
