import { Context } from '../../context.js';
import { authResolvers } from './auth.js';
import { healthResolvers } from './health.js';
import {
  projectResolvers,
  projectMutations,
  projectFields,
} from './projects.js';
import { clientResolvers } from './clients.js';
import { budgetResolvers } from './budget.js';
import { expenseResolvers } from './expenses.js';
import { documentResolvers } from './documents.js';
import { stageResolvers } from './stages.js';
import { reportResolvers, reportQueries } from './reports.js';
import { notificationResolvers } from './notifications.js';
import { superAdminResolvers } from './superAdmin.js';
import { overviewResolvers } from './overview.js';
import { teamResolvers } from './team.js';
import { organizationResolvers } from './organization.js';
import { approvalResolvers } from './approvals.js';
import { financeSettingsResolvers } from './financeSettings.js';
import { taxResolvers } from './tax.js';
import { iamResolvers } from './iam.js';
import { financeResolvers } from './finance.js';
import { invoiceResolvers } from './invoices.js';
import { bankingResolvers } from './banking.js';
import { noteResolvers } from './notes.js';
import { crmResolvers } from './crm.js';
import { quotationResolvers } from './quotations.js';
import { contractResolvers } from './contracts.js';
import { scheduleResolvers } from './schedule.js';
import { boqResolvers } from './boq.js';
import { costControlResolvers } from './costControl.js';
import { inventoryResolvers } from './inventory.js';
import { procurementResolvers } from './procurement.js';
import { goodsReceivedResolvers } from './goodsReceived.js';
import { workforceResolvers } from './workforce.js';
import { subcontractResolvers } from './subcontracts.js';
import { equipmentResolvers } from './equipment.js';
import { siteReportResolvers } from './siteReports.js';
import { payrollResolvers } from './payroll.js';
import { qualityResolvers } from './quality.js';
import { hseResolvers } from './hse.js';
import { collaborationResolvers } from './collaboration.js';
import { complianceResolvers } from './compliance.js';
import { reportingResolvers } from './reporting.js';

