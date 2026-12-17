// A starting chart of accounts for a construction business. Companies can
// add or rename accounts; these codes are never deleted once used.
const CHART: {
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  normalBalance: 'DEBIT' | 'CREDIT';
  isControl?: boolean;
}[] = [
  { code: '1000', name: 'Cash on hand', type: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { code: '1010', name: 'Bank', type: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { code: '1020', name: 'Mobile money', type: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { code: '1100', name: 'Accounts receivable', type: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { code: '1200', name: 'Inventory', type: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { code: '1300', name: 'Work in progress', type: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { code: '1400', name: 'Retention receivable', type: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { code: '1500', name: 'Advance to suppliers', type: 'ASSET', normalBalance: 'DEBIT' },
  { code: '2000', name: 'Accounts payable', type: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { code: '2100', name: 'VAT output', type: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { code: '2110', name: 'VAT input', type: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { code: '2200', name: 'Retention payable', type: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { code: '2300', name: 'Advance from customers', type: 'LIABILITY', normalBalance: 'CREDIT' },
  { code: '2400', name: 'Payroll payable', type: 'LIABILITY', normalBalance: 'CREDIT' },
  { code: '2500', name: 'Statutory liabilities', type: 'LIABILITY', normalBalance: 'CREDIT' },
  { code: '3000', name: 'Owner equity', type: 'EQUITY', normalBalance: 'CREDIT' },
  { code: '3100', name: 'Retained earnings', type: 'EQUITY', normalBalance: 'CREDIT' },
  { code: '4000', name: 'Contract revenue', type: 'REVENUE', normalBalance: 'CREDIT' },
  { code: '5000', name: 'Direct project costs', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5100', name: 'Materials', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5200', name: 'Labour', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5300', name: 'Subcontractors', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5400', name: 'Equipment', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5500', name: 'Material wastage', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '6000', name: 'Overheads', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '6100', name: 'Payroll expense', type: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '6200', name: 'Foreign exchange gain/loss', type: 'EXPENSE', normalBalance: 'DEBIT' },
];

export const ensureChart = async (db: any, companyId: string) => {
  for (const a of CHART) {
    await db.account.upsert({
      where: { companyId_code: { companyId, code: a.code } },
      update: {},
      create: {
        companyId,
        code: a.code,
        name: a.name,
        type: a.type,
        normalBalance: a.normalBalance,
        isControl: a.isControl ?? false,
      },
    });
  }
};
