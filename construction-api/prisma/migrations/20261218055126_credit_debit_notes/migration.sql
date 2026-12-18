-- CreateTable
CREATE TABLE "fin_credit_note" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "currencyId" TEXT,
    "amount" DECIMAL(19,4) NOT NULL,
    "taxAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "total" DECIMAL(19,4) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "journalEntryId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_credit_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_debit_note" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "currencyId" TEXT,
    "amount" DECIMAL(19,4) NOT NULL,
    "taxAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "total" DECIMAL(19,4) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "journalEntryId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_debit_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fin_credit_note_companyId_status_idx" ON "fin_credit_note"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "fin_credit_note_companyId_number_key" ON "fin_credit_note"("companyId", "number");

-- CreateIndex
CREATE INDEX "fin_debit_note_companyId_status_idx" ON "fin_debit_note"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "fin_debit_note_companyId_number_key" ON "fin_debit_note"("companyId", "number");

-- AddForeignKey
ALTER TABLE "fin_credit_note" ADD CONSTRAINT "fin_credit_note_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_credit_note" ADD CONSTRAINT "fin_credit_note_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_credit_note" ADD CONSTRAINT "fin_credit_note_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "fin_customer_invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_credit_note" ADD CONSTRAINT "fin_credit_note_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_debit_note" ADD CONSTRAINT "fin_debit_note_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_debit_note" ADD CONSTRAINT "fin_debit_note_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_debit_note" ADD CONSTRAINT "fin_debit_note_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "fin_supplier_invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_debit_note" ADD CONSTRAINT "fin_debit_note_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for credit and debit notes.
ALTER TABLE "fin_credit_note" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_credit_note_tenant_isolation" ON "fin_credit_note"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "fin_debit_note" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_debit_note_tenant_isolation" ON "fin_debit_note"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
