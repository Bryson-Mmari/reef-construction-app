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
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  plannedAmount: Scalars['String']['output'];
  remaining: Scalars['String']['output'];
  spentAmount: Scalars['String']['output'];
  stageId?: Maybe<Scalars['ID']['output']>;
};

export type BudgetLineInput = {
  category: Scalars['String']['input'];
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

export type Client = {
  __typename?: 'Client';
  address?: Maybe<Scalars['String']['output']>;
  companyId: Scalars['ID']['output'];
  email?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  phone?: Maybe<Scalars['String']['output']>;
  projectCount: Scalars['Int']['output'];
  type: ClientType;
};

export type ClientInput = {
  address?: InputMaybe<Scalars['String']['input']>;
  email?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  phone?: InputMaybe<Scalars['String']['input']>;
  type: ClientType;
};

export enum ClientType {
  Company = 'COMPANY',
  Person = 'PERSON'
}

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

export type CreateInvitationInput = {
  clientId?: InputMaybe<Scalars['ID']['input']>;
  daysValid?: InputMaybe<Scalars['Int']['input']>;
  maxUses?: InputMaybe<Scalars['Int']['input']>;
  projectId?: InputMaybe<Scalars['ID']['input']>;
  role: Role;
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

export enum DocumentStatus {
  Draft = 'DRAFT',
  Rejected = 'REJECTED',
  Sent = 'SENT',
  Signed = 'SIGNED'
}

export type DocumentVersion = {
  __typename?: 'DocumentVersion';
  createdAt: Scalars['String']['output'];
  fileUrl: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  isCurrent: Scalars['Boolean']['output'];
  signedAt?: Maybe<Scalars['String']['output']>;
  status: DocumentStatus;
  uploadedByName: Scalars['String']['output'];
  version: Scalars['Int']['output'];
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

export enum LocationFlag {
  ClockMismatch = 'CLOCK_MISMATCH',
  MockLocation = 'MOCK_LOCATION',
  NoLocation = 'NO_LOCATION',
  OldCapture = 'OLD_CAPTURE',
  OutsideRadius = 'OUTSIDE_RADIUS',
  PoorAccuracy = 'POOR_ACCURACY'
}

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

export type Mutation = {
  __typename?: 'Mutation';
  acceptInvitation: User;
  addExchangeRate: ExchangeRate;
  addExpense: Expense;
  addProjectMember: ProjectMember;
  addTaxCodeVersion: TaxCodeVersion;
  addTaxRegistration: TaxRegistration;
  assignRole: IamRoleAssignment;
  assignTask: Task;
  cancelApproval: ApprovalRequest;
  cancelInvitation: Scalars['Boolean']['output'];
  changeBudgetLine: BudgetLine;
  changeDocumentStatus: Document;
  changeProjectPhase: Project;
  createApprovalWorkflow: ApprovalWorkflow;
  createBranch: Branch;
  createBudgetLine: BudgetLine;
  createClient: Client;
  createCostCenter: CostCenter;
  createCurrency: Currency;
  createDepartment: Department;
  createFiscalYear: FiscalYear;
  createIamRole: IamRole;
  createInvitation: InvitationResult;
  createProject: Project;
  createSequence: Sequence;
  createStage: Stage;
  createTask: Task;
  createTaxRulePack: TaxRulePack;
  decideApproval: ApprovalRequest;
  delegateApproval: ApprovalRequest;
  endSupportSession: Scalars['Boolean']['output'];
  joinWithCode: AuthPayload;
  login: AuthPayload;
  loginWithGoogle: AuthPayload;
  logout: Scalars['Boolean']['output'];
  logoutAllDevices: Scalars['Boolean']['output'];
  markAllNotificationsRead: Scalars['Boolean']['output'];
  markNotificationRead: Scalars['Boolean']['output'];
  mfaDisable: Scalars['Boolean']['output'];
  mfaEnable: Scalars['Boolean']['output'];
  mfaSetup: MfaSetupPayload;
  publishTaxRulePack: TaxRulePack;
  refreshSession: AuthPayload;
  registerCompany: AuthPayload;
  registerDevice: Scalars['Boolean']['output'];
  removeProjectMember: Scalars['Boolean']['output'];
  removeTaxRegistration: Scalars['Boolean']['output'];
  requestEmailVerification: Scalars['Boolean']['output'];
  requestPasswordReset: RequestResetResult;
  resetPassword: Scalars['Boolean']['output'];
  reviewReport: ProgressReport;
  revokeRole: Scalars['Boolean']['output'];
  revokeSession: Scalars['Boolean']['output'];
  saveReportAsDocument: Document;
  setBaseCurrency: Currency;
  setCompanyActive: Company;
  setCompanyWideAccess: User;
  setNotificationSetting: NotificationSetting;
  setPeriodStatus: AccountingPeriod;
  setRolePermissions: IamRole;
  setUserActive: Scalars['Boolean']['output'];
  submitForApproval: ApprovalRequest;
  submitReport: ProgressReport;
  superLogin: SuperLoginStep;
  superLogout: Scalars['Boolean']['output'];
  superVerifyCode: SuperAuthPayload;
  unlinkClientUser: Scalars['Boolean']['output'];
  unregisterDevice: Scalars['Boolean']['output'];
  updateApprovalWorkflow: ApprovalWorkflow;
  updateBranch: Branch;
  updateClient: Client;
  updateCostCenter: CostCenter;
  updateCurrency: Currency;
  updateDepartment: Department;
  updateLegalEntity: LegalEntity;
  updateProject: Project;
  updateSequence: Sequence;
  updateStage: Stage;
  updateTaskStatus: Task;
  uploadDocument: Document;
  upsertTaxProfile: TaxProfile;
  verifyEmail: Scalars['Boolean']['output'];
};


export type MutationAcceptInvitationArgs = {
  code: Scalars['String']['input'];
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


export type MutationAssignRoleArgs = {
  input: AssignRoleInput;
};


export type MutationAssignTaskArgs = {
  assigneeId?: InputMaybe<Scalars['ID']['input']>;
  id: Scalars['ID']['input'];
};


export type MutationCancelApprovalArgs = {
  requestId: Scalars['ID']['input'];
};


export type MutationCancelInvitationArgs = {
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


export type MutationCreateApprovalWorkflowArgs = {
  input: ApprovalWorkflowInput;
};


export type MutationCreateBranchArgs = {
  input: BranchInput;
};


export type MutationCreateBudgetLineArgs = {
  input: BudgetLineInput;
};


export type MutationCreateClientArgs = {
  input: ClientInput;
};


export type MutationCreateCostCenterArgs = {
  input: CostCenterInput;
};


export type MutationCreateCurrencyArgs = {
  input: CurrencyInput;
};


export type MutationCreateDepartmentArgs = {
  input: DepartmentInput;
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


export type MutationCreateProjectArgs = {
  input: ProjectInput;
};


export type MutationCreateSequenceArgs = {
  input: SequenceInput;
};


export type MutationCreateStageArgs = {
  input: StageInput;
};


export type MutationCreateTaskArgs = {
  input: TaskInput;
};


export type MutationCreateTaxRulePackArgs = {
  input: TaxRulePackInput;
};


export type MutationDecideApprovalArgs = {
  input: DecideApprovalInput;
};


export type MutationDelegateApprovalArgs = {
  input: DelegateApprovalInput;
};


export type MutationEndSupportSessionArgs = {
  sessionId: Scalars['ID']['input'];
};


export type MutationJoinWithCodeArgs = {
  input: JoinWithCodeInput;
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


export type MutationMfaDisableArgs = {
  code?: InputMaybe<Scalars['String']['input']>;
  password: Scalars['String']['input'];
};


export type MutationMfaEnableArgs = {
  code: Scalars['String']['input'];
};


export type MutationPublishTaxRulePackArgs = {
  id: Scalars['ID']['input'];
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


export type MutationRemoveProjectMemberArgs = {
  projectId: Scalars['ID']['input'];
  userId: Scalars['ID']['input'];
};


export type MutationRemoveTaxRegistrationArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRequestPasswordResetArgs = {
  identifier: Scalars['String']['input'];
};


export type MutationResetPasswordArgs = {
  code: Scalars['String']['input'];
  newPassword: Scalars['String']['input'];
};


export type MutationReviewReportArgs = {
  approve: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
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


export type MutationSetNotificationSettingArgs = {
  push: Scalars['Boolean']['input'];
  type: NotificationType;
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


export type MutationSubmitForApprovalArgs = {
  input: SubmitApprovalInput;
};


export type MutationSubmitReportArgs = {
  input: ReportInput;
};


export type MutationSuperLoginArgs = {
  email: Scalars['String']['input'];
  password: Scalars['String']['input'];
};


export type MutationSuperVerifyCodeArgs = {
  code: Scalars['String']['input'];
  loginId: Scalars['ID']['input'];
};


export type MutationUnlinkClientUserArgs = {
  clientId: Scalars['ID']['input'];
  userId: Scalars['ID']['input'];
};


export type MutationUnregisterDeviceArgs = {
  deviceId: Scalars['String']['input'];
};


export type MutationUpdateApprovalWorkflowArgs = {
  id: Scalars['ID']['input'];
  input: ApprovalWorkflowInput;
};


export type MutationUpdateBranchArgs = {
  id: Scalars['ID']['input'];
  input: BranchUpdateInput;
};


export type MutationUpdateClientArgs = {
  id: Scalars['ID']['input'];
  input: ClientInput;
};


export type MutationUpdateCostCenterArgs = {
  id: Scalars['ID']['input'];
  input: CostCenterUpdateInput;
};


export type MutationUpdateCurrencyArgs = {
  id: Scalars['ID']['input'];
  input: CurrencyUpdateInput;
};


export type MutationUpdateDepartmentArgs = {
  id: Scalars['ID']['input'];
  input: DepartmentUpdateInput;
};


export type MutationUpdateLegalEntityArgs = {
  id: Scalars['ID']['input'];
  input: LegalEntityInput;
};


export type MutationUpdateProjectArgs = {
  id: Scalars['ID']['input'];
  input: ProjectUpdateInput;
};


export type MutationUpdateSequenceArgs = {
  id: Scalars['ID']['input'];
  input: SequenceUpdateInput;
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


export type MutationUploadDocumentArgs = {
  input: DocumentInput;
};


export type MutationUpsertTaxProfileArgs = {
  input: TaxProfileInput;
};


export type MutationVerifyEmailArgs = {
  code: Scalars['String']['input'];
};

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
  DocumentRejected = 'DOCUMENT_REJECTED',
  DocumentSent = 'DOCUMENT_SENT',
  DocumentSigned = 'DOCUMENT_SIGNED',
  InviteAccepted = 'INVITE_ACCEPTED',
  PhaseChanged = 'PHASE_CHANGED',
  ReportReviewed = 'REPORT_REVIEWED',
  ReportSubmitted = 'REPORT_SUBMITTED',
  ReportUnverified = 'REPORT_UNVERIFIED',
  TaskAssigned = 'TASK_ASSIGNED',
  TaskOverdue = 'TASK_OVERDUE'
}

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
  client: Client;
  clientId: Scalars['ID']['output'];
  companyId: Scalars['ID']['output'];
  createdAt: Scalars['String']['output'];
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

export type ProjectInput = {
  clientId: Scalars['ID']['input'];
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

export enum ProjectPhase {
  Completed = 'COMPLETED',
  Construction = 'CONSTRUCTION',
  Handover = 'HANDOVER',
  Planning = 'PLANNING',
  Signing = 'SIGNING'
}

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

export type Query = {
  __typename?: 'Query';
  accountingPeriods: Array<AccountingPeriod>;
  applicableTaxCodes: Array<TaxCodeVersion>;
  approvalRequest?: Maybe<ApprovalRequest>;
  approvalRequests: Array<ApprovalRequest>;
  approvalWorkflows: Array<ApprovalWorkflow>;
  auditLogs: Array<AuditEntry>;
  branches: Array<Branch>;
  budgetChanges: Array<BudgetChange>;
  budgetSummary: BudgetSummary;
  client?: Maybe<Client>;
  clients: Array<Client>;
  companies: Array<CompanySummary>;
  companyDetail: CompanyDetail;
  companyOverview: CompanyOverview;
  costCenters: Array<CostCenter>;
  currencies: Array<Currency>;
  departments: Array<Department>;
  documentVersions: Array<DocumentVersion>;
  documents: Array<Document>;
  exchangeRates: Array<ExchangeRate>;
  expenses: Array<Expense>;
  fiscalYears: Array<FiscalYear>;
  health: Scalars['String']['output'];
  iamRoles: Array<IamRole>;
  invitations: Array<InvitationRow>;
  legalEntities: Array<LegalEntity>;
  me?: Maybe<User>;
  myApprovalTasks: Array<ApprovalRequest>;
  mySessions: Array<DeviceSession>;
  myTasks: Array<Task>;
  notificationSettings: Array<NotificationSetting>;
  notifications: NotificationPage;
  platformOverview: PlatformOverview;
  project?: Maybe<Project>;
  projects: Array<Project>;
  report?: Maybe<ProgressReport>;
  reports: Array<ProgressReport>;
  reviewQueue: Array<QueueReport>;
  roleAssignments: Array<IamRoleAssignment>;
  sequences: Array<Sequence>;
  stages: Array<Stage>;
  task?: Maybe<Task>;
  tasks: Array<Task>;
  taxProfiles: Array<TaxProfile>;
  taxRegistrations: Array<TaxRegistration>;
  taxRulePacks: Array<TaxRulePack>;
  team: Array<TeamMember>;
  unreadCount: Scalars['Int']['output'];
};


export type QueryAccountingPeriodsArgs = {
  fiscalYearId?: InputMaybe<Scalars['ID']['input']>;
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


export type QueryAuditLogsArgs = {
  action?: InputMaybe<Scalars['String']['input']>;
  companyId?: InputMaybe<Scalars['ID']['input']>;
  hideRoutine?: InputMaybe<Scalars['Boolean']['input']>;
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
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


export type QueryClientArgs = {
  id: Scalars['ID']['input'];
};


export type QueryClientsArgs = {
  search?: InputMaybe<Scalars['String']['input']>;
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


export type QueryCostCentersArgs = {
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


export type QueryExchangeRatesArgs = {
  currencyId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryExpensesArgs = {
  projectId: Scalars['ID']['input'];
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryInvitationsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryLegalEntitiesArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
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


export type QueryProjectArgs = {
  id: Scalars['ID']['input'];
};


export type QueryProjectsArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryReportArgs = {
  id: Scalars['ID']['input'];
};


export type QueryReportsArgs = {
  onlyUnverified?: InputMaybe<Scalars['Boolean']['input']>;
  projectId: Scalars['ID']['input'];
  skip?: InputMaybe<Scalars['Int']['input']>;
  status?: InputMaybe<ReportStatus>;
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


export type QueryStagesArgs = {
  projectId: Scalars['ID']['input'];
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


export type QueryTeamArgs = {
  skip?: InputMaybe<Scalars['Int']['input']>;
  take?: InputMaybe<Scalars['Int']['input']>;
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

export type RegisterCompanyInput = {
  companyName: Scalars['String']['input'];
  email?: InputMaybe<Scalars['String']['input']>;
  firstName: Scalars['String']['input'];
  lastName: Scalars['String']['input'];
  password: Scalars['String']['input'];
  phone: Scalars['String']['input'];
};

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

export enum ReportStatus {
  Approved = 'APPROVED',
  PendingReview = 'PENDING_REVIEW',
  Rejected = 'REJECTED'
}

export type RequestResetResult = {
  __typename?: 'RequestResetResult';
  message: Scalars['String']['output'];
  sent: Scalars['Boolean']['output'];
};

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

export type SubmitApprovalInput = {
  amount?: InputMaybe<Scalars['String']['input']>;
  currency?: InputMaybe<Scalars['String']['input']>;
  entityId: Scalars['ID']['input'];
  entityType: Scalars['String']['input'];
  payload?: InputMaybe<Scalars['String']['input']>;
  workflowCode: Scalars['String']['input'];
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
  AccountingPeriod: ResolverTypeWrapper<AccountingPeriod>;
  AccountingPeriodStatus: AccountingPeriodStatus;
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
  AuditEntry: ResolverTypeWrapper<AuditEntry>;
  AuthPayload: ResolverTypeWrapper<AuthPayload>;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  Branch: ResolverTypeWrapper<Branch>;
  BranchInput: BranchInput;
  BranchUpdateInput: BranchUpdateInput;
  BudgetChange: ResolverTypeWrapper<BudgetChange>;
  BudgetLine: ResolverTypeWrapper<BudgetLine>;
  BudgetLineInput: BudgetLineInput;
  BudgetSummary: ResolverTypeWrapper<BudgetSummary>;
  Client: ResolverTypeWrapper<Client>;
  ClientInput: ClientInput;
  ClientType: ClientType;
  Company: ResolverTypeWrapper<Company>;
  CompanyDetail: ResolverTypeWrapper<CompanyDetail>;
  CompanyOverview: ResolverTypeWrapper<CompanyOverview>;
  CompanySummary: ResolverTypeWrapper<CompanySummary>;
  CostCenter: ResolverTypeWrapper<CostCenter>;
  CostCenterInput: CostCenterInput;
  CostCenterUpdateInput: CostCenterUpdateInput;
  CreateInvitationInput: CreateInvitationInput;
  Currency: ResolverTypeWrapper<Currency>;
  CurrencyInput: CurrencyInput;
  CurrencyUpdateInput: CurrencyUpdateInput;
  DecideApprovalInput: DecideApprovalInput;
  DelegateApprovalInput: DelegateApprovalInput;
  Department: ResolverTypeWrapper<Department>;
  DepartmentInput: DepartmentInput;
  DepartmentUpdateInput: DepartmentUpdateInput;
  DeviceInput: DeviceInput;
  DeviceSession: ResolverTypeWrapper<DeviceSession>;
  Document: ResolverTypeWrapper<Document>;
  DocumentCategory: DocumentCategory;
  DocumentInput: DocumentInput;
  DocumentStatus: DocumentStatus;
  DocumentVersion: ResolverTypeWrapper<DocumentVersion>;
  ExchangeRate: ResolverTypeWrapper<ExchangeRate>;
  ExchangeRateInput: ExchangeRateInput;
  Expense: ResolverTypeWrapper<Expense>;
  ExpenseInput: ExpenseInput;
  FiscalYear: ResolverTypeWrapper<FiscalYear>;
  FiscalYearInput: FiscalYearInput;
  Float: ResolverTypeWrapper<Scalars['Float']['output']>;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  IamPermission: ResolverTypeWrapper<IamPermission>;
  IamPermissionInput: IamPermissionInput;
  IamRole: ResolverTypeWrapper<IamRole>;
  IamRoleAssignment: ResolverTypeWrapper<IamRoleAssignment>;
  IamRoleInput: IamRoleInput;
  IamScopeType: IamScopeType;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  InvitationResult: ResolverTypeWrapper<InvitationResult>;
  InvitationRow: ResolverTypeWrapper<InvitationRow>;
  JoinWithCodeInput: JoinWithCodeInput;
  LegalEntity: ResolverTypeWrapper<LegalEntity>;
  LegalEntityInput: LegalEntityInput;
  LocationFlag: LocationFlag;
  Media: ResolverTypeWrapper<Media>;
  MediaInput: MediaInput;
  MediaType: MediaType;
  MfaSetupPayload: ResolverTypeWrapper<MfaSetupPayload>;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  Notification: ResolverTypeWrapper<Notification>;
  NotificationPage: ResolverTypeWrapper<NotificationPage>;
  NotificationSetting: ResolverTypeWrapper<NotificationSetting>;
  NotificationType: NotificationType;
  PlatformOverview: ResolverTypeWrapper<PlatformOverview>;
  ProgressReport: ResolverTypeWrapper<ProgressReport>;
  Project: ResolverTypeWrapper<Project>;
  ProjectInput: ProjectInput;
  ProjectMember: ResolverTypeWrapper<ProjectMember>;
  ProjectPhase: ProjectPhase;
  ProjectRef: ResolverTypeWrapper<ProjectRef>;
  ProjectType: ProjectType;
  ProjectUpdateInput: ProjectUpdateInput;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  QueueReport: ResolverTypeWrapper<QueueReport>;
  RegisterCompanyInput: RegisterCompanyInput;
  ReportInput: ReportInput;
  ReportStatus: ReportStatus;
  RequestResetResult: ResolverTypeWrapper<RequestResetResult>;
  Role: Role;
  Sequence: ResolverTypeWrapper<Sequence>;
  SequenceInput: SequenceInput;
  SequenceUpdateInput: SequenceUpdateInput;
  SetRolePermissionsInput: SetRolePermissionsInput;
  Stage: ResolverTypeWrapper<Stage>;
  StageInput: StageInput;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  SubmitApprovalInput: SubmitApprovalInput;
  SuperAuthPayload: ResolverTypeWrapper<SuperAuthPayload>;
  SuperLoginStep: ResolverTypeWrapper<SuperLoginStep>;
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
  TeamMember: ResolverTypeWrapper<TeamMember>;
  User: ResolverTypeWrapper<User>;
  WorkStatus: WorkStatus;
}>;

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = ResolversObject<{
  AccountingPeriod: AccountingPeriod;
  ApprovalAction: ApprovalAction;
  ApprovalAssignee: ApprovalAssignee;
  ApprovalRequest: ApprovalRequest;
  ApprovalStep: ApprovalStep;
  ApprovalStepInput: ApprovalStepInput;
  ApprovalWorkflow: ApprovalWorkflow;
  ApprovalWorkflowInput: ApprovalWorkflowInput;
  AssignRoleInput: AssignRoleInput;
  AuditEntry: AuditEntry;
  AuthPayload: AuthPayload;
  Boolean: Scalars['Boolean']['output'];
  Branch: Branch;
  BranchInput: BranchInput;
  BranchUpdateInput: BranchUpdateInput;
  BudgetChange: BudgetChange;
  BudgetLine: BudgetLine;
  BudgetLineInput: BudgetLineInput;
  BudgetSummary: BudgetSummary;
  Client: Client;
  ClientInput: ClientInput;
  Company: Company;
  CompanyDetail: CompanyDetail;
  CompanyOverview: CompanyOverview;
  CompanySummary: CompanySummary;
  CostCenter: CostCenter;
  CostCenterInput: CostCenterInput;
  CostCenterUpdateInput: CostCenterUpdateInput;
  CreateInvitationInput: CreateInvitationInput;
  Currency: Currency;
  CurrencyInput: CurrencyInput;
  CurrencyUpdateInput: CurrencyUpdateInput;
  DecideApprovalInput: DecideApprovalInput;
  DelegateApprovalInput: DelegateApprovalInput;
  Department: Department;
  DepartmentInput: DepartmentInput;
  DepartmentUpdateInput: DepartmentUpdateInput;
  DeviceInput: DeviceInput;
  DeviceSession: DeviceSession;
  Document: Document;
  DocumentInput: DocumentInput;
  DocumentVersion: DocumentVersion;
  ExchangeRate: ExchangeRate;
  ExchangeRateInput: ExchangeRateInput;
  Expense: Expense;
  ExpenseInput: ExpenseInput;
  FiscalYear: FiscalYear;
  FiscalYearInput: FiscalYearInput;
  Float: Scalars['Float']['output'];
  ID: Scalars['ID']['output'];
  IamPermission: IamPermission;
  IamPermissionInput: IamPermissionInput;
  IamRole: IamRole;
  IamRoleAssignment: IamRoleAssignment;
  IamRoleInput: IamRoleInput;
  Int: Scalars['Int']['output'];
  InvitationResult: InvitationResult;
  InvitationRow: InvitationRow;
  JoinWithCodeInput: JoinWithCodeInput;
  LegalEntity: LegalEntity;
  LegalEntityInput: LegalEntityInput;
  Media: Media;
  MediaInput: MediaInput;
  MfaSetupPayload: MfaSetupPayload;
  Mutation: Record<PropertyKey, never>;
  Notification: Notification;
  NotificationPage: NotificationPage;
  NotificationSetting: NotificationSetting;
  PlatformOverview: PlatformOverview;
  ProgressReport: ProgressReport;
  Project: Project;
  ProjectInput: ProjectInput;
  ProjectMember: ProjectMember;
  ProjectRef: ProjectRef;
  ProjectUpdateInput: ProjectUpdateInput;
  Query: Record<PropertyKey, never>;
  QueueReport: QueueReport;
  RegisterCompanyInput: RegisterCompanyInput;
  ReportInput: ReportInput;
  RequestResetResult: RequestResetResult;
  Sequence: Sequence;
  SequenceInput: SequenceInput;
  SequenceUpdateInput: SequenceUpdateInput;
  SetRolePermissionsInput: SetRolePermissionsInput;
  Stage: Stage;
  StageInput: StageInput;
  String: Scalars['String']['output'];
  SubmitApprovalInput: SubmitApprovalInput;
  SuperAuthPayload: SuperAuthPayload;
  SuperLoginStep: SuperLoginStep;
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
  TeamMember: TeamMember;
  User: User;
}>;

export type AccountingPeriodResolvers<ContextType = Context, ParentType extends ResolversParentTypes['AccountingPeriod'] = ResolversParentTypes['AccountingPeriod']> = ResolversObject<{
  endDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  number?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  startDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['AccountingPeriodStatus'], ParentType, ContextType>;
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

export type ClientResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Client'] = ResolversParentTypes['Client']> = ResolversObject<{
  address?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  companyId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  email?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  phone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  projectCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['ClientType'], ParentType, ContextType>;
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

export type CostCenterResolvers<ContextType = Context, ParentType extends ResolversParentTypes['CostCenter'] = ResolversParentTypes['CostCenter']> = ResolversObject<{
  branch?: Resolver<Maybe<ResolversTypes['Branch']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  department?: Resolver<Maybe<ResolversTypes['Department']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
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

export type DocumentVersionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['DocumentVersion'] = ResolversParentTypes['DocumentVersion']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fileUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isCurrent?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  signedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['DocumentStatus'], ParentType, ContextType>;
  uploadedByName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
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
  addExchangeRate?: Resolver<ResolversTypes['ExchangeRate'], ParentType, ContextType, RequireFields<MutationAddExchangeRateArgs, 'input'>>;
  addExpense?: Resolver<ResolversTypes['Expense'], ParentType, ContextType, RequireFields<MutationAddExpenseArgs, 'input'>>;
  addProjectMember?: Resolver<ResolversTypes['ProjectMember'], ParentType, ContextType, RequireFields<MutationAddProjectMemberArgs, 'projectId' | 'userId'>>;
  addTaxCodeVersion?: Resolver<ResolversTypes['TaxCodeVersion'], ParentType, ContextType, RequireFields<MutationAddTaxCodeVersionArgs, 'input'>>;
  addTaxRegistration?: Resolver<ResolversTypes['TaxRegistration'], ParentType, ContextType, RequireFields<MutationAddTaxRegistrationArgs, 'input'>>;
  assignRole?: Resolver<ResolversTypes['IamRoleAssignment'], ParentType, ContextType, RequireFields<MutationAssignRoleArgs, 'input'>>;
  assignTask?: Resolver<ResolversTypes['Task'], ParentType, ContextType, RequireFields<MutationAssignTaskArgs, 'id'>>;
  cancelApproval?: Resolver<ResolversTypes['ApprovalRequest'], ParentType, ContextType, RequireFields<MutationCancelApprovalArgs, 'requestId'>>;
  cancelInvitation?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationCancelInvitationArgs, 'id'>>;
  changeBudgetLine?: Resolver<ResolversTypes['BudgetLine'], ParentType, ContextType, RequireFields<MutationChangeBudgetLineArgs, 'id' | 'newAmount' | 'reason'>>;
  changeDocumentStatus?: Resolver<ResolversTypes['Document'], ParentType, ContextType, RequireFields<MutationChangeDocumentStatusArgs, 'id' | 'status'>>;
  changeProjectPhase?: Resolver<ResolversTypes['Project'], ParentType, ContextType, RequireFields<MutationChangeProjectPhaseArgs, 'id' | 'phase'>>;
  createApprovalWorkflow?: Resolver<ResolversTypes['ApprovalWorkflow'], ParentType, ContextType, RequireFields<MutationCreateApprovalWorkflowArgs, 'input'>>;
  createBranch?: Resolver<ResolversTypes['Branch'], ParentType, ContextType, RequireFields<MutationCreateBranchArgs, 'input'>>;
  createBudgetLine?: Resolver<ResolversTypes['BudgetLine'], ParentType, ContextType, RequireFields<MutationCreateBudgetLineArgs, 'input'>>;
  createClient?: Resolver<ResolversTypes['Client'], ParentType, ContextType, RequireFields<MutationCreateClientArgs, 'input'>>;
  createCostCenter?: Resolver<ResolversTypes['CostCenter'], ParentType, ContextType, RequireFields<MutationCreateCostCenterArgs, 'input'>>;
  createCurrency?: Resolver<ResolversTypes['Currency'], ParentType, ContextType, RequireFields<MutationCreateCurrencyArgs, 'input'>>;
  createDepartment?: Resolver<ResolversTypes['Department'], ParentType, ContextType, RequireFields<MutationCreateDepartmentArgs, 'input'>>;
  createFiscalYear?: Resolver<ResolversTypes['FiscalYear'], ParentType, ContextType, RequireFields<MutationCreateFiscalYearArgs, 'input'>>;
  createIamRole?: Resolver<ResolversTypes['IamRole'], ParentType, ContextType, RequireFields<MutationCreateIamRoleArgs, 'input'>>;
  createInvitation?: Resolver<ResolversTypes['InvitationResult'], ParentType, ContextType, RequireFields<MutationCreateInvitationArgs, 'input'>>;
  createProject?: Resolver<ResolversTypes['Project'], ParentType, ContextType, RequireFields<MutationCreateProjectArgs, 'input'>>;
  createSequence?: Resolver<ResolversTypes['Sequence'], ParentType, ContextType, RequireFields<MutationCreateSequenceArgs, 'input'>>;
  createStage?: Resolver<ResolversTypes['Stage'], ParentType, ContextType, RequireFields<MutationCreateStageArgs, 'input'>>;
  createTask?: Resolver<ResolversTypes['Task'], ParentType, ContextType, RequireFields<MutationCreateTaskArgs, 'input'>>;
  createTaxRulePack?: Resolver<ResolversTypes['TaxRulePack'], ParentType, ContextType, RequireFields<MutationCreateTaxRulePackArgs, 'input'>>;
  decideApproval?: Resolver<ResolversTypes['ApprovalRequest'], ParentType, ContextType, RequireFields<MutationDecideApprovalArgs, 'input'>>;
  delegateApproval?: Resolver<ResolversTypes['ApprovalRequest'], ParentType, ContextType, RequireFields<MutationDelegateApprovalArgs, 'input'>>;
  endSupportSession?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationEndSupportSessionArgs, 'sessionId'>>;
  joinWithCode?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationJoinWithCodeArgs, 'input'>>;
  login?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationLoginArgs, 'device' | 'password' | 'phone'>>;
  loginWithGoogle?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationLoginWithGoogleArgs, 'device' | 'idToken'>>;
  logout?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, Partial<MutationLogoutArgs>>;
  logoutAllDevices?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  markAllNotificationsRead?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  markNotificationRead?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationMarkNotificationReadArgs, 'id'>>;
  mfaDisable?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationMfaDisableArgs, 'password'>>;
  mfaEnable?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationMfaEnableArgs, 'code'>>;
  mfaSetup?: Resolver<ResolversTypes['MfaSetupPayload'], ParentType, ContextType>;
  publishTaxRulePack?: Resolver<ResolversTypes['TaxRulePack'], ParentType, ContextType, RequireFields<MutationPublishTaxRulePackArgs, 'id'>>;
  refreshSession?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationRefreshSessionArgs, 'device'>>;
  registerCompany?: Resolver<ResolversTypes['AuthPayload'], ParentType, ContextType, RequireFields<MutationRegisterCompanyArgs, 'device' | 'input'>>;
  registerDevice?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRegisterDeviceArgs, 'deviceId' | 'platform' | 'token'>>;
  removeProjectMember?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRemoveProjectMemberArgs, 'projectId' | 'userId'>>;
  removeTaxRegistration?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRemoveTaxRegistrationArgs, 'id'>>;
  requestEmailVerification?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  requestPasswordReset?: Resolver<ResolversTypes['RequestResetResult'], ParentType, ContextType, RequireFields<MutationRequestPasswordResetArgs, 'identifier'>>;
  resetPassword?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationResetPasswordArgs, 'code' | 'newPassword'>>;
  reviewReport?: Resolver<ResolversTypes['ProgressReport'], ParentType, ContextType, RequireFields<MutationReviewReportArgs, 'approve' | 'id'>>;
  revokeRole?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRevokeRoleArgs, 'id'>>;
  revokeSession?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationRevokeSessionArgs, 'id'>>;
  saveReportAsDocument?: Resolver<ResolversTypes['Document'], ParentType, ContextType, RequireFields<MutationSaveReportAsDocumentArgs, 'projectId'>>;
  setBaseCurrency?: Resolver<ResolversTypes['Currency'], ParentType, ContextType, RequireFields<MutationSetBaseCurrencyArgs, 'id'>>;
  setCompanyActive?: Resolver<ResolversTypes['Company'], ParentType, ContextType, RequireFields<MutationSetCompanyActiveArgs, 'active' | 'companyId' | 'reason' | 'sessionId'>>;
  setCompanyWideAccess?: Resolver<ResolversTypes['User'], ParentType, ContextType, RequireFields<MutationSetCompanyWideAccessArgs, 'enabled' | 'userId'>>;
  setNotificationSetting?: Resolver<ResolversTypes['NotificationSetting'], ParentType, ContextType, RequireFields<MutationSetNotificationSettingArgs, 'push' | 'type'>>;
  setPeriodStatus?: Resolver<ResolversTypes['AccountingPeriod'], ParentType, ContextType, RequireFields<MutationSetPeriodStatusArgs, 'id' | 'status'>>;
  setRolePermissions?: Resolver<ResolversTypes['IamRole'], ParentType, ContextType, RequireFields<MutationSetRolePermissionsArgs, 'input'>>;
  setUserActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationSetUserActiveArgs, 'active' | 'userId'>>;
  submitForApproval?: Resolver<ResolversTypes['ApprovalRequest'], ParentType, ContextType, RequireFields<MutationSubmitForApprovalArgs, 'input'>>;
  submitReport?: Resolver<ResolversTypes['ProgressReport'], ParentType, ContextType, RequireFields<MutationSubmitReportArgs, 'input'>>;
  superLogin?: Resolver<ResolversTypes['SuperLoginStep'], ParentType, ContextType, RequireFields<MutationSuperLoginArgs, 'email' | 'password'>>;
  superLogout?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  superVerifyCode?: Resolver<ResolversTypes['SuperAuthPayload'], ParentType, ContextType, RequireFields<MutationSuperVerifyCodeArgs, 'code' | 'loginId'>>;
  unlinkClientUser?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationUnlinkClientUserArgs, 'clientId' | 'userId'>>;
  unregisterDevice?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationUnregisterDeviceArgs, 'deviceId'>>;
  updateApprovalWorkflow?: Resolver<ResolversTypes['ApprovalWorkflow'], ParentType, ContextType, RequireFields<MutationUpdateApprovalWorkflowArgs, 'id' | 'input'>>;
  updateBranch?: Resolver<ResolversTypes['Branch'], ParentType, ContextType, RequireFields<MutationUpdateBranchArgs, 'id' | 'input'>>;
  updateClient?: Resolver<ResolversTypes['Client'], ParentType, ContextType, RequireFields<MutationUpdateClientArgs, 'id' | 'input'>>;
  updateCostCenter?: Resolver<ResolversTypes['CostCenter'], ParentType, ContextType, RequireFields<MutationUpdateCostCenterArgs, 'id' | 'input'>>;
  updateCurrency?: Resolver<ResolversTypes['Currency'], ParentType, ContextType, RequireFields<MutationUpdateCurrencyArgs, 'id' | 'input'>>;
  updateDepartment?: Resolver<ResolversTypes['Department'], ParentType, ContextType, RequireFields<MutationUpdateDepartmentArgs, 'id' | 'input'>>;
  updateLegalEntity?: Resolver<ResolversTypes['LegalEntity'], ParentType, ContextType, RequireFields<MutationUpdateLegalEntityArgs, 'id' | 'input'>>;
  updateProject?: Resolver<ResolversTypes['Project'], ParentType, ContextType, RequireFields<MutationUpdateProjectArgs, 'id' | 'input'>>;
  updateSequence?: Resolver<ResolversTypes['Sequence'], ParentType, ContextType, RequireFields<MutationUpdateSequenceArgs, 'id' | 'input'>>;
  updateStage?: Resolver<ResolversTypes['Stage'], ParentType, ContextType, RequireFields<MutationUpdateStageArgs, 'id'>>;
  updateTaskStatus?: Resolver<ResolversTypes['Task'], ParentType, ContextType, RequireFields<MutationUpdateTaskStatusArgs, 'id' | 'status'>>;
  uploadDocument?: Resolver<ResolversTypes['Document'], ParentType, ContextType, RequireFields<MutationUploadDocumentArgs, 'input'>>;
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
  client?: Resolver<ResolversTypes['Client'], ParentType, ContextType>;
  clientId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  companyId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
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

export type ProjectMemberResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectMember'] = ResolversParentTypes['ProjectMember']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  role?: Resolver<ResolversTypes['Role'], ParentType, ContextType>;
  user?: Resolver<ResolversTypes['User'], ParentType, ContextType>;
}>;

export type ProjectRefResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ProjectRef'] = ResolversParentTypes['ProjectRef']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type QueryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = ResolversObject<{
  accountingPeriods?: Resolver<Array<ResolversTypes['AccountingPeriod']>, ParentType, ContextType, Partial<QueryAccountingPeriodsArgs>>;
  applicableTaxCodes?: Resolver<Array<ResolversTypes['TaxCodeVersion']>, ParentType, ContextType, RequireFields<QueryApplicableTaxCodesArgs, 'jurisdiction' | 'onDate'>>;
  approvalRequest?: Resolver<Maybe<ResolversTypes['ApprovalRequest']>, ParentType, ContextType, RequireFields<QueryApprovalRequestArgs, 'id'>>;
  approvalRequests?: Resolver<Array<ResolversTypes['ApprovalRequest']>, ParentType, ContextType, Partial<QueryApprovalRequestsArgs>>;
  approvalWorkflows?: Resolver<Array<ResolversTypes['ApprovalWorkflow']>, ParentType, ContextType>;
  auditLogs?: Resolver<Array<ResolversTypes['AuditEntry']>, ParentType, ContextType, Partial<QueryAuditLogsArgs>>;
  branches?: Resolver<Array<ResolversTypes['Branch']>, ParentType, ContextType, Partial<QueryBranchesArgs>>;
  budgetChanges?: Resolver<Array<ResolversTypes['BudgetChange']>, ParentType, ContextType, RequireFields<QueryBudgetChangesArgs, 'projectId'>>;
  budgetSummary?: Resolver<ResolversTypes['BudgetSummary'], ParentType, ContextType, RequireFields<QueryBudgetSummaryArgs, 'projectId'>>;
  client?: Resolver<Maybe<ResolversTypes['Client']>, ParentType, ContextType, RequireFields<QueryClientArgs, 'id'>>;
  clients?: Resolver<Array<ResolversTypes['Client']>, ParentType, ContextType, Partial<QueryClientsArgs>>;
  companies?: Resolver<Array<ResolversTypes['CompanySummary']>, ParentType, ContextType, Partial<QueryCompaniesArgs>>;
  companyDetail?: Resolver<ResolversTypes['CompanyDetail'], ParentType, ContextType, RequireFields<QueryCompanyDetailArgs, 'companyId'>>;
  companyOverview?: Resolver<ResolversTypes['CompanyOverview'], ParentType, ContextType>;
  costCenters?: Resolver<Array<ResolversTypes['CostCenter']>, ParentType, ContextType, Partial<QueryCostCentersArgs>>;
  currencies?: Resolver<Array<ResolversTypes['Currency']>, ParentType, ContextType>;
  departments?: Resolver<Array<ResolversTypes['Department']>, ParentType, ContextType, Partial<QueryDepartmentsArgs>>;
  documentVersions?: Resolver<Array<ResolversTypes['DocumentVersion']>, ParentType, ContextType, RequireFields<QueryDocumentVersionsArgs, 'category' | 'projectId' | 'title'>>;
  documents?: Resolver<Array<ResolversTypes['Document']>, ParentType, ContextType, RequireFields<QueryDocumentsArgs, 'projectId'>>;
  exchangeRates?: Resolver<Array<ResolversTypes['ExchangeRate']>, ParentType, ContextType, Partial<QueryExchangeRatesArgs>>;
  expenses?: Resolver<Array<ResolversTypes['Expense']>, ParentType, ContextType, RequireFields<QueryExpensesArgs, 'projectId'>>;
  fiscalYears?: Resolver<Array<ResolversTypes['FiscalYear']>, ParentType, ContextType>;
  health?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  iamRoles?: Resolver<Array<ResolversTypes['IamRole']>, ParentType, ContextType>;
  invitations?: Resolver<Array<ResolversTypes['InvitationRow']>, ParentType, ContextType, Partial<QueryInvitationsArgs>>;
  legalEntities?: Resolver<Array<ResolversTypes['LegalEntity']>, ParentType, ContextType, Partial<QueryLegalEntitiesArgs>>;
  me?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType>;
  myApprovalTasks?: Resolver<Array<ResolversTypes['ApprovalRequest']>, ParentType, ContextType>;
  mySessions?: Resolver<Array<ResolversTypes['DeviceSession']>, ParentType, ContextType>;
  myTasks?: Resolver<Array<ResolversTypes['Task']>, ParentType, ContextType, Partial<QueryMyTasksArgs>>;
  notificationSettings?: Resolver<Array<ResolversTypes['NotificationSetting']>, ParentType, ContextType>;
  notifications?: Resolver<ResolversTypes['NotificationPage'], ParentType, ContextType, Partial<QueryNotificationsArgs>>;
  platformOverview?: Resolver<ResolversTypes['PlatformOverview'], ParentType, ContextType>;
  project?: Resolver<Maybe<ResolversTypes['Project']>, ParentType, ContextType, RequireFields<QueryProjectArgs, 'id'>>;
  projects?: Resolver<Array<ResolversTypes['Project']>, ParentType, ContextType, Partial<QueryProjectsArgs>>;
  report?: Resolver<Maybe<ResolversTypes['ProgressReport']>, ParentType, ContextType, RequireFields<QueryReportArgs, 'id'>>;
  reports?: Resolver<Array<ResolversTypes['ProgressReport']>, ParentType, ContextType, RequireFields<QueryReportsArgs, 'projectId'>>;
  reviewQueue?: Resolver<Array<ResolversTypes['QueueReport']>, ParentType, ContextType, Partial<QueryReviewQueueArgs>>;
  roleAssignments?: Resolver<Array<ResolversTypes['IamRoleAssignment']>, ParentType, ContextType, Partial<QueryRoleAssignmentsArgs>>;
  sequences?: Resolver<Array<ResolversTypes['Sequence']>, ParentType, ContextType>;
  stages?: Resolver<Array<ResolversTypes['Stage']>, ParentType, ContextType, RequireFields<QueryStagesArgs, 'projectId'>>;
  task?: Resolver<Maybe<ResolversTypes['Task']>, ParentType, ContextType, RequireFields<QueryTaskArgs, 'id'>>;
  tasks?: Resolver<Array<ResolversTypes['Task']>, ParentType, ContextType, Partial<QueryTasksArgs>>;
  taxProfiles?: Resolver<Array<ResolversTypes['TaxProfile']>, ParentType, ContextType>;
  taxRegistrations?: Resolver<Array<ResolversTypes['TaxRegistration']>, ParentType, ContextType, Partial<QueryTaxRegistrationsArgs>>;
  taxRulePacks?: Resolver<Array<ResolversTypes['TaxRulePack']>, ParentType, ContextType, Partial<QueryTaxRulePacksArgs>>;
  team?: Resolver<Array<ResolversTypes['TeamMember']>, ParentType, ContextType, Partial<QueryTeamArgs>>;
  unreadCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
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

export type Resolvers<ContextType = Context> = ResolversObject<{
  AccountingPeriod?: AccountingPeriodResolvers<ContextType>;
  ApprovalAction?: ApprovalActionResolvers<ContextType>;
  ApprovalAssignee?: ApprovalAssigneeResolvers<ContextType>;
  ApprovalRequest?: ApprovalRequestResolvers<ContextType>;
  ApprovalStep?: ApprovalStepResolvers<ContextType>;
  ApprovalWorkflow?: ApprovalWorkflowResolvers<ContextType>;
  AuditEntry?: AuditEntryResolvers<ContextType>;
  AuthPayload?: AuthPayloadResolvers<ContextType>;
  Branch?: BranchResolvers<ContextType>;
  BudgetChange?: BudgetChangeResolvers<ContextType>;
  BudgetLine?: BudgetLineResolvers<ContextType>;
  BudgetSummary?: BudgetSummaryResolvers<ContextType>;
  Client?: ClientResolvers<ContextType>;
  Company?: CompanyResolvers<ContextType>;
  CompanyDetail?: CompanyDetailResolvers<ContextType>;
  CompanyOverview?: CompanyOverviewResolvers<ContextType>;
  CompanySummary?: CompanySummaryResolvers<ContextType>;
  CostCenter?: CostCenterResolvers<ContextType>;
  Currency?: CurrencyResolvers<ContextType>;
  Department?: DepartmentResolvers<ContextType>;
  DeviceSession?: DeviceSessionResolvers<ContextType>;
  Document?: DocumentResolvers<ContextType>;
  DocumentVersion?: DocumentVersionResolvers<ContextType>;
  ExchangeRate?: ExchangeRateResolvers<ContextType>;
  Expense?: ExpenseResolvers<ContextType>;
  FiscalYear?: FiscalYearResolvers<ContextType>;
  IamPermission?: IamPermissionResolvers<ContextType>;
  IamRole?: IamRoleResolvers<ContextType>;
  IamRoleAssignment?: IamRoleAssignmentResolvers<ContextType>;
  InvitationResult?: InvitationResultResolvers<ContextType>;
  InvitationRow?: InvitationRowResolvers<ContextType>;
  LegalEntity?: LegalEntityResolvers<ContextType>;
  Media?: MediaResolvers<ContextType>;
  MfaSetupPayload?: MfaSetupPayloadResolvers<ContextType>;
  Mutation?: MutationResolvers<ContextType>;
  Notification?: NotificationResolvers<ContextType>;
  NotificationPage?: NotificationPageResolvers<ContextType>;
  NotificationSetting?: NotificationSettingResolvers<ContextType>;
  PlatformOverview?: PlatformOverviewResolvers<ContextType>;
  ProgressReport?: ProgressReportResolvers<ContextType>;
  Project?: ProjectResolvers<ContextType>;
  ProjectMember?: ProjectMemberResolvers<ContextType>;
  ProjectRef?: ProjectRefResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  QueueReport?: QueueReportResolvers<ContextType>;
  RequestResetResult?: RequestResetResultResolvers<ContextType>;
  Sequence?: SequenceResolvers<ContextType>;
  Stage?: StageResolvers<ContextType>;
  SuperAuthPayload?: SuperAuthPayloadResolvers<ContextType>;
  SuperLoginStep?: SuperLoginStepResolvers<ContextType>;
  Task?: TaskResolvers<ContextType>;
  TaxCodeVersion?: TaxCodeVersionResolvers<ContextType>;
  TaxProfile?: TaxProfileResolvers<ContextType>;
  TaxRegistration?: TaxRegistrationResolvers<ContextType>;
  TaxRulePack?: TaxRulePackResolvers<ContextType>;
  TeamMember?: TeamMemberResolvers<ContextType>;
  User?: UserResolvers<ContextType>;
}>;