export const resolvers = {
  Query: {
    ...healthResolvers.Query,
    ...projectResolvers.Query,
    ...clientResolvers.Query,
    ...budgetResolvers.Query,
    ...expenseResolvers.Query,
    ...documentResolvers.Query,
    ...stageResolvers.Query,
    ...reportQueries.Query,
    ...notificationResolvers.Query,
    ...authResolvers.Query,
    ...superAdminResolvers.Query,
    ...overviewResolvers.Query,
    ...teamResolvers.Query,
    ...organizationResolvers.Query,
    ...approvalResolvers.Query,
    ...financeSettingsResolvers.Query,
    ...taxResolvers.Query,
    ...iamResolvers.Query,
    ...financeResolvers.Query,
    ...invoiceResolvers.Query,
    ...bankingResolvers.Query,
    ...noteResolvers.Query,
    ...crmResolvers.Query,
    ...quotationResolvers.Query,
    ...contractResolvers.Query,
    ...scheduleResolvers.Query,
    ...boqResolvers.Query,
    ...costControlResolvers.Query,
    ...inventoryResolvers.Query,
    ...procurementResolvers.Query,
    ...goodsReceivedResolvers.Query,
    ...workforceResolvers.Query,
    ...subcontractResolvers.Query,
    ...equipmentResolvers.Query,
    ...siteReportResolvers.Query,
    ...payrollResolvers.Query,
    ...qualityResolvers.Query,
    ...hseResolvers.Query,
    ...collaborationResolvers.Query,
    ...complianceResolvers.Query,
    ...reportingResolvers.Query,
    me: async (_: unknown, __: unknown, ctx: Context) => {
      if (!ctx.user) return null;
      return ctx.prisma.user.findFirst({
        where: { id: ctx.user.userId, companyId: ctx.user.companyId },
      });
    },
  },
  Mutation: {
    ...overviewResolvers.Mutation,
    ...reportingResolvers.Mutation,
    ...authResolvers.Mutation,
    ...projectMutations,
    ...clientResolvers.Mutation,
    ...budgetResolvers.Mutation,
    ...expenseResolvers.Mutation,
    ...documentResolvers.Mutation,
    ...stageResolvers.Mutation,
    ...reportResolvers.Mutation,
    ...notificationResolvers.Mutation,
    ...superAdminResolvers.Mutation,
    ...teamResolvers.Mutation,
    ...organizationResolvers.Mutation,
    ...approvalResolvers.Mutation,
    ...financeSettingsResolvers.Mutation,
    ...taxResolvers.Mutation,
    ...iamResolvers.Mutation,
    ...financeResolvers.Mutation,
    ...invoiceResolvers.Mutation,
    ...bankingResolvers.Mutation,
    ...noteResolvers.Mutation,
    ...crmResolvers.Mutation,
    ...quotationResolvers.Mutation,
    ...contractResolvers.Mutation,
    ...scheduleResolvers.Mutation,
    ...boqResolvers.Mutation,
    ...costControlResolvers.Mutation,
    ...inventoryResolvers.Mutation,
    ...procurementResolvers.Mutation,
    ...goodsReceivedResolvers.Mutation,
    ...workforceResolvers.Mutation,
    ...subcontractResolvers.Mutation,
    ...equipmentResolvers.Mutation,
    ...siteReportResolvers.Mutation,
    ...payrollResolvers.Mutation,
    ...qualityResolvers.Mutation,
    ...hseResolvers.Mutation,
    ...collaborationResolvers.Mutation,
    ...complianceResolvers.Mutation,
  },
  Project: projectFields.Project,
  ComplianceRule: complianceResolvers.ComplianceRule,
  ComplianceRuleVersion: complianceResolvers.ComplianceRuleVersion,
  ComplianceEvidence: complianceResolvers.ComplianceEvidence,
  Client: clientResolvers.Client,
  Stage: stageResolvers.Stage,
  Task: stageResolvers.Task,
  ProgressReport: reportQueries.ProgressReport,
  Document: documentResolvers.Document,
  DocumentVersion: documentResolvers.DocumentVersion,
  DocumentApproval: documentResolvers.DocumentApproval,
  DocumentSignature: documentResolvers.DocumentSignature,
  Branch: organizationResolvers.Branch,
  Department: organizationResolvers.Department,
  CostCenter: organizationResolvers.CostCenter,
  LegalEntity: organizationResolvers.LegalEntity,
  User: authResolvers.User,
  ExchangeRate: financeSettingsResolvers.ExchangeRate,
  FiscalYear: financeSettingsResolvers.FiscalYear,
  AccountingPeriod: financeSettingsResolvers.AccountingPeriod,
  TaxRulePack: taxResolvers.TaxRulePack,
  TaxCodeVersion: taxResolvers.TaxCodeVersion,
  TaxProfile: taxResolvers.TaxProfile,
  TaxRegistration: taxResolvers.TaxRegistration,
  IamRole: iamResolvers.IamRole,
  IamRoleAssignment: iamResolvers.IamRoleAssignment,
  Account: financeResolvers.Account,
  JournalEntry: financeResolvers.JournalEntry,
  JournalLine: financeResolvers.JournalLine,
  CustomerInvoice: invoiceResolvers.CustomerInvoice,
  CustomerInvoiceLine: invoiceResolvers.CustomerInvoiceLine,
  SupplierInvoice: invoiceResolvers.SupplierInvoice,
  SupplierInvoiceLine: invoiceResolvers.SupplierInvoiceLine,
  Receipt: invoiceResolvers.Receipt,
  SupplierPayment: invoiceResolvers.SupplierPayment,
  BankAccount: bankingResolvers.BankAccount,
  BankStatementLine: bankingResolvers.BankStatementLine,
  CreditNote: noteResolvers.CreditNote,
  DebitNote: noteResolvers.DebitNote,
  CrmLead: crmResolvers.CrmLead,
  CrmOpportunity: crmResolvers.CrmOpportunity,
  CrmActivity: crmResolvers.CrmActivity,
  CrmQuotation: quotationResolvers.CrmQuotation,
  CrmQuotationLine: quotationResolvers.CrmQuotationLine,
  Contract: contractResolvers.Contract,
  ContractVariation: contractResolvers.ContractVariation,
  ContractCertificate: contractResolvers.ContractCertificate,
  ContractCertificateLine: contractResolvers.ContractCertificateLine,
  ProjectMilestone: scheduleResolvers.ProjectMilestone,
  ProjectWbsNode: scheduleResolvers.ProjectWbsNode,
  ProjectActivity: scheduleResolvers.ProjectActivity,
  ProjectActivityDependency: scheduleResolvers.ProjectActivityDependency,
  Boq: boqResolvers.Boq,
  BoqSection: boqResolvers.BoqSection,
  BoqItem: boqResolvers.BoqItem,
  CostCode: costControlResolvers.CostCode,
  CostCommitment: costControlResolvers.CostCommitment,
  CostForecast: costControlResolvers.CostForecast,
  MaterialCategory: inventoryResolvers.MaterialCategory,
  Warehouse: inventoryResolvers.Warehouse,
  StockItem: inventoryResolvers.StockItem,
  StockBalance: inventoryResolvers.StockBalance,
  StockMovement: inventoryResolvers.StockMovement,
  PurchaseRequisition: procurementResolvers.PurchaseRequisition,
  PurchaseRequisitionLine: procurementResolvers.PurchaseRequisitionLine,
  PurchaseOrder: procurementResolvers.PurchaseOrder,
  PurchaseOrderLine: procurementResolvers.PurchaseOrderLine,
  GoodsReceivedNote: goodsReceivedResolvers.GoodsReceivedNote,
  GoodsReceivedNoteLine: goodsReceivedResolvers.GoodsReceivedNoteLine,
  Employee: workforceResolvers.Employee,
  Attendance: workforceResolvers.Attendance,
  Timesheet: workforceResolvers.Timesheet,
  TimesheetLine: workforceResolvers.TimesheetLine,
  SubcontractAgreement: subcontractResolvers.SubcontractAgreement,
  SubWorkPackage: subcontractResolvers.SubWorkPackage,
  SubValuation: subcontractResolvers.SubValuation,
  SubValuationLine: subcontractResolvers.SubValuationLine,
  Equipment: equipmentResolvers.Equipment,
  EquipmentAllocation: equipmentResolvers.EquipmentAllocation,
  EquipmentUsageLog: equipmentResolvers.EquipmentUsageLog,
  EquipmentMaintenance: equipmentResolvers.EquipmentMaintenance,
  SiteDailyReport: siteReportResolvers.SiteDailyReport,
  SiteDailyReportLine: siteReportResolvers.SiteDailyReportLine,
  PayrollRun: payrollResolvers.PayrollRun,
  Payslip: payrollResolvers.Payslip,
  QmsChecklist: qualityResolvers.QmsChecklist,
  QmsInspection: qualityResolvers.QmsInspection,
  QmsNcr: qualityResolvers.QmsNcr,
  CorrectiveAction: qualityResolvers.CorrectiveAction,
  HseRiskAssessment: hseResolvers.HseRiskAssessment,
  HseToolboxTalk: hseResolvers.HseToolboxTalk,
  HseToolboxAttendance: hseResolvers.HseToolboxAttendance,
  HseIncident: hseResolvers.HseIncident,
  HseSafetyInspection: hseResolvers.HseSafetyInspection,
  HsePpeIssue: hseResolvers.HsePpeIssue,
  HseEnvironmentReading: hseResolvers.HseEnvironmentReading,
  Comment: collaborationResolvers.Comment,
  ActivityEntry: collaborationResolvers.ActivityEntry,
};
