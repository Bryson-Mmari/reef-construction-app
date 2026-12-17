-- CreateEnum
CREATE TYPE "BankAccountType" AS ENUM ('BANK', 'MOBILE_MONEY', 'CASH');

-- CreateEnum
CREATE TYPE "StatementLineStatus" AS ENUM ('UNMATCHED', 'MATCHED', 'IGNORED');

-- CreateTable
CREATE TABLE "fin_bank_account" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "BankAccountType" NOT NULL DEFAULT 'BANK',
    "provider" TEXT,
    "accountNo" TEXT,
    "currencyId" TEXT,
    "glAccountId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_bank_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_bank_statement" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "periodStart" DATE,
    "periodEnd" DATE,
    "openingBalance" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "closingBalance" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "fileName" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_bank_statement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_bank_statement_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "debit" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "credit" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "matchedJournalLineId" TEXT,
    "status" "StatementLineStatus" NOT NULL DEFAULT 'UNMATCHED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_bank_statement_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fin_bank_account_companyId_idx" ON "fin_bank_account"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_bank_account_companyId_glAccountId_key" ON "fin_bank_account"("companyId", "glAccountId");

-- CreateIndex
CREATE INDEX "fin_bank_statement_companyId_bankAccountId_idx" ON "fin_bank_statement"("companyId", "bankAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_bank_statement_line_matchedJournalLineId_key" ON "fin_bank_statement_line"("matchedJournalLineId");

-- CreateIndex
CREATE INDEX "fin_bank_statement_line_companyId_statementId_idx" ON "fin_bank_statement_line"("companyId", "statementId");

-- AddForeignKey
ALTER TABLE "fin_bank_account" ADD CONSTRAINT "fin_bank_account_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_bank_account" ADD CONSTRAINT "fin_bank_account_glAccountId_fkey" FOREIGN KEY ("glAccountId") REFERENCES "fin_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_bank_statement" ADD CONSTRAINT "fin_bank_statement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_bank_statement" ADD CONSTRAINT "fin_bank_statement_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "fin_bank_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_bank_statement_line" ADD CONSTRAINT "fin_bank_statement_line_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_bank_statement_line" ADD CONSTRAINT "fin_bank_statement_line_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "fin_bank_statement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_bank_statement_line" ADD CONSTRAINT "fin_bank_statement_line_matchedJournalLineId_fkey" FOREIGN KEY ("matchedJournalLineId") REFERENCES "fin_journal_line"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security for banking tables.
ALTER TABLE "fin_bank_account" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_bank_account_tenant_isolation" ON "fin_bank_account"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "fin_bank_statement" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_bank_statement_tenant_isolation" ON "fin_bank_statement"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "fin_bank_statement_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_bank_statement_line_tenant_isolation" ON "fin_bank_statement_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
