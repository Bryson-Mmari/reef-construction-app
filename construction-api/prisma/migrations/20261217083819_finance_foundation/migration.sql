-- CreateEnum
CREATE TYPE "AccountingPeriodStatus" AS ENUM ('OPEN', 'CLOSED', 'LOCKED');

-- CreateTable
CREATE TABLE "fin_currency" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT,
    "decimals" INTEGER NOT NULL DEFAULT 2,
    "isBase" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_currency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_exchange_rate" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fromCurrencyId" TEXT NOT NULL,
    "toCurrencyId" TEXT NOT NULL,
    "rate" DECIMAL(19,8) NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "source" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_exchange_rate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_fiscal_year" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_fiscal_year_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_accounting_period" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fiscalYearId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "status" "AccountingPeriodStatus" NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,

    CONSTRAINT "fin_accounting_period_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_sequence" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "year" INTEGER NOT NULL DEFAULT 0,
    "prefix" TEXT NOT NULL,
    "padding" INTEGER NOT NULL DEFAULT 4,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_sequence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fin_currency_companyId_idx" ON "fin_currency"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_currency_companyId_code_key" ON "fin_currency"("companyId", "code");

-- CreateIndex
CREATE INDEX "fin_exchange_rate_companyId_effectiveDate_idx" ON "fin_exchange_rate"("companyId", "effectiveDate");

-- CreateIndex
CREATE UNIQUE INDEX "fin_exchange_rate_companyId_fromCurrencyId_toCurrencyId_eff_key" ON "fin_exchange_rate"("companyId", "fromCurrencyId", "toCurrencyId", "effectiveDate");

-- CreateIndex
CREATE INDEX "fin_fiscal_year_companyId_idx" ON "fin_fiscal_year"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_fiscal_year_companyId_name_key" ON "fin_fiscal_year"("companyId", "name");

-- CreateIndex
CREATE INDEX "fin_accounting_period_companyId_status_idx" ON "fin_accounting_period"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "fin_accounting_period_fiscalYearId_number_key" ON "fin_accounting_period"("fiscalYearId", "number");

-- CreateIndex
CREATE INDEX "org_sequence_companyId_idx" ON "org_sequence"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "org_sequence_companyId_key_year_key" ON "org_sequence"("companyId", "key", "year");

-- AddForeignKey
ALTER TABLE "fin_currency" ADD CONSTRAINT "fin_currency_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_exchange_rate" ADD CONSTRAINT "fin_exchange_rate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_exchange_rate" ADD CONSTRAINT "fin_exchange_rate_fromCurrencyId_fkey" FOREIGN KEY ("fromCurrencyId") REFERENCES "fin_currency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_exchange_rate" ADD CONSTRAINT "fin_exchange_rate_toCurrencyId_fkey" FOREIGN KEY ("toCurrencyId") REFERENCES "fin_currency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_fiscal_year" ADD CONSTRAINT "fin_fiscal_year_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_accounting_period" ADD CONSTRAINT "fin_accounting_period_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_accounting_period" ADD CONSTRAINT "fin_accounting_period_fiscalYearId_fkey" FOREIGN KEY ("fiscalYearId") REFERENCES "fin_fiscal_year"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_sequence" ADD CONSTRAINT "org_sequence_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Backfill: every company starts with its base currency.
-- ---------------------------------------------------------------------------
INSERT INTO "fin_currency" ("id", "companyId", "code", "name", "decimals", "isBase")
SELECT gen_random_uuid()::text, c."id", COALESCE(NULLIF(c."currency", ''), 'TZS'),
       COALESCE(NULLIF(c."currency", ''), 'TZS'), 2, true
FROM "Company" c;

-- ---------------------------------------------------------------------------
-- Row-level security for the finance foundation tables.
-- ---------------------------------------------------------------------------
ALTER TABLE "fin_currency" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_currency_tenant_isolation" ON "fin_currency"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "fin_exchange_rate" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_exchange_rate_tenant_isolation" ON "fin_exchange_rate"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "fin_fiscal_year" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_fiscal_year_tenant_isolation" ON "fin_fiscal_year"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "fin_accounting_period" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_accounting_period_tenant_isolation" ON "fin_accounting_period"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());

ALTER TABLE "org_sequence" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_sequence_tenant_isolation" ON "org_sequence"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
