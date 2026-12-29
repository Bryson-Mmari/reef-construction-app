import { GraphQLResolveInfo } from 'graphql';
import { Context } from '../../context.js';
export type Maybe<T> = T | null;
export type InputMaybe<T> = T | null;
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
};

export type Account = {
  __typename?: 'Account';
  code: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  isControl: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  normalBalance: NormalBalance;
  parent?: Maybe<Account>;
  type: AccountType;
};

export type AccountInput = {
  code: Scalars['String']['input'];
  isControl?: InputMaybe<Scalars['Boolean']['input']>;
  legalEntityId?: InputMaybe<Scalars['ID']['input']>;
  name: Scalars['String']['input'];
  normalBalance?: InputMaybe<NormalBalance>;
  parentId?: InputMaybe<Scalars['ID']['input']>;
  type: AccountType;
};

export enum AccountType {
  Asset = 'ASSET',
  Equity = 'EQUITY',
  Expense = 'EXPENSE',
  Liability = 'LIABILITY',
  Revenue = 'REVENUE'
}

export type AccountUpdateInput = {
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  isControl?: InputMaybe<Scalars['Boolean']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  parentId?: InputMaybe<Scalars['ID']['input']>;
};

export type AccountingPeriod = {
  __typename?: 'AccountingPeriod';
  endDate: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  number: Scalars['Int']['output'];
  startDate: Scalars['String']['output'];
  status: AccountingPeriodStatus;
};

export enum AccountingPeriodStatus {
  Closed = 'CLOSED',
  Locked = 'LOCKED',
  Open = 'OPEN'
}

export enum ActionStatus {
  Done = 'DONE',
  Open = 'OPEN'
}

export type ActivityDependencyInput = {
  lagDays?: InputMaybe<Scalars['Int']['input']>;
  predecessorId: Scalars['ID']['input'];
  successorId: Scalars['ID']['input'];
  type?: InputMaybe<Scalars['String']['input']>;
};

export type ActivityEntry = {
  __typename?: 'ActivityEntry';
  action: Scalars['String']['output'];
  actor?: Maybe<User>;
  after?: Maybe<Scalars['String']['output']>;
  before?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  entityId: Scalars['String']['output'];
  entityType: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  reason?: Maybe<Scalars['String']['output']>;
};

export type AddCommentInput = {
  body: Scalars['String']['input'];
  entityId: Scalars['ID']['input'];
  entityType: Scalars['String']['input'];
  mentionedUserIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  parentId?: InputMaybe<Scalars['ID']['input']>;
};

export type AdjustStockInput = {
  itemId: Scalars['ID']['input'];
  quantityDelta: Scalars['String']['input'];
  reason: Scalars['String']['input'];
  unitCost?: InputMaybe<Scalars['String']['input']>;
  warehouseId: Scalars['ID']['input'];
};

export type AgingReport = {
  __typename?: 'AgingReport';
  asOf: Scalars['String']['output'];
  rows: Array<AgingRow>;
  total: Scalars['String']['output'];
};

export type AgingRow = {
  __typename?: 'AgingRow';
  current: Scalars['String']['output'];
  days1_30: Scalars['String']['output'];
  days31_60: Scalars['String']['output'];
  days61_90: Scalars['String']['output'];
  over90: Scalars['String']['output'];
  party: Client;
  total: Scalars['String']['output'];
};

export type ApprovalAction = {
  __typename?: 'ApprovalAction';
  actor: User;
  createdAt: Scalars['String']['output'];
  decision: ApprovalDecision;
  delegatedFrom?: Maybe<User>;
  id: Scalars['ID']['output'];
  note?: Maybe<Scalars['String']['output']>;
  stepPosition: Scalars['Int']['output'];
};

export type ApprovalAssignee = {
  __typename?: 'ApprovalAssignee';
  id: Scalars['ID']['output'];
  status: ApprovalAssigneeStatus;
  stepPosition: Scalars['Int']['output'];
  user: User;
};

export enum ApprovalAssigneeStatus {
  Approved = 'APPROVED',
  Delegated = 'DELEGATED',
  Pending = 'PENDING',
  Rejected = 'REJECTED',
  Skipped = 'SKIPPED'
}

export enum ApprovalDecision {
  Approve = 'APPROVE',
  Delegate = 'DELEGATE',
  Reject = 'REJECT'
}

export enum ApprovalMode {
  All = 'ALL',
  Any = 'ANY'
}

export type ApprovalRequest = {
  __typename?: 'ApprovalRequest';
  actions: Array<ApprovalAction>;
  amount: Scalars['String']['output'];
  assignees: Array<ApprovalAssignee>;
  createdAt: Scalars['String']['output'];
  currency: Scalars['String']['output'];
  currentStep: Scalars['Int']['output'];
  decidedAt?: Maybe<Scalars['String']['output']>;
  dueAt?: Maybe<Scalars['String']['output']>;
  entityId: Scalars['ID']['output'];
  entityType: Scalars['String']['output'];
  escalatedAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  payload?: Maybe<Scalars['String']['output']>;
  requestedBy: User;
  status: ApprovalStatus;
  workflow: ApprovalWorkflow;
};

export enum ApprovalStatus {
  Approved = 'APPROVED',
  Cancelled = 'CANCELLED',
  Pending = 'PENDING',
  Rejected = 'REJECTED'
}

export type ApprovalStep = {
  __typename?: 'ApprovalStep';
  approvalMode: ApprovalMode;
  dueAfterHours?: Maybe<Scalars['Int']['output']>;
  escalateToRole?: Maybe<Role>;
  id: Scalars['ID']['output'];
  maxAmount?: Maybe<Scalars['String']['output']>;
  minAmount?: Maybe<Scalars['String']['output']>;
  position: Scalars['Int']['output'];
  role: Role;
};

export type ApprovalStepInput = {
  approvalMode?: InputMaybe<ApprovalMode>;
  dueAfterHours?: InputMaybe<Scalars['Int']['input']>;
  escalateToRole?: InputMaybe<Role>;
  maxAmount?: InputMaybe<Scalars['String']['input']>;
  minAmount?: InputMaybe<Scalars['String']['input']>;
  position: Scalars['Int']['input'];
  role: Role;
};

export type ApprovalWorkflow = {
  __typename?: 'ApprovalWorkflow';
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  entityType: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  steps: Array<ApprovalStep>;
  version: Scalars['Int']['output'];
};

export type ApprovalWorkflowInput = {
  code: Scalars['String']['input'];
  entityType: Scalars['String']['input'];
  name: Scalars['String']['input'];
  steps: Array<ApprovalStepInput>;
};

export type AssignRoleInput = {
  currency?: InputMaybe<Scalars['String']['input']>;
  endsAt?: InputMaybe<Scalars['String']['input']>;
  maxApprovalAmount?: InputMaybe<Scalars['String']['input']>;
  roleId: Scalars['ID']['input'];
  scopeId: Scalars['ID']['input'];
  scopeType: IamScopeType;
  startsAt?: InputMaybe<Scalars['String']['input']>;
  userId: Scalars['ID']['input'];
};

export type Attendance = {
  __typename?: 'Attendance';
  checkIn?: Maybe<Scalars['String']['output']>;
  checkOut?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  employee: Employee;
  hours?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  overtimeHours: Scalars['String']['output'];
  project?: Maybe<Project>;
  source: Scalars['String']['output'];
};

export type AttendanceInput = {
  checkIn?: InputMaybe<Scalars['String']['input']>;
  checkOut?: InputMaybe<Scalars['String']['input']>;
  date: Scalars['String']['input'];
  employeeId: Scalars['ID']['input'];
  hours?: InputMaybe<Scalars['String']['input']>;
  overtimeHours?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  source?: InputMaybe<Scalars['String']['input']>;
};

export type AuditEntry = {
  __typename?: 'AuditEntry';
  action: Scalars['String']['output'];
  companyId?: Maybe<Scalars['ID']['output']>;
  companyName?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  details?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  ipAddress?: Maybe<Scalars['String']['output']>;
  superAdminName: Scalars['String']['output'];
  targetId?: Maybe<Scalars['String']['output']>;
  targetType?: Maybe<Scalars['String']['output']>;
};

export type AuthPayload = {
  __typename?: 'AuthPayload';
  refreshToken: Scalars['String']['output'];
  token: Scalars['String']['output'];
  user: User;
};

export type BalanceSheet = {
  __typename?: 'BalanceSheet';
  asOf: Scalars['String']['output'];
  assets: StatementSection;
  balanced: Scalars['Boolean']['output'];
  equity: StatementSection;
  liabilities: StatementSection;
  profitForPeriod: Scalars['String']['output'];
  totalAssets: Scalars['String']['output'];
  totalLiabilitiesAndEquity: Scalars['String']['output'];
};

export type BankAccount = {
  __typename?: 'BankAccount';
  accountNo?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  glAccount: Account;
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  provider?: Maybe<Scalars['String']['output']>;
  type: BankAccountType;
};

export type BankAccountInput = {
  accountNo?: InputMaybe<Scalars['String']['input']>;
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  glAccountId: Scalars['ID']['input'];
  name: Scalars['String']['input'];
  provider?: InputMaybe<Scalars['String']['input']>;
  type?: InputMaybe<BankAccountType>;
};

export type BankAccountSummary = {
  __typename?: 'BankAccountSummary';
  difference: Scalars['String']['output'];
  glBalance: Scalars['String']['output'];
  lastStatementAt?: Maybe<Scalars['String']['output']>;
  matchedCount: Scalars['Int']['output'];
  statementBalance: Scalars['String']['output'];
  unmatchedCount: Scalars['Int']['output'];
};

export enum BankAccountType {
  Bank = 'BANK',
  Cash = 'CASH',
  MobileMoney = 'MOBILE_MONEY'
}

export type BankStatementLine = {
  __typename?: 'BankStatementLine';
  createdAt: Scalars['String']['output'];
  credit: Scalars['String']['output'];
  date: Scalars['String']['output'];
  debit: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  matchedJournalLine?: Maybe<JournalLine>;
  reference?: Maybe<Scalars['String']['output']>;
  statementId: Scalars['ID']['output'];
  status: StatementLineStatus;
};

export type Boq = {
  __typename?: 'Boq';
  approvedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  currencyId?: Maybe<Scalars['ID']['output']>;
  id: Scalars['ID']['output'];
  items: Array<BoqItem>;
  projectId: Scalars['ID']['output'];
  sections: Array<BoqSection>;
  status: BoqStatus;
  total: Scalars['String']['output'];
  version: Scalars['Int']['output'];
};

export type BoqItem = {
  __typename?: 'BoqItem';
  amount: Scalars['String']['output'];
  certifiedQty: Scalars['String']['output'];
  code: Scalars['String']['output'];
  consumedQty: Scalars['String']['output'];
  costCode?: Maybe<Scalars['String']['output']>;
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  measuredQty: Scalars['String']['output'];
  quantity: Scalars['String']['output'];
  rate: Scalars['String']['output'];
  section?: Maybe<BoqSection>;
  uom: Scalars['String']['output'];
  wastedQty: Scalars['String']['output'];
};

export type BoqItemInput = {
  boqId: Scalars['ID']['input'];
  code: Scalars['String']['input'];
  costCode?: InputMaybe<Scalars['String']['input']>;
  description: Scalars['String']['input'];
  quantity: Scalars['String']['input'];
  rate: Scalars['String']['input'];
  sectionId?: InputMaybe<Scalars['ID']['input']>;
  uom?: InputMaybe<Scalars['String']['input']>;
};

export type BoqItemUpdateInput = {
  costCode?: InputMaybe<Scalars['String']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  quantity?: InputMaybe<Scalars['String']['input']>;
  rate?: InputMaybe<Scalars['String']['input']>;
  sectionId?: InputMaybe<Scalars['ID']['input']>;
};

export type BoqMaterialVariance = {
  __typename?: 'BoqMaterialVariance';
  rows: Array<BoqMaterialVarianceRow>;
  totalIssuedValue: Scalars['String']['output'];
  totalVarianceValue: Scalars['String']['output'];
};

export type BoqMaterialVarianceRow = {
  __typename?: 'BoqMaterialVarianceRow';
  boqItem: BoqItem;
  boqQty: Scalars['String']['output'];
  consumed: Scalars['String']['output'];
  issuedValue: Scalars['String']['output'];
  rate: Scalars['String']['output'];
  varianceQty: Scalars['String']['output'];
  varianceValue: Scalars['String']['output'];
  wasted: Scalars['String']['output'];
};

export type BoqSection = {
  __typename?: 'BoqSection';
  children: Array<BoqSection>;
  code: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  items: Array<BoqItem>;
  parent?: Maybe<BoqSection>;
  position: Scalars['Int']['output'];
  title: Scalars['String']['output'];
};

export type BoqSectionInput = {
  boqId: Scalars['ID']['input'];
  code: Scalars['String']['input'];
  parentId?: InputMaybe<Scalars['ID']['input']>;
  position?: InputMaybe<Scalars['Int']['input']>;
  title: Scalars['String']['input'];
};

export enum BoqStatus {
  Approved = 'APPROVED',
  Draft = 'DRAFT',
  Superseded = 'SUPERSEDED'
}

export type Branch = {
  __typename?: 'Branch';
  address?: Maybe<Scalars['String']['output']>;
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  legalEntity: LegalEntity;
  name: Scalars['String']['output'];
  phone?: Maybe<Scalars['String']['output']>;
};

export type BranchInput = {
  address?: InputMaybe<Scalars['String']['input']>;
  code: Scalars['String']['input'];
  legalEntityId: Scalars['ID']['input'];
  name: Scalars['String']['input'];
  phone?: InputMaybe<Scalars['String']['input']>;
};

export type BranchUpdateInput = {
  address?: InputMaybe<Scalars['String']['input']>;
  code?: InputMaybe<Scalars['String']['input']>;
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  phone?: InputMaybe<Scalars['String']['input']>;
};

export type BudgetChange = {
  __typename?: 'BudgetChange';
  budgetLineId: Scalars['ID']['output'];
  category: Scalars['String']['output'];
  changedByName: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  newAmount: Scalars['String']['output'];
  oldAmount: Scalars['String']['output'];
  reason: Scalars['String']['output'];
};

export type BudgetLine = {
  __typename?: 'BudgetLine';
  category: Scalars['String']['output'];
  costCodeId?: Maybe<Scalars['ID']['output']>;
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  plannedAmount: Scalars['String']['output'];
  remaining: Scalars['String']['output'];
  spentAmount: Scalars['String']['output'];
  stageId?: Maybe<Scalars['ID']['output']>;
};

export type BudgetLineInput = {
  category: Scalars['String']['input'];
  costCodeId?: InputMaybe<Scalars['ID']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  plannedAmount: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
  stageId?: InputMaybe<Scalars['ID']['input']>;
};

export type BudgetSummary = {
  __typename?: 'BudgetSummary';
  lines: Array<BudgetLine>;
  totalBudget: Scalars['String']['output'];
  totalPlanned: Scalars['String']['output'];
  totalSpent: Scalars['String']['output'];
  unallocated: Scalars['String']['output'];
};

export type CancelPurchaseOrderInput = {
  id: Scalars['ID']['input'];
  reason: Scalars['String']['input'];
};

export type CashFlowRow = {
  __typename?: 'CashFlowRow';
  amount: Scalars['String']['output'];
  label: Scalars['String']['output'];
};

export type CashFlowSection = {
  __typename?: 'CashFlowSection';
  rows: Array<CashFlowRow>;
  title: Scalars['String']['output'];
  total: Scalars['String']['output'];
};

export type CashFlowStatement = {
  __typename?: 'CashFlowStatement';
  financing: CashFlowSection;
  from: Scalars['String']['output'];
  investing: CashFlowSection;
  netChange: Scalars['String']['output'];
  operating: CashFlowSection;
  to: Scalars['String']['output'];
};

export type CertificateInput = {
  advanceRecovery?: InputMaybe<Scalars['String']['input']>;
  contractId: Scalars['ID']['input'];
  lines: Array<CertificateLineInput>;
  periodEnd: Scalars['String']['input'];
  periodStart: Scalars['String']['input'];
};

export type CertificateLineInput = {
  amount: Scalars['String']['input'];
  description: Scalars['String']['input'];
  quantity?: InputMaybe<Scalars['String']['input']>;
  rate?: InputMaybe<Scalars['String']['input']>;
};

export enum CertificateStatus {
  Approved = 'APPROVED',
  Draft = 'DRAFT',
  Invoiced = 'INVOICED',
  Submitted = 'SUBMITTED'
}

export type ChecklistItemInput = {
  question: Scalars['String']['input'];
  requiresPhoto?: InputMaybe<Scalars['Boolean']['input']>;
  weight?: InputMaybe<Scalars['Int']['input']>;
};

export type Client = {
  __typename?: 'Client';
  address?: Maybe<Scalars['String']['output']>;
  companyId: Scalars['ID']['output'];
  email?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  partnerType: PartnerType;
  phone?: Maybe<Scalars['String']['output']>;
  projectCount: Scalars['Int']['output'];
  type: ClientType;
};

export type ClientInput = {
  address?: InputMaybe<Scalars['String']['input']>;
  email?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  partnerType?: InputMaybe<PartnerType>;
  phone?: InputMaybe<Scalars['String']['input']>;
  type: ClientType;
};

export enum ClientType {
  Company = 'COMPANY',
  Person = 'PERSON'
}

export type CloseIncidentInput = {
  id: Scalars['ID']['input'];
  note: Scalars['String']['input'];
};

export type CloseNcrInput = {
  id: Scalars['ID']['input'];
  note: Scalars['String']['input'];
};

export type Comment = {
  __typename?: 'Comment';
  archivedAt?: Maybe<Scalars['String']['output']>;
  author: User;
  body: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  editedAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  mentions: Array<User>;
  replies: Array<Comment>;
};

export type Company = {
  __typename?: 'Company';
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
};

export type CompanyDetail = {
  __typename?: 'CompanyDetail';
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  projects: Array<Project>;
  sessionExpiresAt: Scalars['String']['output'];
  sessionId: Scalars['ID']['output'];
  users: Array<User>;
};

export type CompanyOverview = {
  __typename?: 'CompanyOverview';
  activeProjects: Scalars['Int']['output'];
  overdueTasks: Scalars['Int']['output'];
  pendingReviews: Scalars['Int']['output'];
  reportsThisWeek: Scalars['Int']['output'];
  unverifiedReports: Scalars['Int']['output'];
};

export type CompanySummary = {
  __typename?: 'CompanySummary';
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  lastActivityAt?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  projectCount: Scalars['Int']['output'];
  userCount: Scalars['Int']['output'];
};

export type CompleteActionInput = {
  id: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
};

export type CompleteMaintenanceInput = {
  cost?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
};

export type ComplianceEvidence = {
  __typename?: 'ComplianceEvidence';
  createdAt: Scalars['String']['output'];
  expiresAt?: Maybe<Scalars['String']['output']>;
  fileKey?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  issuedAt?: Maybe<Scalars['String']['output']>;
  legalEntityId: Scalars['ID']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  projectId?: Maybe<Scalars['ID']['output']>;
  recordedByName: Scalars['String']['output'];
  status: Scalars['String']['output'];
  title: Scalars['String']['output'];
};

export type ComplianceEvidenceInput = {
  expiresAt?: InputMaybe<Scalars['String']['input']>;
  fileKey?: InputMaybe<Scalars['String']['input']>;
  issuedAt?: InputMaybe<Scalars['String']['input']>;
  legalEntityId: Scalars['ID']['input'];
  notes?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  title: Scalars['String']['input'];
  versionId: Scalars['ID']['input'];
};

export type ComplianceReport = {
  __typename?: 'ComplianceReport';
  expiredEvidence: Scalars['Int']['output'];
  generatedAt: Scalars['String']['output'];
  missingEvidence: Scalars['Int']['output'];
  reviewRequired: Scalars['Int']['output'];
  rules: Array<ComplianceRule>;
  totalRules: Scalars['Int']['output'];
  verifiedRules: Scalars['Int']['output'];
};

export type ComplianceReview = {
  __typename?: 'ComplianceReview';
  credentials?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  note: Scalars['String']['output'];
  outcome: ComplianceReviewOutcome;
  reviewedAt: Scalars['String']['output'];
  reviewerName: Scalars['String']['output'];
};

export type ComplianceReviewInput = {
  credentials?: InputMaybe<Scalars['String']['input']>;
  note: Scalars['String']['input'];
  outcome: ComplianceReviewOutcome;
  reviewerName: Scalars['String']['input'];
  versionId: Scalars['ID']['input'];
};

export enum ComplianceReviewOutcome {
  LegalReviewRequired = 'LEGAL_REVIEW_REQUIRED',
  Verified = 'VERIFIED'
}

export enum ComplianceReviewStatus {
  LegalReviewRequired = 'LEGAL_REVIEW_REQUIRED',
  Retired = 'RETIRED',
  UnderReview = 'UNDER_REVIEW',
  Verified = 'VERIFIED'
}

export type ComplianceRule = {
  __typename?: 'ComplianceRule';
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  jurisdiction: LegalJurisdiction;
  legalEntityId?: Maybe<Scalars['ID']['output']>;
  title: Scalars['String']['output'];
  versions: Array<ComplianceRuleVersion>;
};

export type ComplianceRuleInput = {
  applicability?: InputMaybe<Scalars['String']['input']>;
  code: Scalars['String']['input'];
  effectiveFrom?: InputMaybe<Scalars['String']['input']>;
  effectiveTo?: InputMaybe<Scalars['String']['input']>;
  evidenceType: Scalars['String']['input'];
  jurisdiction: Scalars['String']['input'];
  legalEntityId?: InputMaybe<Scalars['ID']['input']>;
  legalSource?: InputMaybe<Scalars['String']['input']>;
  provision?: InputMaybe<Scalars['String']['input']>;
  publicationDate?: InputMaybe<Scalars['String']['input']>;
  responsibleRole: Role;
  sourceUrl?: InputMaybe<Scalars['String']['input']>;
  title: Scalars['String']['input'];
  workflowCode?: InputMaybe<Scalars['String']['input']>;
};

export type ComplianceRuleVersion = {
  __typename?: 'ComplianceRuleVersion';
  applicability?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  effectiveFrom?: Maybe<Scalars['String']['output']>;
  effectiveTo?: Maybe<Scalars['String']['output']>;
  evidence: Array<ComplianceEvidence>;
  evidenceType: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lastVerifiedAt?: Maybe<Scalars['String']['output']>;
  legalSource?: Maybe<Scalars['String']['output']>;
  provision?: Maybe<Scalars['String']['output']>;
  publicationDate?: Maybe<Scalars['String']['output']>;
  responsibleRole: Role;
  reviewStatus: ComplianceReviewStatus;
  reviews: Array<ComplianceReview>;
  sourceUrl?: Maybe<Scalars['String']['output']>;
  version: Scalars['Int']['output'];
  workflowCode?: Maybe<Scalars['String']['output']>;
};

export type ComplianceRuleVersionInput = {
  applicability?: InputMaybe<Scalars['String']['input']>;
  effectiveFrom?: InputMaybe<Scalars['String']['input']>;
  effectiveTo?: InputMaybe<Scalars['String']['input']>;
  evidenceType: Scalars['String']['input'];
  legalSource?: InputMaybe<Scalars['String']['input']>;
  provision?: InputMaybe<Scalars['String']['input']>;
  publicationDate?: InputMaybe<Scalars['String']['input']>;
  responsibleRole: Role;
  ruleId: Scalars['ID']['input'];
  sourceUrl?: InputMaybe<Scalars['String']['input']>;
  workflowCode?: InputMaybe<Scalars['String']['input']>;
};

export type Contract = {
  __typename?: 'Contract';
  advanceAmount: Scalars['String']['output'];
  certificates: Array<ContractCertificate>;
  client: Client;
  createdAt: Scalars['String']['output'];
  currencyId?: Maybe<Scalars['ID']['output']>;
  endDate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  number: Scalars['String']['output'];
  project?: Maybe<Project>;
  retentionPct: Scalars['String']['output'];
  signedAt?: Maybe<Scalars['String']['output']>;
  startDate?: Maybe<Scalars['String']['output']>;
  status: ContractStatus;
  title: Scalars['String']['output'];
  type: ContractType;
  value: Scalars['String']['output'];
  variations: Array<ContractVariation>;
};

export type ContractCertificate = {
  __typename?: 'ContractCertificate';
  advanceRecovery: Scalars['String']['output'];
  approvedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  grossAmount: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  invoiceId?: Maybe<Scalars['ID']['output']>;
  lines: Array<ContractCertificateLine>;
  netAmount: Scalars['String']['output'];
  number: Scalars['String']['output'];
  periodEnd: Scalars['String']['output'];
  periodStart: Scalars['String']['output'];
  retentionAmount: Scalars['String']['output'];
  status: CertificateStatus;
};

export type ContractCertificateLine = {
  __typename?: 'ContractCertificateLine';
  amount: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  quantity?: Maybe<Scalars['String']['output']>;
  rate?: Maybe<Scalars['String']['output']>;
};

export type ContractInput = {
  advanceAmount?: InputMaybe<Scalars['String']['input']>;
  clientId: Scalars['ID']['input'];
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  endDate?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  retentionPct?: InputMaybe<Scalars['String']['input']>;
  startDate?: InputMaybe<Scalars['String']['input']>;
  title: Scalars['String']['input'];
  type?: InputMaybe<ContractType>;
  value: Scalars['String']['input'];
};

export enum ContractStatus {
  Active = 'ACTIVE',
  Completed = 'COMPLETED',
  Draft = 'DRAFT',
  Terminated = 'TERMINATED'
}

export enum ContractType {
  CostPlus = 'COST_PLUS',
  Lumpsum = 'LUMPSUM',
  Other = 'OTHER',
  UnitRate = 'UNIT_RATE'
}

export type ContractUpdateInput = {
  advanceAmount?: InputMaybe<Scalars['String']['input']>;
  endDate?: InputMaybe<Scalars['String']['input']>;
  retentionPct?: InputMaybe<Scalars['String']['input']>;
  startDate?: InputMaybe<Scalars['String']['input']>;
  title?: InputMaybe<Scalars['String']['input']>;
  type?: InputMaybe<ContractType>;
  value?: InputMaybe<Scalars['String']['input']>;
};

export type ContractVariation = {
  __typename?: 'ContractVariation';
  amount: Scalars['String']['output'];
  approvedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  number: Scalars['String']['output'];
  status: VariationStatus;
};

export type ContractVariationInput = {
  amount: Scalars['String']['input'];
  contractId: Scalars['ID']['input'];
  description: Scalars['String']['input'];
};

export type CorrectiveAction = {
  __typename?: 'CorrectiveAction';
  completedAt?: Maybe<Scalars['String']['output']>;
  completionNote?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  description: Scalars['String']['output'];
  dueAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  sourceId: Scalars['ID']['output'];
  sourceType: Scalars['String']['output'];
  status: ActionStatus;
};

export type CorrectiveActionInput = {
  description: Scalars['String']['input'];
  dueAt?: InputMaybe<Scalars['String']['input']>;
  ownerId?: InputMaybe<Scalars['ID']['input']>;
  sourceId: Scalars['ID']['input'];
  sourceType: Scalars['String']['input'];
};

export type CostCenter = {
  __typename?: 'CostCenter';
  branch?: Maybe<Branch>;
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  department?: Maybe<Department>;
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
};

export type CostCenterInput = {
  branchId?: InputMaybe<Scalars['ID']['input']>;
  code: Scalars['String']['input'];
  departmentId?: InputMaybe<Scalars['ID']['input']>;
  name: Scalars['String']['input'];
};

export type CostCenterUpdateInput = {
  branchId?: InputMaybe<Scalars['ID']['input']>;
  code?: InputMaybe<Scalars['String']['input']>;
  departmentId?: InputMaybe<Scalars['ID']['input']>;
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
};

export type CostCode = {
  __typename?: 'CostCode';
  code: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  parent?: Maybe<CostCode>;
};

export type CostCodeInput = {
  code: Scalars['String']['input'];
  name: Scalars['String']['input'];
  parentId?: InputMaybe<Scalars['ID']['input']>;
};

export type CostCodeUpdateInput = {
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  parentId?: InputMaybe<Scalars['ID']['input']>;
};

export type CostCommitment = {
  __typename?: 'CostCommitment';
  amount: Scalars['String']['output'];
  costCode?: Maybe<CostCode>;
  createdAt: Scalars['String']['output'];
  currency: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  sourceType: Scalars['String']['output'];
  status: Scalars['String']['output'];
};

export type CostCommitmentInput = {
  amount: Scalars['String']['input'];
  costCodeId?: InputMaybe<Scalars['ID']['input']>;
  currency?: InputMaybe<Scalars['String']['input']>;
  description: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
  sourceId?: InputMaybe<Scalars['String']['input']>;
  sourceType?: InputMaybe<Scalars['String']['input']>;
};

export type CostForecast = {
  __typename?: 'CostForecast';
  costToComplete: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  note?: Maybe<Scalars['String']['output']>;
  updatedBy?: Maybe<User>;
};

export type CostForecastInput = {
  costToComplete: Scalars['String']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
};

export type CostReport = {
  __typename?: 'CostReport';
  actual: Scalars['String']['output'];
  budget: Scalars['String']['output'];
  committed: Scalars['String']['output'];
  eac: Scalars['String']['output'];
  expenseActual: Scalars['String']['output'];
  forecast: Scalars['String']['output'];
  ledgerActual: Scalars['String']['output'];
  rows: Array<CostReportRow>;
  utilizationPct: Scalars['String']['output'];
  variance: Scalars['String']['output'];
};

export type CostReportRow = {
  __typename?: 'CostReportRow';
  budget: Scalars['String']['output'];
  committed: Scalars['String']['output'];
  costCode?: Maybe<CostCode>;
};

export type CreateCreditNoteInput = {
  amount: Scalars['String']['input'];
  clientId: Scalars['ID']['input'];
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  date: Scalars['String']['input'];
  invoiceId?: InputMaybe<Scalars['ID']['input']>;
  reason: Scalars['String']['input'];
  taxAmount?: InputMaybe<Scalars['String']['input']>;
};

export type CreateDebitNoteInput = {
  amount: Scalars['String']['input'];
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  date: Scalars['String']['input'];
  invoiceId?: InputMaybe<Scalars['ID']['input']>;
  reason: Scalars['String']['input'];
  supplierId: Scalars['ID']['input'];
  taxAmount?: InputMaybe<Scalars['String']['input']>;
};

export type CreateInvitationInput = {
  clientId?: InputMaybe<Scalars['ID']['input']>;
  daysValid?: InputMaybe<Scalars['Int']['input']>;
  maxUses?: InputMaybe<Scalars['Int']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  role: Role;
};

export type CreditNote = {
  __typename?: 'CreditNote';
  amount: Scalars['String']['output'];
  client: Client;
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  invoice?: Maybe<CustomerInvoice>;
  number: Scalars['String']['output'];
  reason: Scalars['String']['output'];
  status: InvoiceStatus;
  taxAmount: Scalars['String']['output'];
  total: Scalars['String']['output'];
};

export type CrmActivity = {
  __typename?: 'CrmActivity';
  createdAt: Scalars['String']['output'];
  doneAt?: Maybe<Scalars['String']['output']>;
  dueAt?: Maybe<Scalars['String']['output']>;
  entityId: Scalars['ID']['output'];
  entityType: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  owner?: Maybe<User>;
  type: CrmActivityType;
};

export type CrmActivityInput = {
  dueAt?: InputMaybe<Scalars['String']['input']>;
  entityId: Scalars['ID']['input'];
  entityType: Scalars['String']['input'];
  notes?: InputMaybe<Scalars['String']['input']>;
  type: CrmActivityType;
};

export enum CrmActivityType {
  Call = 'CALL',
  Email = 'EMAIL',
  Meeting = 'MEETING',
  Visit = 'VISIT'
}

export type CrmLead = {
  __typename?: 'CrmLead';
  client?: Maybe<Client>;
  contactName?: Maybe<Scalars['String']['output']>;
  convertedOpportunity?: Maybe<CrmOpportunity>;
  createdAt: Scalars['String']['output'];
  currencyId?: Maybe<Scalars['ID']['output']>;
  email?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  nextFollowUpAt?: Maybe<Scalars['String']['output']>;
  notes?: Maybe<Scalars['String']['output']>;
  owner?: Maybe<User>;
  phone?: Maybe<Scalars['String']['output']>;
  source?: Maybe<Scalars['String']['output']>;
  stage: CrmLeadStage;
  title?: Maybe<Scalars['String']['output']>;
  value?: Maybe<Scalars['String']['output']>;
};

export enum CrmLeadStage {
  Contacted = 'CONTACTED',
  Converted = 'CONVERTED',
  Lost = 'LOST',
  New = 'NEW',
  Qualified = 'QUALIFIED'
}

export type CrmOpportunity = {
  __typename?: 'CrmOpportunity';
  client?: Maybe<Client>;
  createdAt: Scalars['String']['output'];
  currencyId?: Maybe<Scalars['ID']['output']>;
  expectedCloseAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  lead?: Maybe<CrmLead>;
  lostReason?: Maybe<Scalars['String']['output']>;
  owner?: Maybe<User>;
  probability: Scalars['Int']['output'];
  stage: CrmOpportunityStage;
  title: Scalars['String']['output'];
  value?: Maybe<Scalars['String']['output']>;
  wonAt?: Maybe<Scalars['String']['output']>;
};

export enum CrmOpportunityStage {
  Lost = 'LOST',
  Open = 'OPEN',
  Won = 'WON'
}

export type CrmQuotation = {
  __typename?: 'CrmQuotation';
  approvedAt?: Maybe<Scalars['String']['output']>;
  client: Client;
  createdAt: Scalars['String']['output'];
  decidedAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  lines: Array<CrmQuotationLine>;
  notes?: Maybe<Scalars['String']['output']>;
  number: Scalars['String']['output'];
  opportunity?: Maybe<CrmOpportunity>;
  rejectReason?: Maybe<Scalars['String']['output']>;
  sentAt?: Maybe<Scalars['String']['output']>;
  status: QuotationStatus;
  subtotal: Scalars['String']['output'];
  taxAmount: Scalars['String']['output'];
  total: Scalars['String']['output'];
  validUntil?: Maybe<Scalars['String']['output']>;
  version: Scalars['Int']['output'];
};

export type CrmQuotationLine = {
  __typename?: 'CrmQuotationLine';
  amount: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  quantity: Scalars['String']['output'];
  unitPrice: Scalars['String']['output'];
};

export type Currency = {
  __typename?: 'Currency';
  code: Scalars['String']['output'];
  decimals: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  isBase: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  symbol?: Maybe<Scalars['String']['output']>;
};

export type CurrencyInput = {
  code: Scalars['String']['input'];
  decimals?: InputMaybe<Scalars['Int']['input']>;
  name: Scalars['String']['input'];
  symbol?: InputMaybe<Scalars['String']['input']>;
};

export type CurrencyUpdateInput = {
  decimals?: InputMaybe<Scalars['Int']['input']>;
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  symbol?: InputMaybe<Scalars['String']['input']>;
};

export type CustomerInvoice = {
  __typename?: 'CustomerInvoice';
  advanceRecovery: Scalars['String']['output'];
  client: Client;
  createdAt: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  dueDate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  invoiceDate: Scalars['String']['output'];
  lines: Array<CustomerInvoiceLine>;
  number: Scalars['String']['output'];
  paidAmount: Scalars['String']['output'];
  project?: Maybe<Project>;
  retentionAmount: Scalars['String']['output'];
  status: InvoiceStatus;
  subtotal: Scalars['String']['output'];
  taxAmount: Scalars['String']['output'];
  taxCodeVersionId?: Maybe<Scalars['ID']['output']>;
  taxRate?: Maybe<Scalars['String']['output']>;
  total: Scalars['String']['output'];
};

export type CustomerInvoiceInput = {
  advanceRecovery?: InputMaybe<Scalars['String']['input']>;
  clientId: Scalars['ID']['input'];
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  dueDate?: InputMaybe<Scalars['String']['input']>;
  invoiceDate: Scalars['String']['input'];
  lines: Array<InvoiceLineInput>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  retentionAmount?: InputMaybe<Scalars['String']['input']>;
  taxAmount?: InputMaybe<Scalars['String']['input']>;
  taxCodeVersionId?: InputMaybe<Scalars['ID']['input']>;
};

export type CustomerInvoiceLine = {
  __typename?: 'CustomerInvoiceLine';
  account: Account;
  amount: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  quantity: Scalars['String']['output'];
  unitPrice: Scalars['String']['output'];
};

export enum DailyReportStatus {
  Approved = 'APPROVED',
  Draft = 'DRAFT',
  Submitted = 'SUBMITTED'
}

export type DebitNote = {
  __typename?: 'DebitNote';
  amount: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  invoice?: Maybe<SupplierInvoice>;
  number: Scalars['String']['output'];
  reason: Scalars['String']['output'];
  status: InvoiceStatus;
  supplier: Client;
  taxAmount: Scalars['String']['output'];
  total: Scalars['String']['output'];
};

export type DecideApprovalInput = {
  approve: Scalars['Boolean']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  requestId: Scalars['ID']['input'];
};

export type DelegateApprovalInput = {
  note?: InputMaybe<Scalars['String']['input']>;
  requestId: Scalars['ID']['input'];
  toUserId: Scalars['ID']['input'];
};

export type Department = {
  __typename?: 'Department';
  branch?: Maybe<Branch>;
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  parent?: Maybe<Department>;
};

export type DepartmentInput = {
  branchId?: InputMaybe<Scalars['ID']['input']>;
  code: Scalars['String']['input'];
  name: Scalars['String']['input'];
  parentId?: InputMaybe<Scalars['ID']['input']>;
};

export type DepartmentUpdateInput = {
  branchId?: InputMaybe<Scalars['ID']['input']>;
  code?: InputMaybe<Scalars['String']['input']>;
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  parentId?: InputMaybe<Scalars['ID']['input']>;
};

export type DeviceInput = {
  deviceId: Scalars['String']['input'];
  deviceName?: InputMaybe<Scalars['String']['input']>;
};

export type DeviceSession = {
  __typename?: 'DeviceSession';
  createdAt: Scalars['String']['output'];
  deviceName?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  lastUsedAt?: Maybe<Scalars['String']['output']>;
};

export type Document = {
  __typename?: 'Document';
  category: DocumentCategory;
  createdAt: Scalars['String']['output'];
  fileUrl: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isCurrent: Scalars['Boolean']['output'];
  signedAt?: Maybe<Scalars['String']['output']>;
  signedByName?: Maybe<Scalars['String']['output']>;
  signedNote?: Maybe<Scalars['String']['output']>;
  status: DocumentStatus;
  title: Scalars['String']['output'];
  version: Scalars['Int']['output'];
};

export type DocumentApproval = {
  __typename?: 'DocumentApproval';
  approver?: Maybe<User>;
  decidedAt: Scalars['String']['output'];
  decision: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  note?: Maybe<Scalars['String']['output']>;
};

export enum DocumentCategory {
  Blueprint = 'BLUEPRINT',
  Budget = 'BUDGET',
  Contract = 'CONTRACT',
  Measurement = 'MEASUREMENT',
  Other = 'OTHER',
  Permit = 'PERMIT',
  Quotation = 'QUOTATION'
}

export type DocumentInput = {
  category: DocumentCategory;
  fileUrl: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
  title: Scalars['String']['input'];
};

export type DocumentSignature = {
  __typename?: 'DocumentSignature';
  hashSha256: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  method: Scalars['String']['output'];
  signedAt: Scalars['String']['output'];
  signer?: Maybe<User>;
};

export enum DocumentStatus {
  Draft = 'DRAFT',
  Rejected = 'REJECTED',
  Sent = 'SENT',
  Signed = 'SIGNED'
}

export type DocumentVersion = {
  __typename?: 'DocumentVersion';
  approvals: Array<DocumentApproval>;
  createdAt: Scalars['String']['output'];
  fileUrl: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isCurrent: Scalars['Boolean']['output'];
  signatures: Array<DocumentSignature>;
  signedAt?: Maybe<Scalars['String']['output']>;
  status: DocumentStatus;
  uploadedByName: Scalars['String']['output'];
  version: Scalars['Int']['output'];
};

export type EditCommentInput = {
  body: Scalars['String']['input'];
  id: Scalars['ID']['input'];
};

export type Employee = {
  __typename?: 'Employee';
  basicSalary?: Maybe<Scalars['String']['output']>;
  branch?: Maybe<Branch>;
  createdAt: Scalars['String']['output'];
  currencyId?: Maybe<Scalars['ID']['output']>;
  department?: Maybe<Department>;
  email?: Maybe<Scalars['String']['output']>;
  employeeNo: Scalars['String']['output'];
  firstName: Scalars['String']['output'];
  hireDate?: Maybe<Scalars['String']['output']>;
  hourlyRate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  lastName: Scalars['String']['output'];
  phone?: Maybe<Scalars['String']['output']>;
  position?: Maybe<Scalars['String']['output']>;
  status: EmployeeStatus;
  user?: Maybe<User>;
};

export type EmployeeInput = {
  basicSalary?: InputMaybe<Scalars['String']['input']>;
  branchId?: InputMaybe<Scalars['ID']['input']>;
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  departmentId?: InputMaybe<Scalars['ID']['input']>;
  email?: InputMaybe<Scalars['String']['input']>;
  employeeNo: Scalars['String']['input'];
  firstName: Scalars['String']['input'];
  hireDate?: InputMaybe<Scalars['String']['input']>;
  hourlyRate?: InputMaybe<Scalars['String']['input']>;
  lastName: Scalars['String']['input'];
  phone?: InputMaybe<Scalars['String']['input']>;
  position?: InputMaybe<Scalars['String']['input']>;
  userId?: InputMaybe<Scalars['ID']['input']>;
};

export enum EmployeeStatus {
  Active = 'ACTIVE',
  Inactive = 'INACTIVE'
}

export type EmployeeUpdateInput = {
  basicSalary?: InputMaybe<Scalars['String']['input']>;
  branchId?: InputMaybe<Scalars['ID']['input']>;
  departmentId?: InputMaybe<Scalars['ID']['input']>;
  email?: InputMaybe<Scalars['String']['input']>;
  employeeNo?: InputMaybe<Scalars['String']['input']>;
  firstName?: InputMaybe<Scalars['String']['input']>;
  hireDate?: InputMaybe<Scalars['String']['input']>;
  hourlyRate?: InputMaybe<Scalars['String']['input']>;
  lastName?: InputMaybe<Scalars['String']['input']>;
  phone?: InputMaybe<Scalars['String']['input']>;
  position?: InputMaybe<Scalars['String']['input']>;
  status?: InputMaybe<EmployeeStatus>;
};

export type Equipment = {
  __typename?: 'Equipment';
  allocations: Array<EquipmentAllocation>;
  category?: Maybe<Scalars['String']['output']>;
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  maintenance: Array<EquipmentMaintenance>;
  name: Scalars['String']['output'];
  ownership: Scalars['String']['output'];
  purchaseCost?: Maybe<Scalars['String']['output']>;
  purchaseDate?: Maybe<Scalars['String']['output']>;
  registrationNo?: Maybe<Scalars['String']['output']>;
  status: EquipmentStatus;
  usageLogs: Array<EquipmentUsageLog>;
};

export type EquipmentAllocation = {
  __typename?: 'EquipmentAllocation';
  createdAt: Scalars['String']['output'];
  fromDate: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  project: Project;
  toDate?: Maybe<Scalars['String']['output']>;
};

export type EquipmentAllocationInput = {
  equipmentId: Scalars['ID']['input'];
  fromDate: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
  toDate?: InputMaybe<Scalars['String']['input']>;
};

export type EquipmentInput = {
  category?: InputMaybe<Scalars['String']['input']>;
  code: Scalars['String']['input'];
  name: Scalars['String']['input'];
  ownership?: InputMaybe<Scalars['String']['input']>;
  purchaseCost?: InputMaybe<Scalars['String']['input']>;
  purchaseDate?: InputMaybe<Scalars['String']['input']>;
  registrationNo?: InputMaybe<Scalars['String']['input']>;
};

export type EquipmentMaintenance = {
  __typename?: 'EquipmentMaintenance';
  completedAt?: Maybe<Scalars['String']['output']>;
  cost?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  description: Scalars['String']['output'];
  dueAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  status: MaintenanceStatus;
};

export type EquipmentMaintenanceInput = {
  description: Scalars['String']['input'];
  dueAt?: InputMaybe<Scalars['String']['input']>;
  equipmentId: Scalars['ID']['input'];
};

export enum EquipmentStatus {
  Allocated = 'ALLOCATED',
  Available = 'AVAILABLE',
  Maintenance = 'MAINTENANCE',
  Retired = 'RETIRED'
}

export type EquipmentUpdateInput = {
  category?: InputMaybe<Scalars['String']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  registrationNo?: InputMaybe<Scalars['String']['input']>;
};

export type EquipmentUsageInput = {
  date: Scalars['String']['input'];
  equipmentId: Scalars['ID']['input'];
  hours: Scalars['String']['input'];
  km?: InputMaybe<Scalars['String']['input']>;
  note?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
};

export type EquipmentUsageLog = {
  __typename?: 'EquipmentUsageLog';
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  hours: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  km?: Maybe<Scalars['String']['output']>;
  note?: Maybe<Scalars['String']['output']>;
  project?: Maybe<Project>;
};

export type ExchangeRate = {
  __typename?: 'ExchangeRate';
  createdAt: Scalars['String']['output'];
  effectiveDate: Scalars['String']['output'];
  from: Currency;
  id: Scalars['ID']['output'];
  rate: Scalars['String']['output'];
  source?: Maybe<Scalars['String']['output']>;
  to: Currency;
};

export type ExchangeRateInput = {
  effectiveDate: Scalars['String']['input'];
  fromCurrencyId: Scalars['ID']['input'];
  rate: Scalars['String']['input'];
  source?: InputMaybe<Scalars['String']['input']>;
  toCurrencyId: Scalars['ID']['input'];
};

export type ExecutiveDashboard = {
  __typename?: 'ExecutiveDashboard';
  activeProjects: Scalars['Int']['output'];
  asOf: Scalars['String']['output'];
  cashPosition: Scalars['String']['output'];
  currency: Scalars['String']['output'];
  expenses: Scalars['String']['output'];
  from: Scalars['String']['output'];
  inventoryValue: Scalars['String']['output'];
  netProfit: Scalars['String']['output'];
  openIncidents: Scalars['Int']['output'];
  openNcrs: Scalars['Int']['output'];
  payables: Scalars['String']['output'];
  portfolio: Array<ProjectPortfolioRow>;
  receivables: Scalars['String']['output'];
  reconciliation: ReportReconciliation;
  revenue: Scalars['String']['output'];
  to: Scalars['String']['output'];
};

export type Expense = {
  __typename?: 'Expense';
  amount: Scalars['String']['output'];
  budgetLineId?: Maybe<Scalars['ID']['output']>;
  companyId: Scalars['ID']['output'];
  createdAt: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  projectId: Scalars['ID']['output'];
  receiptUrl?: Maybe<Scalars['String']['output']>;
  recordedById: Scalars['ID']['output'];
  spentOn: Scalars['String']['output'];
};

export type ExpenseInput = {
  amount: Scalars['String']['input'];
  budgetLineId?: InputMaybe<Scalars['ID']['input']>;
  description: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
  receiptUrl?: InputMaybe<Scalars['String']['input']>;
  spentOn: Scalars['String']['input'];
};

export type FiscalYear = {
  __typename?: 'FiscalYear';
  createdAt: Scalars['String']['output'];
  endDate: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  periods: Array<AccountingPeriod>;
  startDate: Scalars['String']['output'];
};

export type FiscalYearInput = {
  endDate: Scalars['String']['input'];
  name: Scalars['String']['input'];
  periodCount?: InputMaybe<Scalars['Int']['input']>;
  startDate: Scalars['String']['input'];
};

export type GeneratePayrollInput = {
  overtimeMultiplier?: InputMaybe<Scalars['String']['input']>;
  periodEnd: Scalars['String']['input'];
  periodStart: Scalars['String']['input'];
};

export type GoodsReceivedInput = {
  lines: Array<GrnLineInput>;
  notes?: InputMaybe<Scalars['String']['input']>;
  purchaseOrderId: Scalars['ID']['input'];
  receivedAt?: InputMaybe<Scalars['String']['input']>;
  warehouseId: Scalars['ID']['input'];
};

export type GoodsReceivedNote = {
  __typename?: 'GoodsReceivedNote';
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lines: Array<GoodsReceivedNoteLine>;
  notes?: Maybe<Scalars['String']['output']>;
  number: Scalars['String']['output'];
  purchaseOrder: PurchaseOrder;
  receivedAt: Scalars['String']['output'];
  receivedBy: User;
  warehouse: Warehouse;
};

export type GoodsReceivedNoteLine = {
  __typename?: 'GoodsReceivedNoteLine';
  id: Scalars['ID']['output'];
  item: StockItem;
  poLine: PurchaseOrderLine;
  quantity: Scalars['String']['output'];
  stockMovement?: Maybe<StockMovement>;
  unitCost: Scalars['String']['output'];
};

export type GrnLineInput = {
  poLineId: Scalars['ID']['input'];
  quantity: Scalars['String']['input'];
  unitCost?: InputMaybe<Scalars['String']['input']>;
};

export type HseAttendeeInput = {
  employeeId?: InputMaybe<Scalars['ID']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
};

export enum HseEnvironmentCategory {
  Air = 'AIR',
  Noise = 'NOISE',
  Other = 'OTHER',
  Waste = 'WASTE',
  Water = 'WATER'
}

export type HseEnvironmentReading = {
  __typename?: 'HseEnvironmentReading';
  category: HseEnvironmentCategory;
  id: Scalars['ID']['output'];
  location?: Maybe<Scalars['String']['output']>;
  measuredAt: Scalars['String']['output'];
  metric: Scalars['String']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  project: Project;
  recordedByName: Scalars['String']['output'];
  unit?: Maybe<Scalars['String']['output']>;
  value: Scalars['String']['output'];
};

export type HseEnvironmentReadingInput = {
  category: HseEnvironmentCategory;
  location?: InputMaybe<Scalars['String']['input']>;
  measuredAt?: InputMaybe<Scalars['String']['input']>;
  metric: Scalars['String']['input'];
  notes?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
  unit?: InputMaybe<Scalars['String']['input']>;
  value: Scalars['String']['input'];
};

export type HseHazard = {
  __typename?: 'HseHazard';
  controls?: Maybe<Scalars['String']['output']>;
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  likelihood: Scalars['Int']['output'];
  residualScore?: Maybe<Scalars['Int']['output']>;
  severity: Scalars['Int']['output'];
};

export type HseHazardInput = {
  controls?: InputMaybe<Scalars['String']['input']>;
  description: Scalars['String']['input'];
  likelihood: Scalars['Int']['input'];
  severity: Scalars['Int']['input'];
};

export type HseIncident = {
  __typename?: 'HseIncident';
  actions: Array<CorrectiveAction>;
  closeNote?: Maybe<Scalars['String']['output']>;
  closedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  number: Scalars['String']['output'];
  occurredAt: Scalars['String']['output'];
  project: Project;
  regulatoryNotified: Scalars['Boolean']['output'];
  severity: HseSeverity;
  status: HseIncidentStatus;
  type: HseIncidentType;
};

export type HseIncidentInput = {
  description: Scalars['String']['input'];
  occurredAt: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
  regulatoryNotified?: InputMaybe<Scalars['Boolean']['input']>;
  severity: HseSeverity;
  type: HseIncidentType;
};

export enum HseIncidentStatus {
  Closed = 'CLOSED',
  Investigating = 'INVESTIGATING',
  Open = 'OPEN'
}

export enum HseIncidentType {
  Environment = 'ENVIRONMENT',
  Injury = 'INJURY',
  NearMiss = 'NEAR_MISS',
  Property = 'PROPERTY'
}

export type HseInspectionAnswer = {
  __typename?: 'HseInspectionAnswer';
  note?: Maybe<Scalars['String']['output']>;
  passed: Scalars['Boolean']['output'];
  question: Scalars['String']['output'];
};

export type HseInspectionAnswerInput = {
  note?: InputMaybe<Scalars['String']['input']>;
  passed: Scalars['Boolean']['input'];
  question: Scalars['String']['input'];
};

export type HsePpeIssue = {
  __typename?: 'HsePpeIssue';
  expectedReturnAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  issuedAt: Scalars['String']['output'];
  issuedByName: Scalars['String']['output'];
  item: Scalars['String']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  project: Project;
  quantity: Scalars['Int']['output'];
  recipientName: Scalars['String']['output'];
  returnCondition?: Maybe<Scalars['String']['output']>;
  returnedAt?: Maybe<Scalars['String']['output']>;
  status: HsePpeStatus;
};

export type HsePpeIssueInput = {
  expectedReturnAt?: InputMaybe<Scalars['String']['input']>;
  issuedAt?: InputMaybe<Scalars['String']['input']>;
  item: Scalars['String']['input'];
  notes?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
  quantity: Scalars['Int']['input'];
  recipientName: Scalars['String']['input'];
};

export type HsePpeReturnInput = {
  id: Scalars['ID']['input'];
  returnCondition: Scalars['String']['input'];
  returnedAt?: InputMaybe<Scalars['String']['input']>;
};

export enum HsePpeStatus {
  Issued = 'ISSUED',
  Returned = 'RETURNED'
}

export type HseRiskAssessment = {
  __typename?: 'HseRiskAssessment';
  activity?: Maybe<Scalars['String']['output']>;
  approvedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  hazards: Array<HseHazard>;
  id: Scalars['ID']['output'];
  project?: Maybe<Project>;
  status: HseRiskStatus;
  title: Scalars['String']['output'];
};

export type HseRiskInput = {
  activity?: InputMaybe<Scalars['String']['input']>;
  hazards: Array<HseHazardInput>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  title: Scalars['String']['input'];
};

export enum HseRiskStatus {
  Approved = 'APPROVED',
  Draft = 'DRAFT'
}

export type HseSafetyInspection = {
  __typename?: 'HseSafetyInspection';
  answers: Array<HseInspectionAnswer>;
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  inspectedAt: Scalars['String']['output'];
  inspectorName: Scalars['String']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  number: Scalars['String']['output'];
  project: Project;
  status: HseSafetyInspectionStatus;
  title: Scalars['String']['output'];
};

export type HseSafetyInspectionInput = {
  answers: Array<HseInspectionAnswerInput>;
  inspectedAt?: InputMaybe<Scalars['String']['input']>;
  notes?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
  title: Scalars['String']['input'];
};

export enum HseSafetyInspectionStatus {
  ActionRequired = 'ACTION_REQUIRED',
  Passed = 'PASSED'
}

export enum HseSeverity {
  Fatal = 'FATAL',
  Minor = 'MINOR',
  Moderate = 'MODERATE',
  Serious = 'SERIOUS'
}

export type HseToolboxAttendance = {
  __typename?: 'HseToolboxAttendance';
  employee?: Maybe<Employee>;
  id: Scalars['ID']['output'];
  name?: Maybe<Scalars['String']['output']>;
  signedAt: Scalars['String']['output'];
};

export type HseToolboxInput = {
  attendees: Array<HseAttendeeInput>;
  date: Scalars['String']['input'];
  notes?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
  topic: Scalars['String']['input'];
};

export type HseToolboxTalk = {
  __typename?: 'HseToolboxTalk';
  attendance: Array<HseToolboxAttendance>;
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  project: Project;
  topic: Scalars['String']['output'];
};

export type IamPermission = {
  __typename?: 'IamPermission';
  action: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  subject: Scalars['String']['output'];
};

export type IamPermissionInput = {
  action: Scalars['String']['input'];
  subject: Scalars['String']['input'];
};

export type IamRole = {
  __typename?: 'IamRole';
  code: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  isSystem: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  permissions: Array<IamPermission>;
};

export type IamRoleAssignment = {
  __typename?: 'IamRoleAssignment';
  createdAt: Scalars['String']['output'];
  currency?: Maybe<Scalars['String']['output']>;
  endsAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  maxApprovalAmount?: Maybe<Scalars['String']['output']>;
  role: IamRole;
  scopeId: Scalars['ID']['output'];
  scopeType: IamScopeType;
  startsAt?: Maybe<Scalars['String']['output']>;
  user: User;
};

export type IamRoleInput = {
  code: Scalars['String']['input'];
  description?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
};

export enum IamScopeType {
  Branch = 'BRANCH',
  Company = 'COMPANY',
  Department = 'DEPARTMENT',
  Project = 'PROJECT'
}

export type ImportStatementInput = {
  bankAccountId: Scalars['ID']['input'];
  closingBalance?: InputMaybe<Scalars['String']['input']>;
  fileName?: InputMaybe<Scalars['String']['input']>;
  lines: Array<StatementLineInput>;
  openingBalance?: InputMaybe<Scalars['String']['input']>;
  periodEnd?: InputMaybe<Scalars['String']['input']>;
  periodStart?: InputMaybe<Scalars['String']['input']>;
};

export type IncomeStatement = {
  __typename?: 'IncomeStatement';
  expenses: StatementSection;
  from: Scalars['String']['output'];
  grossProfit: Scalars['String']['output'];
  netProfit: Scalars['String']['output'];
  revenue: StatementSection;
  to: Scalars['String']['output'];
};

export type InspectionAnswerInput = {
  itemId: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  passed: Scalars['Boolean']['input'];
};

export type InspectionRequestInput = {
  checklistId: Scalars['ID']['input'];
  projectId: Scalars['ID']['input'];
  scheduledAt?: InputMaybe<Scalars['String']['input']>;
};

export enum InspectionStatus {
  Failed = 'FAILED',
  Passed = 'PASSED',
  Requested = 'REQUESTED'
}

export type InvitationResult = {
  __typename?: 'InvitationResult';
  code: Scalars['String']['output'];
  expiresAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  role: Role;
};

export type InvitationRow = {
  __typename?: 'InvitationRow';
  clientName?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  expiresAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  maxUses: Scalars['Int']['output'];
  projectName?: Maybe<Scalars['String']['output']>;
  role: Role;
  status: Scalars['String']['output'];
  usedCount: Scalars['Int']['output'];
};

export type InvoiceLineInput = {
  accountId: Scalars['ID']['input'];
  description: Scalars['String']['input'];
  quantity: Scalars['String']['input'];
  unitPrice: Scalars['String']['input'];
};

export enum InvoiceStatus {
  Cancelled = 'CANCELLED',
  Draft = 'DRAFT',
  Paid = 'PAID',
  PartiallyPaid = 'PARTIALLY_PAID',
  Posted = 'POSTED'
}

export type IssueStockInput = {
  boqItemId?: InputMaybe<Scalars['ID']['input']>;
  costCodeId?: InputMaybe<Scalars['ID']['input']>;
  itemId: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  occurredAt?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  quantity: Scalars['String']['input'];
  reference?: InputMaybe<Scalars['String']['input']>;
  warehouseId: Scalars['ID']['input'];
  wastageQty?: InputMaybe<Scalars['String']['input']>;
};

export type JoinWithCodeInput = {
  code: Scalars['String']['input'];
  device: DeviceInput;
  email?: InputMaybe<Scalars['String']['input']>;
  firstName: Scalars['String']['input'];
  googleIdToken?: InputMaybe<Scalars['String']['input']>;
  lastName: Scalars['String']['input'];
  password?: InputMaybe<Scalars['String']['input']>;
  phone?: InputMaybe<Scalars['String']['input']>;
};

export type JournalEntry = {
  __typename?: 'JournalEntry';
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  exchangeRate: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lines: Array<JournalLine>;
  number: Scalars['String']['output'];
  postedAt?: Maybe<Scalars['String']['output']>;
  project?: Maybe<Project>;
  sourceId?: Maybe<Scalars['String']['output']>;
  sourceType?: Maybe<Scalars['String']['output']>;
  status: JournalStatus;
  totalCredit: Scalars['String']['output'];
  totalDebit: Scalars['String']['output'];
};

export type JournalLine = {
  __typename?: 'JournalLine';
  account: Account;
  amountCurrency?: Maybe<Scalars['String']['output']>;
  credit: Scalars['String']['output'];
  debit: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  entry: JournalEntry;
  id: Scalars['ID']['output'];
  project?: Maybe<Project>;
};

export type JournalLineInput = {
  accountId: Scalars['ID']['input'];
  credit?: InputMaybe<Scalars['String']['input']>;
  debit?: InputMaybe<Scalars['String']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
};

export enum JournalStatus {
  Draft = 'DRAFT',
  Posted = 'POSTED',
  Reversed = 'REVERSED'
}

export type KpiReconciliationCheck = {
  __typename?: 'KpiReconciliationCheck';
  baselineSource: Scalars['String']['output'];
  baselineValue: Scalars['String']['output'];
  code: Scalars['String']['output'];
  comparedSource: Scalars['String']['output'];
  comparedValue: Scalars['String']['output'];
  detail?: Maybe<Scalars['String']['output']>;
  label: Scalars['String']['output'];
  reconciled: Scalars['Boolean']['output'];
  tolerance: Scalars['String']['output'];
  variance: Scalars['String']['output'];
};

export type KpiReconciliationReport = {
  __typename?: 'KpiReconciliationReport';
  checks: Array<KpiReconciliationCheck>;
  companyId: Scalars['ID']['output'];
  from?: Maybe<Scalars['String']['output']>;
  generatedAt: Scalars['String']['output'];
  reconciled: Scalars['Boolean']['output'];
  to?: Maybe<Scalars['String']['output']>;
};

export type LeadInput = {
  branchId?: InputMaybe<Scalars['ID']['input']>;
  contactName?: InputMaybe<Scalars['String']['input']>;
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  email?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  nextFollowUpAt?: InputMaybe<Scalars['String']['input']>;
  notes?: InputMaybe<Scalars['String']['input']>;
  phone?: InputMaybe<Scalars['String']['input']>;
  source?: InputMaybe<Scalars['String']['input']>;
  title?: InputMaybe<Scalars['String']['input']>;
  value?: InputMaybe<Scalars['String']['input']>;
};

export type LeadUpdateInput = {
  contactName?: InputMaybe<Scalars['String']['input']>;
  email?: InputMaybe<Scalars['String']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  nextFollowUpAt?: InputMaybe<Scalars['String']['input']>;
  notes?: InputMaybe<Scalars['String']['input']>;
  phone?: InputMaybe<Scalars['String']['input']>;
  source?: InputMaybe<Scalars['String']['input']>;
  stage?: InputMaybe<CrmLeadStage>;
  title?: InputMaybe<Scalars['String']['input']>;
  value?: InputMaybe<Scalars['String']['input']>;
};

export type LegalEntity = {
  __typename?: 'LegalEntity';
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  currency: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  tin?: Maybe<Scalars['String']['output']>;
  vrn?: Maybe<Scalars['String']['output']>;
};

export type LegalEntityInput = {
  code?: InputMaybe<Scalars['String']['input']>;
  currency?: InputMaybe<Scalars['String']['input']>;
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  name: Scalars['String']['input'];
  tin?: InputMaybe<Scalars['String']['input']>;
  vrn?: InputMaybe<Scalars['String']['input']>;
};

export type LegalJurisdiction = {
  __typename?: 'LegalJurisdiction';
  code: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
};

export enum LocationFlag {
  ClockMismatch = 'CLOCK_MISMATCH',
  MockLocation = 'MOCK_LOCATION',
  NoLocation = 'NO_LOCATION',
  OldCapture = 'OLD_CAPTURE',
  OutsideRadius = 'OUTSIDE_RADIUS',
  PoorAccuracy = 'POOR_ACCURACY'
}

export enum MaintenanceStatus {
  Cancelled = 'CANCELLED',
  Done = 'DONE',
  Scheduled = 'SCHEDULED'
}

export type MatchStatementInput = {
  journalLineId: Scalars['ID']['input'];
  lineId: Scalars['ID']['input'];
};

export type MaterialCategory = {
  __typename?: 'MaterialCategory';
  code: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  parent?: Maybe<MaterialCategory>;
};

export type MaterialCategoryInput = {
  code: Scalars['String']['input'];
  name: Scalars['String']['input'];
  parentId?: InputMaybe<Scalars['ID']['input']>;
};

export type MaterialReconciliationReport = {
  __typename?: 'MaterialReconciliationReport';
  generatedAt: Scalars['String']['output'];
  reconciled: Scalars['Boolean']['output'];
  rows: Array<MaterialReconciliationRow>;
  totals: Array<ReportTotal>;
};

export type MaterialReconciliationRow = {
  __typename?: 'MaterialReconciliationRow';
  adjustmentQuantity: Scalars['String']['output'];
  boqPlannedQuantity: Scalars['String']['output'];
  closingBalanceQuantity: Scalars['String']['output'];
  computedClosingQuantity: Scalars['String']['output'];
  consumedQuantity: Scalars['String']['output'];
  issuedQuantity: Scalars['String']['output'];
  itemCode: Scalars['String']['output'];
  itemId: Scalars['ID']['output'];
  itemName: Scalars['String']['output'];
  projectId?: Maybe<Scalars['ID']['output']>;
  projectName?: Maybe<Scalars['String']['output']>;
  receivedQuantity: Scalars['String']['output'];
  reconciled: Scalars['Boolean']['output'];
  returnedQuantity: Scalars['String']['output'];
  transferNetQuantity: Scalars['String']['output'];
  uom?: Maybe<Scalars['String']['output']>;
  varianceQuantity: Scalars['String']['output'];
  warehouseId?: Maybe<Scalars['ID']['output']>;
  warehouseName?: Maybe<Scalars['String']['output']>;
  wastageQuantity: Scalars['String']['output'];
};

export type Media = {
  __typename?: 'Media';
  capturedAt: Scalars['String']['output'];
  fileKey: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lat?: Maybe<Scalars['Float']['output']>;
  lng?: Maybe<Scalars['Float']['output']>;
  type: MediaType;
};

export type MediaInput = {
  capturedAt: Scalars['String']['input'];
  fileKey: Scalars['String']['input'];
  lat?: InputMaybe<Scalars['Float']['input']>;
  lng?: InputMaybe<Scalars['Float']['input']>;
  type: MediaType;
};

export enum MediaType {
  File = 'FILE',
  Photo = 'PHOTO',
  Video = 'VIDEO'
}

export type MfaSetupPayload = {
  __typename?: 'MfaSetupPayload';
  otpauthUrl: Scalars['String']['output'];
  secret: Scalars['String']['output'];
};

export type MilestoneInput = {
  dueDate?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
  weight?: InputMaybe<Scalars['Int']['input']>;
};

export type Mutation = {
  __typename?: 'Mutation';
  acceptInvitation: User;
  acceptQuotation: CrmQuotation;
  acknowledgeSync: Scalars['Boolean']['output'];
  activateContract: Contract;
  activateSubcontract: SubcontractAgreement;
  addActivityDependency: ProjectActivityDependency;
  addBoqItem: BoqItem;
  addBoqSection: BoqSection;
  addComment: Comment;
  addContractVariation: ContractVariation;
  addCorrectiveAction: CorrectiveAction;
  addCostCommitment: CostCommitment;
  addCrmActivity: CrmActivity;
  addExchangeRate: ExchangeRate;
  addExpense: Expense;
  addProjectMember: ProjectMember;
  addTaxCodeVersion: TaxCodeVersion;
  addTaxRegistration: TaxRegistration;
  addWorkPackage: SubWorkPackage;
  adjustStock: StockMovement;
  allocateEquipment: EquipmentAllocation;
  approveBoq: Boq;
  approveCertificate: ContractCertificate;
  approveContractVariation: ContractVariation;
  approveDocumentVersion: DocumentVersion;
  approvePayrollRun: PayrollRun;
  approveQuotation: CrmQuotation;
  approveRiskAssessment: HseRiskAssessment;
  approveSiteDailyReport: SiteDailyReport;
  approveSubValuation: SubValuation;
  approveTimesheet: Timesheet;
  archiveComment: Scalars['Boolean']['output'];
  assignRole: IamRoleAssignment;
  assignTask: Task;
  autoMatchStatement: Scalars['Int']['output'];
  cancelApproval: ApprovalRequest;
  cancelInvitation: Scalars['Boolean']['output'];
  cancelPurchaseOrder: PurchaseOrder;
  cancelReportSchedule: Scalars['Boolean']['output'];
  changeBudgetLine: BudgetLine;
  changeDocumentStatus: Document;
  changeProjectPhase: Project;
  closeCostCommitment: CostCommitment;
  closeIncident: HseIncident;
  closeNcr: QmsNcr;
  completeCorrectiveAction: CorrectiveAction;
  completeCrmActivity: CrmActivity;
  completeMaintenance: EquipmentMaintenance;
  completeProjectMilestone: ProjectMilestone;
  convertLead: CrmOpportunity;
  createAccount: Account;
  createApprovalWorkflow: ApprovalWorkflow;
  createBankAccount: BankAccount;
  createBoq: Boq;
  createBranch: Branch;
  createBudgetLine: BudgetLine;
  createCertificate: ContractCertificate;
  createClient: Client;
  createComplianceRule: ComplianceRule;
  createComplianceRuleVersion: ComplianceRuleVersion;
  createContract: Contract;
  createCostCenter: CostCenter;
  createCostCode: CostCode;
  createCreditNote: CreditNote;
  createCurrency: Currency;
  createCustomerInvoice: CustomerInvoice;
  createDebitNote: DebitNote;
  createDepartment: Department;
  createEmployee: Employee;
  createEquipment: Equipment;
  createFiscalYear: FiscalYear;
  createIamRole: IamRole;
  createInvitation: InvitationResult;
  createLead: CrmLead;
  createMaterialCategory: MaterialCategory;
  createOpportunity: CrmOpportunity;
  createProject: Project;
  createProjectActivity: ProjectActivity;
  createProjectMilestone: ProjectMilestone;
  createPurchaseOrder: PurchaseOrder;
  createQualityChecklist: QmsChecklist;
  createQuotation: CrmQuotation;
  createRequisition: PurchaseRequisition;
  createRiskAssessment: HseRiskAssessment;
  createSequence: Sequence;
  createSiteDailyReport: SiteDailyReport;
  createStage: Stage;
  createStockItem: StockItem;
  createSubValuation: SubValuation;
  createSubcontract: SubcontractAgreement;
  createSupplierInvoice: SupplierInvoice;
  createTask: Task;
  createTaxRulePack: TaxRulePack;
  createTimesheet: Timesheet;
  createWarehouse: Warehouse;
  createWbsNode: ProjectWbsNode;
  decideApproval: ApprovalRequest;
  decidePurchaseOrder: PurchaseOrder;
  decideRequisition: PurchaseRequisition;
  delegateApproval: ApprovalRequest;
  deleteBoqItem: Scalars['Boolean']['output'];
  editComment: Comment;
  endSupportSession: Scalars['Boolean']['output'];
  exportReportCsv: Scalars['String']['output'];
  generatePayrollRun: PayrollRun;
  importStatement: Scalars['ID']['output'];
  investigateIncident: HseIncident;
  invoiceCertificate: CustomerInvoice;
  issuePpe: HsePpeIssue;
  issueStock: StockMovement;
  joinWithCode: AuthPayload;
  logEquipmentUsage: EquipmentUsageLog;
  logReportExport: Scalars['Boolean']['output'];
  login: AuthPayload;
  loginWithGoogle: AuthPayload;
  logout: Scalars['Boolean']['output'];
  logoutAllDevices: Scalars['Boolean']['output'];
  markAllNotificationsRead: Scalars['Boolean']['output'];
  markNotificationRead: Scalars['Boolean']['output'];
  matchStatementLine: BankStatementLine;
  mfaDisable: Scalars['Boolean']['output'];
  mfaEnable: Scalars['Boolean']['output'];
  mfaSetup: MfaSetupPayload;
  paySupplier: SupplierPayment;
  performInspection: QmsInspection;
  postCreditNote: CreditNote;
  postCustomerInvoice: CustomerInvoice;
  postDebitNote: DebitNote;
  postJournalEntry: JournalEntry;
  postOpeningBalance: JournalEntry;
  postPayrollRun: PayrollRun;
  postSupplierInvoice: SupplierInvoice;
  publishTaxRulePack: TaxRulePack;
  raiseNcr: QmsNcr;
  receivePurchaseOrder: GoodsReceivedNote;
  receiveStock: StockMovement;
  recordAttendance: Attendance;
  recordComplianceEvidence: ComplianceEvidence;
  recordEnvironmentalMonitoring: HseEnvironmentReading;
  recordHseSafetyInspection: HseSafetyInspection;
  recordReceipt: Receipt;
  recordToolboxTalk: HseToolboxTalk;
  refreshReportReadModels: Array<ReportReadModelStatus>;
  refreshSession: AuthPayload;
  registerCompany: AuthPayload;
  registerDevice: Scalars['Boolean']['output'];
  rejectQuotation: CrmQuotation;
  releaseEquipment: EquipmentAllocation;
  removeActivityDependency: Scalars['Boolean']['output'];
  removeProjectMember: Scalars['Boolean']['output'];
  removeTaxRegistration: Scalars['Boolean']['output'];
  reportIncident: HseIncident;
  requestEmailVerification: Scalars['Boolean']['output'];
  requestInspection: QmsInspection;
  requestPasswordReset: RequestResetResult;
  resetPassword: Scalars['Boolean']['output'];
  returnPpe: HsePpeIssue;
  reverseJournalEntry: JournalEntry;
  reverseStockMovement: StockMovement;
  reviewComplianceRule: ComplianceReview;
  reviewReport: ProgressReport;
  reviseQuotation: CrmQuotation;
  revokeRole: Scalars['Boolean']['output'];
  revokeSession: Scalars['Boolean']['output'];
  saveReportAsDocument: Document;
  scheduleMaintenance: EquipmentMaintenance;
  scheduleReport: ReportSchedule;
  sendQuotation: CrmQuotation;
  setBaseCurrency: Currency;
  setCompanyActive: Company;
  setCompanyWideAccess: User;
  setCostForecast: CostForecast;
  setNotificationSetting: NotificationSetting;
  setOpportunityStage: CrmOpportunity;
  setPeriodStatus: AccountingPeriod;
  setRolePermissions: IamRole;
  setUserActive: Scalars['Boolean']['output'];
  signDocumentVersion: DocumentVersion;
  submitCertificate: ContractCertificate;
  submitForApproval: ApprovalRequest;
  submitPurchaseOrder: PurchaseOrder;
  submitQuotation: CrmQuotation;
  submitReport: ProgressReport;
  submitRequisition: PurchaseRequisition;
  submitSiteDailyReport: SiteDailyReport;
  submitStockDraft: StockDraftResult;
  submitSubValuation: SubValuation;
  submitTimesheet: Timesheet;
  superLogin: SuperLoginStep;
  superLogout: Scalars['Boolean']['output'];
  superVerifyCode: SuperAuthPayload;
  transferStock: Array<StockMovement>;
  unlinkClientUser: Scalars['Boolean']['output'];
  unmatchStatementLine: BankStatementLine;
  unregisterDevice: Scalars['Boolean']['output'];
  updateAccount: Account;
  updateApprovalWorkflow: ApprovalWorkflow;
  updateBoqItem: BoqItem;
  updateBranch: Branch;
  updateClient: Client;
  updateContract: Contract;
  updateCostCenter: CostCenter;
  updateCostCode: CostCode;
  updateCurrency: Currency;
  updateDepartment: Department;
  updateEmployee: Employee;
  updateEquipment: Equipment;
  updateLead: CrmLead;
  updateLegalEntity: LegalEntity;
  updatePayslip: Payslip;
  updateProject: Project;
  updateProjectActivity: ProjectActivity;
  updateQuotationDraft: CrmQuotation;
  updateSequence: Sequence;
  updateSiteDailyReport: SiteDailyReport;
  updateStage: Stage;
  updateTaskStatus: Task;
  updateWbsNode: ProjectWbsNode;
  uploadDocument: Document;
  uploadDocumentVersion: Document;
  upsertTaxProfile: TaxProfile;
  verifyEmail: Scalars['Boolean']['output'];
};


export type MutationAcceptInvitationArgs = {
  code: Scalars['String']['input'];
};


export type MutationAcceptQuotationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationAcknowledgeSyncArgs = {
  deviceId: Scalars['String']['input'];
  sequence: Scalars['String']['input'];
};


export type MutationActivateContractArgs = {
  id: Scalars['ID']['input'];
};


export type MutationActivateSubcontractArgs = {
  id: Scalars['ID']['input'];
};


export type MutationAddActivityDependencyArgs = {
  input: ActivityDependencyInput;
};


export type MutationAddBoqItemArgs = {
  input: BoqItemInput;
};


export type MutationAddBoqSectionArgs = {
  input: BoqSectionInput;
};


export type MutationAddCommentArgs = {
  input: AddCommentInput;
};


export type MutationAddContractVariationArgs = {
  input: ContractVariationInput;
};


export type MutationAddCorrectiveActionArgs = {
  input: CorrectiveActionInput;
};


export type MutationAddCostCommitmentArgs = {
  input: CostCommitmentInput;
};


export type MutationAddCrmActivityArgs = {
  input: CrmActivityInput;
};


export type MutationAddExchangeRateArgs = {
  input: ExchangeRateInput;
};


export type MutationAddExpenseArgs = {
  input: ExpenseInput;
};


export type MutationAddProjectMemberArgs = {
  projectId: Scalars['ID']['input'];
  userId: Scalars['ID']['input'];
};


export type MutationAddTaxCodeVersionArgs = {
  input: TaxCodeVersionInput;
};


export type MutationAddTaxRegistrationArgs = {
  input: TaxRegistrationInput;
};


export type MutationAddWorkPackageArgs = {
  input: WorkPackageInput;
};


export type MutationAdjustStockArgs = {
  input: AdjustStockInput;
};


export type MutationAllocateEquipmentArgs = {
  input: EquipmentAllocationInput;
};


export type MutationApproveBoqArgs = {
  id: Scalars['ID']['input'];
};


export type MutationApproveCertificateArgs = {
  id: Scalars['ID']['input'];
};


export type MutationApproveContractVariationArgs = {
  approve: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
};


export type MutationApproveDocumentVersionArgs = {
  approve: Scalars['Boolean']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  versionId: Scalars['ID']['input'];
};


export type MutationApprovePayrollRunArgs = {
  id: Scalars['ID']['input'];
};


export type MutationApproveQuotationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationApproveRiskAssessmentArgs = {
  id: Scalars['ID']['input'];
};


export type MutationApproveSiteDailyReportArgs = {
  id: Scalars['ID']['input'];
};


export type MutationApproveSubValuationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationApproveTimesheetArgs = {
  id: Scalars['ID']['input'];
};


export type MutationArchiveCommentArgs = {
  id: Scalars['ID']['input'];
};


export type MutationAssignRoleArgs = {
  input: AssignRoleInput;
};


export type MutationAssignTaskArgs = {
  assigneeId?: InputMaybe<Scalars['ID']['input']>;
  id: Scalars['ID']['input'];
};


export type MutationAutoMatchStatementArgs = {
  statementId: Scalars['ID']['input'];
};


export type MutationCancelApprovalArgs = {
  requestId: Scalars['ID']['input'];
};


export type MutationCancelInvitationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationCancelPurchaseOrderArgs = {
  input: CancelPurchaseOrderInput;
};


export type MutationCancelReportScheduleArgs = {
  id: Scalars['ID']['input'];
};


export type MutationChangeBudgetLineArgs = {
  id: Scalars['ID']['input'];
  newAmount: Scalars['String']['input'];
  reason: Scalars['String']['input'];
};


export type MutationChangeDocumentStatusArgs = {
  id: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  status: DocumentStatus;
};


export type MutationChangeProjectPhaseArgs = {
  id: Scalars['ID']['input'];
  phase: ProjectPhase;
};


export type MutationCloseCostCommitmentArgs = {
  id: Scalars['ID']['input'];
};


export type MutationCloseIncidentArgs = {
  input: CloseIncidentInput;
};


export type MutationCloseNcrArgs = {
  input: CloseNcrInput;
};


export type MutationCompleteCorrectiveActionArgs = {
  input: CompleteActionInput;
};


export type MutationCompleteCrmActivityArgs = {
  id: Scalars['ID']['input'];
};


export type MutationCompleteMaintenanceArgs = {
  input: CompleteMaintenanceInput;
};


export type MutationCompleteProjectMilestoneArgs = {
  done: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
};


export type MutationConvertLeadArgs = {
  id: Scalars['ID']['input'];
};


export type MutationCreateAccountArgs = {
  input: AccountInput;
};


export type MutationCreateApprovalWorkflowArgs = {
  input: ApprovalWorkflowInput;
};


export type MutationCreateBankAccountArgs = {
  input: BankAccountInput;
};


export type MutationCreateBoqArgs = {
  projectId: Scalars['ID']['input'];
};


export type MutationCreateBranchArgs = {
  input: BranchInput;
};


export type MutationCreateBudgetLineArgs = {
  input: BudgetLineInput;
};


export type MutationCreateCertificateArgs = {
  input: CertificateInput;
};


export type MutationCreateClientArgs = {
  input: ClientInput;
};


export type MutationCreateComplianceRuleArgs = {
  input: ComplianceRuleInput;
};


export type MutationCreateComplianceRuleVersionArgs = {
  input: ComplianceRuleVersionInput;
};


export type MutationCreateContractArgs = {
  input: ContractInput;
};


export type MutationCreateCostCenterArgs = {
  input: CostCenterInput;
};


export type MutationCreateCostCodeArgs = {
  input: CostCodeInput;
};


export type MutationCreateCreditNoteArgs = {
  input: CreateCreditNoteInput;
};


export type MutationCreateCurrencyArgs = {
  input: CurrencyInput;
};


export type MutationCreateCustomerInvoiceArgs = {
  input: CustomerInvoiceInput;
};


export type MutationCreateDebitNoteArgs = {
  input: CreateDebitNoteInput;
};


export type MutationCreateDepartmentArgs = {
  input: DepartmentInput;
};


export type MutationCreateEmployeeArgs = {
  input: EmployeeInput;
};


export type MutationCreateEquipmentArgs = {
  input: EquipmentInput;
};


export type MutationCreateFiscalYearArgs = {
  input: FiscalYearInput;
};


export type MutationCreateIamRoleArgs = {
  input: IamRoleInput;
};


export type MutationCreateInvitationArgs = {
  input: CreateInvitationInput;
};


export type MutationCreateLeadArgs = {
  input: LeadInput;
};


export type MutationCreateMaterialCategoryArgs = {
  input: MaterialCategoryInput;
};


export type MutationCreateOpportunityArgs = {
  input: OpportunityInput;
};


export type MutationCreateProjectArgs = {
  input: ProjectInput;
};


export type MutationCreateProjectActivityArgs = {
  input: ProjectActivityInput;
};


export type MutationCreateProjectMilestoneArgs = {
  input: MilestoneInput;
};


export type MutationCreatePurchaseOrderArgs = {
  input: PurchaseOrderInput;
};


export type MutationCreateQualityChecklistArgs = {
  input: QualityChecklistInput;
};


export type MutationCreateQuotationArgs = {
  input: QuotationInput;
};


export type MutationCreateRequisitionArgs = {
  input: RequisitionInput;
};


export type MutationCreateRiskAssessmentArgs = {
  input: HseRiskInput;
};


export type MutationCreateSequenceArgs = {
  input: SequenceInput;
};


export type MutationCreateSiteDailyReportArgs = {
  input: SiteDailyReportInput;
};


export type MutationCreateStageArgs = {
  input: StageInput;
};


export type MutationCreateStockItemArgs = {
  input: StockItemInput;
};


export type MutationCreateSubValuationArgs = {
  input: SubValuationInput;
};


export type MutationCreateSubcontractArgs = {
  input: SubcontractInput;
};


export type MutationCreateSupplierInvoiceArgs = {
  input: SupplierInvoiceInput;
};


export type MutationCreateTaskArgs = {
  input: TaskInput;
};


export type MutationCreateTaxRulePackArgs = {
  input: TaxRulePackInput;
};


export type MutationCreateTimesheetArgs = {
  input: TimesheetInput;
};


export type MutationCreateWarehouseArgs = {
  input: WarehouseInput;
};


export type MutationCreateWbsNodeArgs = {
  input: WbsNodeInput;
};


export type MutationDecideApprovalArgs = {
  input: DecideApprovalInput;
};


export type MutationDecidePurchaseOrderArgs = {
  input: ProcurementDecisionInput;
};


export type MutationDecideRequisitionArgs = {
  input: ProcurementDecisionInput;
};


export type MutationDelegateApprovalArgs = {
  input: DelegateApprovalInput;
};


export type MutationDeleteBoqItemArgs = {
  id: Scalars['ID']['input'];
};


export type MutationEditCommentArgs = {
  input: EditCommentInput;
};


export type MutationEndSupportSessionArgs = {
  sessionId: Scalars['ID']['input'];
};


export type MutationExportReportCsvArgs = {
  code: Scalars['String']['input'];
  params?: InputMaybe<Scalars['String']['input']>;
};


export type MutationGeneratePayrollRunArgs = {
  input: GeneratePayrollInput;
};


export type MutationImportStatementArgs = {
  input: ImportStatementInput;
};


export type MutationInvestigateIncidentArgs = {
  id: Scalars['ID']['input'];
};


export type MutationInvoiceCertificateArgs = {
  id: Scalars['ID']['input'];
};


export type MutationIssuePpeArgs = {
  input: HsePpeIssueInput;
};


export type MutationIssueStockArgs = {
  input: IssueStockInput;
};


export type MutationJoinWithCodeArgs = {
  input: JoinWithCodeInput;
};


export type MutationLogEquipmentUsageArgs = {
  input: EquipmentUsageInput;
};


export type MutationLogReportExportArgs = {
  filters?: InputMaybe<Scalars['String']['input']>;
  template: Scalars['String']['input'];
};


export type MutationLoginArgs = {
  device: DeviceInput;
  mfaCode?: InputMaybe<Scalars['String']['input']>;
  password: Scalars['String']['input'];
  phone: Scalars['String']['input'];
};


export type MutationLoginWithGoogleArgs = {
  device: DeviceInput;
  idToken: Scalars['String']['input'];
};


export type MutationLogoutArgs = {
  refreshToken?: InputMaybe<Scalars['String']['input']>;
};


export type MutationMarkNotificationReadArgs = {
  id: Scalars['ID']['input'];
};


export type MutationMatchStatementLineArgs = {
  input: MatchStatementInput;
};


export type MutationMfaDisableArgs = {
  code?: InputMaybe<Scalars['String']['input']>;
  password: Scalars['String']['input'];
};


export type MutationMfaEnableArgs = {
  code: Scalars['String']['input'];
};


export type MutationPaySupplierArgs = {
  input: SupplierPaymentInput;
};


export type MutationPerformInspectionArgs = {
  input: PerformInspectionInput;
};


export type MutationPostCreditNoteArgs = {
  id: Scalars['ID']['input'];
};


export type MutationPostCustomerInvoiceArgs = {
  id: Scalars['ID']['input'];
};


export type MutationPostDebitNoteArgs = {
  id: Scalars['ID']['input'];
};


export type MutationPostJournalEntryArgs = {
  input: PostJournalEntryInput;
};


export type MutationPostOpeningBalanceArgs = {
  input: PostJournalEntryInput;
};


export type MutationPostPayrollRunArgs = {
  id: Scalars['ID']['input'];
};


export type MutationPostSupplierInvoiceArgs = {
  id: Scalars['ID']['input'];
};


export type MutationPublishTaxRulePackArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRaiseNcrArgs = {
  input: NcrInput;
};


export type MutationReceivePurchaseOrderArgs = {
  input: GoodsReceivedInput;
};


export type MutationReceiveStockArgs = {
  input: ReceiveStockInput;
};


export type MutationRecordAttendanceArgs = {
  input: AttendanceInput;
};


export type MutationRecordComplianceEvidenceArgs = {
  input: ComplianceEvidenceInput;
};


export type MutationRecordEnvironmentalMonitoringArgs = {
  input: HseEnvironmentReadingInput;
};


export type MutationRecordHseSafetyInspectionArgs = {
  input: HseSafetyInspectionInput;
};


export type MutationRecordReceiptArgs = {
  input: ReceiptInput;
};


export type MutationRecordToolboxTalkArgs = {
  input: HseToolboxInput;
};


export type MutationRefreshSessionArgs = {
  device: DeviceInput;
  refreshToken?: InputMaybe<Scalars['String']['input']>;
};


export type MutationRegisterCompanyArgs = {
  device: DeviceInput;
  input: RegisterCompanyInput;
};


export type MutationRegisterDeviceArgs = {
  deviceId: Scalars['String']['input'];
  platform: Scalars['String']['input'];
  token: Scalars['String']['input'];
};


export type MutationRejectQuotationArgs = {
  input: RejectQuotationInput;
};


export type MutationReleaseEquipmentArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRemoveActivityDependencyArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRemoveProjectMemberArgs = {
  projectId: Scalars['ID']['input'];
  userId: Scalars['ID']['input'];
};


export type MutationRemoveTaxRegistrationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationReportIncidentArgs = {
  input: HseIncidentInput;
};


export type MutationRequestInspectionArgs = {
  input: InspectionRequestInput;
};


export type MutationRequestPasswordResetArgs = {
  identifier: Scalars['String']['input'];
};


export type MutationResetPasswordArgs = {
  code: Scalars['String']['input'];
  newPassword: Scalars['String']['input'];
};


export type MutationReturnPpeArgs = {
  input: HsePpeReturnInput;
};


export type MutationReverseJournalEntryArgs = {
  date?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  reason: Scalars['String']['input'];
};


export type MutationReverseStockMovementArgs = {
  id: Scalars['ID']['input'];
  reason: Scalars['String']['input'];
};


export type MutationReviewComplianceRuleArgs = {
  input: ComplianceReviewInput;
};


export type MutationReviewReportArgs = {
  approve: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
};


export type MutationReviseQuotationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRevokeRoleArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRevokeSessionArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSaveReportAsDocumentArgs = {
  from?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
  to?: InputMaybe<Scalars['String']['input']>;
};


export type MutationScheduleMaintenanceArgs = {
  input: EquipmentMaintenanceInput;
};


export type MutationScheduleReportArgs = {
  input: ReportScheduleInput;
};


export type MutationSendQuotationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSetBaseCurrencyArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSetCompanyActiveArgs = {
  active: Scalars['Boolean']['input'];
  companyId: Scalars['ID']['input'];
  reason: Scalars['String']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationSetCompanyWideAccessArgs = {
  enabled: Scalars['Boolean']['input'];
  userId: Scalars['ID']['input'];
};


export type MutationSetCostForecastArgs = {
  input: CostForecastInput;
};


export type MutationSetNotificationSettingArgs = {
  push: Scalars['Boolean']['input'];
  type: NotificationType;
};


export type MutationSetOpportunityStageArgs = {
  input: OpportunityStageInput;
};


export type MutationSetPeriodStatusArgs = {
  id: Scalars['ID']['input'];
  status: AccountingPeriodStatus;
};


export type MutationSetRolePermissionsArgs = {
  input: SetRolePermissionsInput;
};


export type MutationSetUserActiveArgs = {
  active: Scalars['Boolean']['input'];
  userId: Scalars['ID']['input'];
};


export type MutationSignDocumentVersionArgs = {
  note?: InputMaybe<Scalars['String']['input']>;
  versionId: Scalars['ID']['input'];
};


export type MutationSubmitCertificateArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSubmitForApprovalArgs = {
  input: SubmitApprovalInput;
};


export type MutationSubmitPurchaseOrderArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSubmitQuotationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSubmitReportArgs = {
  input: ReportInput;
};


export type MutationSubmitRequisitionArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSubmitSiteDailyReportArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSubmitStockDraftArgs = {
  input: StockDraftInput;
};


export type MutationSubmitSubValuationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSubmitTimesheetArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSuperLoginArgs = {
  email: Scalars['String']['input'];
  password: Scalars['String']['input'];
};


export type MutationSuperVerifyCodeArgs = {
  code: Scalars['String']['input'];
  loginId: Scalars['ID']['input'];
};


export type MutationTransferStockArgs = {
  input: TransferStockInput;
};


export type MutationUnlinkClientUserArgs = {
  clientId: Scalars['ID']['input'];
  userId: Scalars['ID']['input'];
};


export type MutationUnmatchStatementLineArgs = {
  lineId: Scalars['ID']['input'];
};


export type MutationUnregisterDeviceArgs = {
  deviceId: Scalars['String']['input'];
};


export type MutationUpdateAccountArgs = {
  id: Scalars['ID']['input'];
  input: AccountUpdateInput;
};


export type MutationUpdateApprovalWorkflowArgs = {
  id: Scalars['ID']['input'];
  input: ApprovalWorkflowInput;
};


export type MutationUpdateBoqItemArgs = {
  id: Scalars['ID']['input'];
  input: BoqItemUpdateInput;
};


export type MutationUpdateBranchArgs = {
  id: Scalars['ID']['input'];
  input: BranchUpdateInput;
};


export type MutationUpdateClientArgs = {
  id: Scalars['ID']['input'];
  input: ClientInput;
};


export type MutationUpdateContractArgs = {
  id: Scalars['ID']['input'];
  input: ContractUpdateInput;
};


export type MutationUpdateCostCenterArgs = {
  id: Scalars['ID']['input'];
  input: CostCenterUpdateInput;
};


export type MutationUpdateCostCodeArgs = {
  id: Scalars['ID']['input'];
  input: CostCodeUpdateInput;
};


export type MutationUpdateCurrencyArgs = {
  id: Scalars['ID']['input'];
  input: CurrencyUpdateInput;
};


export type MutationUpdateDepartmentArgs = {
  id: Scalars['ID']['input'];
  input: DepartmentUpdateInput;
};


export type MutationUpdateEmployeeArgs = {
  id: Scalars['ID']['input'];
  input: EmployeeUpdateInput;
};


export type MutationUpdateEquipmentArgs = {
  id: Scalars['ID']['input'];
  input: EquipmentUpdateInput;
};


export type MutationUpdateLeadArgs = {
  id: Scalars['ID']['input'];
  input: LeadUpdateInput;
};


export type MutationUpdateLegalEntityArgs = {
  id: Scalars['ID']['input'];
  input: LegalEntityInput;
};


export type MutationUpdatePayslipArgs = {
  id: Scalars['ID']['input'];
  input: PayslipUpdateInput;
};


export type MutationUpdateProjectArgs = {
  id: Scalars['ID']['input'];
  input: ProjectUpdateInput;
};


export type MutationUpdateProjectActivityArgs = {
  id: Scalars['ID']['input'];
  input: ProjectActivityUpdateInput;
};


export type MutationUpdateQuotationDraftArgs = {
  id: Scalars['ID']['input'];
  input: QuotationDraftInput;
};


export type MutationUpdateSequenceArgs = {
  id: Scalars['ID']['input'];
  input: SequenceUpdateInput;
};


export type MutationUpdateSiteDailyReportArgs = {
  id: Scalars['ID']['input'];
  input: SiteDailyReportUpdateInput;
};


export type MutationUpdateStageArgs = {
  id: Scalars['ID']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  status?: InputMaybe<WorkStatus>;
};


export type MutationUpdateTaskStatusArgs = {
  id: Scalars['ID']['input'];
  status: WorkStatus;
};


export type MutationUpdateWbsNodeArgs = {
  id: Scalars['ID']['input'];
  input: WbsNodeUpdateInput;
};


export type MutationUploadDocumentArgs = {
  input: DocumentInput;
};


export type MutationUploadDocumentVersionArgs = {
  documentId: Scalars['ID']['input'];
  fileUrl: Scalars['String']['input'];
};


export type MutationUpsertTaxProfileArgs = {
  input: TaxProfileInput;
};


export type MutationVerifyEmailArgs = {
  code: Scalars['String']['input'];
};

export type NcrInput = {
  assignedToId?: InputMaybe<Scalars['ID']['input']>;
  description: Scalars['String']['input'];
  dueAt?: InputMaybe<Scalars['String']['input']>;
  inspectionId?: InputMaybe<Scalars['ID']['input']>;
  projectId: Scalars['ID']['input'];
  severity?: InputMaybe<NcrSeverity>;
  title: Scalars['String']['input'];
};

export enum NcrSeverity {
  Critical = 'CRITICAL',
  High = 'HIGH',
  Low = 'LOW',
  Medium = 'MEDIUM'
}

export enum NcrStatus {
  Closed = 'CLOSED',
  Open = 'OPEN'
}

export enum NormalBalance {
  Credit = 'CREDIT',
  Debit = 'DEBIT'
}

export type Notification = {
  __typename?: 'Notification';
  body: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  projectId?: Maybe<Scalars['ID']['output']>;
  readAt?: Maybe<Scalars['String']['output']>;
  targetId?: Maybe<Scalars['String']['output']>;
  targetType?: Maybe<Scalars['String']['output']>;
  title: Scalars['String']['output'];
  type: NotificationType;
};

export type NotificationPage = {
  __typename?: 'NotificationPage';
  items: Array<Notification>;
  unreadCount: Scalars['Int']['output'];
};

export type NotificationSetting = {
  __typename?: 'NotificationSetting';
  push: Scalars['Boolean']['output'];
  type: NotificationType;
};

export enum NotificationType {
  BudgetExceeded = 'BUDGET_EXCEEDED',
  CommentMention = 'COMMENT_MENTION',
  ComplianceEvidenceExpiring = 'COMPLIANCE_EVIDENCE_EXPIRING',
  DocumentRejected = 'DOCUMENT_REJECTED',
  DocumentSent = 'DOCUMENT_SENT',
  DocumentSigned = 'DOCUMENT_SIGNED',
  HseIncidentReported = 'HSE_INCIDENT_REPORTED',
  InviteAccepted = 'INVITE_ACCEPTED',
  PhaseChanged = 'PHASE_CHANGED',
  ReportReviewed = 'REPORT_REVIEWED',
  ReportSubmitted = 'REPORT_SUBMITTED',
  ReportUnverified = 'REPORT_UNVERIFIED',
  TaskAssigned = 'TASK_ASSIGNED',
  TaskOverdue = 'TASK_OVERDUE'
}

export type OpportunityInput = {
  clientId: Scalars['ID']['input'];
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  expectedCloseAt?: InputMaybe<Scalars['String']['input']>;
  probability?: InputMaybe<Scalars['Int']['input']>;
  title: Scalars['String']['input'];
  value?: InputMaybe<Scalars['String']['input']>;
};

export type OpportunityStageInput = {
  id: Scalars['ID']['input'];
  lostReason?: InputMaybe<Scalars['String']['input']>;
  stage: CrmOpportunityStage;
};

export enum PartnerType {
  Consultant = 'CONSULTANT',
  Customer = 'CUSTOMER',
  Subcontractor = 'SUBCONTRACTOR',
  Supplier = 'SUPPLIER'
}

export enum PaymentMethod {
  Bank = 'BANK',
  Cash = 'CASH',
  MobileMoney = 'MOBILE_MONEY',
  Other = 'OTHER'
}

export type PayrollRun = {
  __typename?: 'PayrollRun';
  approvedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  payslips: Array<Payslip>;
  periodEnd: Scalars['String']['output'];
  periodStart: Scalars['String']['output'];
  postedAt?: Maybe<Scalars['String']['output']>;
  status: PayrollStatus;
  totalDeductions: Scalars['String']['output'];
  totalGross: Scalars['String']['output'];
  totalNet: Scalars['String']['output'];
};

export enum PayrollStatus {
  Approved = 'APPROVED',
  Draft = 'DRAFT',
  Posted = 'POSTED'
}

export type Payslip = {
  __typename?: 'Payslip';
  allowancesAmount: Scalars['String']['output'];
  basicAmount: Scalars['String']['output'];
  deductionsAmount: Scalars['String']['output'];
  employee: Employee;
  grossAmount: Scalars['String']['output'];
  hours: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  netAmount: Scalars['String']['output'];
  note?: Maybe<Scalars['String']['output']>;
  overtimeAmount: Scalars['String']['output'];
  overtimeHours: Scalars['String']['output'];
};

export type PayslipUpdateInput = {
  allowancesAmount?: InputMaybe<Scalars['String']['input']>;
  deductionsAmount?: InputMaybe<Scalars['String']['input']>;
  note?: InputMaybe<Scalars['String']['input']>;
};

export type PerformInspectionInput = {
  answers: Array<InspectionAnswerInput>;
  id: Scalars['ID']['input'];
  notes?: InputMaybe<Scalars['String']['input']>;
};

export type PlatformOverview = {
  __typename?: 'PlatformOverview';
  activeCompanies: Scalars['Int']['output'];
  activeProjects: Scalars['Int']['output'];
  newCompaniesThisMonth: Scalars['Int']['output'];
  recentActivity: Array<AuditEntry>;
  reportsToday: Scalars['Int']['output'];
  totalCompanies: Scalars['Int']['output'];
  totalProjects: Scalars['Int']['output'];
  totalUsers: Scalars['Int']['output'];
};

export type PostJournalEntryInput = {
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  date: Scalars['String']['input'];
  description?: InputMaybe<Scalars['String']['input']>;
  exchangeRate?: InputMaybe<Scalars['String']['input']>;
  legalEntityId?: InputMaybe<Scalars['ID']['input']>;
  lines: Array<JournalLineInput>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  sourceId?: InputMaybe<Scalars['ID']['input']>;
  sourceType?: InputMaybe<Scalars['String']['input']>;
};

export type ProcurementDecisionInput = {
  approve: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
  reason?: InputMaybe<Scalars['String']['input']>;
};

export type ProgressReport = {
  __typename?: 'ProgressReport';
  accuracyM?: Maybe<Scalars['Float']['output']>;
  author: User;
  captureLat?: Maybe<Scalars['Float']['output']>;
  captureLng?: Maybe<Scalars['Float']['output']>;
  capturedAt: Scalars['String']['output'];
  distanceFromSite?: Maybe<Scalars['Float']['output']>;
  flags: Array<LocationFlag>;
  id: Scalars['ID']['output'];
  locationVerified: Scalars['Boolean']['output'];
  media: Array<Media>;
  notes?: Maybe<Scalars['String']['output']>;
  progressPercent?: Maybe<Scalars['Int']['output']>;
  projectId: Scalars['ID']['output'];
  receivedAt: Scalars['String']['output'];
  reviewNote?: Maybe<Scalars['String']['output']>;
  reviewedAt?: Maybe<Scalars['String']['output']>;
  status: ReportStatus;
  taskId: Scalars['ID']['output'];
};

export type Project = {
  __typename?: 'Project';
  branch?: Maybe<Branch>;
  client: Client;
  clientId: Scalars['ID']['output'];
  companyId: Scalars['ID']['output'];
  createdAt: Scalars['String']['output'];
  department?: Maybe<Department>;
  description?: Maybe<Scalars['String']['output']>;
  endDate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  members: Array<ProjectMember>;
  name: Scalars['String']['output'];
  phase: ProjectPhase;
  progressPercent: Scalars['Int']['output'];
  signedAt?: Maybe<Scalars['String']['output']>;
  siteLat: Scalars['Float']['output'];
  siteLng: Scalars['Float']['output'];
  siteRadiusM: Scalars['Int']['output'];
  spentTotal?: Maybe<Scalars['String']['output']>;
  startDate?: Maybe<Scalars['String']['output']>;
  totalBudget?: Maybe<Scalars['String']['output']>;
  type: ProjectType;
};

export type ProjectActivity = {
  __typename?: 'ProjectActivity';
  createdAt: Scalars['String']['output'];
  durationDays?: Maybe<Scalars['Int']['output']>;
  endDate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  milestone?: Maybe<ProjectMilestone>;
  name: Scalars['String']['output'];
  progressPct: Scalars['Int']['output'];
  startDate?: Maybe<Scalars['String']['output']>;
  status: WorkStatus;
  wbsNode?: Maybe<ProjectWbsNode>;
  weight: Scalars['Int']['output'];
};

export type ProjectActivityDependency = {
  __typename?: 'ProjectActivityDependency';
  id: Scalars['ID']['output'];
  lagDays: Scalars['Int']['output'];
  predecessor: ProjectActivity;
  successor: ProjectActivity;
  type: Scalars['String']['output'];
};

export type ProjectActivityInput = {
  durationDays?: InputMaybe<Scalars['Int']['input']>;
  endDate?: InputMaybe<Scalars['String']['input']>;
  milestoneId?: InputMaybe<Scalars['ID']['input']>;
  name: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
  startDate?: InputMaybe<Scalars['String']['input']>;
  wbsNodeId?: InputMaybe<Scalars['ID']['input']>;
  weight?: InputMaybe<Scalars['Int']['input']>;
};

export type ProjectActivityUpdateInput = {
  durationDays?: InputMaybe<Scalars['Int']['input']>;
  endDate?: InputMaybe<Scalars['String']['input']>;
  milestoneId?: InputMaybe<Scalars['ID']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  progressPct?: InputMaybe<Scalars['Int']['input']>;
  startDate?: InputMaybe<Scalars['String']['input']>;
  status?: InputMaybe<WorkStatus>;
  wbsNodeId?: InputMaybe<Scalars['ID']['input']>;
  weight?: InputMaybe<Scalars['Int']['input']>;
};

export type ProjectInput = {
  branchId?: InputMaybe<Scalars['ID']['input']>;
  clientId: Scalars['ID']['input'];
  departmentId?: InputMaybe<Scalars['ID']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  endDate?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  siteLat: Scalars['Float']['input'];
  siteLng: Scalars['Float']['input'];
  siteRadiusM?: InputMaybe<Scalars['Int']['input']>;
  startDate?: InputMaybe<Scalars['String']['input']>;
  totalBudget: Scalars['String']['input'];
  type: ProjectType;
};

export type ProjectMember = {
  __typename?: 'ProjectMember';
  id: Scalars['ID']['output'];
  role: Role;
  user: User;
};

export type ProjectMilestone = {
  __typename?: 'ProjectMilestone';
  activityCount: Scalars['Int']['output'];
  completedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  dueDate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  weight: Scalars['Int']['output'];
};

export enum ProjectPhase {
  Completed = 'COMPLETED',
  Construction = 'CONSTRUCTION',
  Handover = 'HANDOVER',
  Planning = 'PLANNING',
  Signing = 'SIGNING'
}

export type ProjectPortfolioRow = {
  __typename?: 'ProjectPortfolioRow';
  budget: Scalars['String']['output'];
  certifiedRevenue: Scalars['String']['output'];
  contractValue: Scalars['String']['output'];
  cost: Scalars['String']['output'];
  health: Scalars['String']['output'];
  marginPct: Scalars['Float']['output'];
  name: Scalars['String']['output'];
  phase: ProjectPhase;
  profit: Scalars['String']['output'];
  progressPercent: Scalars['Float']['output'];
  projectId: Scalars['ID']['output'];
};

export type ProjectProfitability = {
  __typename?: 'ProjectProfitability';
  cost: Scalars['String']['output'];
  marginPct: Scalars['String']['output'];
  profit: Scalars['String']['output'];
  project: Project;
  revenue: Scalars['String']['output'];
};

export type ProjectRef = {
  __typename?: 'ProjectRef';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export enum ProjectType {
  Commercial = 'COMMERCIAL',
  House = 'HOUSE',
  Other = 'OTHER',
  Road = 'ROAD'
}

export type ProjectUpdateInput = {
  branchId?: InputMaybe<Scalars['ID']['input']>;
  departmentId?: InputMaybe<Scalars['ID']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  endDate?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  siteLat: Scalars['Float']['input'];
  siteLng: Scalars['Float']['input'];
  siteRadiusM?: InputMaybe<Scalars['Int']['input']>;
  startDate?: InputMaybe<Scalars['String']['input']>;
  totalBudget: Scalars['String']['input'];
  type: ProjectType;
};

export type ProjectWbsNode = {
  __typename?: 'ProjectWbsNode';
  children: Array<ProjectWbsNode>;
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  parent?: Maybe<ProjectWbsNode>;
};

export type PurchaseOrder = {
  __typename?: 'PurchaseOrder';
  approvedAt?: Maybe<Scalars['String']['output']>;
  approvedBy?: Maybe<User>;
  createdAt: Scalars['String']['output'];
  expectedAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  lines: Array<PurchaseOrderLine>;
  notes?: Maybe<Scalars['String']['output']>;
  number: Scalars['String']['output'];
  orderDate: Scalars['String']['output'];
  project?: Maybe<Project>;
  requisition?: Maybe<PurchaseRequisition>;
  status: PurchaseOrderStatus;
  supplier: Client;
};

export type PurchaseOrderInput = {
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  expectedAt?: InputMaybe<Scalars['String']['input']>;
  lines?: InputMaybe<Array<PurchaseOrderLineInput>>;
  notes?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  requisitionId?: InputMaybe<Scalars['ID']['input']>;
  supplierId: Scalars['ID']['input'];
};

export type PurchaseOrderLine = {
  __typename?: 'PurchaseOrderLine';
  amount: Scalars['String']['output'];
  boqItem?: Maybe<BoqItem>;
  costCode?: Maybe<CostCode>;
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  item?: Maybe<StockItem>;
  quantity: Scalars['String']['output'];
  receivedQty: Scalars['String']['output'];
  taxAmount: Scalars['String']['output'];
  unitPrice: Scalars['String']['output'];
  uom: Scalars['String']['output'];
};

export type PurchaseOrderLineInput = {
  boqItemId?: InputMaybe<Scalars['ID']['input']>;
  costCodeId?: InputMaybe<Scalars['ID']['input']>;
  description: Scalars['String']['input'];
  itemId?: InputMaybe<Scalars['ID']['input']>;
  quantity: Scalars['String']['input'];
  taxAmount?: InputMaybe<Scalars['String']['input']>;
  unitPrice: Scalars['String']['input'];
  uom?: InputMaybe<Scalars['String']['input']>;
};

export enum PurchaseOrderStatus {
  Approved = 'APPROVED',
  Cancelled = 'CANCELLED',
  Draft = 'DRAFT',
  PartiallyReceived = 'PARTIALLY_RECEIVED',
  PendingApproval = 'PENDING_APPROVAL',
  Received = 'RECEIVED'
}

export type PurchaseRequisition = {
  __typename?: 'PurchaseRequisition';
  approvedAt?: Maybe<Scalars['String']['output']>;
  approvedBy?: Maybe<User>;
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lines: Array<PurchaseRequisitionLine>;
  neededBy?: Maybe<Scalars['String']['output']>;
  notes?: Maybe<Scalars['String']['output']>;
  number: Scalars['String']['output'];
  project?: Maybe<Project>;
  rejectReason?: Maybe<Scalars['String']['output']>;
  requestedBy: User;
  status: RequisitionStatus;
};

export type PurchaseRequisitionLine = {
  __typename?: 'PurchaseRequisitionLine';
  amount?: Maybe<Scalars['String']['output']>;
  boqItem?: Maybe<BoqItem>;
  costCode?: Maybe<CostCode>;
  description: Scalars['String']['output'];
  estimatedPrice?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  item?: Maybe<StockItem>;
  quantity: Scalars['String']['output'];
  uom: Scalars['String']['output'];
};

export type QmsChecklist = {
  __typename?: 'QmsChecklist';
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  items: Array<QmsChecklistItem>;
  title: Scalars['String']['output'];
  version: Scalars['Int']['output'];
};

export type QmsChecklistItem = {
  __typename?: 'QmsChecklistItem';
  id: Scalars['ID']['output'];
  question: Scalars['String']['output'];
  requiresPhoto: Scalars['Boolean']['output'];
  weight: Scalars['Int']['output'];
};

export type QmsInspection = {
  __typename?: 'QmsInspection';
  answers?: Maybe<Scalars['String']['output']>;
  checklist: QmsChecklist;
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  notes?: Maybe<Scalars['String']['output']>;
  number: Scalars['String']['output'];
  performedAt?: Maybe<Scalars['String']['output']>;
  project: Project;
  scheduledAt?: Maybe<Scalars['String']['output']>;
  score?: Maybe<Scalars['String']['output']>;
  status: InspectionStatus;
};

export type QmsNcr = {
  __typename?: 'QmsNcr';
  actions: Array<CorrectiveAction>;
  closeNote?: Maybe<Scalars['String']['output']>;
  closedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  description: Scalars['String']['output'];
  dueAt?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  number: Scalars['String']['output'];
  project: Project;
  severity: NcrSeverity;
  status: NcrStatus;
  title: Scalars['String']['output'];
};

export type QualityChecklistInput = {
  items: Array<ChecklistItemInput>;
  title: Scalars['String']['input'];
};

export type Query = {
  __typename?: 'Query';
  accountingPeriods: Array<AccountingPeriod>;
  accounts: Array<Account>;
  activityFeed: Array<ActivityEntry>;
  apAging: AgingReport;
  applicableTaxCodes: Array<TaxCodeVersion>;
  approvalRequest?: Maybe<ApprovalRequest>;
  approvalRequests: Array<ApprovalRequest>;
  approvalWorkflows: Array<ApprovalWorkflow>;
  arAging: AgingReport;
  attendance: Array<Attendance>;
  auditLogs: Array<AuditEntry>;
  balanceSheet: BalanceSheet;
  bankAccountSummary: BankAccountSummary;
  bankAccounts: Array<BankAccount>;
  bankStatementLines: Array<BankStatementLine>;
  boq?: Maybe<Boq>;
  boqMaterialVariance: BoqMaterialVariance;
  boqs: Array<Boq>;
  branches: Array<Branch>;
  budgetChanges: Array<BudgetChange>;
  budgetSummary: BudgetSummary;
  cashFlow: CashFlowStatement;
  client?: Maybe<Client>;
  clients: Array<Client>;
  comments: Array<Comment>;
  companies: Array<CompanySummary>;
  companyDetail: CompanyDetail;
  companyOverview: CompanyOverview;
  complianceJurisdictions: Array<LegalJurisdiction>;
  complianceReport: ComplianceReport;
  complianceRules: Array<ComplianceRule>;
  contract?: Maybe<Contract>;
  contractCertificates: Array<ContractCertificate>;
  contracts: Array<Contract>;
  correctiveActions: Array<CorrectiveAction>;
  costCenters: Array<CostCenter>;
  costCodes: Array<CostCode>;
  costCommitments: Array<CostCommitment>;
  costForecasts: Array<CostForecast>;
  creditNotes: Array<CreditNote>;
  crmActivities: Array<CrmActivity>;
  crmLead?: Maybe<CrmLead>;
  crmLeads: Array<CrmLead>;
  crmOpportunities: Array<CrmOpportunity>;
  crmQuotation?: Maybe<CrmQuotation>;
  crmQuotations: Array<CrmQuotation>;
  currencies: Array<Currency>;
  customerInvoices: Array<CustomerInvoice>;
  debitNotes: Array<DebitNote>;
  departments: Array<Department>;
  documentVersions: Array<DocumentVersion>;
  documents: Array<Document>;
  employees: Array<Employee>;
  equipmentList: Array<Equipment>;
  exchangeRates: Array<ExchangeRate>;
  executiveDashboard: ExecutiveDashboard;
  expenses: Array<Expense>;
  fiscalYears: Array<FiscalYear>;
  goodsReceivedNote?: Maybe<GoodsReceivedNote>;
  goodsReceivedNotes: Array<GoodsReceivedNote>;
  health: Scalars['String']['output'];
  hseEnvironmentReadings: Array<HseEnvironmentReading>;
  hseIncidents: Array<HseIncident>;
  hsePpeIssues: Array<HsePpeIssue>;
  hseRisks: Array<HseRiskAssessment>;
  hseSafetyInspections: Array<HseSafetyInspection>;
  hseToolboxTalks: Array<HseToolboxTalk>;
  iamRoles: Array<IamRole>;
  incomeStatement: IncomeStatement;
  invitations: Array<InvitationRow>;
  journalEntries: Array<JournalEntry>;
  journalEntry?: Maybe<JournalEntry>;
  kpiReconciliation: KpiReconciliationReport;
  legalEntities: Array<LegalEntity>;
  materialCategories: Array<MaterialCategory>;
  materialReconciliation: MaterialReconciliationReport;
  me?: Maybe<User>;
  mobileSyncDevices: Array<SyncDeviceStatus>;
  myApprovalTasks: Array<ApprovalRequest>;
  myEmployee?: Maybe<Employee>;
  mySessions: Array<DeviceSession>;
  myTasks: Array<Task>;
  notificationSettings: Array<NotificationSetting>;
  notifications: NotificationPage;
  payrollCsv: Scalars['String']['output'];
  payrollRun?: Maybe<PayrollRun>;
  payrollRuns: Array<PayrollRun>;
  platformOverview: PlatformOverview;
  project?: Maybe<Project>;
  projectActivities: Array<ProjectActivity>;
  projectCostReport: CostReport;
  projectMilestones: Array<ProjectMilestone>;
  projectProfitability: ProjectProfitability;
  projectWbs: Array<ProjectWbsNode>;
  projects: Array<Project>;
  purchaseOrder?: Maybe<PurchaseOrder>;
  purchaseOrders: Array<PurchaseOrder>;
  qualityChecklists: Array<QmsChecklist>;
  qualityInspections: Array<QmsInspection>;
  qualityNcrs: Array<QmsNcr>;
  receipts: Array<Receipt>;
  report?: Maybe<ProgressReport>;
  reportCatalog: Array<ReportCatalogItem>;
  reportSchedules: Array<ReportSchedule>;
  reports: Array<ProgressReport>;
  requisition?: Maybe<PurchaseRequisition>;
  requisitions: Array<PurchaseRequisition>;
  reviewQueue: Array<QueueReport>;
  roleAssignments: Array<IamRoleAssignment>;
  runReport: ReportRunResult;
  sequences: Array<Sequence>;
  siteDailyReport?: Maybe<SiteDailyReport>;
  siteDailyReports: Array<SiteDailyReport>;
  stages: Array<Stage>;
  stockBalances: Array<StockBalance>;
  stockItems: Array<StockItem>;
  stockMovements: Array<StockMovement>;
  subValuations: Array<SubValuation>;
  subcontract?: Maybe<SubcontractAgreement>;
  subcontracts: Array<SubcontractAgreement>;
  supplierInvoiceMatch: SupplierInvoiceMatch;
  supplierInvoices: Array<SupplierInvoice>;
  supplierPayments: Array<SupplierPayment>;
  syncPull: SyncDelta;
  task?: Maybe<Task>;
  tasks: Array<Task>;
  taxProfiles: Array<TaxProfile>;
  taxRegistrations: Array<TaxRegistration>;
  taxRulePacks: Array<TaxRulePack>;
  taxSummary: TaxSummary;
  team: Array<TeamMember>;
  timesheets: Array<Timesheet>;
  trialBalance: TrialBalance;
  unreadCount: Scalars['Int']['output'];
  warehouses: Array<Warehouse>;
};


export type QueryAccountingPeriodsArgs = {
  fiscalYearId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryAccountsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryActivityFeedArgs = {
  entityId?: InputMaybe<Scalars['ID']['input']>;
  entityType?: InputMaybe<Scalars['String']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryApAgingArgs = {
  asOf?: InputMaybe<Scalars['String']['input']>;
};


export type QueryApplicableTaxCodesArgs = {
  jurisdiction: Scalars['String']['input'];
  onDate: Scalars['String']['input'];
};


export type QueryApprovalRequestArgs = {
  id: Scalars['ID']['input'];
};


export type QueryApprovalRequestsArgs = {
  mine?: InputMaybe<Scalars['Boolean']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<ApprovalStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryArAgingArgs = {
  asOf?: InputMaybe<Scalars['String']['input']>;
};


export type QueryAttendanceArgs = {
  employeeId?: InputMaybe<Scalars['ID']['input']>;
  from?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryAuditLogsArgs = {
  action?: InputMaybe<Scalars['String']['input']>;
  companyId?: InputMaybe<Scalars['ID']['input']>;
  hideRoutine?: InputMaybe<Scalars['Boolean']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryBalanceSheetArgs = {
  asOf?: InputMaybe<Scalars['String']['input']>;
};


export type QueryBankAccountSummaryArgs = {
  accountId: Scalars['ID']['input'];
};


export type QueryBankStatementLinesArgs = {
  accountId: Scalars['ID']['input'];
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<StatementLineStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryBoqArgs = {
  id: Scalars['ID']['input'];
};


export type QueryBoqMaterialVarianceArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryBoqsArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryBranchesArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryBudgetChangesArgs = {
  projectId: Scalars['ID']['input'];
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryBudgetSummaryArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryCashFlowArgs = {
  from?: InputMaybe<Scalars['String']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryClientArgs = {
  id: Scalars['ID']['input'];
};


export type QueryClientsArgs = {
  partnerType?: InputMaybe<PartnerType>;
  search?: InputMaybe<Scalars['String']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCommentsArgs = {
  entityId: Scalars['ID']['input'];
  entityType: Scalars['String']['input'];
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCompaniesArgs = {
  search?: InputMaybe<Scalars['String']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCompanyDetailArgs = {
  companyId: Scalars['ID']['input'];
  reason?: InputMaybe<Scalars['String']['input']>;
};


export type QueryComplianceReportArgs = {
  jurisdiction?: InputMaybe<Scalars['String']['input']>;
  legalEntityId?: InputMaybe<Scalars['ID']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryComplianceRulesArgs = {
  jurisdiction?: InputMaybe<Scalars['String']['input']>;
  legalEntityId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryContractArgs = {
  id: Scalars['ID']['input'];
};


export type QueryContractCertificatesArgs = {
  contractId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryContractsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<ContractStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCorrectiveActionsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  sourceId?: InputMaybe<Scalars['ID']['input']>;
  sourceType?: InputMaybe<Scalars['String']['input']>;
  status?: InputMaybe<ActionStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCostCentersArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCostCommitmentsArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryCostForecastsArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryCreditNotesArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCrmActivitiesArgs = {
  entityId: Scalars['ID']['input'];
  entityType: Scalars['String']['input'];
};


export type QueryCrmLeadArgs = {
  id: Scalars['ID']['input'];
};


export type QueryCrmLeadsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  stage?: InputMaybe<CrmLeadStage>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCrmOpportunitiesArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  stage?: InputMaybe<CrmOpportunityStage>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCrmQuotationArgs = {
  id: Scalars['ID']['input'];
};


export type QueryCrmQuotationsArgs = {
  clientId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<QuotationStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryCustomerInvoicesArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryDebitNotesArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryDepartmentsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryDocumentVersionsArgs = {
  category: DocumentCategory;
  projectId: Scalars['ID']['input'];
  title: Scalars['String']['input'];
};


export type QueryDocumentsArgs = {
  category?: InputMaybe<DocumentCategory>;
  includeOld?: InputMaybe<Scalars['Boolean']['input']>;
  projectId: Scalars['ID']['input'];
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryEmployeesArgs = {
  search?: InputMaybe<Scalars['String']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<EmployeeStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryEquipmentListArgs = {
  search?: InputMaybe<Scalars['String']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<EquipmentStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryExchangeRatesArgs = {
  currencyId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryExecutiveDashboardArgs = {
  asOf?: InputMaybe<Scalars['String']['input']>;
  from?: InputMaybe<Scalars['String']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryExpensesArgs = {
  projectId: Scalars['ID']['input'];
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryGoodsReceivedNoteArgs = {
  id: Scalars['ID']['input'];
};


export type QueryGoodsReceivedNotesArgs = {
  purchaseOrderId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryHseEnvironmentReadingsArgs = {
  category?: InputMaybe<HseEnvironmentCategory>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryHseIncidentsArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<HseIncidentStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryHsePpeIssuesArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<HsePpeStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryHseRisksArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryHseSafetyInspectionsArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryHseToolboxTalksArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryIamRolesArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryIncomeStatementArgs = {
  from?: InputMaybe<Scalars['String']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryInvitationsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryJournalEntriesArgs = {
  periodId?: InputMaybe<Scalars['ID']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryJournalEntryArgs = {
  id: Scalars['ID']['input'];
};


export type QueryKpiReconciliationArgs = {
  from?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryLegalEntitiesArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryMaterialReconciliationArgs = {
  from?: InputMaybe<Scalars['String']['input']>;
  itemId?: InputMaybe<Scalars['ID']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
  warehouseId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryMyTasksArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<WorkStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryNotificationsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
  unreadOnly?: InputMaybe<Scalars['Boolean']['input']>;
};


export type QueryPayrollCsvArgs = {
  payrollRunId: Scalars['ID']['input'];
};


export type QueryPayrollRunArgs = {
  id: Scalars['ID']['input'];
};


export type QueryPayrollRunsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryProjectArgs = {
  id: Scalars['ID']['input'];
};


export type QueryProjectActivitiesArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryProjectCostReportArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryProjectMilestonesArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryProjectProfitabilityArgs = {
  from?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryProjectWbsArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryProjectsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryPurchaseOrderArgs = {
  id: Scalars['ID']['input'];
};


export type QueryPurchaseOrdersArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<PurchaseOrderStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryQualityChecklistsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryQualityInspectionsArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<InspectionStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryQualityNcrsArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<NcrStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryReceiptsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryReportArgs = {
  id: Scalars['ID']['input'];
};


export type QueryReportCatalogArgs = {
  category?: InputMaybe<Scalars['String']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QueryReportsArgs = {
  onlyUnverified?: InputMaybe<Scalars['Boolean']['input']>;
  projectId: Scalars['ID']['input'];
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<ReportStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryRequisitionArgs = {
  id: Scalars['ID']['input'];
};


export type QueryRequisitionsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<RequisitionStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryReviewQueueArgs = {
  onlyUnverified?: InputMaybe<Scalars['Boolean']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryRoleAssignmentsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
  userId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryRunReportArgs = {
  code: Scalars['String']['input'];
  params?: InputMaybe<Scalars['String']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QuerySiteDailyReportArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySiteDailyReportsArgs = {
  from?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<DailyReportStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryStagesArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryStockBalancesArgs = {
  itemId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
  warehouseId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryStockMovementsArgs = {
  itemId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
  warehouseId?: InputMaybe<Scalars['ID']['input']>;
};


export type QuerySubValuationsArgs = {
  agreementId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QuerySubcontractArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySubcontractsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<SubcontractStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QuerySupplierInvoiceMatchArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySupplierInvoicesArgs = {
  projectId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QuerySupplierPaymentsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QuerySyncPullArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  appVersion?: InputMaybe<Scalars['String']['input']>;
  deviceId: Scalars['String']['input'];
  deviceName?: InputMaybe<Scalars['String']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryTaskArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTasksArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryTaxRegistrationsArgs = {
  legalEntityId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryTaxRulePacksArgs = {
  jurisdiction?: InputMaybe<Scalars['String']['input']>;
};


export type QueryTaxSummaryArgs = {
  from?: InputMaybe<Scalars['String']['input']>;
  to?: InputMaybe<Scalars['String']['input']>;
};


export type QueryTeamArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryTimesheetsArgs = {
  employeeId?: InputMaybe<Scalars['ID']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<TimesheetStatus>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryTrialBalanceArgs = {
  asOf?: InputMaybe<Scalars['String']['input']>;
};

export type QueueReport = {
  __typename?: 'QueueReport';
  authorName: Scalars['String']['output'];
  capturedAt: Scalars['String']['output'];
  distanceFromSite?: Maybe<Scalars['Float']['output']>;
  flags: Array<LocationFlag>;
  id: Scalars['ID']['output'];
  locationVerified: Scalars['Boolean']['output'];
  photoCount: Scalars['Int']['output'];
  projectId: Scalars['ID']['output'];
  projectName: Scalars['String']['output'];
  receivedAt: Scalars['String']['output'];
  status: ReportStatus;
  taskTitle: Scalars['String']['output'];
};

export type QuotationDraftInput = {
  lines?: InputMaybe<Array<QuotationLineInput>>;
  notes?: InputMaybe<Scalars['String']['input']>;
  taxAmount?: InputMaybe<Scalars['String']['input']>;
  validUntil?: InputMaybe<Scalars['String']['input']>;
};

export type QuotationInput = {
  clientId: Scalars['ID']['input'];
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  lines: Array<QuotationLineInput>;
  notes?: InputMaybe<Scalars['String']['input']>;
  opportunityId?: InputMaybe<Scalars['ID']['input']>;
  taxAmount?: InputMaybe<Scalars['String']['input']>;
  validUntil?: InputMaybe<Scalars['String']['input']>;
};

export type QuotationLineInput = {
  description: Scalars['String']['input'];
  quantity: Scalars['String']['input'];
  unitPrice: Scalars['String']['input'];
};

export enum QuotationStatus {
  Accepted = 'ACCEPTED',
  Approved = 'APPROVED',
  Draft = 'DRAFT',
  Rejected = 'REJECTED',
  Sent = 'SENT',
  Submitted = 'SUBMITTED'
}

export type Receipt = {
  __typename?: 'Receipt';
  amount: Scalars['String']['output'];
  client: Client;
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  invoice?: Maybe<CustomerInvoice>;
  method: PaymentMethod;
  number: Scalars['String']['output'];
  reference?: Maybe<Scalars['String']['output']>;
};

export type ReceiptInput = {
  amount: Scalars['String']['input'];
  cashAccountId: Scalars['ID']['input'];
  clientId?: InputMaybe<Scalars['ID']['input']>;
  date: Scalars['String']['input'];
  invoiceId?: InputMaybe<Scalars['ID']['input']>;
  method?: InputMaybe<PaymentMethod>;
  reference?: InputMaybe<Scalars['String']['input']>;
};

export type ReceiveStockInput = {
  boqItemId?: InputMaybe<Scalars['ID']['input']>;
  costCodeId?: InputMaybe<Scalars['ID']['input']>;
  itemId: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  occurredAt?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  quantity: Scalars['String']['input'];
  reference?: InputMaybe<Scalars['String']['input']>;
  unitCost: Scalars['String']['input'];
  warehouseId: Scalars['ID']['input'];
};

export type RegisterCompanyInput = {
  companyName: Scalars['String']['input'];
  email?: InputMaybe<Scalars['String']['input']>;
  firstName: Scalars['String']['input'];
  lastName: Scalars['String']['input'];
  password: Scalars['String']['input'];
  phone: Scalars['String']['input'];
};

export type RejectQuotationInput = {
  id: Scalars['ID']['input'];
  reason: Scalars['String']['input'];
};

export type ReportCatalogItem = {
  __typename?: 'ReportCatalogItem';
  category: Scalars['String']['output'];
  code: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  filters: Array<Scalars['String']['output']>;
  permissions: Array<Scalars['String']['output']>;
  supportsCsv: Scalars['Boolean']['output'];
  title: Scalars['String']['output'];
};

export type ReportColumn = {
  __typename?: 'ReportColumn';
  key: Scalars['String']['output'];
  label: Scalars['String']['output'];
  numeric: Scalars['Boolean']['output'];
};

export type ReportDelivery = {
  __typename?: 'ReportDelivery';
  deliveredAt: Scalars['String']['output'];
  error?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  recipients: Array<Scalars['String']['output']>;
  status: ReportDeliveryStatus;
};

export enum ReportDeliveryStatus {
  Failed = 'FAILED',
  Sent = 'SENT'
}

export enum ReportFrequency {
  Daily = 'DAILY',
  Monthly = 'MONTHLY',
  Weekly = 'WEEKLY'
}

export type ReportInput = {
  accuracyM?: InputMaybe<Scalars['Float']['input']>;
  capturedAt: Scalars['String']['input'];
  clientReportId: Scalars['String']['input'];
  lat?: InputMaybe<Scalars['Float']['input']>;
  lng?: InputMaybe<Scalars['Float']['input']>;
  media: Array<MediaInput>;
  mockLocation?: InputMaybe<Scalars['Boolean']['input']>;
  notes?: InputMaybe<Scalars['String']['input']>;
  progressPercent?: InputMaybe<Scalars['Int']['input']>;
  taskId: Scalars['ID']['input'];
};

export type ReportReadModelStatus = {
  __typename?: 'ReportReadModelStatus';
  driftedRows: Scalars['Int']['output'];
  lastReconciled?: Maybe<Scalars['Boolean']['output']>;
  modelName: Scalars['String']['output'];
  refreshedAt: Scalars['String']['output'];
  rows: Scalars['Int']['output'];
};

export type ReportReconciliation = {
  __typename?: 'ReportReconciliation';
  inventoryBalanced: Scalars['Boolean']['output'];
  inventoryGlValue: Scalars['String']['output'];
  inventoryVariance: Scalars['String']['output'];
  trialBalanceBalanced: Scalars['Boolean']['output'];
  trialBalanceDifference: Scalars['String']['output'];
};

export type ReportRunResult = {
  __typename?: 'ReportRunResult';
  code: Scalars['String']['output'];
  columns: Array<ReportColumn>;
  generatedAt: Scalars['String']['output'];
  rowCount: Scalars['Int']['output'];
  rows: Array<Scalars['String']['output']>;
  title: Scalars['String']['output'];
  totals: Array<ReportTotal>;
};

export type ReportSchedule = {
  __typename?: 'ReportSchedule';
  active: Scalars['Boolean']['output'];
  createdAt: Scalars['String']['output'];
  deliveries: Array<ReportDelivery>;
  filters: Scalars['String']['output'];
  format: Scalars['String']['output'];
  frequency: ReportFrequency;
  id: Scalars['ID']['output'];
  language: Scalars['String']['output'];
  lastRunAt?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  nextRunAt: Scalars['String']['output'];
  recipients: Array<Scalars['String']['output']>;
  template: ReportTemplate;
};

export type ReportScheduleInput = {
  filters?: InputMaybe<Scalars['String']['input']>;
  frequency: ReportFrequency;
  language?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  recipients: Array<Scalars['String']['input']>;
  template: ReportTemplate;
};

export enum ReportStatus {
  Approved = 'APPROVED',
  PendingReview = 'PENDING_REVIEW',
  Rejected = 'REJECTED'
}

export enum ReportTemplate {
  ApAging = 'AP_AGING',
  ArAging = 'AR_AGING',
  ExecutiveDashboard = 'EXECUTIVE_DASHBOARD',
  IncomeStatement = 'INCOME_STATEMENT',
  TrialBalance = 'TRIAL_BALANCE'
}

export type ReportTotal = {
  __typename?: 'ReportTotal';
  label: Scalars['String']['output'];
  value: Scalars['String']['output'];
};

export type RequestResetResult = {
  __typename?: 'RequestResetResult';
  message: Scalars['String']['output'];
  sent: Scalars['Boolean']['output'];
};

export type RequisitionInput = {
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  departmentId?: InputMaybe<Scalars['ID']['input']>;
  lines: Array<RequisitionLineInput>;
  neededBy?: InputMaybe<Scalars['String']['input']>;
  notes?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
};

export type RequisitionLineInput = {
  boqItemId?: InputMaybe<Scalars['ID']['input']>;
  costCodeId?: InputMaybe<Scalars['ID']['input']>;
  description: Scalars['String']['input'];
  estimatedPrice?: InputMaybe<Scalars['String']['input']>;
  itemId?: InputMaybe<Scalars['ID']['input']>;
  quantity: Scalars['String']['input'];
  uom?: InputMaybe<Scalars['String']['input']>;
};

export enum RequisitionStatus {
  Approved = 'APPROVED',
  Cancelled = 'CANCELLED',
  Draft = 'DRAFT',
  Rejected = 'REJECTED',
  Submitted = 'SUBMITTED'
}

export enum Role {
  Accountant = 'ACCOUNTANT',
  Client = 'CLIENT',
  Engineer = 'ENGINEER',
  Owner = 'OWNER',
  Supervisor = 'SUPERVISOR',
  Worker = 'WORKER'
}

export type Sequence = {
  __typename?: 'Sequence';
  id: Scalars['ID']['output'];
  key: Scalars['String']['output'];
  nextNumber: Scalars['Int']['output'];
  padding: Scalars['Int']['output'];
  prefix: Scalars['String']['output'];
  year: Scalars['Int']['output'];
};

export type SequenceInput = {
  key: Scalars['String']['input'];
  padding?: InputMaybe<Scalars['Int']['input']>;
  prefix: Scalars['String']['input'];
  year?: InputMaybe<Scalars['Int']['input']>;
};

export type SequenceUpdateInput = {
  padding?: InputMaybe<Scalars['Int']['input']>;
  prefix?: InputMaybe<Scalars['String']['input']>;
};

export type SetRolePermissionsInput = {
  permissions: Array<IamPermissionInput>;
  roleId: Scalars['ID']['input'];
};

export type SiteDailyReport = {
  __typename?: 'SiteDailyReport';
  approvedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  labourCount: Scalars['Int']['output'];
  lines: Array<SiteDailyReportLine>;
  notes?: Maybe<Scalars['String']['output']>;
  plantCount: Scalars['Int']['output'];
  project: Project;
  status: DailyReportStatus;
  weather?: Maybe<Scalars['String']['output']>;
};

export type SiteDailyReportInput = {
  date: Scalars['String']['input'];
  labourCount?: InputMaybe<Scalars['Int']['input']>;
  lines?: InputMaybe<Array<SiteDailyReportLineInput>>;
  notes?: InputMaybe<Scalars['String']['input']>;
  plantCount?: InputMaybe<Scalars['Int']['input']>;
  projectId: Scalars['ID']['input'];
  weather?: InputMaybe<Scalars['String']['input']>;
};

export type SiteDailyReportLine = {
  __typename?: 'SiteDailyReportLine';
  activity?: Maybe<ProjectActivity>;
  description: Scalars['String']['output'];
  equipmentHours?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  labourCount: Scalars['Int']['output'];
  note?: Maybe<Scalars['String']['output']>;
  quantity?: Maybe<Scalars['String']['output']>;
  uom?: Maybe<Scalars['String']['output']>;
};

export type SiteDailyReportLineInput = {
  activityId?: InputMaybe<Scalars['ID']['input']>;
  description: Scalars['String']['input'];
  equipmentHours?: InputMaybe<Scalars['String']['input']>;
  labourCount?: InputMaybe<Scalars['Int']['input']>;
  note?: InputMaybe<Scalars['String']['input']>;
  quantity?: InputMaybe<Scalars['String']['input']>;
  uom?: InputMaybe<Scalars['String']['input']>;
};

export type SiteDailyReportUpdateInput = {
  labourCount?: InputMaybe<Scalars['Int']['input']>;
  lines?: InputMaybe<Array<SiteDailyReportLineInput>>;
  notes?: InputMaybe<Scalars['String']['input']>;
  plantCount?: InputMaybe<Scalars['Int']['input']>;
  weather?: InputMaybe<Scalars['String']['input']>;
};

export type Stage = {
  __typename?: 'Stage';
  doneCount: Scalars['Int']['output'];
  endDate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  position: Scalars['Int']['output'];
  projectId: Scalars['ID']['output'];
  startDate?: Maybe<Scalars['String']['output']>;
  status: WorkStatus;
  taskCount: Scalars['Int']['output'];
  tasks: Array<Task>;
};

export type StageInput = {
  endDate?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  position?: InputMaybe<Scalars['Int']['input']>;
  projectId: Scalars['ID']['input'];
  startDate?: InputMaybe<Scalars['String']['input']>;
};

export type StatementLineInput = {
  credit?: InputMaybe<Scalars['String']['input']>;
  date: Scalars['String']['input'];
  debit?: InputMaybe<Scalars['String']['input']>;
  description: Scalars['String']['input'];
  reference?: InputMaybe<Scalars['String']['input']>;
};

export enum StatementLineStatus {
  Ignored = 'IGNORED',
  Matched = 'MATCHED',
  Unmatched = 'UNMATCHED'
}

export type StatementRow = {
  __typename?: 'StatementRow';
  account: Account;
  amount: Scalars['String']['output'];
};

export type StatementSection = {
  __typename?: 'StatementSection';
  rows: Array<StatementRow>;
  title: Scalars['String']['output'];
  total: Scalars['String']['output'];
};

export type StockBalance = {
  __typename?: 'StockBalance';
  averageCost: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  item: StockItem;
  quantity: Scalars['String']['output'];
  value: Scalars['String']['output'];
  warehouse: Warehouse;
};

export type StockDraftBalance = {
  __typename?: 'StockDraftBalance';
  averageCost: Scalars['String']['output'];
  itemId: Scalars['ID']['output'];
  quantity: Scalars['String']['output'];
  value: Scalars['String']['output'];
  warehouseId: Scalars['ID']['output'];
};

export type StockDraftInput = {
  boqItemId?: InputMaybe<Scalars['ID']['input']>;
  costCodeId?: InputMaybe<Scalars['ID']['input']>;
  fromWarehouseId?: InputMaybe<Scalars['ID']['input']>;
  itemId: Scalars['ID']['input'];
  kind: StockDraftKind;
  note?: InputMaybe<Scalars['String']['input']>;
  occurredAt?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  quantity?: InputMaybe<Scalars['String']['input']>;
  quantityDelta?: InputMaybe<Scalars['String']['input']>;
  reason?: InputMaybe<Scalars['String']['input']>;
  reference?: InputMaybe<Scalars['String']['input']>;
  toWarehouseId?: InputMaybe<Scalars['ID']['input']>;
  unitCost?: InputMaybe<Scalars['String']['input']>;
  warehouseId?: InputMaybe<Scalars['ID']['input']>;
  wastageQty?: InputMaybe<Scalars['String']['input']>;
};

export enum StockDraftKind {
  Adjust = 'ADJUST',
  Issue = 'ISSUE',
  Receive = 'RECEIVE',
  Transfer = 'TRANSFER'
}

export enum StockDraftOutcome {
  Accepted = 'ACCEPTED',
  Held = 'HELD',
  Rejected = 'REJECTED'
}

export type StockDraftResult = {
  __typename?: 'StockDraftResult';
  balance?: Maybe<StockDraftBalance>;
  code?: Maybe<Scalars['String']['output']>;
  itemId: Scalars['ID']['output'];
  kind: StockDraftKind;
  message?: Maybe<Scalars['String']['output']>;
  movementIds: Array<Scalars['ID']['output']>;
  outcome: StockDraftOutcome;
  quantity: Scalars['String']['output'];
  replayed: Scalars['Boolean']['output'];
  warehouseId: Scalars['ID']['output'];
};

export type StockItem = {
  __typename?: 'StockItem';
  baseUom: Scalars['String']['output'];
  category?: Maybe<MaterialCategory>;
  createdAt: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  isStocked: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  reorderLevel?: Maybe<Scalars['String']['output']>;
  sku: Scalars['String']['output'];
  valuationMethod: Scalars['String']['output'];
};

export type StockItemInput = {
  baseUom?: InputMaybe<Scalars['String']['input']>;
  categoryId?: InputMaybe<Scalars['ID']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  isStocked?: InputMaybe<Scalars['Boolean']['input']>;
  name: Scalars['String']['input'];
  reorderLevel?: InputMaybe<Scalars['String']['input']>;
  sku: Scalars['String']['input'];
};

export type StockMovement = {
  __typename?: 'StockMovement';
  boqItem?: Maybe<BoqItem>;
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  item: StockItem;
  note?: Maybe<Scalars['String']['output']>;
  occurredAt: Scalars['String']['output'];
  project?: Maybe<Project>;
  quantity: Scalars['String']['output'];
  reference?: Maybe<Scalars['String']['output']>;
  reversalOfId?: Maybe<Scalars['ID']['output']>;
  transferGroupId?: Maybe<Scalars['ID']['output']>;
  type: StockMovementType;
  unitCost: Scalars['String']['output'];
  value: Scalars['String']['output'];
  warehouse: Warehouse;
  wastageQty: Scalars['String']['output'];
};

export enum StockMovementType {
  Adjustment = 'ADJUSTMENT',
  Consumption = 'CONSUMPTION',
  Issue = 'ISSUE',
  Opening = 'OPENING',
  Receipt = 'RECEIPT',
  Return = 'RETURN',
  TransferIn = 'TRANSFER_IN',
  TransferOut = 'TRANSFER_OUT'
}

export type SubValuation = {
  __typename?: 'SubValuation';
  advanceRecovery: Scalars['String']['output'];
  approvedAt?: Maybe<Scalars['String']['output']>;
  createdAt: Scalars['String']['output'];
  grossAmount: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  journalEntryId?: Maybe<Scalars['ID']['output']>;
  lines: Array<SubValuationLine>;
  netAmount: Scalars['String']['output'];
  number: Scalars['String']['output'];
  periodEnd: Scalars['String']['output'];
  periodStart: Scalars['String']['output'];
  retentionAmount: Scalars['String']['output'];
  status: ValuationStatus;
};

export type SubValuationInput = {
  advanceRecovery?: InputMaybe<Scalars['String']['input']>;
  agreementId: Scalars['ID']['input'];
  lines: Array<SubValuationLineInput>;
  periodEnd: Scalars['String']['input'];
  periodStart: Scalars['String']['input'];
};

export type SubValuationLine = {
  __typename?: 'SubValuationLine';
  amount: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  package: SubWorkPackage;
  quantity: Scalars['String']['output'];
  rate: Scalars['String']['output'];
};

export type SubValuationLineInput = {
  packageId: Scalars['ID']['input'];
  quantity: Scalars['String']['input'];
};

export type SubWorkPackage = {
  __typename?: 'SubWorkPackage';
  amount: Scalars['String']['output'];
  code: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  quantity: Scalars['String']['output'];
  rate: Scalars['String']['output'];
  uom: Scalars['String']['output'];
};

export type SubcontractAgreement = {
  __typename?: 'SubcontractAgreement';
  advanceAmount: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  endDate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  number: Scalars['String']['output'];
  packages: Array<SubWorkPackage>;
  project: Project;
  retentionPct: Scalars['String']['output'];
  signedAt?: Maybe<Scalars['String']['output']>;
  startDate?: Maybe<Scalars['String']['output']>;
  status: SubcontractStatus;
  subcontractor: Client;
  title: Scalars['String']['output'];
  valuations: Array<SubValuation>;
  value: Scalars['String']['output'];
};

export type SubcontractInput = {
  advanceAmount?: InputMaybe<Scalars['String']['input']>;
  endDate?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
  retentionPct?: InputMaybe<Scalars['String']['input']>;
  startDate?: InputMaybe<Scalars['String']['input']>;
  subcontractorId: Scalars['ID']['input'];
  title: Scalars['String']['input'];
  value: Scalars['String']['input'];
};

export enum SubcontractStatus {
  Active = 'ACTIVE',
  Completed = 'COMPLETED',
  Draft = 'DRAFT',
  Terminated = 'TERMINATED'
}

export type SubmitApprovalInput = {
  amount?: InputMaybe<Scalars['String']['input']>;
  currency?: InputMaybe<Scalars['String']['input']>;
  entityId: Scalars['ID']['input'];
  entityType: Scalars['String']['input'];
  payload?: InputMaybe<Scalars['String']['input']>;
  workflowCode?: InputMaybe<Scalars['String']['input']>;
};

export type SuperAuthPayload = {
  __typename?: 'SuperAuthPayload';
  expiresAt: Scalars['String']['output'];
  firstName: Scalars['String']['output'];
  lastName: Scalars['String']['output'];
  token: Scalars['String']['output'];
};

export type SuperLoginStep = {
  __typename?: 'SuperLoginStep';
  loginId: Scalars['ID']['output'];
  message: Scalars['String']['output'];
};

export type SupplierInvoice = {
  __typename?: 'SupplierInvoice';
  createdAt: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  dueDate?: Maybe<Scalars['String']['output']>;
  grn?: Maybe<GoodsReceivedNote>;
  id: Scalars['ID']['output'];
  internalNumber: Scalars['String']['output'];
  invoiceDate: Scalars['String']['output'];
  lines: Array<SupplierInvoiceLine>;
  number: Scalars['String']['output'];
  paidAmount: Scalars['String']['output'];
  project?: Maybe<Project>;
  purchaseOrder?: Maybe<PurchaseOrder>;
  status: InvoiceStatus;
  subtotal: Scalars['String']['output'];
  supplier: Client;
  taxAmount: Scalars['String']['output'];
  taxCodeVersionId?: Maybe<Scalars['ID']['output']>;
  taxRate?: Maybe<Scalars['String']['output']>;
  total: Scalars['String']['output'];
};

export type SupplierInvoiceInput = {
  currencyId?: InputMaybe<Scalars['ID']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  dueDate?: InputMaybe<Scalars['String']['input']>;
  grnId?: InputMaybe<Scalars['ID']['input']>;
  invoiceDate: Scalars['String']['input'];
  lines: Array<InvoiceLineInput>;
  number: Scalars['String']['input'];
  projectId?: InputMaybe<Scalars['ID']['input']>;
  purchaseOrderId?: InputMaybe<Scalars['ID']['input']>;
  supplierId: Scalars['ID']['input'];
  taxAmount?: InputMaybe<Scalars['String']['input']>;
  taxCodeVersionId?: InputMaybe<Scalars['ID']['input']>;
};

export type SupplierInvoiceLine = {
  __typename?: 'SupplierInvoiceLine';
  account: Account;
  amount: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  quantity: Scalars['String']['output'];
  unitPrice: Scalars['String']['output'];
};

export type SupplierInvoiceMatch = {
  __typename?: 'SupplierInvoiceMatch';
  invoicedValue: Scalars['String']['output'];
  orderedValue: Scalars['String']['output'];
  receivedValue: Scalars['String']['output'];
  remainingValue: Scalars['String']['output'];
};

export type SupplierPayment = {
  __typename?: 'SupplierPayment';
  amount: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  date: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  invoice?: Maybe<SupplierInvoice>;
  method: PaymentMethod;
  number: Scalars['String']['output'];
  reference?: Maybe<Scalars['String']['output']>;
  supplier: Client;
};

export type SupplierPaymentInput = {
  amount: Scalars['String']['input'];
  cashAccountId: Scalars['ID']['input'];
  date: Scalars['String']['input'];
  invoiceId?: InputMaybe<Scalars['ID']['input']>;
  method?: InputMaybe<PaymentMethod>;
  reference?: InputMaybe<Scalars['String']['input']>;
  supplierId?: InputMaybe<Scalars['ID']['input']>;
};

export type SyncChange = {
  __typename?: 'SyncChange';
  entityId: Scalars['ID']['output'];
  entityType: Scalars['String']['output'];
  operation: Scalars['String']['output'];
  payload?: Maybe<Scalars['String']['output']>;
  projectId?: Maybe<Scalars['ID']['output']>;
  sequence: Scalars['String']['output'];
};

export type SyncDelta = {
  __typename?: 'SyncDelta';
  changes: Array<SyncChange>;
  hasMore: Scalars['Boolean']['output'];
  nextSequence: Scalars['String']['output'];
};

export type SyncDeviceStatus = {
  __typename?: 'SyncDeviceStatus';
  appVersion?: Maybe<Scalars['String']['output']>;
  deviceId: Scalars['String']['output'];
  deviceName?: Maybe<Scalars['String']['output']>;
  lastSeenAt: Scalars['String']['output'];
  lastSequence: Scalars['String']['output'];
  userName: Scalars['String']['output'];
};

export type Task = {
  __typename?: 'Task';
  assignee?: Maybe<User>;
  assigneeId?: Maybe<Scalars['ID']['output']>;
  companyId: Scalars['ID']['output'];
  createdAt: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  dueDate?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  priority: Scalars['Int']['output'];
  progressPercent: Scalars['Int']['output'];
  projectId: Scalars['ID']['output'];
  reportCount: Scalars['Int']['output'];
  stageId: Scalars['ID']['output'];
  status: WorkStatus;
  title: Scalars['String']['output'];
};

export type TaskInput = {
  assigneeId?: InputMaybe<Scalars['ID']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  dueDate?: InputMaybe<Scalars['String']['input']>;
  priority?: InputMaybe<Scalars['Int']['input']>;
  stageId: Scalars['ID']['input'];
  title: Scalars['String']['input'];
};

export enum TaxCodeCategory {
  Other = 'OTHER',
  Payroll = 'PAYROLL',
  VatInput = 'VAT_INPUT',
  VatOutput = 'VAT_OUTPUT',
  Wht = 'WHT'
}

export type TaxCodeVersion = {
  __typename?: 'TaxCodeVersion';
  category: TaxCodeCategory;
  code: Scalars['String']['output'];
  effectiveFrom: Scalars['String']['output'];
  effectiveTo?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  legalReference?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  pack: TaxRulePack;
  rate: Scalars['String']['output'];
};

export type TaxCodeVersionInput = {
  amendmentNote?: InputMaybe<Scalars['String']['input']>;
  category: TaxCodeCategory;
  code: Scalars['String']['input'];
  effectiveFrom: Scalars['String']['input'];
  effectiveTo?: InputMaybe<Scalars['String']['input']>;
  legalReference?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  packId: Scalars['ID']['input'];
  rate: Scalars['String']['input'];
};

export type TaxProfile = {
  __typename?: 'TaxProfile';
  effectiveFrom: Scalars['String']['output'];
  elections?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  jurisdiction: Scalars['String']['output'];
  legalEntity: LegalEntity;
  pack?: Maybe<TaxRulePack>;
  registrations: Array<TaxRegistration>;
  taxpayerType?: Maybe<Scalars['String']['output']>;
  vatRegistered: Scalars['Boolean']['output'];
};

export type TaxProfileInput = {
  effectiveFrom: Scalars['String']['input'];
  elections?: InputMaybe<Scalars['String']['input']>;
  jurisdiction: Scalars['String']['input'];
  legalEntityId: Scalars['ID']['input'];
  packId?: InputMaybe<Scalars['ID']['input']>;
  taxpayerType?: InputMaybe<Scalars['String']['input']>;
  vatRegistered?: InputMaybe<Scalars['Boolean']['input']>;
};

export type TaxRegistration = {
  __typename?: 'TaxRegistration';
  effectiveFrom?: Maybe<Scalars['String']['output']>;
  effectiveTo?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  isPrimary: Scalars['Boolean']['output'];
  kind: Scalars['String']['output'];
  number: Scalars['String']['output'];
};

export type TaxRegistrationInput = {
  effectiveFrom?: InputMaybe<Scalars['String']['input']>;
  effectiveTo?: InputMaybe<Scalars['String']['input']>;
  isPrimary?: InputMaybe<Scalars['Boolean']['input']>;
  kind: Scalars['String']['input'];
  legalEntityId: Scalars['ID']['input'];
  number: Scalars['String']['input'];
};

export type TaxRulePack = {
  __typename?: 'TaxRulePack';
  code: Scalars['String']['output'];
  effectiveFrom: Scalars['String']['output'];
  effectiveTo?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  jurisdiction: Scalars['String']['output'];
  name: Scalars['String']['output'];
  publishedAt?: Maybe<Scalars['String']['output']>;
  reviewStatus: TaxRulePackStatus;
  sourceLegislation?: Maybe<Scalars['String']['output']>;
  sourceUrl?: Maybe<Scalars['String']['output']>;
  version: Scalars['Int']['output'];
};

export type TaxRulePackInput = {
  code: Scalars['String']['input'];
  effectiveFrom: Scalars['String']['input'];
  effectiveTo?: InputMaybe<Scalars['String']['input']>;
  jurisdiction: Scalars['String']['input'];
  name: Scalars['String']['input'];
  sourceLegislation?: InputMaybe<Scalars['String']['input']>;
  sourceUrl?: InputMaybe<Scalars['String']['input']>;
};

export enum TaxRulePackStatus {
  Draft = 'DRAFT',
  InReview = 'IN_REVIEW',
  Published = 'PUBLISHED',
  Retired = 'RETIRED'
}

export type TaxSummary = {
  __typename?: 'TaxSummary';
  from: Scalars['String']['output'];
  inputVat: Scalars['String']['output'];
  netPayable: Scalars['String']['output'];
  outputVat: Scalars['String']['output'];
  to: Scalars['String']['output'];
};

export type TeamMember = {
  __typename?: 'TeamMember';
  companyWideAccess: Scalars['Boolean']['output'];
  email?: Maybe<Scalars['String']['output']>;
  fullName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  phone?: Maybe<Scalars['String']['output']>;
  projects: Array<ProjectRef>;
  role: Role;
};

export type Timesheet = {
  __typename?: 'Timesheet';
  approvedAt?: Maybe<Scalars['String']['output']>;
  approvedBy?: Maybe<User>;
  createdAt: Scalars['String']['output'];
  employee: Employee;
  id: Scalars['ID']['output'];
  lines: Array<TimesheetLine>;
  overtimeHours: Scalars['String']['output'];
  periodEnd: Scalars['String']['output'];
  periodStart: Scalars['String']['output'];
  status: TimesheetStatus;
  submittedAt?: Maybe<Scalars['String']['output']>;
  totalHours: Scalars['String']['output'];
};

export type TimesheetInput = {
  employeeId: Scalars['ID']['input'];
  lines: Array<TimesheetLineInput>;
  periodEnd: Scalars['String']['input'];
  periodStart: Scalars['String']['input'];
};

export type TimesheetLine = {
  __typename?: 'TimesheetLine';
  costCode?: Maybe<CostCode>;
  date: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  hours: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  overtimeHours: Scalars['String']['output'];
  project?: Maybe<Project>;
};

export type TimesheetLineInput = {
  costCodeId?: InputMaybe<Scalars['ID']['input']>;
  date: Scalars['String']['input'];
  description?: InputMaybe<Scalars['String']['input']>;
  hours: Scalars['String']['input'];
  overtimeHours?: InputMaybe<Scalars['String']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
};

export enum TimesheetStatus {
  Approved = 'APPROVED',
  Draft = 'DRAFT',
  Submitted = 'SUBMITTED'
}

export type TransferStockInput = {
  fromWarehouseId: Scalars['ID']['input'];
  itemId: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  quantity: Scalars['String']['input'];
  reference?: InputMaybe<Scalars['String']['input']>;
  toWarehouseId: Scalars['ID']['input'];
};

export type TrialBalance = {
  __typename?: 'TrialBalance';
  rows: Array<TrialBalanceRow>;
  totalCredit: Scalars['String']['output'];
  totalDebit: Scalars['String']['output'];
};

export type TrialBalanceRow = {
  __typename?: 'TrialBalanceRow';
  account: Account;
  credit: Scalars['String']['output'];
  debit: Scalars['String']['output'];
  net: Scalars['String']['output'];
};

export type User = {
  __typename?: 'User';
  companyId: Scalars['ID']['output'];
  companyWideAccess: Scalars['Boolean']['output'];
  email?: Maybe<Scalars['String']['output']>;
  emailVerified: Scalars['Boolean']['output'];
  firstName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  lastName: Scalars['String']['output'];
  mfaEnabled: Scalars['Boolean']['output'];
  phone?: Maybe<Scalars['String']['output']>;
  role: Role;
};

export enum ValuationStatus {
  Approved = 'APPROVED',
  Draft = 'DRAFT',
  Submitted = 'SUBMITTED'
}

export enum VariationStatus {
  Approved = 'APPROVED',
  Draft = 'DRAFT',
  Rejected = 'REJECTED'
}

export type Warehouse = {
  __typename?: 'Warehouse';
  branch?: Maybe<Branch>;
  code: Scalars['String']['output'];
  createdAt: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  project?: Maybe<Project>;
  type: WarehouseType;
};

export type WarehouseInput = {
  branchId?: InputMaybe<Scalars['ID']['input']>;
  code: Scalars['String']['input'];
  name: Scalars['String']['input'];
  projectId?: InputMaybe<Scalars['ID']['input']>;
  type?: InputMaybe<WarehouseType>;
};

export enum WarehouseType {
  Central = 'CENTRAL',
  Project = 'PROJECT',
  Site = 'SITE'
}

export type WbsNodeInput = {
  code: Scalars['String']['input'];
  name: Scalars['String']['input'];
  parentId?: InputMaybe<Scalars['ID']['input']>;
  projectId: Scalars['ID']['input'];
};

export type WbsNodeUpdateInput = {
  name?: InputMaybe<Scalars['String']['input']>;
  parentId?: InputMaybe<Scalars['ID']['input']>;
};

export type WorkPackageInput = {
  agreementId: Scalars['ID']['input'];
  code: Scalars['String']['input'];
  description: Scalars['String']['input'];
  quantity: Scalars['String']['input'];
  rate: Scalars['String']['input'];
  uom?: InputMaybe<Scalars['String']['input']>;
};

export enum WorkStatus {
  Delayed = 'DELAYED',
  Done = 'DONE',
  InProgress = 'IN_PROGRESS',
  NotStarted = 'NOT_STARTED'
}

export type WithIndex<TObject> = TObject & Record<string, any>;
export type ResolversObject<TObject> = WithIndex<TObject>;

export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;





/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = ResolversObject<{
  Account: ResolverTypeWrapper<Account>;
  AccountInput: AccountInput;
  AccountType: AccountType;
  AccountUpdateInput: AccountUpdateInput;
  AccountingPeriod: ResolverTypeWrapper<AccountingPeriod>;
  AccountingPeriodStatus: AccountingPeriodStatus;
  ActionStatus: ActionStatus;
  ActivityDependencyInput: ActivityDependencyInput;
  ActivityEntry: ResolverTypeWrapper<ActivityEntry>;
  AddCommentInput: AddCommentInput;
  AdjustStockInput: AdjustStockInput;
  AgingReport: ResolverTypeWrapper<AgingReport>;
  AgingRow: ResolverTypeWrapper<AgingRow>;
  ApprovalAction: ResolverTypeWrapper<ApprovalAction>;
  ApprovalAssignee: ResolverTypeWrapper<ApprovalAssignee>;
  ApprovalAssigneeStatus: ApprovalAssigneeStatus;
  ApprovalDecision: ApprovalDecision;
  ApprovalMode: ApprovalMode;
  ApprovalRequest: ResolverTypeWrapper<ApprovalRequest>;
  ApprovalStatus: ApprovalStatus;
  ApprovalStep: ResolverTypeWrapper<ApprovalStep>;
  ApprovalStepInput: ApprovalStepInput;
  ApprovalWorkflow: ResolverTypeWrapper<ApprovalWorkflow>;
  ApprovalWorkflowInput: ApprovalWorkflowInput;
  AssignRoleInput: AssignRoleInput;
  Attendance: ResolverTypeWrapper<Attendance>;
  AttendanceInput: AttendanceInput;
  AuditEntry: ResolverTypeWrapper<AuditEntry>;
  AuthPayload: ResolverTypeWrapper<AuthPayload>;
  BalanceSheet: ResolverTypeWrapper<BalanceSheet>;
  BankAccount: ResolverTypeWrapper<BankAccount>;
  BankAccountInput: BankAccountInput;
  BankAccountSummary: ResolverTypeWrapper<BankAccountSummary>;
  BankAccountType: BankAccountType;
  BankStatementLine: ResolverTypeWrapper<BankStatementLine>;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  Boq: ResolverTypeWrapper<Boq>;
  BoqItem: ResolverTypeWrapper<BoqItem>;
  BoqItemInput: BoqItemInput;
  BoqItemUpdateInput: BoqItemUpdateInput;
  BoqMaterialVariance: ResolverTypeWrapper<BoqMaterialVariance>;
  BoqMaterialVarianceRow: ResolverTypeWrapper<BoqMaterialVarianceRow>;
  BoqSection: ResolverTypeWrapper<BoqSection>;
  BoqSectionInput: BoqSectionInput;
  BoqStatus: BoqStatus;
  Branch: ResolverTypeWrapper<Branch>;
  BranchInput: BranchInput;
  BranchUpdateInput: BranchUpdateInput;
  BudgetChange: ResolverTypeWrapper<BudgetChange>;
  BudgetLine: ResolverTypeWrapper<BudgetLine>;
  BudgetLineInput: BudgetLineInput;
  BudgetSummary: ResolverTypeWrapper<BudgetSummary>;
  CancelPurchaseOrderInput: CancelPurchaseOrderInput;
  CashFlowRow: ResolverTypeWrapper<CashFlowRow>;
  CashFlowSection: ResolverTypeWrapper<CashFlowSection>;
  CashFlowStatement: ResolverTypeWrapper<CashFlowStatement>;
  CertificateInput: CertificateInput;
  CertificateLineInput: CertificateLineInput;
  CertificateStatus: CertificateStatus;
  ChecklistItemInput: ChecklistItemInput;
  Client: ResolverTypeWrapper<Client>;
  ClientInput: ClientInput;
  ClientType: ClientType;
  CloseIncidentInput: CloseIncidentInput;
  CloseNcrInput: CloseNcrInput;
  Comment: ResolverTypeWrapper<Comment>;
  Company: ResolverTypeWrapper<Company>;
  CompanyDetail: ResolverTypeWrapper<CompanyDetail>;
  CompanyOverview: ResolverTypeWrapper<CompanyOverview>;
  CompanySummary: ResolverTypeWrapper<CompanySummary>;
  CompleteActionInput: CompleteActionInput;
  CompleteMaintenanceInput: CompleteMaintenanceInput;
  ComplianceEvidence: ResolverTypeWrapper<ComplianceEvidence>;
  ComplianceEvidenceInput: ComplianceEvidenceInput;
  ComplianceReport: ResolverTypeWrapper<ComplianceReport>;
  ComplianceReview: ResolverTypeWrapper<ComplianceReview>;
  ComplianceReviewInput: ComplianceReviewInput;
  ComplianceReviewOutcome: ComplianceReviewOutcome;
  ComplianceReviewStatus: ComplianceReviewStatus;
  ComplianceRule: ResolverTypeWrapper<ComplianceRule>;
  ComplianceRuleInput: ComplianceRuleInput;
  ComplianceRuleVersion: ResolverTypeWrapper<ComplianceRuleVersion>;
  ComplianceRuleVersionInput: ComplianceRuleVersionInput;
  Contract: ResolverTypeWrapper<Contract>;
  ContractCertificate: ResolverTypeWrapper<ContractCertificate>;
  ContractCertificateLine: ResolverTypeWrapper<ContractCertificateLine>;
  ContractInput: ContractInput;
  ContractStatus: ContractStatus;
  ContractType: ContractType;
  ContractUpdateInput: ContractUpdateInput;
  ContractVariation: ResolverTypeWrapper<ContractVariation>;
  ContractVariationInput: ContractVariationInput;
  CorrectiveAction: ResolverTypeWrapper<CorrectiveAction>;
  CorrectiveActionInput: CorrectiveActionInput;
  CostCenter: ResolverTypeWrapper<CostCenter>;
  CostCenterInput: CostCenterInput;
  CostCenterUpdateInput: CostCenterUpdateInput;
  CostCode: ResolverTypeWrapper<CostCode>;
  CostCodeInput: CostCodeInput;
  CostCodeUpdateInput: CostCodeUpdateInput;
  CostCommitment: ResolverTypeWrapper<CostCommitment>;
  CostCommitmentInput: CostCommitmentInput;
  CostForecast: ResolverTypeWrapper<CostForecast>;
  CostForecastInput: CostForecastInput;
  CostReport: ResolverTypeWrapper<CostReport>;
  CostReportRow: ResolverTypeWrapper<CostReportRow>;
  CreateCreditNoteInput: CreateCreditNoteInput;
  CreateDebitNoteInput: CreateDebitNoteInput;
  CreateInvitationInput: CreateInvitationInput;
  CreditNote: ResolverTypeWrapper<CreditNote>;
  CrmActivity: ResolverTypeWrapper<CrmActivity>;
  CrmActivityInput: CrmActivityInput;
  CrmActivityType: CrmActivityType;
  CrmLead: ResolverTypeWrapper<CrmLead>;
  CrmLeadStage: CrmLeadStage;
  CrmOpportunity: ResolverTypeWrapper<CrmOpportunity>;
  CrmOpportunityStage: CrmOpportunityStage;
  CrmQuotation: ResolverTypeWrapper<CrmQuotation>;
  CrmQuotationLine: ResolverTypeWrapper<CrmQuotationLine>;
  Currency: ResolverTypeWrapper<Currency>;
  CurrencyInput: CurrencyInput;
  CurrencyUpdateInput: CurrencyUpdateInput;
  CustomerInvoice: ResolverTypeWrapper<CustomerInvoice>;
  CustomerInvoiceInput: CustomerInvoiceInput;
  CustomerInvoiceLine: ResolverTypeWrapper<CustomerInvoiceLine>;
  DailyReportStatus: DailyReportStatus;
  DebitNote: ResolverTypeWrapper<DebitNote>;
  DecideApprovalInput: DecideApprovalInput;
  DelegateApprovalInput: DelegateApprovalInput;
  Department: ResolverTypeWrapper<Department>;
  DepartmentInput: DepartmentInput;
  DepartmentUpdateInput: DepartmentUpdateInput;
  DeviceInput: DeviceInput;
  DeviceSession: ResolverTypeWrapper<DeviceSession>;
  Document: ResolverTypeWrapper<Document>;
  DocumentApproval: ResolverTypeWrapper<DocumentApproval>;
  DocumentCategory: DocumentCategory;
  DocumentInput: DocumentInput;
  DocumentSignature: ResolverTypeWrapper<DocumentSignature>;
  DocumentStatus: DocumentStatus;
  DocumentVersion: ResolverTypeWrapper<DocumentVersion>;
  EditCommentInput: EditCommentInput;
  Employee: ResolverTypeWrapper<Employee>;
  EmployeeInput: EmployeeInput;
  EmployeeStatus: EmployeeStatus;
  EmployeeUpdateInput: EmployeeUpdateInput;
  Equipment: ResolverTypeWrapper<Equipment>;
  EquipmentAllocation: ResolverTypeWrapper<EquipmentAllocation>;
  EquipmentAllocationInput: EquipmentAllocationInput;
  EquipmentInput: EquipmentInput;
  EquipmentMaintenance: ResolverTypeWrapper<EquipmentMaintenance>;
  EquipmentMaintenanceInput: EquipmentMaintenanceInput;
  EquipmentStatus: EquipmentStatus;
  EquipmentUpdateInput: EquipmentUpdateInput;
  EquipmentUsageInput: EquipmentUsageInput;
  EquipmentUsageLog: ResolverTypeWrapper<EquipmentUsageLog>;
  ExchangeRate: ResolverTypeWrapper<ExchangeRate>;
  ExchangeRateInput: ExchangeRateInput;
  ExecutiveDashboard: ResolverTypeWrapper<ExecutiveDashboard>;
  Expense: ResolverTypeWrapper<Expense>;
  ExpenseInput: ExpenseInput;
  FiscalYear: ResolverTypeWrapper<FiscalYear>;
  FiscalYearInput: FiscalYearInput;
  Float: ResolverTypeWrapper<Scalars['Float']['output']>;
  GeneratePayrollInput: GeneratePayrollInput;
  GoodsReceivedInput: GoodsReceivedInput;
  GoodsReceivedNote: ResolverTypeWrapper<GoodsReceivedNote>;
  GoodsReceivedNoteLine: ResolverTypeWrapper<GoodsReceivedNoteLine>;
  GrnLineInput: GrnLineInput;
  HseAttendeeInput: HseAttendeeInput;
  HseEnvironmentCategory: HseEnvironmentCategory;
  HseEnvironmentReading: ResolverTypeWrapper<HseEnvironmentReading>;
  HseEnvironmentReadingInput: HseEnvironmentReadingInput;
  HseHazard: ResolverTypeWrapper<HseHazard>;
  HseHazardInput: HseHazardInput;
  HseIncident: ResolverTypeWrapper<HseIncident>;
  HseIncidentInput: HseIncidentInput;
  HseIncidentStatus: HseIncidentStatus;
  HseIncidentType: HseIncidentType;
  HseInspectionAnswer: ResolverTypeWrapper<HseInspectionAnswer>;
  HseInspectionAnswerInput: HseInspectionAnswerInput;
  HsePpeIssue: ResolverTypeWrapper<HsePpeIssue>;
  HsePpeIssueInput: HsePpeIssueInput;
  HsePpeReturnInput: HsePpeReturnInput;
  HsePpeStatus: HsePpeStatus;
  HseRiskAssessment: ResolverTypeWrapper<HseRiskAssessment>;
  HseRiskInput: HseRiskInput;
  HseRiskStatus: HseRiskStatus;
  HseSafetyInspection: ResolverTypeWrapper<HseSafetyInspection>;
  HseSafetyInspectionInput: HseSafetyInspectionInput;
  HseSafetyInspectionStatus: HseSafetyInspectionStatus;
  HseSeverity: HseSeverity;
  HseToolboxAttendance: ResolverTypeWrapper<HseToolboxAttendance>;
  HseToolboxInput: HseToolboxInput;
  HseToolboxTalk: ResolverTypeWrapper<HseToolboxTalk>;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  IamPermission: ResolverTypeWrapper<IamPermission>;
  IamPermissionInput: IamPermissionInput;
  IamRole: ResolverTypeWrapper<IamRole>;
  IamRoleAssignment: ResolverTypeWrapper<IamRoleAssignment>;
  IamRoleInput: IamRoleInput;
  IamScopeType: IamScopeType;
  ImportStatementInput: ImportStatementInput;
  IncomeStatement: ResolverTypeWrapper<IncomeStatement>;
  InspectionAnswerInput: InspectionAnswerInput;
  InspectionRequestInput: InspectionRequestInput;
  InspectionStatus: InspectionStatus;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  InvitationResult: ResolverTypeWrapper<InvitationResult>;
  InvitationRow: ResolverTypeWrapper<InvitationRow>;
  InvoiceLineInput: InvoiceLineInput;
  InvoiceStatus: InvoiceStatus;
  IssueStockInput: IssueStockInput;
  JoinWithCodeInput: JoinWithCodeInput;
  JournalEntry: ResolverTypeWrapper<JournalEntry>;
  JournalLine: ResolverTypeWrapper<JournalLine>;
  JournalLineInput: JournalLineInput;
  JournalStatus: JournalStatus;
  KpiReconciliationCheck: ResolverTypeWrapper<KpiReconciliationCheck>;
  KpiReconciliationReport: ResolverTypeWrapper<KpiReconciliationReport>;
  LeadInput: LeadInput;
  LeadUpdateInput: LeadUpdateInput;
  LegalEntity: ResolverTypeWrapper<LegalEntity>;
  LegalEntityInput: LegalEntityInput;
  LegalJurisdiction: ResolverTypeWrapper<LegalJurisdiction>;
  LocationFlag: LocationFlag;
  MaintenanceStatus: MaintenanceStatus;
  MatchStatementInput: MatchStatementInput;
  MaterialCategory: ResolverTypeWrapper<MaterialCategory>;
  MaterialCategoryInput: MaterialCategoryInput;
  MaterialReconciliationReport: ResolverTypeWrapper<MaterialReconciliationReport>;
  MaterialReconciliationRow: ResolverTypeWrapper<MaterialReconciliationRow>;
  Media: ResolverTypeWrapper<Media>;
  MediaInput: MediaInput;
  MediaType: MediaType;
  MfaSetupPayload: ResolverTypeWrapper<MfaSetupPayload>;
  MilestoneInput: MilestoneInput;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  NcrInput: NcrInput;
  NcrSeverity: NcrSeverity;
  NcrStatus: NcrStatus;
  NormalBalance: NormalBalance;
  Notification: ResolverTypeWrapper<Notification>;
  NotificationPage: ResolverTypeWrapper<NotificationPage>;
  NotificationSetting: ResolverTypeWrapper<NotificationSetting>;
  NotificationType: NotificationType;
  OpportunityInput: OpportunityInput;
  OpportunityStageInput: OpportunityStageInput;
  PartnerType: PartnerType;
  PaymentMethod: PaymentMethod;
  PayrollRun: ResolverTypeWrapper<PayrollRun>;
  PayrollStatus: PayrollStatus;
  Payslip: ResolverTypeWrapper<Payslip>;
  PayslipUpdateInput: PayslipUpdateInput;
  PerformInspectionInput: PerformInspectionInput;
  PlatformOverview: ResolverTypeWrapper<PlatformOverview>;
  PostJournalEntryInput: PostJournalEntryInput;
  ProcurementDecisionInput: ProcurementDecisionInput;
  ProgressReport: ResolverTypeWrapper<ProgressReport>;
  Project: ResolverTypeWrapper<Project>;
  ProjectActivity: ResolverTypeWrapper<ProjectActivity>;
  ProjectActivityDependency: ResolverTypeWrapper<ProjectActivityDependency>;
  ProjectActivityInput: ProjectActivityInput;
  ProjectActivityUpdateInput: ProjectActivityUpdateInput;
  ProjectInput: ProjectInput;
  ProjectMember: ResolverTypeWrapper<ProjectMember>;
  ProjectMilestone: ResolverTypeWrapper<ProjectMilestone>;
  ProjectPhase: ProjectPhase;
  ProjectPortfolioRow: ResolverTypeWrapper<ProjectPortfolioRow>;
  ProjectProfitability: ResolverTypeWrapper<ProjectProfitability>;
  ProjectRef: ResolverTypeWrapper<ProjectRef>;
  ProjectType: ProjectType;
  ProjectUpdateInput: ProjectUpdateInput;
  ProjectWbsNode: ResolverTypeWrapper<ProjectWbsNode>;
  PurchaseOrder: ResolverTypeWrapper<PurchaseOrder>;
  PurchaseOrderInput: PurchaseOrderInput;
  PurchaseOrderLine: ResolverTypeWrapper<PurchaseOrderLine>;
  PurchaseOrderLineInput: PurchaseOrderLineInput;
  PurchaseOrderStatus: PurchaseOrderStatus;
  PurchaseRequisition: ResolverTypeWrapper<PurchaseRequisition>;
  PurchaseRequisitionLine: ResolverTypeWrapper<PurchaseRequisitionLine>;
  QmsChecklist: ResolverTypeWrapper<QmsChecklist>;
  QmsChecklistItem: ResolverTypeWrapper<QmsChecklistItem>;
  QmsInspection: ResolverTypeWrapper<QmsInspection>;
  QmsNcr: ResolverTypeWrapper<QmsNcr>;
  QualityChecklistInput: QualityChecklistInput;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  QueueReport: ResolverTypeWrapper<QueueReport>;
  QuotationDraftInput: QuotationDraftInput;
  QuotationInput: QuotationInput;
  QuotationLineInput: QuotationLineInput;
  QuotationStatus: QuotationStatus;
  Receipt: ResolverTypeWrapper<Receipt>;
  ReceiptInput: ReceiptInput;
  ReceiveStockInput: ReceiveStockInput;
  RegisterCompanyInput: RegisterCompanyInput;
  RejectQuotationInput: RejectQuotationInput;
  ReportCatalogItem: ResolverTypeWrapper<ReportCatalogItem>;
  ReportColumn: ResolverTypeWrapper<ReportColumn>;
  ReportDelivery: ResolverTypeWrapper<ReportDelivery>;
  ReportDeliveryStatus: ReportDeliveryStatus;
  ReportFrequency: ReportFrequency;
  ReportInput: ReportInput;
  ReportReadModelStatus: ResolverTypeWrapper<ReportReadModelStatus>;
  ReportReconciliation: ResolverTypeWrapper<ReportReconciliation>;
  ReportRunResult: ResolverTypeWrapper<ReportRunResult>;
  ReportSchedule: ResolverTypeWrapper<ReportSchedule>;
  ReportScheduleInput: ReportScheduleInput;
  ReportStatus: ReportStatus;
  ReportTemplate: ReportTemplate;
  ReportTotal: ResolverTypeWrapper<ReportTotal>;
  RequestResetResult: ResolverTypeWrapper<RequestResetResult>;
  RequisitionInput: RequisitionInput;
  RequisitionLineInput: RequisitionLineInput;
  RequisitionStatus: RequisitionStatus;
  Role: Role;
  Sequence: ResolverTypeWrapper<Sequence>;
  SequenceInput: SequenceInput;
  SequenceUpdateInput: SequenceUpdateInput;
  SetRolePermissionsInput: SetRolePermissionsInput;
  SiteDailyReport: ResolverTypeWrapper<SiteDailyReport>;
  SiteDailyReportInput: SiteDailyReportInput;
  SiteDailyReportLine: ResolverTypeWrapper<SiteDailyReportLine>;
  SiteDailyReportLineInput: SiteDailyReportLineInput;
  SiteDailyReportUpdateInput: SiteDailyReportUpdateInput;
  Stage: ResolverTypeWrapper<Stage>;
  StageInput: StageInput;
  StatementLineInput: StatementLineInput;
  StatementLineStatus: StatementLineStatus;
  StatementRow: ResolverTypeWrapper<StatementRow>;
  StatementSection: ResolverTypeWrapper<StatementSection>;
  StockBalance: ResolverTypeWrapper<StockBalance>;
  StockDraftBalance: ResolverTypeWrapper<StockDraftBalance>;
  StockDraftInput: StockDraftInput;
  StockDraftKind: StockDraftKind;
  StockDraftOutcome: StockDraftOutcome;
  StockDraftResult: ResolverTypeWrapper<StockDraftResult>;
  StockItem: ResolverTypeWrapper<StockItem>;
  StockItemInput: StockItemInput;
  StockMovement: ResolverTypeWrapper<StockMovement>;
  StockMovementType: StockMovementType;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  SubValuation: ResolverTypeWrapper<SubValuation>;
  SubValuationInput: SubValuationInput;
  SubValuationLine: ResolverTypeWrapper<SubValuationLine>;
  SubValuationLineInput: SubValuationLineInput;
  SubWorkPackage: ResolverTypeWrapper<SubWorkPackage>;
  SubcontractAgreement: ResolverTypeWrapper<SubcontractAgreement>;
  SubcontractInput: SubcontractInput;
  SubcontractStatus: SubcontractStatus;
  SubmitApprovalInput: SubmitApprovalInput;
  SuperAuthPayload: ResolverTypeWrapper<SuperAuthPayload>;
  SuperLoginStep: ResolverTypeWrapper<SuperLoginStep>;
  SupplierInvoice: ResolverTypeWrapper<SupplierInvoice>;
  SupplierInvoiceInput: SupplierInvoiceInput;
  SupplierInvoiceLine: ResolverTypeWrapper<SupplierInvoiceLine>;
  SupplierInvoiceMatch: ResolverTypeWrapper<SupplierInvoiceMatch>;
  SupplierPayment: ResolverTypeWrapper<SupplierPayment>;
  SupplierPaymentInput: SupplierPaymentInput;
  SyncChange: ResolverTypeWrapper<SyncChange>;
  SyncDelta: ResolverTypeWrapper<SyncDelta>;
  SyncDeviceStatus: ResolverTypeWrapper<SyncDeviceStatus>;
  Task: ResolverTypeWrapper<Task>;
  TaskInput: TaskInput;
  TaxCodeCategory: TaxCodeCategory;
  TaxCodeVersion: ResolverTypeWrapper<TaxCodeVersion>;
  TaxCodeVersionInput: TaxCodeVersionInput;
  TaxProfile: ResolverTypeWrapper<TaxProfile>;
  TaxProfileInput: TaxProfileInput;
  TaxRegistration: ResolverTypeWrapper<TaxRegistration>;
  TaxRegistrationInput: TaxRegistrationInput;
  TaxRulePack: ResolverTypeWrapper<TaxRulePack>;
  TaxRulePackInput: TaxRulePackInput;
  TaxRulePackStatus: TaxRulePackStatus;
  TaxSummary: ResolverTypeWrapper<TaxSummary>;
  TeamMember: ResolverTypeWrapper<TeamMember>;
  Timesheet: ResolverTypeWrapper<Timesheet>;
  TimesheetInput: TimesheetInput;
  TimesheetLine: ResolverTypeWrapper<TimesheetLine>;
  TimesheetLineInput: TimesheetLineInput;
  TimesheetStatus: TimesheetStatus;
  TransferStockInput: TransferStockInput;
  TrialBalance: ResolverTypeWrapper<TrialBalance>;
  TrialBalanceRow: ResolverTypeWrapper<TrialBalanceRow>;
  User: ResolverTypeWrapper<User>;
  ValuationStatus: ValuationStatus;
  VariationStatus: VariationStatus;
  Warehouse: ResolverTypeWrapper<Warehouse>;
  WarehouseInput: WarehouseInput;
  WarehouseType: WarehouseType;
  WbsNodeInput: WbsNodeInput;
  WbsNodeUpdateInput: WbsNodeUpdateInput;
  WorkPackageInput: WorkPackageInput;
  WorkStatus: WorkStatus;
}>;

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = ResolversObject<{
  Account: Account;
  AccountInput: AccountInput;
  AccountUpdateInput: AccountUpdateInput;
  AccountingPeriod: AccountingPeriod;
  ActivityDependencyInput: ActivityDependencyInput;
  ActivityEntry: ActivityEntry;
  AddCommentInput: AddCommentInput;
  AdjustStockInput: AdjustStockInput;
  AgingReport: AgingReport;
  AgingRow: AgingRow;
  ApprovalAction: ApprovalAction;
  ApprovalAssignee: ApprovalAssignee;
  ApprovalRequest: ApprovalRequest;
  ApprovalStep: ApprovalStep;
  ApprovalStepInput: ApprovalStepInput;
  ApprovalWorkflow: ApprovalWorkflow;
  ApprovalWorkflowInput: ApprovalWorkflowInput;
  AssignRoleInput: AssignRoleInput;
  Attendance: Attendance;
  AttendanceInput: AttendanceInput;
  AuditEntry: AuditEntry;
  AuthPayload: AuthPayload;
  BalanceSheet: BalanceSheet;
  BankAccount: BankAccount;
  BankAccountInput: BankAccountInput;
  BankAccountSummary: BankAccountSummary;
  BankStatementLine: BankStatementLine;
  Boolean: Scalars['Boolean']['output'];
  Boq: Boq;
  BoqItem: BoqItem;
  BoqItemInput: BoqItemInput;
  BoqItemUpdateInput: BoqItemUpdateInput;
  BoqMaterialVariance: BoqMaterialVariance;
  BoqMaterialVarianceRow: BoqMaterialVarianceRow;
  BoqSection: BoqSection;
  BoqSectionInput: BoqSectionInput;
  Branch: Branch;
  BranchInput: BranchInput;
  BranchUpdateInput: BranchUpdateInput;
  BudgetChange: BudgetChange;
  BudgetLine: BudgetLine;
  BudgetLineInput: BudgetLineInput;
  BudgetSummary: BudgetSummary;
  CancelPurchaseOrderInput: CancelPurchaseOrderInput;
  CashFlowRow: CashFlowRow;
  CashFlowSection: CashFlowSection;
  CashFlowStatement: CashFlowStatement;
  CertificateInput: CertificateInput;
  CertificateLineInput: CertificateLineInput;
  ChecklistItemInput: ChecklistItemInput;
  Client: Client;
  ClientInput: ClientInput;
  CloseIncidentInput: CloseIncidentInput;
  CloseNcrInput: CloseNcrInput;
  Comment: Comment;
  Company: Company;
  CompanyDetail: CompanyDetail;
  CompanyOverview: CompanyOverview;
  CompanySummary: CompanySummary;
  CompleteActionInput: CompleteActionInput;
  CompleteMaintenanceInput: CompleteMaintenanceInput;
  ComplianceEvidence: ComplianceEvidence;
  ComplianceEvidenceInput: ComplianceEvidenceInput;
  ComplianceReport: ComplianceReport;
  ComplianceReview: ComplianceReview;
  ComplianceReviewInput: ComplianceReviewInput;
  ComplianceRule: ComplianceRule;
  ComplianceRuleInput: ComplianceRuleInput;
  ComplianceRuleVersion: ComplianceRuleVersion;
  ComplianceRuleVersionInput: ComplianceRuleVersionInput;
  Contract: Contract;
  ContractCertificate: ContractCertificate;
  ContractCertificateLine: ContractCertificateLine;
  ContractInput: ContractInput;
  ContractUpdateInput: ContractUpdateInput;
  ContractVariation: ContractVariation;
  ContractVariationInput: ContractVariationInput;
  CorrectiveAction: CorrectiveAction;
  CorrectiveActionInput: CorrectiveActionInput;
  CostCenter: CostCenter;
  CostCenterInput: CostCenterInput;
  CostCenterUpdateInput: CostCenterUpdateInput;
  CostCode: CostCode;
  CostCodeInput: CostCodeInput;
  CostCodeUpdateInput: CostCodeUpdateInput;
  CostCommitment: CostCommitment;
  CostCommitmentInput: CostCommitmentInput;
  CostForecast: CostForecast;
  CostForecastInput: CostForecastInput;
  CostReport: CostReport;
  CostReportRow: CostReportRow;
  CreateCreditNoteInput: CreateCreditNoteInput;
  CreateDebitNoteInput: CreateDebitNoteInput;
  CreateInvitationInput: CreateInvitationInput;
  CreditNote: CreditNote;
  CrmActivity: CrmActivity;
  CrmActivityInput: CrmActivityInput;
  CrmLead: CrmLead;
  CrmOpportunity: CrmOpportunity;
  CrmQuotation: CrmQuotation;
  CrmQuotationLine: CrmQuotationLine;
  Currency: Currency;
  CurrencyInput: CurrencyInput;
  CurrencyUpdateInput: CurrencyUpdateInput;
  CustomerInvoice: CustomerInvoice;
  CustomerInvoiceInput: CustomerInvoiceInput;
  CustomerInvoiceLine: CustomerInvoiceLine;
  DebitNote: DebitNote;
  DecideApprovalInput: DecideApprovalInput;
  DelegateApprovalInput: DelegateApprovalInput;
  Department: Department;
  DepartmentInput: DepartmentInput;
  DepartmentUpdateInput: DepartmentUpdateInput;
  DeviceInput: DeviceInput;
  DeviceSession: DeviceSession;
  Document: Document;
  DocumentApproval: DocumentApproval;
  DocumentInput: DocumentInput;
  DocumentSignature: DocumentSignature;
  DocumentVersion: DocumentVersion;
  EditCommentInput: EditCommentInput;
  Employee: Employee;
  EmployeeInput: EmployeeInput;
  EmployeeUpdateInput: EmployeeUpdateInput;
  Equipment: Equipment;
  EquipmentAllocation: EquipmentAllocation;
  EquipmentAllocationInput: EquipmentAllocationInput;
  EquipmentInput: EquipmentInput;
  EquipmentMaintenance: EquipmentMaintenance;
  EquipmentMaintenanceInput: EquipmentMaintenanceInput;
  EquipmentUpdateInput: EquipmentUpdateInput;
  EquipmentUsageInput: EquipmentUsageInput;
  EquipmentUsageLog: EquipmentUsageLog;
  ExchangeRate: ExchangeRate;
  ExchangeRateInput: ExchangeRateInput;
  ExecutiveDashboard: ExecutiveDashboard;
  Expense: Expense;
  ExpenseInput: ExpenseInput;
  FiscalYear: FiscalYear;
  FiscalYearInput: FiscalYearInput;
  Float: Scalars['Float']['output'];
  GeneratePayrollInput: GeneratePayrollInput;
  GoodsReceivedInput: GoodsReceivedInput;
  GoodsReceivedNote: GoodsReceivedNote;
  GoodsReceivedNoteLine: GoodsReceivedNoteLine;
  GrnLineInput: GrnLineInput;
  HseAttendeeInput: HseAttendeeInput;
  HseEnvironmentReading: HseEnvironmentReading;
  HseEnvironmentReadingInput: HseEnvironmentReadingInput;
  HseHazard: HseHazard;
  HseHazardInput: HseHazardInput;
  HseIncident: HseIncident;
  HseIncidentInput: HseIncidentInput;
  HseInspectionAnswer: HseInspectionAnswer;
  HseInspectionAnswerInput: HseInspectionAnswerInput;
  HsePpeIssue: HsePpeIssue;
  HsePpeIssueInput: HsePpeIssueInput;
  HsePpeReturnInput: HsePpeReturnInput;
  HseRiskAssessment: HseRiskAssessment;
  HseRiskInput: HseRiskInput;
  HseSafetyInspection: HseSafetyInspection;
  HseSafetyInspectionInput: HseSafetyInspectionInput;
  HseToolboxAttendance: HseToolboxAttendance;
  HseToolboxInput: HseToolboxInput;
  HseToolboxTalk: HseToolboxTalk;
  ID: Scalars['ID']['output'];
  IamPermission: IamPermission;
  IamPermissionInput: IamPermissionInput;
  IamRole: IamRole;
  IamRoleAssignment: IamRoleAssignment;
  IamRoleInput: IamRoleInput;
  ImportStatementInput: ImportStatementInput;
  IncomeStatement: IncomeStatement;
  InspectionAnswerInput: InspectionAnswerInput;
  InspectionRequestInput: InspectionRequestInput;
  Int: Scalars['Int']['output'];
  InvitationResult: InvitationResult;
  InvitationRow: InvitationRow;
  InvoiceLineInput: InvoiceLineInput;
  IssueStockInput: IssueStockInput;
  JoinWithCodeInput: JoinWithCodeInput;
  JournalEntry: JournalEntry;
  JournalLine: JournalLine;
  JournalLineInput: JournalLineInput;
  KpiReconciliationCheck: KpiReconciliationCheck;
  KpiReconciliationReport: KpiReconciliationReport;
  LeadInput: LeadInput;
  LeadUpdateInput: LeadUpdateInput;
  LegalEntity: LegalEntity;
  LegalEntityInput: LegalEntityInput;
  LegalJurisdiction: LegalJurisdiction;
  MatchStatementInput: MatchStatementInput;
  MaterialCategory: MaterialCategory;
  MaterialCategoryInput: MaterialCategoryInput;
  MaterialReconciliationReport: MaterialReconciliationReport;
  MaterialReconciliationRow: MaterialReconciliationRow;
  Media: Media;
  MediaInput: MediaInput;
  MfaSetupPayload: MfaSetupPayload;
  MilestoneInput: MilestoneInput;
  Mutation: Record<PropertyKey, never>;
  NcrInput: NcrInput;
  Notification: Notification;
  NotificationPage: NotificationPage;
  NotificationSetting: NotificationSetting;
  OpportunityInput: OpportunityInput;
  OpportunityStageInput: OpportunityStageInput;
  PayrollRun: PayrollRun;
  Payslip: Payslip;
  PayslipUpdateInput: PayslipUpdateInput;
  PerformInspectionInput: PerformInspectionInput;
  PlatformOverview: PlatformOverview;
  PostJournalEntryInput: PostJournalEntryInput;
  ProcurementDecisionInput: ProcurementDecisionInput;
  ProgressReport: ProgressReport;
  Project: Project;
  ProjectActivity: ProjectActivity;
  ProjectActivityDependency: ProjectActivityDependency;
  ProjectActivityInput: ProjectActivityInput;
  ProjectActivityUpdateInput: ProjectActivityUpdateInput;
  ProjectInput: ProjectInput;
  ProjectMember: ProjectMember;
  ProjectMilestone: ProjectMilestone;
  ProjectPortfolioRow: ProjectPortfolioRow;
  ProjectProfitability: ProjectProfitability;
  ProjectRef: ProjectRef;
  ProjectUpdateInput: ProjectUpdateInput;
  ProjectWbsNode: ProjectWbsNode;
  PurchaseOrder: PurchaseOrder;
  PurchaseOrderInput: PurchaseOrderInput;
  PurchaseOrderLine: PurchaseOrderLine;
  PurchaseOrderLineInput: PurchaseOrderLineInput;
  PurchaseRequisition: PurchaseRequisition;
  PurchaseRequisitionLine: PurchaseRequisitionLine;
  QmsChecklist: QmsChecklist;
  QmsChecklistItem: QmsChecklistItem;
  QmsInspection: QmsInspection;
  QmsNcr: QmsNcr;
  QualityChecklistInput: QualityChecklistInput;
  Query: Record<PropertyKey, never>;
  QueueReport: QueueReport;
  QuotationDraftInput: QuotationDraftInput;
  QuotationInput: QuotationInput;
  QuotationLineInput: QuotationLineInput;
  Receipt: Receipt;
  ReceiptInput: ReceiptInput;
  ReceiveStockInput: ReceiveStockInput;
  RegisterCompanyInput: RegisterCompanyInput;
  RejectQuotationInput: RejectQuotationInput;
  ReportCatalogItem: ReportCatalogItem;
  ReportColumn: ReportColumn;
  ReportDelivery: ReportDelivery;
  ReportInput: ReportInput;
  ReportReadModelStatus: ReportReadModelStatus;
  ReportReconciliation: ReportReconciliation;
  ReportRunResult: ReportRunResult;
  ReportSchedule: ReportSchedule;
  ReportScheduleInput: ReportScheduleInput;
  ReportTotal: ReportTotal;
  RequestResetResult: RequestResetResult;
  RequisitionInput: RequisitionInput;
  RequisitionLineInput: RequisitionLineInput;
  Sequence: Sequence;
  SequenceInput: SequenceInput;
  SequenceUpdateInput: SequenceUpdateInput;
  SetRolePermissionsInput: SetRolePermissionsInput;
  SiteDailyReport: SiteDailyReport;
  SiteDailyReportInput: SiteDailyReportInput;
  SiteDailyReportLine: SiteDailyReportLine;
  SiteDailyReportLineInput: SiteDailyReportLineInput;
  SiteDailyReportUpdateInput: SiteDailyReportUpdateInput;
  Stage: Stage;
  StageInput: StageInput;
  StatementLineInput: StatementLineInput;
  StatementRow: StatementRow;
  StatementSection: StatementSection;
  StockBalance: StockBalance;
  StockDraftBalance: StockDraftBalance;
  StockDraftInput: StockDraftInput;
  StockDraftResult: StockDraftResult;
  StockItem: StockItem;
  StockItemInput: StockItemInput;
  StockMovement: StockMovement;
  String: Scalars['String']['output'];
  SubValuation: SubValuation;
  SubValuationInput: SubValuationInput;
  SubValuationLine: SubValuationLine;
  SubValuationLineInput: SubValuationLineInput;
  SubWorkPackage: SubWorkPackage;
  SubcontractAgreement: SubcontractAgreement;
  SubcontractInput: SubcontractInput;
  SubmitApprovalInput: SubmitApprovalInput;
  SuperAuthPayload: SuperAuthPayload;
  SuperLoginStep: SuperLoginStep;
  SupplierInvoice: SupplierInvoice;
  SupplierInvoiceInput: SupplierInvoiceInput;
  SupplierInvoiceLine: SupplierInvoiceLine;
  SupplierInvoiceMatch: SupplierInvoiceMatch;
  SupplierPayment: SupplierPayment;
  SupplierPaymentInput: SupplierPaymentInput;
  SyncChange: SyncChange;
  SyncDelta: SyncDelta;
  SyncDeviceStatus: SyncDeviceStatus;
  Task: Task;
  TaskInput: TaskInput;
  TaxCodeVersion: TaxCodeVersion;
  TaxCodeVersionInput: TaxCodeVersionInput;
  TaxProfile: TaxProfile;
  TaxProfileInput: TaxProfileInput;
  TaxRegistration: TaxRegistration;
  TaxRegistrationInput: TaxRegistrationInput;
  TaxRulePack: TaxRulePack;
  TaxRulePackInput: TaxRulePackInput;
  TaxSummary: TaxSummary;
  TeamMember: TeamMember;
  Timesheet: Timesheet;
  TimesheetInput: TimesheetInput;
  TimesheetLine: TimesheetLine;
  TimesheetLineInput: TimesheetLineInput;
  TransferStockInput: TransferStockInput;
  TrialBalance: TrialBalance;
  TrialBalanceRow: TrialBalanceRow;
  User: User;
  Warehouse: Warehouse;
  WarehouseInput: WarehouseInput;
  WbsNodeInput: WbsNodeInput;
  WbsNodeUpdateInput: WbsNodeUpdateInput;
  WorkPackageInput: WorkPackageInput;
}>;

export type AccountResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Account'] = ResolversParentTypes['Account']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  isControl?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  normalBalance?: Resolver<ResolversTypes['NormalBalance'], ParentType, ContextType>;
  parent?: Resolver<Maybe<ResolversTypes['Account']>, ParentType, ContextType>;
  type?: Resolver<ResolversTypes['AccountType'], ParentType, ContextType>;
}>;

export type AccountingPeriodResolvers<ContextType = Context, ParentType extends ResolversParentTypes['AccountingPeriod'] = ResolversParentTypes['AccountingPeriod']> = ResolversObject<{
  endDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  startDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['AccountingPeriodStatus'], ParentType, ContextType>;
}>;

export type ActivityEntryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ActivityEntry'] = ResolversParentTypes['ActivityEntry']> = ResolversObject<{
  action?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  actor?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  after?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  before?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  entityId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  entityType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  reason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type AgingReportResolvers<ContextType = Context, ParentType extends ResolversParentTypes['AgingReport'] = ResolversParentTypes['AgingReport']> = ResolversObject<{
  asOf?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rows?: Resolver<Array<ResolversTypes['AgingRow']>, ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type AgingRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['AgingRow'] = ResolversParentTypes['AgingRow']> = ResolversObject<{
  current?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  days1_30?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  days31_60?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  days61_90?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  over90?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  party?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ApprovalActionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ApprovalAction'] = ResolversParentTypes['ApprovalAction']> = ResolversObject<{
  actor?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  decision?: Resolver<ResolversTypes['ApprovalDecision'], ParentType, ContextType>;
  delegatedFrom?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  note?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  stepPosition?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ApprovalAssigneeResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ApprovalAssignee'] = ResolversParentTypes['ApprovalAssignee']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ApprovalAssigneeStatus'], ParentType, ContextType>;
  stepPosition?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  user?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
}>;

export type ApprovalRequestResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ApprovalRequest'] = ResolversParentTypes['ApprovalRequest']> = ResolversObject<{
  actions?: Resolver<Array<ResolversTypes['ApprovalAction']>, ParentType, ContextType>;
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  assignees?: Resolver<Array<ResolversTypes['ApprovalAssignee']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currentStep?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  decidedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  dueAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  entityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  entityType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  escalatedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  payload?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  requestedBy?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ApprovalStatus'], ParentType, ContextType>;
  workflow?: Resolver<ResolversTypes['ApprovalWorkflow'], ParentType, ContextType>;
}>;

export type ApprovalStepResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ApprovalStep'] = ResolversParentTypes['ApprovalStep']> = ResolversObject<{
  approvalMode?: Resolver<ResolversTypes['ApprovalMode'], ParentType, ContextType>;
  dueAfterHours?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  escalateToRole?: Resolver<Maybe<ResolversTypes['Role']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  maxAmount?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  minAmount?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  position?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
}>;

export type ApprovalWorkflowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ApprovalWorkflow'] = ResolversParentTypes['ApprovalWorkflow']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  entityType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  steps?: Resolver<Array<ResolversTypes['ApprovalStep']>, ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type AttendanceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Attendance'] = ResolversParentTypes['Attendance']> = ResolversObject<{
  checkIn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  checkOut?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  employee?: Resolver<ResolversTypes['Employee'], ParentType, ContextType>;
  hours?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  overtimeHours?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  source?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type AuditEntryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['AuditEntry'] = ResolversParentTypes['AuditEntry']> = ResolversObject<{
  action?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  companyId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  companyName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  details?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  ipAddress?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  superAdminName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  targetId?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  targetType?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type AuthPayloadResolvers<ContextType = Context, ParentType extends ResolversParentTypes['AuthPayload'] = ResolversParentTypes['AuthPayload']> = ResolversObject<{
  refreshToken?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  token?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  user?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
}>;

export type BalanceSheetResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BalanceSheet'] = ResolversParentTypes['BalanceSheet']> = ResolversObject<{
  asOf?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  assets?: Resolver<ResolversTypes['StatementSection'], ParentType, ContextType>;
  balanced?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  equity?: Resolver<ResolversTypes['StatementSection'], ParentType, ContextType>;
  liabilities?: Resolver<ResolversTypes['StatementSection'], ParentType, ContextType>;
  profitForPeriod?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalAssets?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalLiabilitiesAndEquity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type BankAccountResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BankAccount'] = ResolversParentTypes['BankAccount']> = ResolversObject<{
  accountNo?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  glAccount?: Resolver<ResolversTypes['Account'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  provider?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  type?: Resolver<ResolversTypes['BankAccountType'], ParentType, ContextType>;
}>;

export type BankAccountSummaryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BankAccountSummary'] = ResolversParentTypes['BankAccountSummary']> = ResolversObject<{
  difference?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  glBalance?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  lastStatementAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  matchedCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  statementBalance?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unmatchedCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type BankStatementLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BankStatementLine'] = ResolversParentTypes['BankStatementLine']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  credit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  debit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  matchedJournalLine?: Resolver<Maybe<ResolversTypes['JournalLine']>, ParentType, ContextType>;
  reference?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  statementId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['StatementLineStatus'], ParentType, ContextType>;
}>;

export type BoqResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Boq'] = ResolversParentTypes['Boq']> = ResolversObject<{
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currencyId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  items?: Resolver<Array<ResolversTypes['BoqItem']>, ParentType, ContextType>;
  projectId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  sections?: Resolver<Array<ResolversTypes['BoqSection']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['BoqStatus'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type BoqItemResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BoqItem'] = ResolversParentTypes['BoqItem']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  certifiedQty?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  consumedQty?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  costCode?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  measuredQty?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  section?: Resolver<Maybe<ResolversTypes['BoqSection']>, ParentType, ContextType>;
  uom?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  wastedQty?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type BoqMaterialVarianceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BoqMaterialVariance'] = ResolversParentTypes['BoqMaterialVariance']> = ResolversObject<{
  rows?: Resolver<Array<ResolversTypes['BoqMaterialVarianceRow']>, ParentType, ContextType>;
  totalIssuedValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalVarianceValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type BoqMaterialVarianceRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BoqMaterialVarianceRow'] = ResolversParentTypes['BoqMaterialVarianceRow']> = ResolversObject<{
  boqItem?: Resolver<ResolversTypes['BoqItem'], ParentType, ContextType>;
  boqQty?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  consumed?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  issuedValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  varianceQty?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  varianceValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  wasted?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type BoqSectionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BoqSection'] = ResolversParentTypes['BoqSection']> = ResolversObject<{
  children?: Resolver<Array<ResolversTypes['BoqSection']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  items?: Resolver<Array<ResolversTypes['BoqItem']>, ParentType, ContextType>;
  parent?: Resolver<Maybe<ResolversTypes['BoqSection']>, ParentType, ContextType>;
  position?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type BranchResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Branch'] = ResolversParentTypes['Branch']> = ResolversObject<{
  address?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  legalEntity?: Resolver<ResolversTypes['LegalEntity'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  phone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type BudgetChangeResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BudgetChange'] = ResolversParentTypes['BudgetChange']> = ResolversObject<{
  budgetLineId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  category?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  changedByName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  newAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  oldAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reason?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type BudgetLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BudgetLine'] = ResolversParentTypes['BudgetLine']> = ResolversObject<{
  category?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  costCodeId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  plannedAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  remaining?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  spentAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  stageId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
}>;

export type BudgetSummaryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['BudgetSummary'] = ResolversParentTypes['BudgetSummary']> = ResolversObject<{
  lines?: Resolver<Array<ResolversTypes['BudgetLine']>, ParentType, ContextType>;
  totalBudget?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalPlanned?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalSpent?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unallocated?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CashFlowRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CashFlowRow'] = ResolversParentTypes['CashFlowRow']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  label?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CashFlowSectionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CashFlowSection'] = ResolversParentTypes['CashFlowSection']> = ResolversObject<{
  rows?: Resolver<Array<ResolversTypes['CashFlowRow']>, ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CashFlowStatementResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CashFlowStatement'] = ResolversParentTypes['CashFlowStatement']> = ResolversObject<{
  financing?: Resolver<ResolversTypes['CashFlowSection'], ParentType, ContextType>;
  from?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  investing?: Resolver<ResolversTypes['CashFlowSection'], ParentType, ContextType>;
  netChange?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  operating?: Resolver<ResolversTypes['CashFlowSection'], ParentType, ContextType>;
  to?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ClientResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Client'] = ResolversParentTypes['Client']> = ResolversObject<{
  address?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  companyId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  email?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  partnerType?: Resolver<ResolversTypes['PartnerType'], ParentType, ContextType>;
  phone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  projectCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['ClientType'], ParentType, ContextType>;
}>;

export type CommentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Comment'] = ResolversParentTypes['Comment']> = ResolversObject<{
  archivedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  author?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
  body?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  editedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  mentions?: Resolver<Array<ResolversTypes['User']>, ParentType, ContextType>;
  replies?: Resolver<Array<ResolversTypes['Comment']>, ParentType, ContextType>;
}>;

export type CompanyResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Company'] = ResolversParentTypes['Company']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CompanyDetailResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CompanyDetail'] = ResolversParentTypes['CompanyDetail']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  projects?: Resolver<Array<ResolversTypes['Project']>, ParentType, ContextType>;
  sessionExpiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  users?: Resolver<Array<ResolversTypes['User']>, ParentType, ContextType>;
}>;

export type CompanyOverviewResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CompanyOverview'] = ResolversParentTypes['CompanyOverview']> = ResolversObject<{
  activeProjects?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  overdueTasks?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  pendingReviews?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  reportsThisWeek?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  unverifiedReports?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type CompanySummaryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CompanySummary'] = ResolversParentTypes['CompanySummary']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  lastActivityAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  projectCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  userCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ComplianceEvidenceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ComplianceEvidence'] = ResolversParentTypes['ComplianceEvidence']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  expiresAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  fileKey?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  issuedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  legalEntityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  projectId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  recordedByName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ComplianceReportResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ComplianceReport'] = ResolversParentTypes['ComplianceReport']> = ResolversObject<{
  expiredEvidence?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  generatedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  missingEvidence?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  reviewRequired?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  rules?: Resolver<Array<ResolversTypes['ComplianceRule']>, ParentType, ContextType>;
  totalRules?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  verifiedRules?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ComplianceReviewResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ComplianceReview'] = ResolversParentTypes['ComplianceReview']> = ResolversObject<{
  credentials?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  note?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  outcome?: Resolver<ResolversTypes['ComplianceReviewOutcome'], ParentType, ContextType>;
  reviewedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reviewerName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ComplianceRuleResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ComplianceRule'] = ResolversParentTypes['ComplianceRule']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  jurisdiction?: Resolver<ResolversTypes['LegalJurisdiction'], ParentType, ContextType>;
  legalEntityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  versions?: Resolver<Array<ResolversTypes['ComplianceRuleVersion']>, ParentType, ContextType>;
}>;

export type ComplianceRuleVersionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ComplianceRuleVersion'] = ResolversParentTypes['ComplianceRuleVersion']> = ResolversObject<{
  applicability?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  effectiveFrom?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  effectiveTo?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  evidence?: Resolver<Array<ResolversTypes['ComplianceEvidence']>, ParentType, ContextType>;
  evidenceType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lastVerifiedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  legalSource?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  provision?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  publicationDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  responsibleRole?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
  reviewStatus?: Resolver<ResolversTypes['ComplianceReviewStatus'], ParentType, ContextType>;
  reviews?: Resolver<Array<ResolversTypes['ComplianceReview']>, ParentType, ContextType>;
  sourceUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  workflowCode?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type ContractResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Contract'] = ResolversParentTypes['Contract']> = ResolversObject<{
  advanceAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  certificates?: Resolver<Array<ResolversTypes['ContractCertificate']>, ParentType, ContextType>;
  client?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currencyId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  endDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  retentionPct?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  signedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  startDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ContractStatus'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['ContractType'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  variations?: Resolver<Array<ResolversTypes['ContractVariation']>, ParentType, ContextType>;
}>;

export type ContractCertificateResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ContractCertificate'] = ResolversParentTypes['ContractCertificate']> = ResolversObject<{
  advanceRecovery?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  grossAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  invoiceId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['ContractCertificateLine']>, ParentType, ContextType>;
  netAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  periodEnd?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  periodStart?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  retentionAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['CertificateStatus'], ParentType, ContextType>;
}>;

export type ContractCertificateLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ContractCertificateLine'] = ResolversParentTypes['ContractCertificateLine']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  quantity?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  rate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type ContractVariationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ContractVariation'] = ResolversParentTypes['ContractVariation']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['VariationStatus'], ParentType, ContextType>;
}>;

export type CorrectiveActionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CorrectiveAction'] = ResolversParentTypes['CorrectiveAction']> = ResolversObject<{
  completedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  completionNote?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  dueAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  sourceId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  sourceType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ActionStatus'], ParentType, ContextType>;
}>;

export type CostCenterResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CostCenter'] = ResolversParentTypes['CostCenter']> = ResolversObject<{
  branch?: Resolver<Maybe<ResolversTypes['Branch']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  department?: Resolver<Maybe<ResolversTypes['Department']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CostCodeResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CostCode'] = ResolversParentTypes['CostCode']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  parent?: Resolver<Maybe<ResolversTypes['CostCode']>, ParentType, ContextType>;
}>;

export type CostCommitmentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CostCommitment'] = ResolversParentTypes['CostCommitment']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  costCode?: Resolver<Maybe<ResolversTypes['CostCode']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  sourceType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CostForecastResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CostForecast'] = ResolversParentTypes['CostForecast']> = ResolversObject<{
  costToComplete?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  note?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  updatedBy?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
}>;

export type CostReportResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CostReport'] = ResolversParentTypes['CostReport']> = ResolversObject<{
  actual?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  budget?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  committed?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  eac?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  expenseActual?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  forecast?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  ledgerActual?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rows?: Resolver<Array<ResolversTypes['CostReportRow']>, ParentType, ContextType>;
  utilizationPct?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  variance?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CostReportRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CostReportRow'] = ResolversParentTypes['CostReportRow']> = ResolversObject<{
  budget?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  committed?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  costCode?: Resolver<Maybe<ResolversTypes['CostCode']>, ParentType, ContextType>;
}>;

export type CreditNoteResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CreditNote'] = ResolversParentTypes['CreditNote']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  client?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  invoice?: Resolver<Maybe<ResolversTypes['CustomerInvoice']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reason?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['InvoiceStatus'], ParentType, ContextType>;
  taxAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CrmActivityResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CrmActivity'] = ResolversParentTypes['CrmActivity']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  doneAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  dueAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  entityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  entityType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  owner?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  type?: Resolver<ResolversTypes['CrmActivityType'], ParentType, ContextType>;
}>;

export type CrmLeadResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CrmLead'] = ResolversParentTypes['CrmLead']> = ResolversObject<{
  client?: Resolver<Maybe<ResolversTypes['Client']>, ParentType, ContextType>;
  contactName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  convertedOpportunity?: Resolver<Maybe<ResolversTypes['CrmOpportunity']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currencyId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  email?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nextFollowUpAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  owner?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  phone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  source?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  stage?: Resolver<ResolversTypes['CrmLeadStage'], ParentType, ContextType>;
  title?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  value?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type CrmOpportunityResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CrmOpportunity'] = ResolversParentTypes['CrmOpportunity']> = ResolversObject<{
  client?: Resolver<Maybe<ResolversTypes['Client']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currencyId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  expectedCloseAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lead?: Resolver<Maybe<ResolversTypes['CrmLead']>, ParentType, ContextType>;
  lostReason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  owner?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  probability?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  stage?: Resolver<ResolversTypes['CrmOpportunityStage'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  wonAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type CrmQuotationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CrmQuotation'] = ResolversParentTypes['CrmQuotation']> = ResolversObject<{
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  client?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  decidedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['CrmQuotationLine']>, ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  opportunity?: Resolver<Maybe<ResolversTypes['CrmOpportunity']>, ParentType, ContextType>;
  rejectReason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sentAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['QuotationStatus'], ParentType, ContextType>;
  subtotal?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  taxAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  validUntil?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type CrmQuotationLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CrmQuotationLine'] = ResolversParentTypes['CrmQuotationLine']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unitPrice?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CurrencyResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Currency'] = ResolversParentTypes['Currency']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  decimals?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  isBase?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  symbol?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type CustomerInvoiceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CustomerInvoice'] = ResolversParentTypes['CustomerInvoice']> = ResolversObject<{
  advanceRecovery?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  client?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  dueDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  invoiceDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['CustomerInvoiceLine']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  paidAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  retentionAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['InvoiceStatus'], ParentType, ContextType>;
  subtotal?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  taxAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  taxCodeVersionId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  taxRate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CustomerInvoiceLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CustomerInvoiceLine'] = ResolversParentTypes['CustomerInvoiceLine']> = ResolversObject<{
  account?: Resolver<ResolversTypes['Account'], ParentType, ContextType>;
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unitPrice?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type DebitNoteResolvers<ContextType = Context, ParentType extends ResolversParentTypes['DebitNote'] = ResolversParentTypes['DebitNote']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  invoice?: Resolver<Maybe<ResolversTypes['SupplierInvoice']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reason?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['InvoiceStatus'], ParentType, ContextType>;
  supplier?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  taxAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type DepartmentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Department'] = ResolversParentTypes['Department']> = ResolversObject<{
  branch?: Resolver<Maybe<ResolversTypes['Branch']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  parent?: Resolver<Maybe<ResolversTypes['Department']>, ParentType, ContextType>;
}>;

export type DeviceSessionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['DeviceSession'] = ResolversParentTypes['DeviceSession']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  deviceName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lastUsedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type DocumentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Document'] = ResolversParentTypes['Document']> = ResolversObject<{
  category?: Resolver<ResolversTypes['DocumentCategory'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fileUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isCurrent?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  signedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  signedByName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  signedNote?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['DocumentStatus'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type DocumentApprovalResolvers<ContextType = Context, ParentType extends ResolversParentTypes['DocumentApproval'] = ResolversParentTypes['DocumentApproval']> = ResolversObject<{
  approver?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  decidedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  decision?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  note?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type DocumentSignatureResolvers<ContextType = Context, ParentType extends ResolversParentTypes['DocumentSignature'] = ResolversParentTypes['DocumentSignature']> = ResolversObject<{
  hashSha256?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  method?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  signedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  signer?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
}>;

export type DocumentVersionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['DocumentVersion'] = ResolversParentTypes['DocumentVersion']> = ResolversObject<{
  approvals?: Resolver<Array<ResolversTypes['DocumentApproval']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fileUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isCurrent?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  signatures?: Resolver<Array<ResolversTypes['DocumentSignature']>, ParentType, ContextType>;
  signedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['DocumentStatus'], ParentType, ContextType>;
  uploadedByName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type EmployeeResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Employee'] = ResolversParentTypes['Employee']> = ResolversObject<{
  basicSalary?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  branch?: Resolver<Maybe<ResolversTypes['Branch']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currencyId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  department?: Resolver<Maybe<ResolversTypes['Department']>, ParentType, ContextType>;
  email?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  employeeNo?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  firstName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  hireDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  hourlyRate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lastName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  phone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  position?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['EmployeeStatus'], ParentType, ContextType>;
  user?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
}>;

export type EquipmentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Equipment'] = ResolversParentTypes['Equipment']> = ResolversObject<{
  allocations?: Resolver<Array<ResolversTypes['EquipmentAllocation']>, ParentType, ContextType>;
  category?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  maintenance?: Resolver<Array<ResolversTypes['EquipmentMaintenance']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  ownership?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  purchaseCost?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  purchaseDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  registrationNo?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['EquipmentStatus'], ParentType, ContextType>;
  usageLogs?: Resolver<Array<ResolversTypes['EquipmentUsageLog']>, ParentType, ContextType>;
}>;

export type EquipmentAllocationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['EquipmentAllocation'] = ResolversParentTypes['EquipmentAllocation']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fromDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  toDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type EquipmentMaintenanceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['EquipmentMaintenance'] = ResolversParentTypes['EquipmentMaintenance']> = ResolversObject<{
  completedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  cost?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  dueAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['MaintenanceStatus'], ParentType, ContextType>;
}>;

export type EquipmentUsageLogResolvers<ContextType = Context, ParentType extends ResolversParentTypes['EquipmentUsageLog'] = ResolversParentTypes['EquipmentUsageLog']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  hours?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  km?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  note?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
}>;

export type ExchangeRateResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ExchangeRate'] = ResolversParentTypes['ExchangeRate']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  effectiveDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  from?: Resolver<ResolversTypes['Currency'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  rate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  source?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  to?: Resolver<ResolversTypes['Currency'], ParentType, ContextType>;
}>;

export type ExecutiveDashboardResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ExecutiveDashboard'] = ResolversParentTypes['ExecutiveDashboard']> = ResolversObject<{
  activeProjects?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  asOf?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  cashPosition?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  expenses?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  from?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  inventoryValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  netProfit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  openIncidents?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  openNcrs?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  payables?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  portfolio?: Resolver<Array<ResolversTypes['ProjectPortfolioRow']>, ParentType, ContextType>;
  receivables?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reconciliation?: Resolver<ResolversTypes['ReportReconciliation'], ParentType, ContextType>;
  revenue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  to?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ExpenseResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Expense'] = ResolversParentTypes['Expense']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  budgetLineId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  companyId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  projectId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  receiptUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  recordedById?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  spentOn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type FiscalYearResolvers<ContextType = Context, ParentType extends ResolversParentTypes['FiscalYear'] = ResolversParentTypes['FiscalYear']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  endDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  periods?: Resolver<Array<ResolversTypes['AccountingPeriod']>, ParentType, ContextType>;
  startDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type GoodsReceivedNoteResolvers<ContextType = Context, ParentType extends ResolversParentTypes['GoodsReceivedNote'] = ResolversParentTypes['GoodsReceivedNote']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['GoodsReceivedNoteLine']>, ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  purchaseOrder?: Resolver<ResolversTypes['PurchaseOrder'], ParentType, ContextType>;
  receivedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  receivedBy?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
  warehouse?: Resolver<ResolversTypes['Warehouse'], ParentType, ContextType>;
}>;

export type GoodsReceivedNoteLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['GoodsReceivedNoteLine'] = ResolversParentTypes['GoodsReceivedNoteLine']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  item?: Resolver<ResolversTypes['StockItem'], ParentType, ContextType>;
  poLine?: Resolver<ResolversTypes['PurchaseOrderLine'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  stockMovement?: Resolver<Maybe<ResolversTypes['StockMovement']>, ParentType, ContextType>;
  unitCost?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type HseEnvironmentReadingResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HseEnvironmentReading'] = ResolversParentTypes['HseEnvironmentReading']> = ResolversObject<{
  category?: Resolver<ResolversTypes['HseEnvironmentCategory'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  location?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  measuredAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  metric?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  recordedByName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unit?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type HseHazardResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HseHazard'] = ResolversParentTypes['HseHazard']> = ResolversObject<{
  controls?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  likelihood?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  residualScore?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  severity?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type HseIncidentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HseIncident'] = ResolversParentTypes['HseIncident']> = ResolversObject<{
  actions?: Resolver<Array<ResolversTypes['CorrectiveAction']>, ParentType, ContextType>;
  closeNote?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  closedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  occurredAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  regulatoryNotified?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  severity?: Resolver<ResolversTypes['HseSeverity'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['HseIncidentStatus'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['HseIncidentType'], ParentType, ContextType>;
}>;

export type HseInspectionAnswerResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HseInspectionAnswer'] = ResolversParentTypes['HseInspectionAnswer']> = ResolversObject<{
  note?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  passed?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  question?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type HsePpeIssueResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HsePpeIssue'] = ResolversParentTypes['HsePpeIssue']> = ResolversObject<{
  expectedReturnAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  issuedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  issuedByName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  item?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  recipientName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  returnCondition?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  returnedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['HsePpeStatus'], ParentType, ContextType>;
}>;

export type HseRiskAssessmentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HseRiskAssessment'] = ResolversParentTypes['HseRiskAssessment']> = ResolversObject<{
  activity?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  hazards?: Resolver<Array<ResolversTypes['HseHazard']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['HseRiskStatus'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type HseSafetyInspectionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HseSafetyInspection'] = ResolversParentTypes['HseSafetyInspection']> = ResolversObject<{
  answers?: Resolver<Array<ResolversTypes['HseInspectionAnswer']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  inspectedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  inspectorName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['HseSafetyInspectionStatus'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type HseToolboxAttendanceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HseToolboxAttendance'] = ResolversParentTypes['HseToolboxAttendance']> = ResolversObject<{
  employee?: Resolver<Maybe<ResolversTypes['Employee']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  signedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type HseToolboxTalkResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HseToolboxTalk'] = ResolversParentTypes['HseToolboxTalk']> = ResolversObject<{
  attendance?: Resolver<Array<ResolversTypes['HseToolboxAttendance']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  topic?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type IamPermissionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['IamPermission'] = ResolversParentTypes['IamPermission']> = ResolversObject<{
  action?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  subject?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type IamRoleResolvers<ContextType = Context, ParentType extends ResolversParentTypes['IamRole'] = ResolversParentTypes['IamRole']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isSystem?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  permissions?: Resolver<Array<ResolversTypes['IamPermission']>, ParentType, ContextType>;
}>;

export type IamRoleAssignmentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['IamRoleAssignment'] = ResolversParentTypes['IamRoleAssignment']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  endsAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  maxApprovalAmount?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  role?: Resolver<ResolversTypes['IamRole'], ParentType, ContextType>;
  scopeId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  scopeType?: Resolver<ResolversTypes['IamScopeType'], ParentType, ContextType>;
  startsAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  user?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
}>;

export type IncomeStatementResolvers<ContextType = Context, ParentType extends ResolversParentTypes['IncomeStatement'] = ResolversParentTypes['IncomeStatement']> = ResolversObject<{
  expenses?: Resolver<ResolversTypes['StatementSection'], ParentType, ContextType>;
  from?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  grossProfit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  netProfit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  revenue?: Resolver<ResolversTypes['StatementSection'], ParentType, ContextType>;
  to?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type InvitationResultResolvers<ContextType = Context, ParentType extends ResolversParentTypes['InvitationResult'] = ResolversParentTypes['InvitationResult']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  expiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
}>;

export type InvitationRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['InvitationRow'] = ResolversParentTypes['InvitationRow']> = ResolversObject<{
  clientName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  expiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  maxUses?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  projectName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  usedCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type JournalEntryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['JournalEntry'] = ResolversParentTypes['JournalEntry']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  exchangeRate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['JournalLine']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  postedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  sourceId?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sourceType?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['JournalStatus'], ParentType, ContextType>;
  totalCredit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalDebit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type JournalLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['JournalLine'] = ResolversParentTypes['JournalLine']> = ResolversObject<{
  account?: Resolver<ResolversTypes['Account'], ParentType, ContextType>;
  amountCurrency?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  credit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  debit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  entry?: Resolver<ResolversTypes['JournalEntry'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
}>;

export type KpiReconciliationCheckResolvers<ContextType = Context, ParentType extends ResolversParentTypes['KpiReconciliationCheck'] = ResolversParentTypes['KpiReconciliationCheck']> = ResolversObject<{
  baselineSource?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  baselineValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  comparedSource?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  comparedValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  detail?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  label?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reconciled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  tolerance?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  variance?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type KpiReconciliationReportResolvers<ContextType = Context, ParentType extends ResolversParentTypes['KpiReconciliationReport'] = ResolversParentTypes['KpiReconciliationReport']> = ResolversObject<{
  checks?: Resolver<Array<ResolversTypes['KpiReconciliationCheck']>, ParentType, ContextType>;
  companyId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  from?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  generatedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reconciled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  to?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type LegalEntityResolvers<ContextType = Context, ParentType extends ResolversParentTypes['LegalEntity'] = ResolversParentTypes['LegalEntity']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  tin?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  vrn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type LegalJurisdictionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['LegalJurisdiction'] = ResolversParentTypes['LegalJurisdiction']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type MaterialCategoryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['MaterialCategory'] = ResolversParentTypes['MaterialCategory']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  parent?: Resolver<Maybe<ResolversTypes['MaterialCategory']>, ParentType, ContextType>;
}>;

export type MaterialReconciliationReportResolvers<ContextType = Context, ParentType extends ResolversParentTypes['MaterialReconciliationReport'] = ResolversParentTypes['MaterialReconciliationReport']> = ResolversObject<{
  generatedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reconciled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  rows?: Resolver<Array<ResolversTypes['MaterialReconciliationRow']>, ParentType, ContextType>;
  totals?: Resolver<Array<ResolversTypes['ReportTotal']>, ParentType, ContextType>;
}>;

export type MaterialReconciliationRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['MaterialReconciliationRow'] = ResolversParentTypes['MaterialReconciliationRow']> = ResolversObject<{
  adjustmentQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  boqPlannedQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  closingBalanceQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  computedClosingQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  consumedQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  issuedQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  itemCode?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  itemId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  itemName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  projectId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  projectName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  receivedQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reconciled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  returnedQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  transferNetQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uom?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  varianceQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  warehouseId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  warehouseName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  wastageQuantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type MediaResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Media'] = ResolversParentTypes['Media']> = ResolversObject<{
  capturedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fileKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lat?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  lng?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  type?: Resolver<ResolversTypes['MediaType'], ParentType, ContextType>;
}>;

export type MfaSetupPayloadResolvers<ContextType = Context, ParentType extends ResolversParentTypes['MfaSetupPayload'] = ResolversParentTypes['MfaSetupPayload']> = ResolversObject<{
  otpauthUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  secret?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type MutationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Mutation'] = ResolversParentTypes['Mutation']> = ResolversObject<{
  acceptInvitation?: Resolver<ResolversTypes['User'], ParentType, ContextType, RequireFields<MutationAcceptInvitationArgs, 'code'>>;
  acceptQuotation?: Resolver<ResolversTypes['CrmQuotation'], ParentType, ContextType, RequireFields<MutationAcceptQuotationArgs, 'id'>>;
  acknowledgeSync?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationAcknowledgeSyncArgs, 'deviceId' | 'sequence'>>;
  activateContract?: Resolver<ResolversTypes['Contract'], ParentType, ContextType, RequireFields<MutationActivateContractArgs, 'id'>>;
  activateSubcontract?: Resolver<ResolversTypes['SubcontractAgreement'], ParentType, ContextType, RequireFields<MutationActivateSubcontractArgs, 'id'>>;
  addActivityDependency?: Resolver<ResolversTypes['ProjectActivityDependency'], ParentType, ContextType, RequireFields<MutationAddActivityDependencyArgs, 'input'>>;
  addBoqItem?: Resolver<ResolversTypes['BoqItem'], ParentType, ContextType, RequireFields<MutationAddBoqItemArgs, 'input'>>;
  addBoqSection?: Resolver<ResolversTypes['BoqSection'], ParentType, ContextType, RequireFields<MutationAddBoqSectionArgs, 'input'>>;
  addComment?: Resolver<ResolversTypes['Comment'], ParentType, ContextType, RequireFields<MutationAddCommentArgs, 'input'>>;
  addContractVariation?: Resolver<ResolversTypes['ContractVariation'], ParentType, ContextType, RequireFields<MutationAddContractVariationArgs, 'input'>>;
  addCorrectiveAction?: Resolver<ResolversTypes['CorrectiveAction'], ParentType, ContextType, RequireFields<MutationAddCorrectiveActionArgs, 'input'>>;
  addCostCommitment?: Resolver<ResolversTypes['CostCommitment'], ParentType, ContextType, RequireFields<MutationAddCostCommitmentArgs, 'input'>>;
  addCrmActivity?: Resolver<ResolversTypes['CrmActivity'], ParentType, ContextType, RequireFields<MutationAddCrmActivityArgs, 'input'>>;
  addExchangeRate?: Resolver<ResolversTypes['ExchangeRate'], ParentType, ContextType, RequireFields<MutationAddExchangeRateArgs, 'input'>>;
  addExpense?: Resolver<ResolversTypes['Expense'], ParentType, ContextType, RequireFields<MutationAddExpenseArgs, 'input'>>;
  addProjectMember?: Resolver<ResolversTypes['ProjectMember'], ParentType, ContextType, RequireFields<MutationAddProjectMemberArgs, 'projectId' | 'userId'>>;
  addTaxCodeVersion?: Resolver<ResolversTypes['TaxCodeVersion'], ParentType, ContextType, RequireFields<MutationAddTaxCodeVersionArgs, 'input'>>;
  addTaxRegistration?: Resolver<ResolversTypes['TaxRegistration'], ParentType, ContextType, RequireFields<MutationAddTaxRegistrationArgs, 'input'>>;
  addWorkPackage?: Resolver<ResolversTypes['SubWorkPackage'], ParentType, ContextType, RequireFields<MutationAddWorkPackageArgs, 'input'>>;
  adjustStock?: Resolver<ResolversTypes['StockMovement'], ParentType, ContextType, RequireFields<MutationAdjustStockArgs, 'input'>>;
  allocateEquipment?: Resolver<ResolversTypes['EquipmentAllocation'], ParentType, ContextType, RequireFields<MutationAllocateEquipmentArgs, 'input'>>;
  approveBoq?: Resolver<ResolversTypes['Boq'], ParentType, ContextType, RequireFields<MutationApproveBoqArgs, 'id'>>;
  approveCertificate?: Resolver<ResolversTypes['ContractCertificate'], ParentType, ContextType, RequireFields<MutationApproveCertificateArgs, 'id'>>;
  approveContractVariation?: Resolver<ResolversTypes['ContractVariation'], ParentType, ContextType, RequireFields<MutationApproveContractVariationArgs, 'approve' | 'id'>>;
  approveDocumentVersion?: Resolver<ResolversTypes['DocumentVersion'], ParentType, ContextType, RequireFields<MutationApproveDocumentVersionArgs, 'approve' | 'versionId'>>;
  approvePayrollRun?: Resolver<ResolversTypes['PayrollRun'], ParentType, ContextType, RequireFields<MutationApprovePayrollRunArgs, 'id'>>;
  approveQuotation?: Resolver<ResolversTypes['CrmQuotation'], ParentType, ContextType, RequireFields<MutationApproveQuotationArgs, 'id'>>;
  approveRiskAssessment?: Resolver<ResolversTypes['HseRiskAssessment'], ParentType, ContextType, RequireFields<MutationApproveRiskAssessmentArgs, 'id'>>;
  approveSiteDailyReport?: Resolver<ResolversTypes['SiteDailyReport'], ParentType, ContextType, RequireFields<MutationApproveSiteDailyReportArgs, 'id'>>;
  approveSubValuation?: Resolver<ResolversTypes['SubValuation'], ParentType, ContextType, RequireFields<MutationApproveSubValuationArgs, 'id'>>;
  approveTimesheet?: Resolver<ResolversTypes['Timesheet'], ParentType, ContextType, RequireFields<MutationApproveTimesheetArgs, 'id'>>;
  archiveComment?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationArchiveCommentArgs, 'id'>>;
  assignRole?: Resolver<ResolversTypes['IamRoleAssignment'], ParentType, ContextType, RequireFields<MutationAssignRoleArgs, 'input'>>;
  assignTask?: Resolver<ResolversTypes['Task'], ParentType, ContextType, RequireFields<MutationAssignTaskArgs, 'id'>>;
  autoMatchStatement?: Resolver<ResolversTypes['Int'], ParentType, ContextType, RequireFields<MutationAutoMatchStatementArgs, 'statementId'>>;
  cancelApproval?: Resolver<ResolversTypes['ApprovalRequest'], ParentType, ContextType, RequireFields<MutationCancelApprovalArgs, 'requestId'>>;
  cancelInvitation?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationCancelInvitationArgs, 'id'>>;
  cancelPurchaseOrder?: Resolver<ResolversTypes['PurchaseOrder'], ParentType, ContextType, RequireFields<MutationCancelPurchaseOrderArgs, 'input'>>;
  cancelReportSchedule?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationCancelReportScheduleArgs, 'id'>>;
  changeBudgetLine?: Resolver<ResolversTypes['BudgetLine'], ParentType, ContextType, RequireFields<MutationChangeBudgetLineArgs, 'id' | 'newAmount' | 'reason'>>;
  changeDocumentStatus?: Resolver<ResolversTypes['Document'], ParentType, ContextType, RequireFields<MutationChangeDocumentStatusArgs, 'id' | 'status'>>;
  changeProjectPhase?: Resolver<ResolversTypes['Project'], ParentType, ContextType, RequireFields<MutationChangeProjectPhaseArgs, 'id' | 'phase'>>;
  closeCostCommitment?: Resolver<ResolversTypes['CostCommitment'], ParentType, ContextType, RequireFields<MutationCloseCostCommitmentArgs, 'id'>>;
  closeIncident?: Resolver<ResolversTypes['HseIncident'], ParentType, ContextType, RequireFields<MutationCloseIncidentArgs, 'input'>>;
  closeNcr?: Resolver<ResolversTypes['QmsNcr'], ParentType, ContextType, RequireFields<MutationCloseNcrArgs, 'input'>>;
  completeCorrectiveAction?: Resolver<ResolversTypes['CorrectiveAction'], ParentType, ContextType, RequireFields<MutationCompleteCorrectiveActionArgs, 'input'>>;
  completeCrmActivity?: Resolver<ResolversTypes['CrmActivity'], ParentType, ContextType, RequireFields<MutationCompleteCrmActivityArgs, 'id'>>;
  completeMaintenance?: Resolver<ResolversTypes['EquipmentMaintenance'], ParentType, ContextType, RequireFields<MutationCompleteMaintenanceArgs, 'input'>>;
  completeProjectMilestone?: Resolver<ResolversTypes['ProjectMilestone'], ParentType, ContextType, RequireFields<MutationCompleteProjectMilestoneArgs, 'done' | 'id'>>;
  convertLead?: Resolver<ResolversTypes['CrmOpportunity'], ParentType, ContextType, RequireFields<MutationConvertLeadArgs, 'id'>>;
  createAccount?: Resolver<ResolversTypes['Account'], ParentType, ContextType, RequireFields<MutationCreateAccountArgs, 'input'>>;
  createApprovalWorkflow?: Resolver<ResolversTypes['ApprovalWorkflow'], ParentType, ContextType, RequireFields<MutationCreateApprovalWorkflowArgs, 'input'>>;
  createBankAccount?: Resolver<ResolversTypes['BankAccount'], ParentType, ContextType, RequireFields<MutationCreateBankAccountArgs, 'input'>>;
  createBoq?: Resolver<ResolversTypes['Boq'], ParentType, ContextType, RequireFields<MutationCreateBoqArgs, 'projectId'>>;
  createBranch?: Resolver<ResolversTypes['Branch'], ParentType, ContextType, RequireFields<MutationCreateBranchArgs, 'input'>>;
  createBudgetLine?: Resolver<ResolversTypes['BudgetLine'], ParentType, ContextType, RequireFields<MutationCreateBudgetLineArgs, 'input'>>;
  createCertificate?: Resolver<ResolversTypes['ContractCertificate'], ParentType, ContextType, RequireFields<MutationCreateCertificateArgs, 'input'>>;
  createClient?: Resolver<ResolversTypes['Client'], ParentType, ContextType, RequireFields<MutationCreateClientArgs, 'input'>>;
  createComplianceRule?: Resolver<ResolversTypes['ComplianceRule'], ParentType, ContextType, RequireFields<MutationCreateComplianceRuleArgs, 'input'>>;
  createComplianceRuleVersion?: Resolver<ResolversTypes['ComplianceRuleVersion'], ParentType, ContextType, RequireFields<MutationCreateComplianceRuleVersionArgs, 'input'>>;
  createContract?: Resolver<ResolversTypes['Contract'], ParentType, ContextType, RequireFields<MutationCreateContractArgs, 'input'>>;
  createCostCenter?: Resolver<ResolversTypes['CostCenter'], ParentType, ContextType, RequireFields<MutationCreateCostCenterArgs, 'input'>>;
  createCostCode?: Resolver<ResolversTypes['CostCode'], ParentType, ContextType, RequireFields<MutationCreateCostCodeArgs, 'input'>>;
  createCreditNote?: Resolver<ResolversTypes['CreditNote'], ParentType, ContextType, RequireFields<MutationCreateCreditNoteArgs, 'input'>>;
  createCurrency?: Resolver<ResolversTypes['Currency'], ParentType, ContextType, RequireFields<MutationCreateCurrencyArgs, 'input'>>;
  createCustomerInvoice?: Resolver<ResolversTypes['CustomerInvoice'], ParentType, ContextType, RequireFields<MutationCreateCustomerInvoiceArgs, 'input'>>;
  createDebitNote?: Resolver<ResolversTypes['DebitNote'], ParentType, ContextType, RequireFields<MutationCreateDebitNoteArgs, 'input'>>;
  createDepartment?: Resolver<ResolversTypes['Department'], ParentType, ContextType, RequireFields<MutationCreateDepartmentArgs, 'input'>>;
  createEmployee?: Resolver<ResolversTypes['Employee'], ParentType, ContextType, RequireFields<MutationCreateEmployeeArgs, 'input'>>;
  createEquipment?: Resolver<ResolversTypes['Equipment'], ParentType, ContextType, RequireFields<MutationCreateEquipmentArgs, 'input'>>;
  createFiscalYear?: Resolver<ResolversTypes['FiscalYear'], ParentType, ContextType, RequireFields<MutationCreateFiscalYearArgs, 'input'>>;
  createIamRole?: Resolver<ResolversTypes['IamRole'], ParentType, ContextType, RequireFields<MutationCreateIamRoleArgs, 'input'>>;
  createInvitation?: Resolver<ResolversTypes['InvitationResult'], ParentType, ContextType, RequireFields<MutationCreateInvitationArgs, 'input'>>;
  createLead?: Resolver<ResolversTypes['CrmLead'], ParentType, ContextType, RequireFields<MutationCreateLeadArgs, 'input'>>;
  createMaterialCategory?: Resolver<ResolversTypes['MaterialCategory'], ParentType, ContextType, RequireFields<MutationCreateMaterialCategoryArgs, 'input'>>;
  createOpportunity?: Resolver<ResolversTypes['CrmOpportunity'], ParentType, ContextType, RequireFields<MutationCreateOpportunityArgs, 'input'>>;
  createProject?: Resolver<ResolversTypes['Project'], ParentType, ContextType, RequireFields<MutationCreateProjectArgs, 'input'>>;
  createProjectActivity?: Resolver<ResolversTypes['ProjectActivity'], ParentType, ContextType, RequireFields<MutationCreateProjectActivityArgs, 'input'>>;
  createProjectMilestone?: Resolver<ResolversTypes['ProjectMilestone'], ParentType, ContextType, RequireFields<MutationCreateProjectMilestoneArgs, 'input'>>;
  createPurchaseOrder?: Resolver<ResolversTypes['PurchaseOrder'], ParentType, ContextType, RequireFields<MutationCreatePurchaseOrderArgs, 'input'>>;
  createQualityChecklist?: Resolver<ResolversTypes['QmsChecklist'], ParentType, ContextType, RequireFields<MutationCreateQualityChecklistArgs, 'input'>>;
  createQuotation?: Resolver<ResolversTypes['CrmQuotation'], ParentType, ContextType, RequireFields<MutationCreateQuotationArgs, 'input'>>;
  createRequisition?: Resolver<ResolversTypes['PurchaseRequisition'], ParentType, ContextType, RequireFields<MutationCreateRequisitionArgs, 'input'>>;
  createRiskAssessment?: Resolver<ResolversTypes['HseRiskAssessment'], ParentType, ContextType, RequireFields<MutationCreateRiskAssessmentArgs, 'input'>>;
  createSequence?: Resolver<ResolversTypes['Sequence'], ParentType, ContextType, RequireFields<MutationCreateSequenceArgs, 'input'>>;
  createSiteDailyReport?: Resolver<ResolversTypes['SiteDailyReport'], ParentType, ContextType, RequireFields<MutationCreateSiteDailyReportArgs, 'input'>>;
  createStage?: Resolver<ResolversTypes['Stage'], ParentType, ContextType, RequireFields<MutationCreateStageArgs, 'input'>>;
  createStockItem?: Resolver<ResolversTypes['StockItem'], ParentType, ContextType, RequireFields<MutationCreateStockItemArgs, 'input'>>;
  createSubValuation?: Resolver<ResolversTypes['SubValuation'], ParentType, ContextType, RequireFields<MutationCreateSubValuationArgs, 'input'>>;
  createSubcontract?: Resolver<ResolversTypes['SubcontractAgreement'], ParentType, ContextType, RequireFields<MutationCreateSubcontractArgs, 'input'>>;
  createSupplierInvoice?: Resolver<ResolversTypes['SupplierInvoice'], ParentType, ContextType, RequireFields<MutationCreateSupplierInvoiceArgs, 'input'>>;
  createTask?: Resolver<ResolversTypes['Task'], ParentType, ContextType, RequireFields<MutationCreateTaskArgs, 'input'>>;
  createTaxRulePack?: Resolver<ResolversTypes['TaxRulePack'], ParentType, ContextType, RequireFields<MutationCreateTaxRulePackArgs, 'input'>>;
  createTimesheet?: Resolver<ResolversTypes['Timesheet'], ParentType, ContextType, RequireFields<MutationCreateTimesheetArgs, 'input'>>;
  createWarehouse?: Resolver<ResolversTypes['Warehouse'], ParentType, ContextType, RequireFields<MutationCreateWarehouseArgs, 'input'>>;
  createWbsNode?: Resolver<ResolversTypes['ProjectWbsNode'], ParentType, ContextType, RequireFields<MutationCreateWbsNodeArgs, 'input'>>;
  decideApproval?: Resolver<ResolversTypes['ApprovalRequest'], ParentType, ContextType, RequireFields<MutationDecideApprovalArgs, 'input'>>;
  decidePurchaseOrder?: Resolver<ResolversTypes['PurchaseOrder'], ParentType, ContextType, RequireFields<MutationDecidePurchaseOrderArgs, 'input'>>;
  decideRequisition?: Resolver<ResolversTypes['PurchaseRequisition'], ParentType, ContextType, RequireFields<MutationDecideRequisitionArgs, 'input'>>;
  delegateApproval?: Resolver<ResolversTypes['ApprovalRequest'], ParentType, ContextType, RequireFields<MutationDelegateApprovalArgs, 'input'>>;
  deleteBoqItem?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationDeleteBoqItemArgs, 'id'>>;
  editComment?: Resolver<ResolversTypes['Comment'], ParentType, ContextType, RequireFields<MutationEditCommentArgs, 'input'>>;
  endSupportSession?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationEndSupportSessionArgs, 'sessionId'>>;
  exportReportCsv?: Resolver<ResolversTypes['String'], ParentType, ContextType, RequireFields<MutationExportReportCsvArgs, 'code'>>;
  generatePayrollRun?: Resolver<ResolversTypes['PayrollRun'], ParentType, ContextType, RequireFields<MutationGeneratePayrollRunArgs, 'input'>>;
  importStatement?: Resolver<ResolversTypes['ID'], ParentType, ContextType, RequireFields<MutationImportStatementArgs, 'input'>>;
  investigateIncident?: Resolver<ResolversTypes['HseIncident'], ParentType, ContextType, RequireFields<MutationInvestigateIncidentArgs, 'id'>>;
  invoiceCertificate?: Resolver<ResolversTypes['CustomerInvoice'], ParentType, ContextType, RequireFields<MutationInvoiceCertificateArgs, 'id'>>;
  issuePpe?: Resolver<ResolversTypes['HsePpeIssue'], ParentType, ContextType, RequireFields<MutationIssuePpeArgs, 'input'>>;
  issueStock?: Resolver<ResolversTypes['StockMovement'], ParentType, ContextType, RequireFields<MutationIssueStockArgs, 'input'>>;
  joinWithCode?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationJoinWithCodeArgs, 'input'>>;
  logEquipmentUsage?: Resolver<ResolversTypes['EquipmentUsageLog'], ParentType, ContextType, RequireFields<MutationLogEquipmentUsageArgs, 'input'>>;
  logReportExport?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationLogReportExportArgs, 'template'>>;
  login?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationLoginArgs, 'device' | 'password' | 'phone'>>;
  loginWithGoogle?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationLoginWithGoogleArgs, 'device' | 'idToken'>>;
  logout?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, Partial<MutationLogoutArgs>>;
  logoutAllDevices?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  markAllNotificationsRead?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  markNotificationRead?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationMarkNotificationReadArgs, 'id'>>;
  matchStatementLine?: Resolver<ResolversTypes['BankStatementLine'], ParentType, ContextType, RequireFields<MutationMatchStatementLineArgs, 'input'>>;
  mfaDisable?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationMfaDisableArgs, 'password'>>;
  mfaEnable?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationMfaEnableArgs, 'code'>>;
  mfaSetup?: Resolver<ResolversTypes['MfaSetupPayload'], ParentType, ContextType>;
  paySupplier?: Resolver<ResolversTypes['SupplierPayment'], ParentType, ContextType, RequireFields<MutationPaySupplierArgs, 'input'>>;
  performInspection?: Resolver<ResolversTypes['QmsInspection'], ParentType, ContextType, RequireFields<MutationPerformInspectionArgs, 'input'>>;
  postCreditNote?: Resolver<ResolversTypes['CreditNote'], ParentType, ContextType, RequireFields<MutationPostCreditNoteArgs, 'id'>>;
  postCustomerInvoice?: Resolver<ResolversTypes['CustomerInvoice'], ParentType, ContextType, RequireFields<MutationPostCustomerInvoiceArgs, 'id'>>;
  postDebitNote?: Resolver<ResolversTypes['DebitNote'], ParentType, ContextType, RequireFields<MutationPostDebitNoteArgs, 'id'>>;
  postJournalEntry?: Resolver<ResolversTypes['JournalEntry'], ParentType, ContextType, RequireFields<MutationPostJournalEntryArgs, 'input'>>;
  postOpeningBalance?: Resolver<ResolversTypes['JournalEntry'], ParentType, ContextType, RequireFields<MutationPostOpeningBalanceArgs, 'input'>>;
  postPayrollRun?: Resolver<ResolversTypes['PayrollRun'], ParentType, ContextType, RequireFields<MutationPostPayrollRunArgs, 'id'>>;
  postSupplierInvoice?: Resolver<ResolversTypes['SupplierInvoice'], ParentType, ContextType, RequireFields<MutationPostSupplierInvoiceArgs, 'id'>>;
  publishTaxRulePack?: Resolver<ResolversTypes['TaxRulePack'], ParentType, ContextType, RequireFields<MutationPublishTaxRulePackArgs, 'id'>>;
  raiseNcr?: Resolver<ResolversTypes['QmsNcr'], ParentType, ContextType, RequireFields<MutationRaiseNcrArgs, 'input'>>;
  receivePurchaseOrder?: Resolver<ResolversTypes['GoodsReceivedNote'], ParentType, ContextType, RequireFields<MutationReceivePurchaseOrderArgs, 'input'>>;
  receiveStock?: Resolver<ResolversTypes['StockMovement'], ParentType, ContextType, RequireFields<MutationReceiveStockArgs, 'input'>>;
  recordAttendance?: Resolver<ResolversTypes['Attendance'], ParentType, ContextType, RequireFields<MutationRecordAttendanceArgs, 'input'>>;
  recordComplianceEvidence?: Resolver<ResolversTypes['ComplianceEvidence'], ParentType, ContextType, RequireFields<MutationRecordComplianceEvidenceArgs, 'input'>>;
  recordEnvironmentalMonitoring?: Resolver<ResolversTypes['HseEnvironmentReading'], ParentType, ContextType, RequireFields<MutationRecordEnvironmentalMonitoringArgs, 'input'>>;
  recordHseSafetyInspection?: Resolver<ResolversTypes['HseSafetyInspection'], ParentType, ContextType, RequireFields<MutationRecordHseSafetyInspectionArgs, 'input'>>;
  recordReceipt?: Resolver<ResolversTypes['Receipt'], ParentType, ContextType, RequireFields<MutationRecordReceiptArgs, 'input'>>;
  recordToolboxTalk?: Resolver<ResolversTypes['HseToolboxTalk'], ParentType, ContextType, RequireFields<MutationRecordToolboxTalkArgs, 'input'>>;
  refreshReportReadModels?: Resolver<Array<ResolversTypes['ReportReadModelStatus']>, ParentType, ContextType>;
  refreshSession?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationRefreshSessionArgs, 'device'>>;
  registerCompany?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationRegisterCompanyArgs, 'device' | 'input'>>;
  registerDevice?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRegisterDeviceArgs, 'deviceId' | 'platform' | 'token'>>;
  rejectQuotation?: Resolver<ResolversTypes['CrmQuotation'], ParentType, ContextType, RequireFields<MutationRejectQuotationArgs, 'input'>>;
  releaseEquipment?: Resolver<ResolversTypes['EquipmentAllocation'], ParentType, ContextType, RequireFields<MutationReleaseEquipmentArgs, 'id'>>;
  removeActivityDependency?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRemoveActivityDependencyArgs, 'id'>>;
  removeProjectMember?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRemoveProjectMemberArgs, 'projectId' | 'userId'>>;
  removeTaxRegistration?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRemoveTaxRegistrationArgs, 'id'>>;
  reportIncident?: Resolver<ResolversTypes['HseIncident'], ParentType, ContextType, RequireFields<MutationReportIncidentArgs, 'input'>>;
  requestEmailVerification?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  requestInspection?: Resolver<ResolversTypes['QmsInspection'], ParentType, ContextType, RequireFields<MutationRequestInspectionArgs, 'input'>>;
  requestPasswordReset?: Resolver<ResolversTypes['RequestResetResult'], ParentType, ContextType, RequireFields<MutationRequestPasswordResetArgs, 'identifier'>>;
  resetPassword?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationResetPasswordArgs, 'code' | 'newPassword'>>;
  returnPpe?: Resolver<ResolversTypes['HsePpeIssue'], ParentType, ContextType, RequireFields<MutationReturnPpeArgs, 'input'>>;
  reverseJournalEntry?: Resolver<ResolversTypes['JournalEntry'], ParentType, ContextType, RequireFields<MutationReverseJournalEntryArgs, 'id' | 'reason'>>;
  reverseStockMovement?: Resolver<ResolversTypes['StockMovement'], ParentType, ContextType, RequireFields<MutationReverseStockMovementArgs, 'id' | 'reason'>>;
  reviewComplianceRule?: Resolver<ResolversTypes['ComplianceReview'], ParentType, ContextType, RequireFields<MutationReviewComplianceRuleArgs, 'input'>>;
  reviewReport?: Resolver<ResolversTypes['ProgressReport'], ParentType, ContextType, RequireFields<MutationReviewReportArgs, 'approve' | 'id'>>;
  reviseQuotation?: Resolver<ResolversTypes['CrmQuotation'], ParentType, ContextType, RequireFields<MutationReviseQuotationArgs, 'id'>>;
  revokeRole?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRevokeRoleArgs, 'id'>>;
  revokeSession?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRevokeSessionArgs, 'id'>>;
  saveReportAsDocument?: Resolver<ResolversTypes['Document'], ParentType, ContextType, RequireFields<MutationSaveReportAsDocumentArgs, 'projectId'>>;
  scheduleMaintenance?: Resolver<ResolversTypes['EquipmentMaintenance'], ParentType, ContextType, RequireFields<MutationScheduleMaintenanceArgs, 'input'>>;
  scheduleReport?: Resolver<ResolversTypes['ReportSchedule'], ParentType, ContextType, RequireFields<MutationScheduleReportArgs, 'input'>>;
  sendQuotation?: Resolver<ResolversTypes['CrmQuotation'], ParentType, ContextType, RequireFields<MutationSendQuotationArgs, 'id'>>;
  setBaseCurrency?: Resolver<ResolversTypes['Currency'], ParentType, ContextType, RequireFields<MutationSetBaseCurrencyArgs, 'id'>>;
  setCompanyActive?: Resolver<ResolversTypes['Company'], ParentType, ContextType, RequireFields<MutationSetCompanyActiveArgs, 'active' | 'companyId' | 'reason' | 'sessionId'>>;
  setCompanyWideAccess?: Resolver<ResolversTypes['User'], ParentType, ContextType, RequireFields<MutationSetCompanyWideAccessArgs, 'enabled' | 'userId'>>;
  setCostForecast?: Resolver<ResolversTypes['CostForecast'], ParentType, ContextType, RequireFields<MutationSetCostForecastArgs, 'input'>>;
  setNotificationSetting?: Resolver<ResolversTypes['NotificationSetting'], ParentType, ContextType, RequireFields<MutationSetNotificationSettingArgs, 'push' | 'type'>>;
  setOpportunityStage?: Resolver<ResolversTypes['CrmOpportunity'], ParentType, ContextType, RequireFields<MutationSetOpportunityStageArgs, 'input'>>;
  setPeriodStatus?: Resolver<ResolversTypes['AccountingPeriod'], ParentType, ContextType, RequireFields<MutationSetPeriodStatusArgs, 'id' | 'status'>>;
  setRolePermissions?: Resolver<ResolversTypes['IamRole'], ParentType, ContextType, RequireFields<MutationSetRolePermissionsArgs, 'input'>>;
  setUserActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationSetUserActiveArgs, 'active' | 'userId'>>;
  signDocumentVersion?: Resolver<ResolversTypes['DocumentVersion'], ParentType, ContextType, RequireFields<MutationSignDocumentVersionArgs, 'versionId'>>;
  submitCertificate?: Resolver<ResolversTypes['ContractCertificate'], ParentType, ContextType, RequireFields<MutationSubmitCertificateArgs, 'id'>>;
  submitForApproval?: Resolver<ResolversTypes['ApprovalRequest'], ParentType, ContextType, RequireFields<MutationSubmitForApprovalArgs, 'input'>>;
  submitPurchaseOrder?: Resolver<ResolversTypes['PurchaseOrder'], ParentType, ContextType, RequireFields<MutationSubmitPurchaseOrderArgs, 'id'>>;
  submitQuotation?: Resolver<ResolversTypes['CrmQuotation'], ParentType, ContextType, RequireFields<MutationSubmitQuotationArgs, 'id'>>;
  submitReport?: Resolver<ResolversTypes['ProgressReport'], ParentType, ContextType, RequireFields<MutationSubmitReportArgs, 'input'>>;
  submitRequisition?: Resolver<ResolversTypes['PurchaseRequisition'], ParentType, ContextType, RequireFields<MutationSubmitRequisitionArgs, 'id'>>;
  submitSiteDailyReport?: Resolver<ResolversTypes['SiteDailyReport'], ParentType, ContextType, RequireFields<MutationSubmitSiteDailyReportArgs, 'id'>>;
  submitStockDraft?: Resolver<ResolversTypes['StockDraftResult'], ParentType, ContextType, RequireFields<MutationSubmitStockDraftArgs, 'input'>>;
  submitSubValuation?: Resolver<ResolversTypes['SubValuation'], ParentType, ContextType, RequireFields<MutationSubmitSubValuationArgs, 'id'>>;
  submitTimesheet?: Resolver<ResolversTypes['Timesheet'], ParentType, ContextType, RequireFields<MutationSubmitTimesheetArgs, 'id'>>;
  superLogin?: Resolver<ResolversTypes['SuperLoginStep'], ParentType, ContextType, RequireFields<MutationSuperLoginArgs, 'email' | 'password'>>;
  superLogout?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  superVerifyCode?: Resolver<ResolversTypes['SuperAuthPayload'], ParentType, ContextType, RequireFields<MutationSuperVerifyCodeArgs, 'code' | 'loginId'>>;
  transferStock?: Resolver<Array<ResolversTypes['StockMovement']>, ParentType, ContextType, RequireFields<MutationTransferStockArgs, 'input'>>;
  unlinkClientUser?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationUnlinkClientUserArgs, 'clientId' | 'userId'>>;
  unmatchStatementLine?: Resolver<ResolversTypes['BankStatementLine'], ParentType, ContextType, RequireFields<MutationUnmatchStatementLineArgs, 'lineId'>>;
  unregisterDevice?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationUnregisterDeviceArgs, 'deviceId'>>;
  updateAccount?: Resolver<ResolversTypes['Account'], ParentType, ContextType, RequireFields<MutationUpdateAccountArgs, 'id' | 'input'>>;
  updateApprovalWorkflow?: Resolver<ResolversTypes['ApprovalWorkflow'], ParentType, ContextType, RequireFields<MutationUpdateApprovalWorkflowArgs, 'id' | 'input'>>;
  updateBoqItem?: Resolver<ResolversTypes['BoqItem'], ParentType, ContextType, RequireFields<MutationUpdateBoqItemArgs, 'id' | 'input'>>;
  updateBranch?: Resolver<ResolversTypes['Branch'], ParentType, ContextType, RequireFields<MutationUpdateBranchArgs, 'id' | 'input'>>;
  updateClient?: Resolver<ResolversTypes['Client'], ParentType, ContextType, RequireFields<MutationUpdateClientArgs, 'id' | 'input'>>;
  updateContract?: Resolver<ResolversTypes['Contract'], ParentType, ContextType, RequireFields<MutationUpdateContractArgs, 'id' | 'input'>>;
  updateCostCenter?: Resolver<ResolversTypes['CostCenter'], ParentType, ContextType, RequireFields<MutationUpdateCostCenterArgs, 'id' | 'input'>>;
  updateCostCode?: Resolver<ResolversTypes['CostCode'], ParentType, ContextType, RequireFields<MutationUpdateCostCodeArgs, 'id' | 'input'>>;
  updateCurrency?: Resolver<ResolversTypes['Currency'], ParentType, ContextType, RequireFields<MutationUpdateCurrencyArgs, 'id' | 'input'>>;
  updateDepartment?: Resolver<ResolversTypes['Department'], ParentType, ContextType, RequireFields<MutationUpdateDepartmentArgs, 'id' | 'input'>>;
  updateEmployee?: Resolver<ResolversTypes['Employee'], ParentType, ContextType, RequireFields<MutationUpdateEmployeeArgs, 'id' | 'input'>>;
  updateEquipment?: Resolver<ResolversTypes['Equipment'], ParentType, ContextType, RequireFields<MutationUpdateEquipmentArgs, 'id' | 'input'>>;
  updateLead?: Resolver<ResolversTypes['CrmLead'], ParentType, ContextType, RequireFields<MutationUpdateLeadArgs, 'id' | 'input'>>;
  updateLegalEntity?: Resolver<ResolversTypes['LegalEntity'], ParentType, ContextType, RequireFields<MutationUpdateLegalEntityArgs, 'id' | 'input'>>;
  updatePayslip?: Resolver<ResolversTypes['Payslip'], ParentType, ContextType, RequireFields<MutationUpdatePayslipArgs, 'id' | 'input'>>;
  updateProject?: Resolver<ResolversTypes['Project'], ParentType, ContextType, RequireFields<MutationUpdateProjectArgs, 'id' | 'input'>>;
  updateProjectActivity?: Resolver<ResolversTypes['ProjectActivity'], ParentType, ContextType, RequireFields<MutationUpdateProjectActivityArgs, 'id' | 'input'>>;
  updateQuotationDraft?: Resolver<ResolversTypes['CrmQuotation'], ParentType, ContextType, RequireFields<MutationUpdateQuotationDraftArgs, 'id' | 'input'>>;
  updateSequence?: Resolver<ResolversTypes['Sequence'], ParentType, ContextType, RequireFields<MutationUpdateSequenceArgs, 'id' | 'input'>>;
  updateSiteDailyReport?: Resolver<ResolversTypes['SiteDailyReport'], ParentType, ContextType, RequireFields<MutationUpdateSiteDailyReportArgs, 'id' | 'input'>>;
  updateStage?: Resolver<ResolversTypes['Stage'], ParentType, ContextType, RequireFields<MutationUpdateStageArgs, 'id'>>;
  updateTaskStatus?: Resolver<ResolversTypes['Task'], ParentType, ContextType, RequireFields<MutationUpdateTaskStatusArgs, 'id' | 'status'>>;
  updateWbsNode?: Resolver<ResolversTypes['ProjectWbsNode'], ParentType, ContextType, RequireFields<MutationUpdateWbsNodeArgs, 'id' | 'input'>>;
  uploadDocument?: Resolver<ResolversTypes['Document'], ParentType, ContextType, RequireFields<MutationUploadDocumentArgs, 'input'>>;
  uploadDocumentVersion?: Resolver<ResolversTypes['Document'], ParentType, ContextType, RequireFields<MutationUploadDocumentVersionArgs, 'documentId' | 'fileUrl'>>;
  upsertTaxProfile?: Resolver<ResolversTypes['TaxProfile'], ParentType, ContextType, RequireFields<MutationUpsertTaxProfileArgs, 'input'>>;
  verifyEmail?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationVerifyEmailArgs, 'code'>>;
}>;

export type NotificationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Notification'] = ResolversParentTypes['Notification']> = ResolversObject<{
  body?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  projectId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  readAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  targetId?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  targetType?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['NotificationType'], ParentType, ContextType>;
}>;

export type NotificationPageResolvers<ContextType = Context, ParentType extends ResolversParentTypes['NotificationPage'] = ResolversParentTypes['NotificationPage']> = ResolversObject<{
  items?: Resolver<Array<ResolversTypes['Notification']>, ParentType, ContextType>;
  unreadCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type NotificationSettingResolvers<ContextType = Context, ParentType extends ResolversParentTypes['NotificationSetting'] = ResolversParentTypes['NotificationSetting']> = ResolversObject<{
  push?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['NotificationType'], ParentType, ContextType>;
}>;

export type PayrollRunResolvers<ContextType = Context, ParentType extends ResolversParentTypes['PayrollRun'] = ResolversParentTypes['PayrollRun']> = ResolversObject<{
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  payslips?: Resolver<Array<ResolversTypes['Payslip']>, ParentType, ContextType>;
  periodEnd?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  periodStart?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  postedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['PayrollStatus'], ParentType, ContextType>;
  totalDeductions?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalGross?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalNet?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type PayslipResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Payslip'] = ResolversParentTypes['Payslip']> = ResolversObject<{
  allowancesAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  basicAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  deductionsAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  employee?: Resolver<ResolversTypes['Employee'], ParentType, ContextType>;
  grossAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  hours?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  netAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  note?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  overtimeAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  overtimeHours?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type PlatformOverviewResolvers<ContextType = Context, ParentType extends ResolversParentTypes['PlatformOverview'] = ResolversParentTypes['PlatformOverview']> = ResolversObject<{
  activeCompanies?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  activeProjects?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  newCompaniesThisMonth?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  recentActivity?: Resolver<Array<ResolversTypes['AuditEntry']>, ParentType, ContextType>;
  reportsToday?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  totalCompanies?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  totalProjects?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  totalUsers?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ProgressReportResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProgressReport'] = ResolversParentTypes['ProgressReport']> = ResolversObject<{
  accuracyM?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  author?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
  captureLat?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  captureLng?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  capturedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  distanceFromSite?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  flags?: Resolver<Array<ResolversTypes['LocationFlag']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  locationVerified?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  media?: Resolver<Array<ResolversTypes['Media']>, ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  progressPercent?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  projectId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  receivedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reviewNote?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  reviewedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ReportStatus'], ParentType, ContextType>;
  taskId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
}>;

export type ProjectResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Project'] = ResolversParentTypes['Project']> = ResolversObject<{
  branch?: Resolver<Maybe<ResolversTypes['Branch']>, ParentType, ContextType>;
  client?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  clientId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  companyId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  department?: Resolver<Maybe<ResolversTypes['Department']>, ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  endDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  members?: Resolver<Array<ResolversTypes['ProjectMember']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  phase?: Resolver<ResolversTypes['ProjectPhase'], ParentType, ContextType>;
  progressPercent?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  signedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  siteLat?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  siteLng?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  siteRadiusM?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  spentTotal?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  startDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  totalBudget?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  type?: Resolver<ResolversTypes['ProjectType'], ParentType, ContextType>;
}>;

export type ProjectActivityResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectActivity'] = ResolversParentTypes['ProjectActivity']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  durationDays?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  endDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  milestone?: Resolver<Maybe<ResolversTypes['ProjectMilestone']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  progressPct?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  startDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['WorkStatus'], ParentType, ContextType>;
  wbsNode?: Resolver<Maybe<ResolversTypes['ProjectWbsNode']>, ParentType, ContextType>;
  weight?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ProjectActivityDependencyResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectActivityDependency'] = ResolversParentTypes['ProjectActivityDependency']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lagDays?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  predecessor?: Resolver<ResolversTypes['ProjectActivity'], ParentType, ContextType>;
  successor?: Resolver<ResolversTypes['ProjectActivity'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ProjectMemberResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectMember'] = ResolversParentTypes['ProjectMember']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
  user?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
}>;

export type ProjectMilestoneResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectMilestone'] = ResolversParentTypes['ProjectMilestone']> = ResolversObject<{
  activityCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  completedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  dueDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  weight?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ProjectPortfolioRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectPortfolioRow'] = ResolversParentTypes['ProjectPortfolioRow']> = ResolversObject<{
  budget?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  certifiedRevenue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  contractValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  cost?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  health?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  marginPct?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  phase?: Resolver<ResolversTypes['ProjectPhase'], ParentType, ContextType>;
  profit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  progressPercent?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  projectId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
}>;

export type ProjectProfitabilityResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectProfitability'] = ResolversParentTypes['ProjectProfitability']> = ResolversObject<{
  cost?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  marginPct?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  profit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  revenue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ProjectRefResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectRef'] = ResolversParentTypes['ProjectRef']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ProjectWbsNodeResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectWbsNode'] = ResolversParentTypes['ProjectWbsNode']> = ResolversObject<{
  children?: Resolver<Array<ResolversTypes['ProjectWbsNode']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  parent?: Resolver<Maybe<ResolversTypes['ProjectWbsNode']>, ParentType, ContextType>;
}>;

export type PurchaseOrderResolvers<ContextType = Context, ParentType extends ResolversParentTypes['PurchaseOrder'] = ResolversParentTypes['PurchaseOrder']> = ResolversObject<{
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  approvedBy?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  expectedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['PurchaseOrderLine']>, ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  orderDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  requisition?: Resolver<Maybe<ResolversTypes['PurchaseRequisition']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['PurchaseOrderStatus'], ParentType, ContextType>;
  supplier?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
}>;

export type PurchaseOrderLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['PurchaseOrderLine'] = ResolversParentTypes['PurchaseOrderLine']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  boqItem?: Resolver<Maybe<ResolversTypes['BoqItem']>, ParentType, ContextType>;
  costCode?: Resolver<Maybe<ResolversTypes['CostCode']>, ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  item?: Resolver<Maybe<ResolversTypes['StockItem']>, ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  receivedQty?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  taxAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unitPrice?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uom?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type PurchaseRequisitionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['PurchaseRequisition'] = ResolversParentTypes['PurchaseRequisition']> = ResolversObject<{
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  approvedBy?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['PurchaseRequisitionLine']>, ParentType, ContextType>;
  neededBy?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  rejectReason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  requestedBy?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['RequisitionStatus'], ParentType, ContextType>;
}>;

export type PurchaseRequisitionLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['PurchaseRequisitionLine'] = ResolversParentTypes['PurchaseRequisitionLine']> = ResolversObject<{
  amount?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  boqItem?: Resolver<Maybe<ResolversTypes['BoqItem']>, ParentType, ContextType>;
  costCode?: Resolver<Maybe<ResolversTypes['CostCode']>, ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  estimatedPrice?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  item?: Resolver<Maybe<ResolversTypes['StockItem']>, ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uom?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type QmsChecklistResolvers<ContextType = Context, ParentType extends ResolversParentTypes['QmsChecklist'] = ResolversParentTypes['QmsChecklist']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  items?: Resolver<Array<ResolversTypes['QmsChecklistItem']>, ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type QmsChecklistItemResolvers<ContextType = Context, ParentType extends ResolversParentTypes['QmsChecklistItem'] = ResolversParentTypes['QmsChecklistItem']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  question?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  requiresPhoto?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  weight?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type QmsInspectionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['QmsInspection'] = ResolversParentTypes['QmsInspection']> = ResolversObject<{
  answers?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  checklist?: Resolver<ResolversTypes['QmsChecklist'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  performedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  scheduledAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  score?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['InspectionStatus'], ParentType, ContextType>;
}>;

export type QmsNcrResolvers<ContextType = Context, ParentType extends ResolversParentTypes['QmsNcr'] = ResolversParentTypes['QmsNcr']> = ResolversObject<{
  actions?: Resolver<Array<ResolversTypes['CorrectiveAction']>, ParentType, ContextType>;
  closeNote?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  closedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  dueAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  severity?: Resolver<ResolversTypes['NcrSeverity'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['NcrStatus'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type QueryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = ResolversObject<{
  accountingPeriods?: Resolver<Array<ResolversTypes['AccountingPeriod']>, ParentType, ContextType, Partial<QueryAccountingPeriodsArgs>>;
  accounts?: Resolver<Array<ResolversTypes['Account']>, ParentType, ContextType, Partial<QueryAccountsArgs>>;
  activityFeed?: Resolver<Array<ResolversTypes['ActivityEntry']>, ParentType, ContextType, Partial<QueryActivityFeedArgs>>;
  apAging?: Resolver<ResolversTypes['AgingReport'], ParentType, ContextType, Partial<QueryApAgingArgs>>;
  applicableTaxCodes?: Resolver<Array<ResolversTypes['TaxCodeVersion']>, ParentType, ContextType, RequireFields<QueryApplicableTaxCodesArgs, 'jurisdiction' | 'onDate'>>;
  approvalRequest?: Resolver<Maybe<ResolversTypes['ApprovalRequest']>, ParentType, ContextType, RequireFields<QueryApprovalRequestArgs, 'id'>>;
  approvalRequests?: Resolver<Array<ResolversTypes['ApprovalRequest']>, ParentType, ContextType, Partial<QueryApprovalRequestsArgs>>;
  approvalWorkflows?: Resolver<Array<ResolversTypes['ApprovalWorkflow']>, ParentType, ContextType>;
  arAging?: Resolver<ResolversTypes['AgingReport'], ParentType, ContextType, Partial<QueryArAgingArgs>>;
  attendance?: Resolver<Array<ResolversTypes['Attendance']>, ParentType, ContextType, Partial<QueryAttendanceArgs>>;
  auditLogs?: Resolver<Array<ResolversTypes['AuditEntry']>, ParentType, ContextType, Partial<QueryAuditLogsArgs>>;
  balanceSheet?: Resolver<ResolversTypes['BalanceSheet'], ParentType, ContextType, Partial<QueryBalanceSheetArgs>>;
  bankAccountSummary?: Resolver<ResolversTypes['BankAccountSummary'], ParentType, ContextType, RequireFields<QueryBankAccountSummaryArgs, 'accountId'>>;
  bankAccounts?: Resolver<Array<ResolversTypes['BankAccount']>, ParentType, ContextType>;
  bankStatementLines?: Resolver<Array<ResolversTypes['BankStatementLine']>, ParentType, ContextType, RequireFields<QueryBankStatementLinesArgs, 'accountId'>>;
  boq?: Resolver<Maybe<ResolversTypes['Boq']>, ParentType, ContextType, RequireFields<QueryBoqArgs, 'id'>>;
  boqMaterialVariance?: Resolver<ResolversTypes['BoqMaterialVariance'], ParentType, ContextType, RequireFields<QueryBoqMaterialVarianceArgs, 'projectId'>>;
  boqs?: Resolver<Array<ResolversTypes['Boq']>, ParentType, ContextType, RequireFields<QueryBoqsArgs, 'projectId'>>;
  branches?: Resolver<Array<ResolversTypes['Branch']>, ParentType, ContextType, Partial<QueryBranchesArgs>>;
  budgetChanges?: Resolver<Array<ResolversTypes['BudgetChange']>, ParentType, ContextType, RequireFields<QueryBudgetChangesArgs, 'projectId'>>;
  budgetSummary?: Resolver<ResolversTypes['BudgetSummary'], ParentType, ContextType, RequireFields<QueryBudgetSummaryArgs, 'projectId'>>;
  cashFlow?: Resolver<ResolversTypes['CashFlowStatement'], ParentType, ContextType, Partial<QueryCashFlowArgs>>;
  client?: Resolver<Maybe<ResolversTypes['Client']>, ParentType, ContextType, RequireFields<QueryClientArgs, 'id'>>;
  clients?: Resolver<Array<ResolversTypes['Client']>, ParentType, ContextType, Partial<QueryClientsArgs>>;
  comments?: Resolver<Array<ResolversTypes['Comment']>, ParentType, ContextType, RequireFields<QueryCommentsArgs, 'entityId' | 'entityType'>>;
  companies?: Resolver<Array<ResolversTypes['CompanySummary']>, ParentType, ContextType, Partial<QueryCompaniesArgs>>;
  companyDetail?: Resolver<ResolversTypes['CompanyDetail'], ParentType, ContextType, RequireFields<QueryCompanyDetailArgs, 'companyId'>>;
  companyOverview?: Resolver<ResolversTypes['CompanyOverview'], ParentType, ContextType>;
  complianceJurisdictions?: Resolver<Array<ResolversTypes['LegalJurisdiction']>, ParentType, ContextType>;
  complianceReport?: Resolver<ResolversTypes['ComplianceReport'], ParentType, ContextType, Partial<QueryComplianceReportArgs>>;
  complianceRules?: Resolver<Array<ResolversTypes['ComplianceRule']>, ParentType, ContextType, Partial<QueryComplianceRulesArgs>>;
  contract?: Resolver<Maybe<ResolversTypes['Contract']>, ParentType, ContextType, RequireFields<QueryContractArgs, 'id'>>;
  contractCertificates?: Resolver<Array<ResolversTypes['ContractCertificate']>, ParentType, ContextType, Partial<QueryContractCertificatesArgs>>;
  contracts?: Resolver<Array<ResolversTypes['Contract']>, ParentType, ContextType, Partial<QueryContractsArgs>>;
  correctiveActions?: Resolver<Array<ResolversTypes['CorrectiveAction']>, ParentType, ContextType, Partial<QueryCorrectiveActionsArgs>>;
  costCenters?: Resolver<Array<ResolversTypes['CostCenter']>, ParentType, ContextType, Partial<QueryCostCentersArgs>>;
  costCodes?: Resolver<Array<ResolversTypes['CostCode']>, ParentType, ContextType>;
  costCommitments?: Resolver<Array<ResolversTypes['CostCommitment']>, ParentType, ContextType, RequireFields<QueryCostCommitmentsArgs, 'projectId'>>;
  costForecasts?: Resolver<Array<ResolversTypes['CostForecast']>, ParentType, ContextType, RequireFields<QueryCostForecastsArgs, 'projectId'>>;
  creditNotes?: Resolver<Array<ResolversTypes['CreditNote']>, ParentType, ContextType, Partial<QueryCreditNotesArgs>>;
  crmActivities?: Resolver<Array<ResolversTypes['CrmActivity']>, ParentType, ContextType, RequireFields<QueryCrmActivitiesArgs, 'entityId' | 'entityType'>>;
  crmLead?: Resolver<Maybe<ResolversTypes['CrmLead']>, ParentType, ContextType, RequireFields<QueryCrmLeadArgs, 'id'>>;
  crmLeads?: Resolver<Array<ResolversTypes['CrmLead']>, ParentType, ContextType, Partial<QueryCrmLeadsArgs>>;
  crmOpportunities?: Resolver<Array<ResolversTypes['CrmOpportunity']>, ParentType, ContextType, Partial<QueryCrmOpportunitiesArgs>>;
  crmQuotation?: Resolver<Maybe<ResolversTypes['CrmQuotation']>, ParentType, ContextType, RequireFields<QueryCrmQuotationArgs, 'id'>>;
  crmQuotations?: Resolver<Array<ResolversTypes['CrmQuotation']>, ParentType, ContextType, Partial<QueryCrmQuotationsArgs>>;
  currencies?: Resolver<Array<ResolversTypes['Currency']>, ParentType, ContextType>;
  customerInvoices?: Resolver<Array<ResolversTypes['CustomerInvoice']>, ParentType, ContextType, Partial<QueryCustomerInvoicesArgs>>;
  debitNotes?: Resolver<Array<ResolversTypes['DebitNote']>, ParentType, ContextType, Partial<QueryDebitNotesArgs>>;
  departments?: Resolver<Array<ResolversTypes['Department']>, ParentType, ContextType, Partial<QueryDepartmentsArgs>>;
  documentVersions?: Resolver<Array<ResolversTypes['DocumentVersion']>, ParentType, ContextType, RequireFields<QueryDocumentVersionsArgs, 'category' | 'projectId' | 'title'>>;
  documents?: Resolver<Array<ResolversTypes['Document']>, ParentType, ContextType, RequireFields<QueryDocumentsArgs, 'projectId'>>;
  employees?: Resolver<Array<ResolversTypes['Employee']>, ParentType, ContextType, Partial<QueryEmployeesArgs>>;
  equipmentList?: Resolver<Array<ResolversTypes['Equipment']>, ParentType, ContextType, Partial<QueryEquipmentListArgs>>;
  exchangeRates?: Resolver<Array<ResolversTypes['ExchangeRate']>, ParentType, ContextType, Partial<QueryExchangeRatesArgs>>;
  executiveDashboard?: Resolver<ResolversTypes['ExecutiveDashboard'], ParentType, ContextType, Partial<QueryExecutiveDashboardArgs>>;
  expenses?: Resolver<Array<ResolversTypes['Expense']>, ParentType, ContextType, RequireFields<QueryExpensesArgs, 'projectId'>>;
  fiscalYears?: Resolver<Array<ResolversTypes['FiscalYear']>, ParentType, ContextType>;
  goodsReceivedNote?: Resolver<Maybe<ResolversTypes['GoodsReceivedNote']>, ParentType, ContextType, RequireFields<QueryGoodsReceivedNoteArgs, 'id'>>;
  goodsReceivedNotes?: Resolver<Array<ResolversTypes['GoodsReceivedNote']>, ParentType, ContextType, Partial<QueryGoodsReceivedNotesArgs>>;
  health?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  hseEnvironmentReadings?: Resolver<Array<ResolversTypes['HseEnvironmentReading']>, ParentType, ContextType, Partial<QueryHseEnvironmentReadingsArgs>>;
  hseIncidents?: Resolver<Array<ResolversTypes['HseIncident']>, ParentType, ContextType, Partial<QueryHseIncidentsArgs>>;
  hsePpeIssues?: Resolver<Array<ResolversTypes['HsePpeIssue']>, ParentType, ContextType, Partial<QueryHsePpeIssuesArgs>>;
  hseRisks?: Resolver<Array<ResolversTypes['HseRiskAssessment']>, ParentType, ContextType, Partial<QueryHseRisksArgs>>;
  hseSafetyInspections?: Resolver<Array<ResolversTypes['HseSafetyInspection']>, ParentType, ContextType, Partial<QueryHseSafetyInspectionsArgs>>;
  hseToolboxTalks?: Resolver<Array<ResolversTypes['HseToolboxTalk']>, ParentType, ContextType, Partial<QueryHseToolboxTalksArgs>>;
  iamRoles?: Resolver<Array<ResolversTypes['IamRole']>, ParentType, ContextType, Partial<QueryIamRolesArgs>>;
  incomeStatement?: Resolver<ResolversTypes['IncomeStatement'], ParentType, ContextType, Partial<QueryIncomeStatementArgs>>;
  invitations?: Resolver<Array<ResolversTypes['InvitationRow']>, ParentType, ContextType, Partial<QueryInvitationsArgs>>;
  journalEntries?: Resolver<Array<ResolversTypes['JournalEntry']>, ParentType, ContextType, Partial<QueryJournalEntriesArgs>>;
  journalEntry?: Resolver<Maybe<ResolversTypes['JournalEntry']>, ParentType, ContextType, RequireFields<QueryJournalEntryArgs, 'id'>>;
  kpiReconciliation?: Resolver<ResolversTypes['KpiReconciliationReport'], ParentType, ContextType, Partial<QueryKpiReconciliationArgs>>;
  legalEntities?: Resolver<Array<ResolversTypes['LegalEntity']>, ParentType, ContextType, Partial<QueryLegalEntitiesArgs>>;
  materialCategories?: Resolver<Array<ResolversTypes['MaterialCategory']>, ParentType, ContextType>;
  materialReconciliation?: Resolver<ResolversTypes['MaterialReconciliationReport'], ParentType, ContextType, Partial<QueryMaterialReconciliationArgs>>;
  me?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  mobileSyncDevices?: Resolver<Array<ResolversTypes['SyncDeviceStatus']>, ParentType, ContextType>;
  myApprovalTasks?: Resolver<Array<ResolversTypes['ApprovalRequest']>, ParentType, ContextType>;
  myEmployee?: Resolver<Maybe<ResolversTypes['Employee']>, ParentType, ContextType>;
  mySessions?: Resolver<Array<ResolversTypes['DeviceSession']>, ParentType, ContextType>;
  myTasks?: Resolver<Array<ResolversTypes['Task']>, ParentType, ContextType, Partial<QueryMyTasksArgs>>;
  notificationSettings?: Resolver<Array<ResolversTypes['NotificationSetting']>, ParentType, ContextType>;
  notifications?: Resolver<ResolversTypes['NotificationPage'], ParentType, ContextType, Partial<QueryNotificationsArgs>>;
  payrollCsv?: Resolver<ResolversTypes['String'], ParentType, ContextType, RequireFields<QueryPayrollCsvArgs, 'payrollRunId'>>;
  payrollRun?: Resolver<Maybe<ResolversTypes['PayrollRun']>, ParentType, ContextType, RequireFields<QueryPayrollRunArgs, 'id'>>;
  payrollRuns?: Resolver<Array<ResolversTypes['PayrollRun']>, ParentType, ContextType, Partial<QueryPayrollRunsArgs>>;
  platformOverview?: Resolver<ResolversTypes['PlatformOverview'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType, RequireFields<QueryProjectArgs, 'id'>>;
  projectActivities?: Resolver<Array<ResolversTypes['ProjectActivity']>, ParentType, ContextType, RequireFields<QueryProjectActivitiesArgs, 'projectId'>>;
  projectCostReport?: Resolver<ResolversTypes['CostReport'], ParentType, ContextType, RequireFields<QueryProjectCostReportArgs, 'projectId'>>;
  projectMilestones?: Resolver<Array<ResolversTypes['ProjectMilestone']>, ParentType, ContextType, RequireFields<QueryProjectMilestonesArgs, 'projectId'>>;
  projectProfitability?: Resolver<ResolversTypes['ProjectProfitability'], ParentType, ContextType, RequireFields<QueryProjectProfitabilityArgs, 'projectId'>>;
  projectWbs?: Resolver<Array<ResolversTypes['ProjectWbsNode']>, ParentType, ContextType, RequireFields<QueryProjectWbsArgs, 'projectId'>>;
  projects?: Resolver<Array<ResolversTypes['Project']>, ParentType, ContextType, Partial<QueryProjectsArgs>>;
  purchaseOrder?: Resolver<Maybe<ResolversTypes['PurchaseOrder']>, ParentType, ContextType, RequireFields<QueryPurchaseOrderArgs, 'id'>>;
  purchaseOrders?: Resolver<Array<ResolversTypes['PurchaseOrder']>, ParentType, ContextType, Partial<QueryPurchaseOrdersArgs>>;
  qualityChecklists?: Resolver<Array<ResolversTypes['QmsChecklist']>, ParentType, ContextType, Partial<QueryQualityChecklistsArgs>>;
  qualityInspections?: Resolver<Array<ResolversTypes['QmsInspection']>, ParentType, ContextType, Partial<QueryQualityInspectionsArgs>>;
  qualityNcrs?: Resolver<Array<ResolversTypes['QmsNcr']>, ParentType, ContextType, Partial<QueryQualityNcrsArgs>>;
  receipts?: Resolver<Array<ResolversTypes['Receipt']>, ParentType, ContextType, Partial<QueryReceiptsArgs>>;
  report?: Resolver<Maybe<ResolversTypes['ProgressReport']>, ParentType, ContextType, RequireFields<QueryReportArgs, 'id'>>;
  reportCatalog?: Resolver<Array<ResolversTypes['ReportCatalogItem']>, ParentType, ContextType, Partial<QueryReportCatalogArgs>>;
  reportSchedules?: Resolver<Array<ResolversTypes['ReportSchedule']>, ParentType, ContextType>;
  reports?: Resolver<Array<ResolversTypes['ProgressReport']>, ParentType, ContextType, RequireFields<QueryReportsArgs, 'projectId'>>;
  requisition?: Resolver<Maybe<ResolversTypes['PurchaseRequisition']>, ParentType, ContextType, RequireFields<QueryRequisitionArgs, 'id'>>;
  requisitions?: Resolver<Array<ResolversTypes['PurchaseRequisition']>, ParentType, ContextType, Partial<QueryRequisitionsArgs>>;
  reviewQueue?: Resolver<Array<ResolversTypes['QueueReport']>, ParentType, ContextType, Partial<QueryReviewQueueArgs>>;
  roleAssignments?: Resolver<Array<ResolversTypes['IamRoleAssignment']>, ParentType, ContextType, Partial<QueryRoleAssignmentsArgs>>;
  runReport?: Resolver<ResolversTypes['ReportRunResult'], ParentType, ContextType, RequireFields<QueryRunReportArgs, 'code'>>;
  sequences?: Resolver<Array<ResolversTypes['Sequence']>, ParentType, ContextType>;
  siteDailyReport?: Resolver<Maybe<ResolversTypes['SiteDailyReport']>, ParentType, ContextType, RequireFields<QuerySiteDailyReportArgs, 'id'>>;
  siteDailyReports?: Resolver<Array<ResolversTypes['SiteDailyReport']>, ParentType, ContextType, RequireFields<QuerySiteDailyReportsArgs, 'projectId'>>;
  stages?: Resolver<Array<ResolversTypes['Stage']>, ParentType, ContextType, RequireFields<QueryStagesArgs, 'projectId'>>;
  stockBalances?: Resolver<Array<ResolversTypes['StockBalance']>, ParentType, ContextType, Partial<QueryStockBalancesArgs>>;
  stockItems?: Resolver<Array<ResolversTypes['StockItem']>, ParentType, ContextType>;
  stockMovements?: Resolver<Array<ResolversTypes['StockMovement']>, ParentType, ContextType, Partial<QueryStockMovementsArgs>>;
  subValuations?: Resolver<Array<ResolversTypes['SubValuation']>, ParentType, ContextType, Partial<QuerySubValuationsArgs>>;
  subcontract?: Resolver<Maybe<ResolversTypes['SubcontractAgreement']>, ParentType, ContextType, RequireFields<QuerySubcontractArgs, 'id'>>;
  subcontracts?: Resolver<Array<ResolversTypes['SubcontractAgreement']>, ParentType, ContextType, Partial<QuerySubcontractsArgs>>;
  supplierInvoiceMatch?: Resolver<ResolversTypes['SupplierInvoiceMatch'], ParentType, ContextType, RequireFields<QuerySupplierInvoiceMatchArgs, 'id'>>;
  supplierInvoices?: Resolver<Array<ResolversTypes['SupplierInvoice']>, ParentType, ContextType, Partial<QuerySupplierInvoicesArgs>>;
  supplierPayments?: Resolver<Array<ResolversTypes['SupplierPayment']>, ParentType, ContextType, Partial<QuerySupplierPaymentsArgs>>;
  syncPull?: Resolver<ResolversTypes['SyncDelta'], ParentType, ContextType, RequireFields<QuerySyncPullArgs, 'deviceId'>>;
  task?: Resolver<Maybe<ResolversTypes['Task']>, ParentType, ContextType, RequireFields<QueryTaskArgs, 'id'>>;
  tasks?: Resolver<Array<ResolversTypes['Task']>, ParentType, ContextType, Partial<QueryTasksArgs>>;
  taxProfiles?: Resolver<Array<ResolversTypes['TaxProfile']>, ParentType, ContextType>;
  taxRegistrations?: Resolver<Array<ResolversTypes['TaxRegistration']>, ParentType, ContextType, Partial<QueryTaxRegistrationsArgs>>;
  taxRulePacks?: Resolver<Array<ResolversTypes['TaxRulePack']>, ParentType, ContextType, Partial<QueryTaxRulePacksArgs>>;
  taxSummary?: Resolver<ResolversTypes['TaxSummary'], ParentType, ContextType, Partial<QueryTaxSummaryArgs>>;
  team?: Resolver<Array<ResolversTypes['TeamMember']>, ParentType, ContextType, Partial<QueryTeamArgs>>;
  timesheets?: Resolver<Array<ResolversTypes['Timesheet']>, ParentType, ContextType, Partial<QueryTimesheetsArgs>>;
  trialBalance?: Resolver<ResolversTypes['TrialBalance'], ParentType, ContextType, Partial<QueryTrialBalanceArgs>>;
  unreadCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  warehouses?: Resolver<Array<ResolversTypes['Warehouse']>, ParentType, ContextType>;
}>;

export type QueueReportResolvers<ContextType = Context, ParentType extends ResolversParentTypes['QueueReport'] = ResolversParentTypes['QueueReport']> = ResolversObject<{
  authorName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  capturedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  distanceFromSite?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  flags?: Resolver<Array<ResolversTypes['LocationFlag']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  locationVerified?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  photoCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  projectId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  projectName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  receivedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ReportStatus'], ParentType, ContextType>;
  taskTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ReceiptResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Receipt'] = ResolversParentTypes['Receipt']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  client?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  invoice?: Resolver<Maybe<ResolversTypes['CustomerInvoice']>, ParentType, ContextType>;
  method?: Resolver<ResolversTypes['PaymentMethod'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reference?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type ReportCatalogItemResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ReportCatalogItem'] = ResolversParentTypes['ReportCatalogItem']> = ResolversObject<{
  category?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  filters?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  permissions?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  supportsCsv?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ReportColumnResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ReportColumn'] = ResolversParentTypes['ReportColumn']> = ResolversObject<{
  key?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  label?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  numeric?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type ReportDeliveryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ReportDelivery'] = ResolversParentTypes['ReportDelivery']> = ResolversObject<{
  deliveredAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  error?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  recipients?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ReportDeliveryStatus'], ParentType, ContextType>;
}>;

export type ReportReadModelStatusResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ReportReadModelStatus'] = ResolversParentTypes['ReportReadModelStatus']> = ResolversObject<{
  driftedRows?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  lastReconciled?: Resolver<Maybe<ResolversTypes['Boolean']>, ParentType, ContextType>;
  modelName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  refreshedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rows?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ReportReconciliationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ReportReconciliation'] = ResolversParentTypes['ReportReconciliation']> = ResolversObject<{
  inventoryBalanced?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  inventoryGlValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  inventoryVariance?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  trialBalanceBalanced?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  trialBalanceDifference?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ReportRunResultResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ReportRunResult'] = ResolversParentTypes['ReportRunResult']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  columns?: Resolver<Array<ResolversTypes['ReportColumn']>, ParentType, ContextType>;
  generatedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rowCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  rows?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totals?: Resolver<Array<ResolversTypes['ReportTotal']>, ParentType, ContextType>;
}>;

export type ReportScheduleResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ReportSchedule'] = ResolversParentTypes['ReportSchedule']> = ResolversObject<{
  active?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  deliveries?: Resolver<Array<ResolversTypes['ReportDelivery']>, ParentType, ContextType>;
  filters?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  format?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  frequency?: Resolver<ResolversTypes['ReportFrequency'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  language?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  lastRunAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nextRunAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  recipients?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  template?: Resolver<ResolversTypes['ReportTemplate'], ParentType, ContextType>;
}>;

export type ReportTotalResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ReportTotal'] = ResolversParentTypes['ReportTotal']> = ResolversObject<{
  label?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type RequestResetResultResolvers<ContextType = Context, ParentType extends ResolversParentTypes['RequestResetResult'] = ResolversParentTypes['RequestResetResult']> = ResolversObject<{
  message?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  sent?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type SequenceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Sequence'] = ResolversParentTypes['Sequence']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  key?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nextNumber?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  padding?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  prefix?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  year?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type SiteDailyReportResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SiteDailyReport'] = ResolversParentTypes['SiteDailyReport']> = ResolversObject<{
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  labourCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['SiteDailyReportLine']>, ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  plantCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['DailyReportStatus'], ParentType, ContextType>;
  weather?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type SiteDailyReportLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SiteDailyReportLine'] = ResolversParentTypes['SiteDailyReportLine']> = ResolversObject<{
  activity?: Resolver<Maybe<ResolversTypes['ProjectActivity']>, ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  equipmentHours?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  labourCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  note?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  quantity?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  uom?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type StageResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Stage'] = ResolversParentTypes['Stage']> = ResolversObject<{
  doneCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  endDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  position?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  projectId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  startDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['WorkStatus'], ParentType, ContextType>;
  taskCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  tasks?: Resolver<Array<ResolversTypes['Task']>, ParentType, ContextType>;
}>;

export type StatementRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['StatementRow'] = ResolversParentTypes['StatementRow']> = ResolversObject<{
  account?: Resolver<ResolversTypes['Account'], ParentType, ContextType>;
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type StatementSectionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['StatementSection'] = ResolversParentTypes['StatementSection']> = ResolversObject<{
  rows?: Resolver<Array<ResolversTypes['StatementRow']>, ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type StockBalanceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['StockBalance'] = ResolversParentTypes['StockBalance']> = ResolversObject<{
  averageCost?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  item?: Resolver<ResolversTypes['StockItem'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  warehouse?: Resolver<ResolversTypes['Warehouse'], ParentType, ContextType>;
}>;

export type StockDraftBalanceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['StockDraftBalance'] = ResolversParentTypes['StockDraftBalance']> = ResolversObject<{
  averageCost?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  itemId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  warehouseId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
}>;

export type StockDraftResultResolvers<ContextType = Context, ParentType extends ResolversParentTypes['StockDraftResult'] = ResolversParentTypes['StockDraftResult']> = ResolversObject<{
  balance?: Resolver<Maybe<ResolversTypes['StockDraftBalance']>, ParentType, ContextType>;
  code?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  itemId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  kind?: Resolver<ResolversTypes['StockDraftKind'], ParentType, ContextType>;
  message?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  movementIds?: Resolver<Array<ResolversTypes['ID']>, ParentType, ContextType>;
  outcome?: Resolver<ResolversTypes['StockDraftOutcome'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  replayed?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  warehouseId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
}>;

export type StockItemResolvers<ContextType = Context, ParentType extends ResolversParentTypes['StockItem'] = ResolversParentTypes['StockItem']> = ResolversObject<{
  baseUom?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  category?: Resolver<Maybe<ResolversTypes['MaterialCategory']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  isStocked?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reorderLevel?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sku?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  valuationMethod?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type StockMovementResolvers<ContextType = Context, ParentType extends ResolversParentTypes['StockMovement'] = ResolversParentTypes['StockMovement']> = ResolversObject<{
  boqItem?: Resolver<Maybe<ResolversTypes['BoqItem']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  item?: Resolver<ResolversTypes['StockItem'], ParentType, ContextType>;
  note?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  occurredAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reference?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  reversalOfId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  transferGroupId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  type?: Resolver<ResolversTypes['StockMovementType'], ParentType, ContextType>;
  unitCost?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  warehouse?: Resolver<ResolversTypes['Warehouse'], ParentType, ContextType>;
  wastageQty?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SubValuationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SubValuation'] = ResolversParentTypes['SubValuation']> = ResolversObject<{
  advanceRecovery?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  grossAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  journalEntryId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['SubValuationLine']>, ParentType, ContextType>;
  netAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  periodEnd?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  periodStart?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  retentionAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ValuationStatus'], ParentType, ContextType>;
}>;

export type SubValuationLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SubValuationLine'] = ResolversParentTypes['SubValuationLine']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  package?: Resolver<ResolversTypes['SubWorkPackage'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SubWorkPackageResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SubWorkPackage'] = ResolversParentTypes['SubWorkPackage']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uom?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SubcontractAgreementResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SubcontractAgreement'] = ResolversParentTypes['SubcontractAgreement']> = ResolversObject<{
  advanceAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  endDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  packages?: Resolver<Array<ResolversTypes['SubWorkPackage']>, ParentType, ContextType>;
  project?: Resolver<ResolversTypes['Project'], ParentType, ContextType>;
  retentionPct?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  signedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  startDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['SubcontractStatus'], ParentType, ContextType>;
  subcontractor?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  valuations?: Resolver<Array<ResolversTypes['SubValuation']>, ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SuperAuthPayloadResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SuperAuthPayload'] = ResolversParentTypes['SuperAuthPayload']> = ResolversObject<{
  expiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  firstName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  lastName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  token?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SuperLoginStepResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SuperLoginStep'] = ResolversParentTypes['SuperLoginStep']> = ResolversObject<{
  loginId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  message?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SupplierInvoiceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SupplierInvoice'] = ResolversParentTypes['SupplierInvoice']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  dueDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  grn?: Resolver<Maybe<ResolversTypes['GoodsReceivedNote']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  internalNumber?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  invoiceDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['SupplierInvoiceLine']>, ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  paidAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  purchaseOrder?: Resolver<Maybe<ResolversTypes['PurchaseOrder']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['InvoiceStatus'], ParentType, ContextType>;
  subtotal?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  supplier?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  taxAmount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  taxCodeVersionId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  taxRate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SupplierInvoiceLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SupplierInvoiceLine'] = ResolversParentTypes['SupplierInvoiceLine']> = ResolversObject<{
  account?: Resolver<ResolversTypes['Account'], ParentType, ContextType>;
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unitPrice?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SupplierInvoiceMatchResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SupplierInvoiceMatch'] = ResolversParentTypes['SupplierInvoiceMatch']> = ResolversObject<{
  invoicedValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  orderedValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  receivedValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  remainingValue?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SupplierPaymentResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SupplierPayment'] = ResolversParentTypes['SupplierPayment']> = ResolversObject<{
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  invoice?: Resolver<Maybe<ResolversTypes['SupplierInvoice']>, ParentType, ContextType>;
  method?: Resolver<ResolversTypes['PaymentMethod'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  reference?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  supplier?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
}>;

export type SyncChangeResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SyncChange'] = ResolversParentTypes['SyncChange']> = ResolversObject<{
  entityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  entityType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  operation?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  payload?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  projectId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  sequence?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SyncDeltaResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SyncDelta'] = ResolversParentTypes['SyncDelta']> = ResolversObject<{
  changes?: Resolver<Array<ResolversTypes['SyncChange']>, ParentType, ContextType>;
  hasMore?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  nextSequence?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SyncDeviceStatusResolvers<ContextType = Context, ParentType extends ResolversParentTypes['SyncDeviceStatus'] = ResolversParentTypes['SyncDeviceStatus']> = ResolversObject<{
  appVersion?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  deviceId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  deviceName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  lastSeenAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  lastSequence?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  userName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type TaskResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Task'] = ResolversParentTypes['Task']> = ResolversObject<{
  assignee?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  assigneeId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  companyId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  dueDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  priority?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  progressPercent?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  projectId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  reportCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  stageId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['WorkStatus'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type TaxCodeVersionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TaxCodeVersion'] = ResolversParentTypes['TaxCodeVersion']> = ResolversObject<{
  category?: Resolver<ResolversTypes['TaxCodeCategory'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  effectiveFrom?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  effectiveTo?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  legalReference?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  pack?: Resolver<ResolversTypes['TaxRulePack'], ParentType, ContextType>;
  rate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type TaxProfileResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TaxProfile'] = ResolversParentTypes['TaxProfile']> = ResolversObject<{
  effectiveFrom?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  elections?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  jurisdiction?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  legalEntity?: Resolver<ResolversTypes['LegalEntity'], ParentType, ContextType>;
  pack?: Resolver<Maybe<ResolversTypes['TaxRulePack']>, ParentType, ContextType>;
  registrations?: Resolver<Array<ResolversTypes['TaxRegistration']>, ParentType, ContextType>;
  taxpayerType?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  vatRegistered?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type TaxRegistrationResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TaxRegistration'] = ResolversParentTypes['TaxRegistration']> = ResolversObject<{
  effectiveFrom?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  effectiveTo?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isPrimary?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  kind?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type TaxRulePackResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TaxRulePack'] = ResolversParentTypes['TaxRulePack']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  effectiveFrom?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  effectiveTo?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  jurisdiction?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  publishedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  reviewStatus?: Resolver<ResolversTypes['TaxRulePackStatus'], ParentType, ContextType>;
  sourceLegislation?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sourceUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type TaxSummaryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TaxSummary'] = ResolversParentTypes['TaxSummary']> = ResolversObject<{
  from?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  inputVat?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  netPayable?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  outputVat?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  to?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type TeamMemberResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TeamMember'] = ResolversParentTypes['TeamMember']> = ResolversObject<{
  companyWideAccess?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  email?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  fullName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  phone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  projects?: Resolver<Array<ResolversTypes['ProjectRef']>, ParentType, ContextType>;
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
}>;

export type TimesheetResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Timesheet'] = ResolversParentTypes['Timesheet']> = ResolversObject<{
  approvedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  approvedBy?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  employee?: Resolver<ResolversTypes['Employee'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['TimesheetLine']>, ParentType, ContextType>;
  overtimeHours?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  periodEnd?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  periodStart?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['TimesheetStatus'], ParentType, ContextType>;
  submittedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  totalHours?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type TimesheetLineResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TimesheetLine'] = ResolversParentTypes['TimesheetLine']> = ResolversObject<{
  costCode?: Resolver<Maybe<ResolversTypes['CostCode']>, ParentType, ContextType>;
  date?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  hours?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  overtimeHours?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
}>;

export type TrialBalanceResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TrialBalance'] = ResolversParentTypes['TrialBalance']> = ResolversObject<{
  rows?: Resolver<Array<ResolversTypes['TrialBalanceRow']>, ParentType, ContextType>;
  totalCredit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  totalDebit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type TrialBalanceRowResolvers<ContextType = Context, ParentType extends ResolversParentTypes['TrialBalanceRow'] = ResolversParentTypes['TrialBalanceRow']> = ResolversObject<{
  account?: Resolver<ResolversTypes['Account'], ParentType, ContextType>;
  credit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  debit?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  net?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type UserResolvers<ContextType = Context, ParentType extends ResolversParentTypes['User'] = ResolversParentTypes['User']> = ResolversObject<{
  companyId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  companyWideAccess?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  email?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  emailVerified?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  firstName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  lastName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  mfaEnabled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  phone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
}>;

export type WarehouseResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Warehouse'] = ResolversParentTypes['Warehouse']> = ResolversObject<{
  branch?: Resolver<Maybe<ResolversTypes['Branch']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType>;
  type?: Resolver<ResolversTypes['WarehouseType'], ParentType, ContextType>;
}>;

export type Resolvers<ContextType = Context> = ResolversObject<{
  Account?: AccountResolvers<ContextType>;
  AccountingPeriod?: AccountingPeriodResolvers<ContextType>;
  ActivityEntry?: ActivityEntryResolvers<ContextType>;
  AgingReport?: AgingReportResolvers<ContextType>;
  AgingRow?: AgingRowResolvers<ContextType>;
  ApprovalAction?: ApprovalActionResolvers<ContextType>;
  ApprovalAssignee?: ApprovalAssigneeResolvers<ContextType>;
  ApprovalRequest?: ApprovalRequestResolvers<ContextType>;
  ApprovalStep?: ApprovalStepResolvers<ContextType>;
  ApprovalWorkflow?: ApprovalWorkflowResolvers<ContextType>;
  Attendance?: AttendanceResolvers<ContextType>;
  AuditEntry?: AuditEntryResolvers<ContextType>;
  AuthPayload?: AuthPayloadResolvers<ContextType>;
  BalanceSheet?: BalanceSheetResolvers<ContextType>;
  BankAccount?: BankAccountResolvers<ContextType>;
  BankAccountSummary?: BankAccountSummaryResolvers<ContextType>;
  BankStatementLine?: BankStatementLineResolvers<ContextType>;
  Boq?: BoqResolvers<ContextType>;
  BoqItem?: BoqItemResolvers<ContextType>;
  BoqMaterialVariance?: BoqMaterialVarianceResolvers<ContextType>;
  BoqMaterialVarianceRow?: BoqMaterialVarianceRowResolvers<ContextType>;
  BoqSection?: BoqSectionResolvers<ContextType>;
  Branch?: BranchResolvers<ContextType>;
  BudgetChange?: BudgetChangeResolvers<ContextType>;
  BudgetLine?: BudgetLineResolvers<ContextType>;
  BudgetSummary?: BudgetSummaryResolvers<ContextType>;
  CashFlowRow?: CashFlowRowResolvers<ContextType>;
  CashFlowSection?: CashFlowSectionResolvers<ContextType>;
  CashFlowStatement?: CashFlowStatementResolvers<ContextType>;
  Client?: ClientResolvers<ContextType>;
  Comment?: CommentResolvers<ContextType>;
  Company?: CompanyResolvers<ContextType>;
  CompanyDetail?: CompanyDetailResolvers<ContextType>;
  CompanyOverview?: CompanyOverviewResolvers<ContextType>;
  CompanySummary?: CompanySummaryResolvers<ContextType>;
  ComplianceEvidence?: ComplianceEvidenceResolvers<ContextType>;
  ComplianceReport?: ComplianceReportResolvers<ContextType>;
  ComplianceReview?: ComplianceReviewResolvers<ContextType>;
  ComplianceRule?: ComplianceRuleResolvers<ContextType>;
  ComplianceRuleVersion?: ComplianceRuleVersionResolvers<ContextType>;
  Contract?: ContractResolvers<ContextType>;
  ContractCertificate?: ContractCertificateResolvers<ContextType>;
  ContractCertificateLine?: ContractCertificateLineResolvers<ContextType>;
  ContractVariation?: ContractVariationResolvers<ContextType>;
  CorrectiveAction?: CorrectiveActionResolvers<ContextType>;
  CostCenter?: CostCenterResolvers<ContextType>;
  CostCode?: CostCodeResolvers<ContextType>;
  CostCommitment?: CostCommitmentResolvers<ContextType>;
  CostForecast?: CostForecastResolvers<ContextType>;
  CostReport?: CostReportResolvers<ContextType>;
  CostReportRow?: CostReportRowResolvers<ContextType>;
  CreditNote?: CreditNoteResolvers<ContextType>;
  CrmActivity?: CrmActivityResolvers<ContextType>;
  CrmLead?: CrmLeadResolvers<ContextType>;
  CrmOpportunity?: CrmOpportunityResolvers<ContextType>;
  CrmQuotation?: CrmQuotationResolvers<ContextType>;
  CrmQuotationLine?: CrmQuotationLineResolvers<ContextType>;
  Currency?: CurrencyResolvers<ContextType>;
  CustomerInvoice?: CustomerInvoiceResolvers<ContextType>;
  CustomerInvoiceLine?: CustomerInvoiceLineResolvers<ContextType>;
  DebitNote?: DebitNoteResolvers<ContextType>;
  Department?: DepartmentResolvers<ContextType>;
  DeviceSession?: DeviceSessionResolvers<ContextType>;
  Document?: DocumentResolvers<ContextType>;
  DocumentApproval?: DocumentApprovalResolvers<ContextType>;
  DocumentSignature?: DocumentSignatureResolvers<ContextType>;
  DocumentVersion?: DocumentVersionResolvers<ContextType>;
  Employee?: EmployeeResolvers<ContextType>;
  Equipment?: EquipmentResolvers<ContextType>;
  EquipmentAllocation?: EquipmentAllocationResolvers<ContextType>;
  EquipmentMaintenance?: EquipmentMaintenanceResolvers<ContextType>;
  EquipmentUsageLog?: EquipmentUsageLogResolvers<ContextType>;
  ExchangeRate?: ExchangeRateResolvers<ContextType>;
  ExecutiveDashboard?: ExecutiveDashboardResolvers<ContextType>;
  Expense?: ExpenseResolvers<ContextType>;
  FiscalYear?: FiscalYearResolvers<ContextType>;
  GoodsReceivedNote?: GoodsReceivedNoteResolvers<ContextType>;
  GoodsReceivedNoteLine?: GoodsReceivedNoteLineResolvers<ContextType>;
  HseEnvironmentReading?: HseEnvironmentReadingResolvers<ContextType>;
  HseHazard?: HseHazardResolvers<ContextType>;
  HseIncident?: HseIncidentResolvers<ContextType>;
  HseInspectionAnswer?: HseInspectionAnswerResolvers<ContextType>;
  HsePpeIssue?: HsePpeIssueResolvers<ContextType>;
  HseRiskAssessment?: HseRiskAssessmentResolvers<ContextType>;
  HseSafetyInspection?: HseSafetyInspectionResolvers<ContextType>;
  HseToolboxAttendance?: HseToolboxAttendanceResolvers<ContextType>;
  HseToolboxTalk?: HseToolboxTalkResolvers<ContextType>;
  IamPermission?: IamPermissionResolvers<ContextType>;
  IamRole?: IamRoleResolvers<ContextType>;
  IamRoleAssignment?: IamRoleAssignmentResolvers<ContextType>;
  IncomeStatement?: IncomeStatementResolvers<ContextType>;
  InvitationResult?: InvitationResultResolvers<ContextType>;
  InvitationRow?: InvitationRowResolvers<ContextType>;
  JournalEntry?: JournalEntryResolvers<ContextType>;
  JournalLine?: JournalLineResolvers<ContextType>;
  KpiReconciliationCheck?: KpiReconciliationCheckResolvers<ContextType>;
  KpiReconciliationReport?: KpiReconciliationReportResolvers<ContextType>;
  LegalEntity?: LegalEntityResolvers<ContextType>;
  LegalJurisdiction?: LegalJurisdictionResolvers<ContextType>;
  MaterialCategory?: MaterialCategoryResolvers<ContextType>;
  MaterialReconciliationReport?: MaterialReconciliationReportResolvers<ContextType>;
  MaterialReconciliationRow?: MaterialReconciliationRowResolvers<ContextType>;
  Media?: MediaResolvers<ContextType>;
  MfaSetupPayload?: MfaSetupPayloadResolvers<ContextType>;
  Mutation?: MutationResolvers<ContextType>;
  Notification?: NotificationResolvers<ContextType>;
  NotificationPage?: NotificationPageResolvers<ContextType>;
  NotificationSetting?: NotificationSettingResolvers<ContextType>;
  PayrollRun?: PayrollRunResolvers<ContextType>;
  Payslip?: PayslipResolvers<ContextType>;
  PlatformOverview?: PlatformOverviewResolvers<ContextType>;
  ProgressReport?: ProgressReportResolvers<ContextType>;
  Project?: ProjectResolvers<ContextType>;
  ProjectActivity?: ProjectActivityResolvers<ContextType>;
  ProjectActivityDependency?: ProjectActivityDependencyResolvers<ContextType>;
  ProjectMember?: ProjectMemberResolvers<ContextType>;
  ProjectMilestone?: ProjectMilestoneResolvers<ContextType>;
  ProjectPortfolioRow?: ProjectPortfolioRowResolvers<ContextType>;
  ProjectProfitability?: ProjectProfitabilityResolvers<ContextType>;
  ProjectRef?: ProjectRefResolvers<ContextType>;
  ProjectWbsNode?: ProjectWbsNodeResolvers<ContextType>;
  PurchaseOrder?: PurchaseOrderResolvers<ContextType>;
  PurchaseOrderLine?: PurchaseOrderLineResolvers<ContextType>;
  PurchaseRequisition?: PurchaseRequisitionResolvers<ContextType>;
  PurchaseRequisitionLine?: PurchaseRequisitionLineResolvers<ContextType>;
  QmsChecklist?: QmsChecklistResolvers<ContextType>;
  QmsChecklistItem?: QmsChecklistItemResolvers<ContextType>;
  QmsInspection?: QmsInspectionResolvers<ContextType>;
  QmsNcr?: QmsNcrResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  QueueReport?: QueueReportResolvers<ContextType>;
  Receipt?: ReceiptResolvers<ContextType>;
  ReportCatalogItem?: ReportCatalogItemResolvers<ContextType>;
  ReportColumn?: ReportColumnResolvers<ContextType>;
  ReportDelivery?: ReportDeliveryResolvers<ContextType>;
  ReportReadModelStatus?: ReportReadModelStatusResolvers<ContextType>;
  ReportReconciliation?: ReportReconciliationResolvers<ContextType>;
  ReportRunResult?: ReportRunResultResolvers<ContextType>;
  ReportSchedule?: ReportScheduleResolvers<ContextType>;
  ReportTotal?: ReportTotalResolvers<ContextType>;
  RequestResetResult?: RequestResetResultResolvers<ContextType>;
  Sequence?: SequenceResolvers<ContextType>;
  SiteDailyReport?: SiteDailyReportResolvers<ContextType>;
  SiteDailyReportLine?: SiteDailyReportLineResolvers<ContextType>;
  Stage?: StageResolvers<ContextType>;
  StatementRow?: StatementRowResolvers<ContextType>;
  StatementSection?: StatementSectionResolvers<ContextType>;
  StockBalance?: StockBalanceResolvers<ContextType>;
  StockDraftBalance?: StockDraftBalanceResolvers<ContextType>;
  StockDraftResult?: StockDraftResultResolvers<ContextType>;
  StockItem?: StockItemResolvers<ContextType>;
  StockMovement?: StockMovementResolvers<ContextType>;
  SubValuation?: SubValuationResolvers<ContextType>;
  SubValuationLine?: SubValuationLineResolvers<ContextType>;
  SubWorkPackage?: SubWorkPackageResolvers<ContextType>;
  SubcontractAgreement?: SubcontractAgreementResolvers<ContextType>;
  SuperAuthPayload?: SuperAuthPayloadResolvers<ContextType>;
  SuperLoginStep?: SuperLoginStepResolvers<ContextType>;
  SupplierInvoice?: SupplierInvoiceResolvers<ContextType>;
  SupplierInvoiceLine?: SupplierInvoiceLineResolvers<ContextType>;
  SupplierInvoiceMatch?: SupplierInvoiceMatchResolvers<ContextType>;
  SupplierPayment?: SupplierPaymentResolvers<ContextType>;
  SyncChange?: SyncChangeResolvers<ContextType>;
  SyncDelta?: SyncDeltaResolvers<ContextType>;
  SyncDeviceStatus?: SyncDeviceStatusResolvers<ContextType>;
  Task?: TaskResolvers<ContextType>;
  TaxCodeVersion?: TaxCodeVersionResolvers<ContextType>;
  TaxProfile?: TaxProfileResolvers<ContextType>;
  TaxRegistration?: TaxRegistrationResolvers<ContextType>;
  TaxRulePack?: TaxRulePackResolvers<ContextType>;
  TaxSummary?: TaxSummaryResolvers<ContextType>;
  TeamMember?: TeamMemberResolvers<ContextType>;
  Timesheet?: TimesheetResolvers<ContextType>;
  TimesheetLine?: TimesheetLineResolvers<ContextType>;
  TrialBalance?: TrialBalanceResolvers<ContextType>;
  TrialBalanceRow?: TrialBalanceRowResolvers<ContextType>;
  User?: UserResolvers<ContextType>;
  Warehouse?: WarehouseResolvers<ContextType>;
}>;

