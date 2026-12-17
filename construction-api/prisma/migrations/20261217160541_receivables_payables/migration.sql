-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'POSTED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK', 'MOBILE_MONEY', 'OTHER');

-- CreateTable
CREATE TABLE "fin_customer_invoice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "clientId" TEXT NOT NULL,
    "projectId" TEXT,
    "number" TEXT NOT NULL,
    "description" TEXT,
    "invoiceDate" DATE NOT NULL,
    "dueDate" DATE,
    "currencyId" TEXT,
    "exchangeRate" DECIMAL(19,8) NOT NULL DEFAULT 1,
    "subtotal" DECIMAL(19,4) NOT NULL,
    "taxAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "retentionAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "advanceRecovery" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "total" DECIMAL(19,4) NOT NULL,
    "paidAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "journalEntryId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_customer_invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_customer_invoice_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "unitPrice" DECIMAL(19,4) NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,

    CONSTRAINT "fin_customer_invoice_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_receipt" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "cashAccountId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'BANK',
    "reference" TEXT,
    "journalEntryId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_supplier_invoice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "legalEntityId" TEXT,
    "supplierId" TEXT NOT NULL,
    "projectId" TEXT,
    "number" TEXT NOT NULL,
    "internalNumber" TEXT NOT NULL,
    "description" TEXT,
    "invoiceDate" DATE NOT NULL,
    "dueDate" DATE,
    "currencyId" TEXT,
    "exchangeRate" DECIMAL(19,8) NOT NULL DEFAULT 1,
    "subtotal" DECIMAL(19,4) NOT NULL,
    "taxAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "total" DECIMAL(19,4) NOT NULL,
    "paidAmount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "journalEntryId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_supplier_invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_supplier_invoice_line" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(20,6) NOT NULL,
    "unitPrice" DECIMAL(19,4) NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,

    CONSTRAINT "fin_supplier_invoice_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_supplier_payment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "cashAccountId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'BANK',
    "reference" TEXT,
    "journalEntryId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_supplier_payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fin_customer_invoice_companyId_status_idx" ON "fin_customer_invoice"("companyId", "status");

-- CreateIndex
CREATE INDEX "fin_customer_invoice_companyId_clientId_idx" ON "fin_customer_invoice"("companyId", "clientId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_customer_invoice_companyId_number_key" ON "fin_customer_invoice"("companyId", "number");

-- CreateIndex
CREATE INDEX "fin_customer_invoice_line_invoiceId_idx" ON "fin_customer_invoice_line"("invoiceId");

-- CreateIndex
CREATE INDEX "fin_receipt_companyId_clientId_idx" ON "fin_receipt"("companyId", "clientId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_receipt_companyId_number_key" ON "fin_receipt"("companyId", "number");

-- CreateIndex
CREATE INDEX "fin_supplier_invoice_companyId_status_idx" ON "fin_supplier_invoice"("companyId", "status");

-- CreateIndex
CREATE INDEX "fin_supplier_invoice_companyId_supplierId_idx" ON "fin_supplier_invoice"("companyId", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_supplier_invoice_companyId_internalNumber_key" ON "fin_supplier_invoice"("companyId", "internalNumber");

-- CreateIndex
CREATE INDEX "fin_supplier_invoice_line_invoiceId_idx" ON "fin_supplier_invoice_line"("invoiceId");

-- CreateIndex
CREATE INDEX "fin_supplier_payment_companyId_supplierId_idx" ON "fin_supplier_payment"("companyId", "supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_supplier_payment_companyId_number_key" ON "fin_supplier_payment"("companyId", "number");

-- AddForeignKey
ALTER TABLE "fin_customer_invoice" ADD CONSTRAINT "fin_customer_invoice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_customer_invoice" ADD CONSTRAINT "fin_customer_invoice_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_customer_invoice" ADD CONSTRAINT "fin_customer_invoice_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_customer_invoice" ADD CONSTRAINT "fin_customer_invoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_customer_invoice_line" ADD CONSTRAINT "fin_customer_invoice_line_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "fin_customer_invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_customer_invoice_line" ADD CONSTRAINT "fin_customer_invoice_line_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "fin_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_receipt" ADD CONSTRAINT "fin_receipt_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_receipt" ADD CONSTRAINT "fin_receipt_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_receipt" ADD CONSTRAINT "fin_receipt_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "fin_customer_invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_receipt" ADD CONSTRAINT "fin_receipt_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_invoice" ADD CONSTRAINT "fin_supplier_invoice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_invoice" ADD CONSTRAINT "fin_supplier_invoice_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_invoice" ADD CONSTRAINT "fin_supplier_invoice_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_invoice" ADD CONSTRAINT "fin_supplier_invoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_invoice_line" ADD CONSTRAINT "fin_supplier_invoice_line_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "fin_supplier_invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_invoice_line" ADD CONSTRAINT "fin_supplier_invoice_line_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "fin_account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_payment" ADD CONSTRAINT "fin_supplier_payment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_payment" ADD CONSTRAINT "fin_supplier_payment_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_payment" ADD CONSTRAINT "fin_supplier_payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "fin_supplier_invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fin_supplier_payment" ADD CONSTRAINT "fin_supplier_payment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security for the receivables and payables tables.
ALTER TABLE "fin_customer_invoice" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_customer_invoice_tenant_isolation" ON "fin_customer_invoice"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "fin_customer_invoice_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_customer_invoice_line_tenant_isolation" ON "fin_customer_invoice_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "fin_receipt" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_receipt_tenant_isolation" ON "fin_receipt"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "fin_supplier_invoice" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_supplier_invoice_tenant_isolation" ON "fin_supplier_invoice"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "fin_supplier_invoice_line" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_supplier_invoice_line_tenant_isolation" ON "fin_supplier_invoice_line"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
ALTER TABLE "fin_supplier_payment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fin_supplier_payment_tenant_isolation" ON "fin_supplier_payment"
  USING ("companyId" = app_company_id()) WITH CHECK ("companyId" = app_company_id());
