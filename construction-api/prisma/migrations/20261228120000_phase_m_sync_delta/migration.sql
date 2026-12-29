CREATE TABLE "sync_change" (
    "sequence" BIGSERIAL NOT NULL,
    "companyId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sync_change_pkey" PRIMARY KEY ("sequence"),
    CONSTRAINT "sync_change_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "sync_device" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "deviceName" TEXT,
    "appVersion" TEXT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSequence" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sync_device_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "sync_device_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "sync_device_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "sync_device_userId_deviceId_key" ON "sync_device"("userId", "deviceId");
CREATE INDEX "sync_change_companyId_sequence_idx" ON "sync_change"("companyId", "sequence");
CREATE INDEX "sync_change_companyId_entityType_entityId_idx" ON "sync_change"("companyId", "entityType", "entityId");
CREATE INDEX "sync_device_companyId_lastSeenAt_idx" ON "sync_device"("companyId", "lastSeenAt");

ALTER TABLE "sync_change" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sync_change" FORCE ROW LEVEL SECURITY;
CREATE POLICY "sync_change_tenant_policy" ON "sync_change"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "sync_device" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sync_device" FORCE ROW LEVEL SECURITY;
CREATE POLICY "sync_device_tenant_policy" ON "sync_device"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

-- Seed a resumable initial snapshot into the same ordered delta stream.
INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "operation", "payload")
  SELECT "companyId", 'Project', "id", 'UPSERT', to_jsonb(p) FROM "Project" p;
INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "operation", "payload")
  SELECT "companyId", 'Stage', "id", 'UPSERT', to_jsonb(s) FROM "Stage" s;
INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "operation", "payload")
  SELECT "companyId", 'Task', "id", 'UPSERT', to_jsonb(t) FROM "Task" t;

CREATE OR REPLACE FUNCTION sync_capture_change() RETURNS trigger AS $$
DECLARE
  row_data JSONB;
  company_id TEXT;
  row_id TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    row_data := to_jsonb(OLD);
  ELSE
    row_data := to_jsonb(NEW);
  END IF;
  company_id := row_data ->> 'companyId';
  row_id := row_data ->> 'id';
  INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "operation", "payload")
    VALUES (company_id, TG_TABLE_NAME, row_id, CASE WHEN TG_OP = 'DELETE' THEN 'DELETE' ELSE 'UPSERT' END,
            CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE row_data END);
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Project_sync_change" AFTER INSERT OR UPDATE OR DELETE ON "Project"
  FOR EACH ROW EXECUTE FUNCTION sync_capture_change();
CREATE TRIGGER "Stage_sync_change" AFTER INSERT OR UPDATE OR DELETE ON "Stage"
  FOR EACH ROW EXECUTE FUNCTION sync_capture_change();
CREATE TRIGGER "Task_sync_change" AFTER INSERT OR UPDATE OR DELETE ON "Task"
  FOR EACH ROW EXECUTE FUNCTION sync_capture_change();
