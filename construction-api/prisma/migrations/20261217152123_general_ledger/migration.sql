-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "NormalBalance" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "JournalStatus" AS ENUM ('DRAFT', 'POSTED', 'REVERSED');

-- CreateTable
CREATE TABLE "fin_account" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "parentId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AccountType" NOT NULL,
    "normalBalance" "NormalBalance" NOT NULL,
    "isControl" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_journal_entry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "periodId" TEXT NOT NULL,
    "currencyId" TEXT,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "status" "JournalStatus" NOT NULL DEFAULT 'DRAFT',
    "exchangeRate" DECIMAL(19,8) NOT NULL DEFAULT 1,
    "totalDebit" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "totalCredit" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "postedAt" TIMESTAMP(3),
    "postedById" TEXT,
    "reversalOfId" TEXT,
    "reversedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "projectId" TEXT,

    CONSTRAINT "fin_journal_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_journal_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "projectId" TEXT,
    "debit" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "credit" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "amountCurrency" DECIMAL(19,4),
    "currencyId" TEXT,
    "description" TEXT,
    "partyType" TEXT,
    "partyId" TEXT,

    CONSTRAINT "fin_journal_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_journal_source" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,

    CONSTRAINT "fin_journal_source_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fin_account_companyId_type_idx" ON "fin_account"("companyId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "fin_account_companyId_code_key" ON "fin_account"("companyId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "fin_journal_entry_reversalOfId_key" ON "fin_journal_entry"("reversalOfId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_journal_entry_reversedById_key" ON "fin_journal_entry"("reversedById");

-- CreateIndex
CREATE INDEX "fin_journal_entry_companyId_periodId_date_idx" ON "fin_journal_entry"("companyId", "periodId", "date");

-- CreateIndex
CREATE INDEX "fin_journal_entry_companyId_sourceType_sourceId_idx" ON "fin_journal_entry"("companyId", "sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_journal_entry_companyId_number_key" ON "fin_journal_entry"("companyId", "number");

-- CreateIndex
CREATE INDEX "fin_journal_line_accountId_entryId_idx" ON "fin_journal_line"("accountId", "entryId");

-- CreateIndex
CREATE INDEX "fin_journal_line_companyId_projectId_idx" ON "fin_journal_line"("companyId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_journal_source_entryId_key" ON "fin_journal_source"("entryId");

-- CreateIndex
CREATE INDEX "fin_journal_source_companyId_idx" ON "fin_journal_source"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_journal_source_sourceType_sourceId_key" ON "fin_journal_source"("sourceType", "sourceId");

-- AddForeignKey
ALTER TABLE "fin_account" ADD CONSTRAINT "fin_account_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_account" ADD CONSTRAINT "fin_account_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "fin_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_entry" ADD CONSTRAINT "fin_journal_entry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_entry" ADD CONSTRAINT "fin_journal_entry_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "fin_accounting_period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_entry" ADD CONSTRAINT "fin_journal_entry_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "fin_journal_entry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_entry" ADD CONSTRAINT "fin_journal_entry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_line" ADD CONSTRAINT "fin_journal_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_line" ADD CONSTRAINT "fin_journal_line_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "fin_journal_entry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_line" ADD CONSTRAINT "fin_journal_line_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "fin_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_line" ADD CONSTRAINT "fin_journal_line_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_source" ADD CONSTRAINT "fin_journal_source_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_journal_source" ADD CONSTRAINT "fin_journal_source_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "fin_journal_entry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
ALTER TABLE "fin_account" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_account_tenant_isolation" ON "fin_account"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "fin_journal_entry" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_journal_entry_tenant_isolation" ON "fin_journal_entry"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "fin_journal_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_journal_line_tenant_isolation" ON "fin_journal_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "fin_journal_source" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_journal_source_tenant_isolation" ON "fin_journal_source"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

-- ---------------------------------------------------------------------------
-- Ledger integrity
-- ---------------------------------------------------------------------------

-- A posted entry is read-only except for the POSTED -> REVERSED link.
CREATE OR REPLACE FUNCTION fin_journal_entry_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status::text IN ('POSTED', 'REVERSED') THEN
      RAISE EXCEPTION 'Posted journal entries cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM "fin_accounting_period" p
      WHERE p.id = NEW."periodId" AND p.status::text = 'OPEN'
        AND NEW.date BETWEEN p."startDate" AND p."endDate";
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Accounting period is not open for this date';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status::text IN ('POSTED', 'REVERSED') THEN
    IF NOT (
      OLD.status::text = 'POSTED'
      AND NEW.status::text = 'REVERSED'
      AND NEW."reversedById" IS NOT NULL
      AND NEW."totalDebit" = OLD."totalDebit"
      AND NEW."totalCredit" = OLD."totalCredit"
    ) THEN
      RAISE EXCEPTION 'Posted journal entries cannot be changed';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status::text = 'POSTED' THEN
    PERFORM 1 FROM "fin_accounting_period" p
      WHERE p.id = NEW."periodId" AND p.status::text = 'OPEN';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Accounting period is not open';
    END IF;
  END IF;

  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER fin_journal_entry_guard
BEFORE INSERT OR UPDATE OR DELETE ON "fin_journal_entry"
FOR EACH ROW EXECUTE FUNCTION fin_journal_entry_guard();

-- Lines of a posted entry are frozen.
CREATE OR REPLACE FUNCTION fin_journal_line_guard() RETURNS trigger AS $$
DECLARE st text; eid text;
BEGIN
  eid := COALESCE(OLD."entryId", NEW."entryId");
  SELECT status::text INTO st FROM "fin_journal_entry" WHERE id = eid;
  IF st IN ('POSTED', 'REVERSED') THEN
    RAISE EXCEPTION 'Lines of a posted journal entry cannot be changed';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$ LANGUAGE plpgsql;

CREATE TRIGGER fin_journal_line_guard
BEFORE UPDATE OR DELETE ON "fin_journal_line"
FOR EACH ROW EXECUTE FUNCTION fin_journal_line_guard();

-- Debits must equal credits for each entry, checked at commit.
CREATE OR REPLACE FUNCTION fin_journal_balanced() RETURNS trigger AS $$
DECLARE d numeric; c numeric;
BEGIN
  SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0)
    INTO d, c FROM "fin_journal_line" WHERE "entryId" = NEW."entryId";
  IF d <> c THEN
    RAISE EXCEPTION 'Journal entry % is not balanced', NEW."entryId";
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER fin_journal_line_balanced
AFTER INSERT OR UPDATE ON "fin_journal_line"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION fin_journal_balanced();

-- One line is either a debit or a credit.
ALTER TABLE "fin_journal_line"
  ADD CONSTRAINT fin_journal_line_one_side
  CHECK (debit >= 0 AND credit >= 0 AND (debit = 0) <> (credit = 0));
