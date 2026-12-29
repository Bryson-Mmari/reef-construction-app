ALTER TABLE "sync_change" ADD COLUMN "projectId" TEXT;

UPDATE "sync_change" SET "projectId" = "entityId" WHERE "entityType" = 'Project';
UPDATE "sync_change" SET "projectId" = "payload"->>'projectId'
  WHERE "entityType" IN ('Stage', 'Task') AND "payload" IS NOT NULL;

CREATE INDEX "sync_change_companyId_projectId_sequence_idx"
  ON "sync_change"("companyId", "projectId", "sequence");

CREATE OR REPLACE FUNCTION sync_capture_change() RETURNS trigger AS $$
DECLARE
  row_data JSONB;
  company_id TEXT;
  row_id TEXT;
  project_id TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    row_data := to_jsonb(OLD);
  ELSE
    row_data := to_jsonb(NEW);
  END IF;
  company_id := row_data ->> 'companyId';
  row_id := row_data ->> 'id';
  IF TG_TABLE_NAME = 'Project' THEN
    project_id := row_id;
  ELSE
    project_id := row_data ->> 'projectId';
  END IF;
  INSERT INTO "sync_change" ("companyId", "entityType", "entityId", "projectId", "operation", "payload")
    VALUES (company_id, TG_TABLE_NAME, row_id, project_id, CASE WHEN TG_OP = 'DELETE' THEN 'DELETE' ELSE 'UPSERT' END,
            CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE row_data END);
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$ LANGUAGE plpgsql;
