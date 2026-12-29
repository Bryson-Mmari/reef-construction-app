export const typeDefs = `#graphql
  enum Role {
    OWNER
    ENGINEER
    SUPERVISOR
    ACCOUNTANT
    WORKER
    CLIENT
  }

  enum ProjectType {
    HOUSE
    ROAD
    COMMERCIAL
    OTHER
  }

  enum ProjectPhase {
    PLANNING
    SIGNING
    CONSTRUCTION
    HANDOVER
    COMPLETED
  }

  enum ClientType {
    PERSON
    COMPANY
  }

  enum PartnerType {
    CUSTOMER
    SUPPLIER
    SUBCONTRACTOR
    CONSULTANT
  }

  enum DocumentCategory {
    BLUEPRINT
    MEASUREMENT
    QUOTATION
    BUDGET
    CONTRACT
    PERMIT
    OTHER
  }

  enum DocumentStatus {
    DRAFT
    SENT
    SIGNED
    REJECTED
  }

  enum WorkStatus {
    NOT_STARTED
    IN_PROGRESS
    DONE
    DELAYED
  }

  enum ReportStatus {
    PENDING_REVIEW
    APPROVED
    REJECTED
  }

  enum MediaType {
    PHOTO
    VIDEO
    FILE
  }

  enum LocationFlag {
    OUTSIDE_RADIUS
    MOCK_LOCATION
    POOR_ACCURACY
    OLD_CAPTURE
    CLOCK_MISMATCH
    NO_LOCATION
  }

  enum NotificationType {
    TASK_ASSIGNED
    REPORT_SUBMITTED
    REPORT_UNVERIFIED
    REPORT_REVIEWED
    DOCUMENT_SENT
    DOCUMENT_SIGNED
    DOCUMENT_REJECTED
    PHASE_CHANGED
    TASK_OVERDUE
    INVITE_ACCEPTED
    BUDGET_EXCEEDED
    COMMENT_MENTION
    HSE_INCIDENT_REPORTED
    COMPLIANCE_EVIDENCE_EXPIRING
  }

  type CompanyOverview {
    activeProjects: Int!
    pendingReviews: Int!
    unverifiedReports: Int!
    overdueTasks: Int!
    reportsThisWeek: Int!
  }

  type ReportReconciliation {
    trialBalanceDifference: String!
    inventoryGlValue: String!
    inventoryVariance: String!
    trialBalanceBalanced: Boolean!
    inventoryBalanced: Boolean!
  }

  type ExecutiveDashboard {
    asOf: String!
    from: String!
    to: String!
    currency: String!
    activeProjects: Int!
    revenue: String!
    expenses: String!
    netProfit: String!
    cashPosition: String!
    receivables: String!
    payables: String!
    inventoryValue: String!
    openIncidents: Int!
    openNcrs: Int!
    reconciliation: ReportReconciliation!
    portfolio: [ProjectPortfolioRow!]!
  }

  type ProjectPortfolioRow {
    projectId: ID!
    name: String!
    phase: ProjectPhase!
    progressPercent: Float!
    contractValue: String!
    certifiedRevenue: String!
    cost: String!
    profit: String!
    marginPct: Float!
    budget: String!
    health: String!
  }

  type SyncChange {
    sequence: String!
    entityType: String!
    entityId: ID!
    operation: String!
    projectId: ID
    payload: String
  }

  type SyncDelta {
    changes: [SyncChange!]!
    nextSequence: String!
    hasMore: Boolean!
  }

  type SyncDeviceStatus {
    deviceId: String!
    deviceName: String
    appVersion: String
    userName: String!
    lastSeenAt: String!
    lastSequence: String!
  }

  enum ReportTemplate { EXECUTIVE_DASHBOARD TRIAL_BALANCE INCOME_STATEMENT AR_AGING AP_AGING }
  enum ReportFrequency { DAILY WEEKLY MONTHLY }
  enum ReportDeliveryStatus { SENT FAILED }

  type ReportDelivery {
    id: ID!
    status: ReportDeliveryStatus!
    recipients: [String!]!
    error: String
    deliveredAt: String!
  }

  type ReportSchedule {
    id: ID!
    name: String!
    template: ReportTemplate!
    recipients: [String!]!
    filters: String!
    frequency: ReportFrequency!
    format: String!
    language: String!
    active: Boolean!
    nextRunAt: String!
    lastRunAt: String
    createdAt: String!
    deliveries: [ReportDelivery!]!
  }

  input ReportScheduleInput {
    name: String!
    template: ReportTemplate!
    recipients: [String!]!
    filters: String
    frequency: ReportFrequency!
    language: String
  }

  type QueueReport {
    id: ID!
    projectId: ID!
    projectName: String!
    taskTitle: String!
    authorName: String!
    capturedAt: String!
    receivedAt: String!
    locationVerified: Boolean!
    flags: [LocationFlag!]!
    distanceFromSite: Float
    photoCount: Int!
    status: ReportStatus!
  }

  type Query {
    health: String!
    me: User
    companyOverview: CompanyOverview!
    executiveDashboard(from: String, to: String, asOf: String): ExecutiveDashboard!
    reportSchedules: [ReportSchedule!]!
    syncPull(after: String, deviceId: String!, deviceName: String, appVersion: String, take: Int): SyncDelta!
    mobileSyncDevices: [SyncDeviceStatus!]!
    projects(skip: Int, take: Int): [Project!]!
    project(id: ID!): Project
    tasks(skip: Int, take: Int): [Task!]!
    stages(projectId: ID!): [Stage!]!
    myTasks(status: WorkStatus, skip: Int, take: Int): [Task!]!
    task(id: ID!): Task
    reports(projectId: ID!, status: ReportStatus, onlyUnverified: Boolean, skip: Int, take: Int): [ProgressReport!]!
    report(id: ID!): ProgressReport
    reviewQueue(projectId: ID, onlyUnverified: Boolean, skip: Int, take: Int): [QueueReport!]!
    clients(
      search: String
      partnerType: PartnerType
      skip: Int
      take: Int
    ): [Client!]!
    client(id: ID!): Client
    team(skip: Int, take: Int): [TeamMember!]!
    invitations(skip: Int, take: Int): [InvitationRow!]!
    budgetSummary(projectId: ID!): BudgetSummary!
    budgetChanges(projectId: ID!, take: Int): [BudgetChange!]!
    expenses(projectId: ID!, skip: Int, take: Int): [Expense!]!
    documents(projectId: ID!, category: DocumentCategory, includeOld: Boolean, skip: Int, take: Int): [Document!]!
    documentVersions(projectId: ID!, category: DocumentCategory!, title: String!): [DocumentVersion!]!
    mySessions: [DeviceSession!]!
    notifications(unreadOnly: Boolean, skip: Int, take: Int): NotificationPage!
    unreadCount: Int!
    notificationSettings: [NotificationSetting!]!
  }

  type User {
    id: ID!
    companyId: ID!
    firstName: String!
    lastName: String!
    phone: String
    email: String
    role: Role!
    isActive: Boolean!
    mfaEnabled: Boolean!
    emailVerified: Boolean!
    companyWideAccess: Boolean!
  }

  type Company {
    id: ID!
    name: String!
    isActive: Boolean!
  }

  type Client {
    id: ID!
    companyId: ID!
    type: ClientType!
    partnerType: PartnerType!
    name: String!
    phone: String
    email: String
    address: String
    projectCount: Int!
  }

  type Project {
    id: ID!
    companyId: ID!
    clientId: ID!
    name: String!
    type: ProjectType!
    phase: ProjectPhase!
    description: String
    client: Client!
    branch: Branch
    department: Department
    siteLat: Float!
    siteLng: Float!
    siteRadiusM: Int!
    totalBudget: String
    spentTotal: String
    startDate: String
    endDate: String
    signedAt: String
    members: [ProjectMember!]!
    progressPercent: Int!
    createdAt: String!
  }

  type ProjectMember {
    id: ID!
    role: Role!
    user: User!
  }

  type BudgetLine {
    id: ID!
    category: String!
    description: String
    plannedAmount: String!
    spentAmount: String!
    remaining: String!
    stageId: ID
    costCodeId: ID
  }

  type BudgetChange {
    id: ID!
    budgetLineId: ID!
    category: String!
    oldAmount: String!
    newAmount: String!
    reason: String!
    changedByName: String!
    createdAt: String!
  }

  type BudgetSummary {
    totalBudget: String!
    totalPlanned: String!
    totalSpent: String!
    unallocated: String!
    lines: [BudgetLine!]!
  }

  type Document {
    id: ID!
    category: DocumentCategory!
    title: String!
    version: Int!
    fileUrl: String!
    status: DocumentStatus!
    isCurrent: Boolean!
    signedAt: String
    signedByName: String
    signedNote: String
    createdAt: String!
  }

  type DocumentVersion {
    id: ID!
    version: Int!
    status: DocumentStatus!
    fileUrl: String!
    isCurrent: Boolean!
    uploadedByName: String!
    signedAt: String
    createdAt: String!
    approvals: [DocumentApproval!]!
    signatures: [DocumentSignature!]!
  }

  type DocumentApproval {
    id: ID!
    decision: String!
    note: String
    decidedAt: String!
    approver: User
  }

  type DocumentSignature {
    id: ID!
    method: String!
    hashSha256: String!
    signedAt: String!
    signer: User
  }

  type Stage {
    id: ID!
    projectId: ID!
    name: String!
    position: Int!
    status: WorkStatus!
    startDate: String
    endDate: String
    taskCount: Int!
    doneCount: Int!
    tasks: [Task!]!
  }

  type Task {
    id: ID!
    companyId: ID!
    projectId: ID!
    stageId: ID!
    assigneeId: ID
    title: String!
    description: String
    status: WorkStatus!
    priority: Int!
    dueDate: String
    progressPercent: Int!
    assignee: User
    reportCount: Int!
    createdAt: String!
  }

  type Media {
    id: ID!
    type: MediaType!
    fileKey: String!
    capturedAt: String!
    lat: Float
    lng: Float
  }

  type ProgressReport {
    id: ID!
    taskId: ID!
    projectId: ID!
    author: User!
    notes: String
    capturedAt: String!
    receivedAt: String!
    captureLat: Float
    captureLng: Float
    accuracyM: Float
    distanceFromSite: Float
    locationVerified: Boolean!
    flags: [LocationFlag!]!
    status: ReportStatus!
    reviewNote: String
    reviewedAt: String
    progressPercent: Int
    media: [Media!]!
  }

  type Expense {
    id: ID!
    companyId: ID!
    projectId: ID!
    budgetLineId: ID
    amount: String!
    description: String!
    receiptUrl: String
    spentOn: String!
    recordedById: ID!
    createdAt: String!
  }

  type AuthPayload {
    token: String!
    refreshToken: String!
    user: User!
  }

  type DeviceSession {
    id: ID!
    deviceName: String
    lastUsedAt: String
    createdAt: String!
  }

  type Notification {
    id: ID!
    type: NotificationType!
    title: String!
    body: String!
    projectId: ID
    targetType: String
    targetId: String
    readAt: String
    createdAt: String!
  }

  type NotificationPage {
    items: [Notification!]!
    unreadCount: Int!
  }

  type NotificationSetting {
    type: NotificationType!
    push: Boolean!
  }

  type PlatformOverview {
    totalCompanies: Int!
    activeCompanies: Int!
    totalUsers: Int!
    totalProjects: Int!
    activeProjects: Int!
    reportsToday: Int!
    newCompaniesThisMonth: Int!
    recentActivity: [AuditEntry!]!
  }

  type CompanySummary {
    id: ID!
    name: String!
    isActive: Boolean!
    userCount: Int!
    projectCount: Int!
    lastActivityAt: String
  }

  type CompanyDetail {
    id: ID!
    name: String!
    isActive: Boolean!
    users: [User!]!
    projects: [Project!]!
    sessionId: ID!
    sessionExpiresAt: String!
  }

  type AuditEntry {
    id: ID!
    action: String!
    companyId: ID
    companyName: String
    superAdminName: String!
    targetType: String
    targetId: String
    details: String
    ipAddress: String
    createdAt: String!
  }

  type RequestResetResult {
    sent: Boolean!
    message: String!
  }

  type MfaSetupPayload {
    secret: String!
    otpauthUrl: String!
  }

  type SuperAuthPayload {
    token: String!
    firstName: String!
    lastName: String!
    expiresAt: String!
  }

  type SuperLoginStep {
    loginId: ID!
    message: String!
  }

  input DeviceInput {
    deviceId: String!
    deviceName: String
  }

  type InvitationResult {
    id: ID!
    code: String!
    role: Role!
    expiresAt: String!
  }

  type ProjectRef {
    id: ID!
    name: String!
  }

  type TeamMember {
    id: ID!
    fullName: String!
    role: Role!
    phone: String
    email: String
    isActive: Boolean!
    companyWideAccess: Boolean!
    projects: [ProjectRef!]!
  }

  type InvitationRow {
    id: ID!
    role: Role!
    status: String!
    maxUses: Int!
    usedCount: Int!
    expiresAt: String!
    createdAt: String!
    projectName: String
    clientName: String
  }

  input RegisterCompanyInput {
    companyName: String!
    firstName: String!
    lastName: String!
    phone: String!
    email: String
    password: String!
  }

  input JoinWithCodeInput {
    code: String!
    firstName: String!
    lastName: String!
    phone: String
    email: String
    password: String
    googleIdToken: String
    device: DeviceInput!
  }

  input CreateInvitationInput {
    role: Role!
    projectId: ID
    clientId: ID
    maxUses: Int
    daysValid: Int
  }

  input ClientInput {
    type: ClientType!
    partnerType: PartnerType
    name: String!
    phone: String
    email: String
    address: String
  }

  input ProjectInput {
    clientId: ID!
    branchId: ID
    departmentId: ID
    name: String!
    type: ProjectType!
    description: String
    siteLat: Float!
    siteLng: Float!
    siteRadiusM: Int
    totalBudget: String!
    startDate: String
    endDate: String
  }

  input ProjectUpdateInput {
    branchId: ID
    departmentId: ID
    name: String!
    type: ProjectType!
    description: String
    siteLat: Float!
    siteLng: Float!
    siteRadiusM: Int
    totalBudget: String!
    startDate: String
    endDate: String
  }

  input BudgetLineInput {
    projectId: ID!
    stageId: ID
    costCodeId: ID
    category: String!
    description: String
    plannedAmount: String!
  }

  input ExpenseInput {
    projectId: ID!
    budgetLineId: ID
    amount: String!
    description: String!
    receiptUrl: String
    spentOn: String!
  }

  input DocumentInput {
    projectId: ID!
    category: DocumentCategory!
    title: String!
    fileUrl: String!
  }

  input StageInput {
    projectId: ID!
    name: String!
    position: Int
    startDate: String
    endDate: String
  }

  input TaskInput {
    stageId: ID!
    title: String!
    description: String
    assigneeId: ID
    priority: Int
    dueDate: String
  }

  input MediaInput {
    type: MediaType!
    fileKey: String!
    capturedAt: String!
    lat: Float
    lng: Float
  }

  input ReportInput {
    clientReportId: String!
    taskId: ID!
    notes: String
    capturedAt: String!
    lat: Float
    lng: Float
    accuracyM: Float
    mockLocation: Boolean
    progressPercent: Int
    media: [MediaInput!]!
  }

  type Mutation {
    registerCompany(input: RegisterCompanyInput!, device: DeviceInput!): AuthPayload!
    login(phone: String!, password: String!, device: DeviceInput!, mfaCode: String): AuthPayload!
    loginWithGoogle(idToken: String!, device: DeviceInput!): AuthPayload!
    createInvitation(input: CreateInvitationInput!): InvitationResult!
    cancelInvitation(id: ID!): Boolean!
    joinWithCode(input: JoinWithCodeInput!): AuthPayload!
    acceptInvitation(code: String!): User!
    unlinkClientUser(userId: ID!, clientId: ID!): Boolean!
    setCompanyWideAccess(userId: ID!, enabled: Boolean!): User!
    setUserActive(userId: ID!, active: Boolean!): Boolean!
    createClient(input: ClientInput!): Client!
    updateClient(id: ID!, input: ClientInput!): Client!
    createProject(input: ProjectInput!): Project!
    updateProject(id: ID!, input: ProjectUpdateInput!): Project!
    changeProjectPhase(id: ID!, phase: ProjectPhase!): Project!
    addProjectMember(projectId: ID!, userId: ID!): ProjectMember!
    removeProjectMember(projectId: ID!, userId: ID!): Boolean!
    createBudgetLine(input: BudgetLineInput!): BudgetLine!
    changeBudgetLine(id: ID!, newAmount: String!, reason: String!): BudgetLine!
    addExpense(input: ExpenseInput!): Expense!
    uploadDocument(input: DocumentInput!): Document!
    uploadDocumentVersion(documentId: ID!, fileUrl: String!): Document!
    approveDocumentVersion(versionId: ID!, approve: Boolean!, note: String): DocumentVersion!
    signDocumentVersion(versionId: ID!, note: String): DocumentVersion!
    changeDocumentStatus(id: ID!, status: DocumentStatus!, note: String): Document!
    saveReportAsDocument(projectId: ID!, from: String, to: String): Document!
    createStage(input: StageInput!): Stage!
    updateStage(id: ID!, name: String, status: WorkStatus): Stage!
    createTask(input: TaskInput!): Task!
    assignTask(id: ID!, assigneeId: ID): Task!
    updateTaskStatus(id: ID!, status: WorkStatus!): Task!
    submitReport(input: ReportInput!): ProgressReport!
    reviewReport(id: ID!, approve: Boolean!, note: String): ProgressReport!
    refreshSession(refreshToken: String, device: DeviceInput!): AuthPayload!
    logout(refreshToken: String): Boolean!
    mfaSetup: MfaSetupPayload!
    mfaEnable(code: String!): Boolean!
    mfaDisable(password: String!, code: String): Boolean!
    requestPasswordReset(identifier: String!): RequestResetResult!
    resetPassword(code: String!, newPassword: String!): Boolean!
    requestEmailVerification: Boolean!
    verifyEmail(code: String!): Boolean!
    revokeSession(id: ID!): Boolean!
    logoutAllDevices: Boolean!
    registerDevice(deviceId: String!, token: String!, platform: String!): Boolean!
    unregisterDevice(deviceId: String!): Boolean!
    markNotificationRead(id: ID!): Boolean!
    markAllNotificationsRead: Boolean!
    setNotificationSetting(type: NotificationType!, push: Boolean!): NotificationSetting!
  }

  extend type Query {
    platformOverview: PlatformOverview!
    companies(search: String, skip: Int, take: Int): [CompanySummary!]!
    companyDetail(companyId: ID!, reason: String): CompanyDetail!
    auditLogs(
      companyId: ID
      action: String
      hideRoutine: Boolean
      skip: Int
      take: Int
    ): [AuditEntry!]!
  }

  extend type Mutation {
    superLogin(email: String!, password: String!): SuperLoginStep!
    superVerifyCode(loginId: ID!, code: String!): SuperAuthPayload!
    superLogout: Boolean!
    setCompanyActive(
      companyId: ID!
      sessionId: ID!
      active: Boolean!
      reason: String!
    ): Company!
    endSupportSession(sessionId: ID!): Boolean!
  }

  # ---------- Organization structure ----------

  type LegalEntity {
    id: ID!
    name: String!
    code: String!
    tin: String
    vrn: String
    currency: String!
    isActive: Boolean!
    createdAt: String!
  }

  type Branch {
    id: ID!
    name: String!
    code: String!
    address: String
    phone: String
    isActive: Boolean!
    legalEntity: LegalEntity!
    createdAt: String!
  }

  type Department {
    id: ID!
    name: String!
    code: String!
    isActive: Boolean!
    branch: Branch
    parent: Department
    createdAt: String!
  }

  type CostCenter {
    id: ID!
    name: String!
    code: String!
    isActive: Boolean!
    branch: Branch
    department: Department
    createdAt: String!
  }

  input LegalEntityInput {
    name: String!
    code: String
    tin: String
    vrn: String
    currency: String
    isActive: Boolean
  }

  input BranchInput {
    legalEntityId: ID!
    name: String!
    code: String!
    address: String
    phone: String
  }

  input BranchUpdateInput {
    name: String
    code: String
    address: String
    phone: String
    isActive: Boolean
  }

  input DepartmentInput {
    branchId: ID
    parentId: ID
    name: String!
    code: String!
  }

  input DepartmentUpdateInput {
    branchId: ID
    parentId: ID
    name: String
    code: String
    isActive: Boolean
  }

  input CostCenterInput {
    branchId: ID
    departmentId: ID
    name: String!
    code: String!
  }

  input CostCenterUpdateInput {
    branchId: ID
    departmentId: ID
    name: String
    code: String
    isActive: Boolean
  }

  extend type Query {
    legalEntities(skip: Int, take: Int): [LegalEntity!]!
    branches(skip: Int, take: Int): [Branch!]!
    departments(skip: Int, take: Int): [Department!]!
    costCenters(skip: Int, take: Int): [CostCenter!]!
  }

  extend type Mutation {
    updateLegalEntity(id: ID!, input: LegalEntityInput!): LegalEntity!
    createBranch(input: BranchInput!): Branch!
    updateBranch(id: ID!, input: BranchUpdateInput!): Branch!
    createDepartment(input: DepartmentInput!): Department!
    updateDepartment(id: ID!, input: DepartmentUpdateInput!): Department!
    createCostCenter(input: CostCenterInput!): CostCenter!
    updateCostCenter(id: ID!, input: CostCenterUpdateInput!): CostCenter!
  }

  # ---------- Approval engine ----------

  enum ApprovalMode {
    ANY
    ALL
  }

  enum ApprovalStatus {
    PENDING
    APPROVED
    REJECTED
    CANCELLED
  }

  enum ApprovalDecision {
    APPROVE
    REJECT
    DELEGATE
  }

  enum ApprovalAssigneeStatus {
    PENDING
    APPROVED
    REJECTED
    DELEGATED
    SKIPPED
  }

  type ApprovalStep {
    id: ID!
    position: Int!
    role: Role!
    minAmount: String
    maxAmount: String
    approvalMode: ApprovalMode!
    dueAfterHours: Int
    escalateToRole: Role
  }

  type ApprovalWorkflow {
    id: ID!
    code: String!
    name: String!
    entityType: String!
    version: Int!
    isActive: Boolean!
    steps: [ApprovalStep!]!
    createdAt: String!
  }

  type ApprovalAction {
    id: ID!
    stepPosition: Int!
    actor: User!
    decision: ApprovalDecision!
    note: String
    delegatedFrom: User
    createdAt: String!
  }

  type ApprovalAssignee {
    id: ID!
    stepPosition: Int!
    user: User!
    status: ApprovalAssigneeStatus!
  }

  type ApprovalRequest {
    id: ID!
    workflow: ApprovalWorkflow!
    entityType: String!
    entityId: ID!
    amount: String!
    currency: String!
    payload: String
    status: ApprovalStatus!
    requestedBy: User!
    currentStep: Int!
    dueAt: String
    escalatedAt: String
    decidedAt: String
    createdAt: String!
    actions: [ApprovalAction!]!
    assignees: [ApprovalAssignee!]!
  }

  input ApprovalStepInput {
    position: Int!
    role: Role!
    minAmount: String
    maxAmount: String
    approvalMode: ApprovalMode
    dueAfterHours: Int
    escalateToRole: Role
  }

  input ApprovalWorkflowInput {
    code: String!
    name: String!
    entityType: String!
    steps: [ApprovalStepInput!]!
  }

  input SubmitApprovalInput {
    workflowCode: String
    entityType: String!
    entityId: ID!
    amount: String
    currency: String
    payload: String
  }

  input DecideApprovalInput {
    requestId: ID!
    approve: Boolean!
    note: String
  }

  input DelegateApprovalInput {
    requestId: ID!
    toUserId: ID!
    note: String
  }

  extend type Query {
    approvalWorkflows: [ApprovalWorkflow!]!
    approvalRequests(status: ApprovalStatus, mine: Boolean, skip: Int, take: Int): [ApprovalRequest!]!
    approvalRequest(id: ID!): ApprovalRequest
    myApprovalTasks: [ApprovalRequest!]!
  }

  extend type Mutation {
    createApprovalWorkflow(input: ApprovalWorkflowInput!): ApprovalWorkflow!
    updateApprovalWorkflow(id: ID!, input: ApprovalWorkflowInput!): ApprovalWorkflow!
    submitForApproval(input: SubmitApprovalInput!): ApprovalRequest!
    decideApproval(input: DecideApprovalInput!): ApprovalRequest!
    delegateApproval(input: DelegateApprovalInput!): ApprovalRequest!
    cancelApproval(requestId: ID!): ApprovalRequest!
  }

  # ---------- Identity and access ----------

  enum IamScopeType {
    COMPANY
    BRANCH
    DEPARTMENT
    PROJECT
  }

  type IamPermission {
    id: ID!
    action: String!
    subject: String!
  }

  type IamRole {
    id: ID!
    code: String!
    name: String!
    description: String
    isSystem: Boolean!
    permissions: [IamPermission!]!
  }

  type IamRoleAssignment {
    id: ID!
    user: User!
    role: IamRole!
    scopeType: IamScopeType!
    scopeId: ID!
    maxApprovalAmount: String
    currency: String
    startsAt: String
    endsAt: String
    createdAt: String!
  }

  input IamRoleInput {
    code: String!
    name: String!
    description: String
  }

  input IamPermissionInput {
    action: String!
    subject: String!
  }

  input SetRolePermissionsInput {
    roleId: ID!
    permissions: [IamPermissionInput!]!
  }

  input AssignRoleInput {
    userId: ID!
    roleId: ID!
    scopeType: IamScopeType!
    scopeId: ID!
    maxApprovalAmount: String
    currency: String
    startsAt: String
    endsAt: String
  }

  extend type Query {
    iamRoles(skip: Int, take: Int): [IamRole!]!
    roleAssignments(userId: ID, skip: Int, take: Int): [IamRoleAssignment!]!
  }

  extend type Mutation {
    createIamRole(input: IamRoleInput!): IamRole!
    setRolePermissions(input: SetRolePermissionsInput!): IamRole!
    assignRole(input: AssignRoleInput!): IamRoleAssignment!
    revokeRole(id: ID!): Boolean!
  }

  # ---------- Finance foundation ----------

  enum AccountingPeriodStatus {
    OPEN
    CLOSED
    LOCKED
  }

  type Currency {
    id: ID!
    code: String!
    name: String!
    symbol: String
    decimals: Int!
    isBase: Boolean!
    isActive: Boolean!
  }

  type ExchangeRate {
    id: ID!
    from: Currency!
    to: Currency!
    rate: String!
    effectiveDate: String!
    source: String
    createdAt: String!
  }

  type AccountingPeriod {
    id: ID!
    number: Int!
    startDate: String!
    endDate: String!
    status: AccountingPeriodStatus!
  }

  type FiscalYear {
    id: ID!
    name: String!
    startDate: String!
    endDate: String!
    periods: [AccountingPeriod!]!
    createdAt: String!
  }

  type Sequence {
    id: ID!
    key: String!
    year: Int!
    prefix: String!
    padding: Int!
    nextNumber: Int!
  }

  input CurrencyInput {
    code: String!
    name: String!
    symbol: String
    decimals: Int
  }

  input CurrencyUpdateInput {
    name: String
    symbol: String
    decimals: Int
    isActive: Boolean
  }

  input ExchangeRateInput {
    fromCurrencyId: ID!
    toCurrencyId: ID!
    rate: String!
    effectiveDate: String!
    source: String
  }

  input FiscalYearInput {
    name: String!
    startDate: String!
    endDate: String!
    periodCount: Int
  }

  input SequenceInput {
    key: String!
    year: Int
    prefix: String!
    padding: Int
  }

  input SequenceUpdateInput {
    prefix: String
    padding: Int
  }

  extend type Query {
    currencies: [Currency!]!
    exchangeRates(currencyId: ID): [ExchangeRate!]!
    fiscalYears: [FiscalYear!]!
    accountingPeriods(fiscalYearId: ID): [AccountingPeriod!]!
    sequences: [Sequence!]!
  }

  extend type Mutation {
    createCurrency(input: CurrencyInput!): Currency!
    updateCurrency(id: ID!, input: CurrencyUpdateInput!): Currency!
    setBaseCurrency(id: ID!): Currency!
    addExchangeRate(input: ExchangeRateInput!): ExchangeRate!
    createFiscalYear(input: FiscalYearInput!): FiscalYear!
    setPeriodStatus(id: ID!, status: AccountingPeriodStatus!): AccountingPeriod!
    createSequence(input: SequenceInput!): Sequence!
    updateSequence(id: ID!, input: SequenceUpdateInput!): Sequence!
  }

  # ---------- Tax governance ----------

  enum TaxRulePackStatus {
    DRAFT
    IN_REVIEW
    PUBLISHED
    RETIRED
  }

  enum TaxCodeCategory {
    VAT_OUTPUT
    VAT_INPUT
    WHT
    PAYROLL
    OTHER
  }

  type TaxRulePack {
    id: ID!
    jurisdiction: String!
    code: String!
    name: String!
    version: Int!
    reviewStatus: TaxRulePackStatus!
    effectiveFrom: String!
    effectiveTo: String
    publishedAt: String
    sourceLegislation: String
    sourceUrl: String
  }

  type TaxCodeVersion {
    id: ID!
    code: String!
    name: String!
    category: TaxCodeCategory!
    rate: String!
    effectiveFrom: String!
    effectiveTo: String
    legalReference: String
    pack: TaxRulePack!
  }

  type TaxProfile {
    id: ID!
    jurisdiction: String!
    taxpayerType: String
    vatRegistered: Boolean!
    elections: String
    legalEntity: LegalEntity!
    pack: TaxRulePack
    registrations: [TaxRegistration!]!
    effectiveFrom: String!
  }

  type TaxRegistration {
    id: ID!
    kind: String!
    number: String!
    effectiveFrom: String
    effectiveTo: String
    isPrimary: Boolean!
  }

  input TaxRulePackInput {
    jurisdiction: String!
    code: String!
    name: String!
    effectiveFrom: String!
    effectiveTo: String
    sourceLegislation: String
    sourceUrl: String
  }

  input TaxCodeVersionInput {
    packId: ID!
    code: String!
    name: String!
    category: TaxCodeCategory!
    rate: String!
    effectiveFrom: String!
    effectiveTo: String
    legalReference: String
    amendmentNote: String
  }

  input TaxProfileInput {
    legalEntityId: ID!
    jurisdiction: String!
    packId: ID
    taxpayerType: String
    vatRegistered: Boolean
    elections: String
    effectiveFrom: String!
  }

  input TaxRegistrationInput {
    legalEntityId: ID!
    kind: String!
    number: String!
    effectiveFrom: String
    effectiveTo: String
    isPrimary: Boolean
  }

  extend type Query {
    taxRulePacks(jurisdiction: String): [TaxRulePack!]!
    applicableTaxCodes(jurisdiction: String!, onDate: String!): [TaxCodeVersion!]!
    taxProfiles: [TaxProfile!]!
    taxRegistrations(legalEntityId: ID): [TaxRegistration!]!
  }

  extend type Mutation {
    createTaxRulePack(input: TaxRulePackInput!): TaxRulePack!
    publishTaxRulePack(id: ID!): TaxRulePack!
    addTaxCodeVersion(input: TaxCodeVersionInput!): TaxCodeVersion!
    upsertTaxProfile(input: TaxProfileInput!): TaxProfile!
    addTaxRegistration(input: TaxRegistrationInput!): TaxRegistration!
    removeTaxRegistration(id: ID!): Boolean!
  }

  # ---------- General ledger ----------

  enum AccountType {
    ASSET
    LIABILITY
    EQUITY
    REVENUE
    EXPENSE
  }

  enum NormalBalance {
    DEBIT
    CREDIT
  }

  enum JournalStatus {
    DRAFT
    POSTED
    REVERSED
  }

  type Account {
    id: ID!
    code: String!
    name: String!
    type: AccountType!
    normalBalance: NormalBalance!
    isControl: Boolean!
    isActive: Boolean!
    parent: Account
  }

  type JournalLine {
    id: ID!
    entry: JournalEntry!
    account: Account!
    debit: String!
    credit: String!
    amountCurrency: String
    description: String
    project: Project
  }

  type JournalEntry {
    id: ID!
    number: String!
    date: String!
    description: String
    status: JournalStatus!
    sourceType: String
    sourceId: String
    exchangeRate: String!
    totalDebit: String!
    totalCredit: String!
    postedAt: String
    createdAt: String!
    project: Project
    lines: [JournalLine!]!
  }

  input AccountInput {
    code: String!
    name: String!
    type: AccountType!
    normalBalance: NormalBalance
    parentId: ID
    isControl: Boolean
    legalEntityId: ID
  }

  input AccountUpdateInput {
    name: String
    parentId: ID
    isControl: Boolean
    isActive: Boolean
  }

  input JournalLineInput {
    accountId: ID!
    projectId: ID
    debit: String
    credit: String
    description: String
  }

  input PostJournalEntryInput {
    date: String!
    description: String
    legalEntityId: ID
    currencyId: ID
    exchangeRate: String
    projectId: ID
    sourceType: String
    sourceId: ID
    lines: [JournalLineInput!]!
  }

  type TrialBalanceRow {
    account: Account!
    debit: String!
    credit: String!
    net: String!
  }

  type TrialBalance {
    rows: [TrialBalanceRow!]!
    totalDebit: String!
    totalCredit: String!
  }

  type StatementRow {
    account: Account!
    amount: String!
  }

  type StatementSection {
    title: String!
    rows: [StatementRow!]!
    total: String!
  }

  type IncomeStatement {
    from: String!
    to: String!
    revenue: StatementSection!
    expenses: StatementSection!
    grossProfit: String!
    netProfit: String!
  }

  type BalanceSheet {
    asOf: String!
    assets: StatementSection!
    liabilities: StatementSection!
    equity: StatementSection!
    profitForPeriod: String!
    totalAssets: String!
    totalLiabilitiesAndEquity: String!
    balanced: Boolean!
  }

  type ProjectProfitability {
    project: Project!
    revenue: String!
    cost: String!
    profit: String!
    marginPct: String!
  }

  type AgingRow {
    party: Client!
    current: String!
    days1_30: String!
    days31_60: String!
    days61_90: String!
    over90: String!
    total: String!
  }

  type AgingReport {
    asOf: String!
    rows: [AgingRow!]!
    total: String!
  }

  type TaxSummary {
    from: String!
    to: String!
    outputVat: String!
    inputVat: String!
    netPayable: String!
  }

  type CashFlowRow {
    label: String!
    amount: String!
  }

  type CashFlowSection {
    title: String!
    rows: [CashFlowRow!]!
    total: String!
  }

  type CashFlowStatement {
    from: String!
    to: String!
    operating: CashFlowSection!
    investing: CashFlowSection!
    financing: CashFlowSection!
    netChange: String!
  }

  extend type Query {
    accounts(skip: Int, take: Int): [Account!]!
    journalEntries(periodId: ID, projectId: ID, skip: Int, take: Int): [JournalEntry!]!
    journalEntry(id: ID!): JournalEntry
    trialBalance(asOf: String): TrialBalance!
    incomeStatement(from: String, to: String): IncomeStatement!
    balanceSheet(asOf: String): BalanceSheet!
    projectProfitability(projectId: ID!, from: String, to: String): ProjectProfitability!
    arAging(asOf: String): AgingReport!
    apAging(asOf: String): AgingReport!
    taxSummary(from: String, to: String): TaxSummary!
    cashFlow(from: String, to: String): CashFlowStatement!
  }

  extend type Mutation {
    logReportExport(template: String!, filters: String): Boolean!
    scheduleReport(input: ReportScheduleInput!): ReportSchedule!
    cancelReportSchedule(id: ID!): Boolean!
    acknowledgeSync(deviceId: String!, sequence: String!): Boolean!
    createAccount(input: AccountInput!): Account!
    updateAccount(id: ID!, input: AccountUpdateInput!): Account!
    postJournalEntry(input: PostJournalEntryInput!): JournalEntry!
    postOpeningBalance(input: PostJournalEntryInput!): JournalEntry!
    reverseJournalEntry(id: ID!, reason: String!, date: String): JournalEntry!
  }

  # ---------- Receivables and payables ----------

  enum InvoiceStatus {
    DRAFT
    POSTED
    PARTIALLY_PAID
    PAID
    CANCELLED
  }

  enum PaymentMethod {
    CASH
    BANK
    MOBILE_MONEY
    OTHER
  }

  type CustomerInvoiceLine {
    id: ID!
    description: String!
    quantity: String!
    unitPrice: String!
    amount: String!
    account: Account!
  }

  type CustomerInvoice {
    id: ID!
    number: String!
    description: String
    invoiceDate: String!
    dueDate: String
    status: InvoiceStatus!
    subtotal: String!
    taxCodeVersionId: ID
    taxRate: String
    taxAmount: String!
    retentionAmount: String!
    advanceRecovery: String!
    total: String!
    paidAmount: String!
    createdAt: String!
    client: Client!
    project: Project
    lines: [CustomerInvoiceLine!]!
  }

  type SupplierInvoiceLine {
    id: ID!
    description: String!
    quantity: String!
    unitPrice: String!
    amount: String!
    account: Account!
  }

  type SupplierInvoice {
    id: ID!
    number: String!
    internalNumber: String!
    description: String
    invoiceDate: String!
    dueDate: String
    status: InvoiceStatus!
    subtotal: String!
    taxCodeVersionId: ID
    taxRate: String
    taxAmount: String!
    total: String!
    paidAmount: String!
    createdAt: String!
    supplier: Client!
    project: Project
    purchaseOrder: PurchaseOrder
    grn: GoodsReceivedNote
    lines: [SupplierInvoiceLine!]!
  }

  type Receipt {
    id: ID!
    number: String!
    date: String!
    amount: String!
    method: PaymentMethod!
    reference: String
    createdAt: String!
    client: Client!
    invoice: CustomerInvoice
  }

  type SupplierPayment {
    id: ID!
    number: String!
    date: String!
    amount: String!
    method: PaymentMethod!
    reference: String
    createdAt: String!
    supplier: Client!
    invoice: SupplierInvoice
  }

  input InvoiceLineInput {
    accountId: ID!
    description: String!
    quantity: String!
    unitPrice: String!
  }

  input CustomerInvoiceInput {
    clientId: ID!
    projectId: ID
    description: String
    invoiceDate: String!
    dueDate: String
    taxAmount: String
    taxCodeVersionId: ID
    retentionAmount: String
    advanceRecovery: String
    currencyId: ID
    lines: [InvoiceLineInput!]!
  }

  type SupplierInvoiceMatch {
    orderedValue: String!
    receivedValue: String!
    invoicedValue: String!
    remainingValue: String!
  }

  input SupplierInvoiceInput {
    supplierId: ID!
    projectId: ID
    purchaseOrderId: ID
    grnId: ID
    number: String!
    description: String
    invoiceDate: String!
    dueDate: String
    taxAmount: String
    taxCodeVersionId: ID
    currencyId: ID
    lines: [InvoiceLineInput!]!
  }

  input ReceiptInput {
    clientId: ID
    invoiceId: ID
    cashAccountId: ID!
    date: String!
    amount: String!
    method: PaymentMethod
    reference: String
  }

  input SupplierPaymentInput {
    supplierId: ID
    invoiceId: ID
    cashAccountId: ID!
    date: String!
    amount: String!
    method: PaymentMethod
    reference: String
  }

  extend type Query {
    customerInvoices(projectId: ID, skip: Int, take: Int): [CustomerInvoice!]!
    supplierInvoices(projectId: ID, skip: Int, take: Int): [SupplierInvoice!]!
    supplierInvoiceMatch(id: ID!): SupplierInvoiceMatch!
    receipts(skip: Int, take: Int): [Receipt!]!
    supplierPayments(skip: Int, take: Int): [SupplierPayment!]!
  }

  extend type Mutation {
    createCustomerInvoice(input: CustomerInvoiceInput!): CustomerInvoice!
    postCustomerInvoice(id: ID!): CustomerInvoice!
    recordReceipt(input: ReceiptInput!): Receipt!
    createSupplierInvoice(input: SupplierInvoiceInput!): SupplierInvoice!
    postSupplierInvoice(id: ID!): SupplierInvoice!
    paySupplier(input: SupplierPaymentInput!): SupplierPayment!
  }

  # ---------- Banking and mobile money ----------

  enum BankAccountType {
    BANK
    MOBILE_MONEY
    CASH
  }

  enum StatementLineStatus {
    UNMATCHED
    MATCHED
    IGNORED
  }

  type BankAccount {
    id: ID!
    name: String!
    type: BankAccountType!
    provider: String
    accountNo: String
    isActive: Boolean!
    createdAt: String!
    glAccount: Account!
  }

  type BankStatementLine {
    id: ID!
    statementId: ID!
    date: String!
    description: String!
    reference: String
    debit: String!
    credit: String!
    status: StatementLineStatus!
    createdAt: String!
    matchedJournalLine: JournalLine
  }

  type BankAccountSummary {
    glBalance: String!
    statementBalance: String!
    difference: String!
    matchedCount: Int!
    unmatchedCount: Int!
    lastStatementAt: String
  }

  input BankAccountInput {
    name: String!
    type: BankAccountType
    provider: String
    accountNo: String
    currencyId: ID
    glAccountId: ID!
  }

  input StatementLineInput {
    date: String!
    description: String!
    reference: String
    debit: String
    credit: String
  }

  input ImportStatementInput {
    bankAccountId: ID!
    periodStart: String
    periodEnd: String
    openingBalance: String
    closingBalance: String
    fileName: String
    lines: [StatementLineInput!]!
  }

  input MatchStatementInput {
    lineId: ID!
    journalLineId: ID!
  }

  extend type Query {
    bankAccounts: [BankAccount!]!
    bankStatementLines(
      accountId: ID!
      status: StatementLineStatus
      skip: Int
      take: Int
    ): [BankStatementLine!]!
    bankAccountSummary(accountId: ID!): BankAccountSummary!
  }

  extend type Mutation {
    createBankAccount(input: BankAccountInput!): BankAccount!
    importStatement(input: ImportStatementInput!): ID!
    matchStatementLine(input: MatchStatementInput!): BankStatementLine!
    unmatchStatementLine(lineId: ID!): BankStatementLine!
    autoMatchStatement(statementId: ID!): Int!
  }

  # ---------- Credit and debit notes ----------

  type CreditNote {
    id: ID!
    number: String!
    date: String!
    amount: String!
    taxAmount: String!
    total: String!
    reason: String!
    status: InvoiceStatus!
    client: Client!
    invoice: CustomerInvoice
    createdAt: String!
  }

  type DebitNote {
    id: ID!
    number: String!
    date: String!
    amount: String!
    taxAmount: String!
    total: String!
    reason: String!
    status: InvoiceStatus!
    supplier: Client!
    invoice: SupplierInvoice
    createdAt: String!
  }

  input CreateCreditNoteInput {
    clientId: ID!
    invoiceId: ID
    date: String!
    amount: String!
    taxAmount: String
    reason: String!
    currencyId: ID
  }

  input CreateDebitNoteInput {
    supplierId: ID!
    invoiceId: ID
    date: String!
    amount: String!
    taxAmount: String
    reason: String!
    currencyId: ID
  }

  extend type Query {
    creditNotes(skip: Int, take: Int): [CreditNote!]!
    debitNotes(skip: Int, take: Int): [DebitNote!]!
  }

  extend type Mutation {
    createCreditNote(input: CreateCreditNoteInput!): CreditNote!
    postCreditNote(id: ID!): CreditNote!
    createDebitNote(input: CreateDebitNoteInput!): DebitNote!
    postDebitNote(id: ID!): DebitNote!
  }

  # ---------- CRM ----------

  enum CrmLeadStage {
    NEW
    CONTACTED
    QUALIFIED
    CONVERTED
    LOST
  }

  enum CrmOpportunityStage {
    OPEN
    WON
    LOST
  }

  enum CrmActivityType {
    CALL
    EMAIL
    MEETING
    VISIT
  }

  type CrmLead {
    id: ID!
    name: String!
    contactName: String
    phone: String
    email: String
    source: String
    title: String
    value: String
    currencyId: ID
    stage: CrmLeadStage!
    notes: String
    nextFollowUpAt: String
    createdAt: String!
    client: Client
    owner: User
    convertedOpportunity: CrmOpportunity
  }

  type CrmOpportunity {
    id: ID!
    title: String!
    value: String
    currencyId: ID
    stage: CrmOpportunityStage!
    probability: Int!
    expectedCloseAt: String
    wonAt: String
    lostReason: String
    createdAt: String!
    client: Client
    lead: CrmLead
    owner: User
  }

  type CrmActivity {
    id: ID!
    entityType: String!
    entityId: ID!
    type: CrmActivityType!
    dueAt: String
    doneAt: String
    notes: String
    createdAt: String!
    owner: User
  }

  input LeadInput {
    name: String!
    contactName: String
    phone: String
    email: String
    source: String
    title: String
    value: String
    currencyId: ID
    branchId: ID
    notes: String
    nextFollowUpAt: String
  }

  input LeadUpdateInput {
    name: String
    contactName: String
    phone: String
    email: String
    source: String
    title: String
    value: String
    notes: String
    nextFollowUpAt: String
    stage: CrmLeadStage
  }

  input OpportunityInput {
    clientId: ID!
    title: String!
    value: String
    currencyId: ID
    probability: Int
    expectedCloseAt: String
  }

  input OpportunityStageInput {
    id: ID!
    stage: CrmOpportunityStage!
    lostReason: String
  }

  input CrmActivityInput {
    entityType: String!
    entityId: ID!
    type: CrmActivityType!
    dueAt: String
    notes: String
  }

  extend type Query {
    crmLeads(stage: CrmLeadStage, skip: Int, take: Int): [CrmLead!]!
    crmLead(id: ID!): CrmLead
    crmOpportunities(stage: CrmOpportunityStage, skip: Int, take: Int): [CrmOpportunity!]!
    crmActivities(entityType: String!, entityId: ID!): [CrmActivity!]!
  }

  extend type Mutation {
    createLead(input: LeadInput!): CrmLead!
    updateLead(id: ID!, input: LeadUpdateInput!): CrmLead!
    convertLead(id: ID!): CrmOpportunity!
    createOpportunity(input: OpportunityInput!): CrmOpportunity!
    setOpportunityStage(input: OpportunityStageInput!): CrmOpportunity!
    addCrmActivity(input: CrmActivityInput!): CrmActivity!
    completeCrmActivity(id: ID!): CrmActivity!
  }

  # ---------- Quotations ----------

  enum QuotationStatus {
    DRAFT
    SUBMITTED
    APPROVED
    SENT
    ACCEPTED
    REJECTED
  }

  type CrmQuotationLine {
    id: ID!
    description: String!
    quantity: String!
    unitPrice: String!
    amount: String!
  }

  type CrmQuotation {
    id: ID!
    number: String!
    version: Int!
    status: QuotationStatus!
    subtotal: String!
    taxAmount: String!
    total: String!
    validUntil: String
    notes: String
    approvedAt: String
    sentAt: String
    decidedAt: String
    rejectReason: String
    createdAt: String!
    client: Client!
    opportunity: CrmOpportunity
    lines: [CrmQuotationLine!]!
  }

  input QuotationLineInput {
    description: String!
    quantity: String!
    unitPrice: String!
  }

  input QuotationInput {
    clientId: ID!
    opportunityId: ID
    validUntil: String
    notes: String
    taxAmount: String
    currencyId: ID
    lines: [QuotationLineInput!]!
  }

  input QuotationDraftInput {
    validUntil: String
    notes: String
    taxAmount: String
    lines: [QuotationLineInput!]
  }

  input RejectQuotationInput {
    id: ID!
    reason: String!
  }

  extend type Query {
    crmQuotations(
      clientId: ID
      status: QuotationStatus
      skip: Int
      take: Int
    ): [CrmQuotation!]!
    crmQuotation(id: ID!): CrmQuotation
  }

  extend type Mutation {
    createQuotation(input: QuotationInput!): CrmQuotation!
    updateQuotationDraft(id: ID!, input: QuotationDraftInput!): CrmQuotation!
    reviseQuotation(id: ID!): CrmQuotation!
    submitQuotation(id: ID!): CrmQuotation!
    approveQuotation(id: ID!): CrmQuotation!
    sendQuotation(id: ID!): CrmQuotation!
    acceptQuotation(id: ID!): CrmQuotation!
    rejectQuotation(input: RejectQuotationInput!): CrmQuotation!
  }

  # ---------- Contracts ----------

  enum ContractType {
    LUMPSUM
    UNIT_RATE
    COST_PLUS
    OTHER
  }

  enum ContractStatus {
    DRAFT
    ACTIVE
    COMPLETED
    TERMINATED
  }

  enum VariationStatus {
    DRAFT
    APPROVED
    REJECTED
  }

  enum CertificateStatus {
    DRAFT
    SUBMITTED
    APPROVED
    INVOICED
  }

  type ContractVariation {
    id: ID!
    number: String!
    description: String!
    amount: String!
    status: VariationStatus!
    approvedAt: String
    createdAt: String!
  }

  type ContractCertificateLine {
    id: ID!
    description: String!
    quantity: String
    rate: String
    amount: String!
  }

  type ContractCertificate {
    id: ID!
    number: String!
    periodStart: String!
    periodEnd: String!
    grossAmount: String!
    retentionAmount: String!
    advanceRecovery: String!
    netAmount: String!
    status: CertificateStatus!
    approvedAt: String
    invoiceId: ID
    createdAt: String!
    lines: [ContractCertificateLine!]!
  }

  type Contract {
    id: ID!
    number: String!
    title: String!
    type: ContractType!
    status: ContractStatus!
    value: String!
    currencyId: ID
    retentionPct: String!
    advanceAmount: String!
    startDate: String
    endDate: String
    signedAt: String
    createdAt: String!
    client: Client!
    project: Project
    variations: [ContractVariation!]!
    certificates: [ContractCertificate!]!
  }

  input ContractInput {
    projectId: ID
    clientId: ID!
    title: String!
    type: ContractType
    currencyId: ID
    value: String!
    retentionPct: String
    advanceAmount: String
    startDate: String
    endDate: String
  }

  input ContractUpdateInput {
    title: String
    type: ContractType
    value: String
    retentionPct: String
    advanceAmount: String
    startDate: String
    endDate: String
  }

  input ContractVariationInput {
    contractId: ID!
    description: String!
    amount: String!
  }

  input CertificateLineInput {
    description: String!
    quantity: String
    rate: String
    amount: String!
  }

  input CertificateInput {
    contractId: ID!
    periodStart: String!
    periodEnd: String!
    advanceRecovery: String
    lines: [CertificateLineInput!]!
  }

  extend type Query {
    contracts(status: ContractStatus, skip: Int, take: Int): [Contract!]!
    contract(id: ID!): Contract
    contractCertificates(contractId: ID, skip: Int, take: Int): [ContractCertificate!]!
  }

  extend type Mutation {
    createContract(input: ContractInput!): Contract!
    updateContract(id: ID!, input: ContractUpdateInput!): Contract!
    activateContract(id: ID!): Contract!
    addContractVariation(input: ContractVariationInput!): ContractVariation!
    approveContractVariation(id: ID!, approve: Boolean!): ContractVariation!
    createCertificate(input: CertificateInput!): ContractCertificate!
    submitCertificate(id: ID!): ContractCertificate!
    approveCertificate(id: ID!): ContractCertificate!
    invoiceCertificate(id: ID!): CustomerInvoice!
  }

  # ---------- Project schedule ----------

  type ProjectMilestone {
    id: ID!
    name: String!
    dueDate: String
    completedAt: String
    weight: Int!
    createdAt: String!
    activityCount: Int!
  }

  type ProjectWbsNode {
    id: ID!
    code: String!
    name: String!
    createdAt: String!
    parent: ProjectWbsNode
    children: [ProjectWbsNode!]!
  }

  type ProjectActivity {
    id: ID!
    name: String!
    startDate: String
    endDate: String
    durationDays: Int
    progressPct: Int!
    status: WorkStatus!
    weight: Int!
    createdAt: String!
    wbsNode: ProjectWbsNode
    milestone: ProjectMilestone
  }

  type ProjectActivityDependency {
    id: ID!
    type: String!
    lagDays: Int!
    predecessor: ProjectActivity!
    successor: ProjectActivity!
  }

  input MilestoneInput {
    projectId: ID!
    name: String!
    dueDate: String
    weight: Int
  }

  input WbsNodeInput {
    projectId: ID!
    parentId: ID
    code: String!
    name: String!
  }

  input WbsNodeUpdateInput {
    name: String
    parentId: ID
  }

  input ProjectActivityInput {
    projectId: ID!
    wbsNodeId: ID
    milestoneId: ID
    name: String!
    startDate: String
    endDate: String
    durationDays: Int
    weight: Int
  }

  input ProjectActivityUpdateInput {
    name: String
    wbsNodeId: ID
    milestoneId: ID
    startDate: String
    endDate: String
    durationDays: Int
    progressPct: Int
    status: WorkStatus
    weight: Int
  }

  input ActivityDependencyInput {
    predecessorId: ID!
    successorId: ID!
    type: String
    lagDays: Int
  }

  extend type Query {
    projectMilestones(projectId: ID!): [ProjectMilestone!]!
    projectWbs(projectId: ID!): [ProjectWbsNode!]!
    projectActivities(projectId: ID!): [ProjectActivity!]!
  }

  extend type Mutation {
    createProjectMilestone(input: MilestoneInput!): ProjectMilestone!
    completeProjectMilestone(id: ID!, done: Boolean!): ProjectMilestone!
    createWbsNode(input: WbsNodeInput!): ProjectWbsNode!
    updateWbsNode(id: ID!, input: WbsNodeUpdateInput!): ProjectWbsNode!
    createProjectActivity(input: ProjectActivityInput!): ProjectActivity!
    updateProjectActivity(id: ID!, input: ProjectActivityUpdateInput!): ProjectActivity!
    addActivityDependency(input: ActivityDependencyInput!): ProjectActivityDependency!
    removeActivityDependency(id: ID!): Boolean!
  }

  # ---------- Bills of quantities ----------

  enum BoqStatus {
    DRAFT
    APPROVED
    SUPERSEDED
  }

  type BoqSection {
    id: ID!
    code: String!
    title: String!
    position: Int!
    parent: BoqSection
    children: [BoqSection!]!
    items: [BoqItem!]!
  }

  type BoqItem {
    id: ID!
    code: String!
    description: String!
    uom: String!
    quantity: String!
    rate: String!
    amount: String!
    measuredQty: String!
    certifiedQty: String!
    consumedQty: String!
    wastedQty: String!
    costCode: String
    section: BoqSection
  }

  type Boq {
    id: ID!
    projectId: ID!
    version: Int!
    status: BoqStatus!
    total: String!
    currencyId: ID
    approvedAt: String
    createdAt: String!
    sections: [BoqSection!]!
    items: [BoqItem!]!
  }

  input BoqSectionInput {
    boqId: ID!
    parentId: ID
    code: String!
    title: String!
    position: Int
  }

  input BoqItemInput {
    boqId: ID!
    sectionId: ID
    code: String!
    description: String!
    uom: String
    quantity: String!
    rate: String!
    costCode: String
  }

  input BoqItemUpdateInput {
    sectionId: ID
    description: String
    quantity: String
    rate: String
    costCode: String
  }

  type BoqMaterialVarianceRow {
    boqItem: BoqItem!
    boqQty: String!
    consumed: String!
    wasted: String!
    varianceQty: String!
    rate: String!
    varianceValue: String!
    issuedValue: String!
  }

  type BoqMaterialVariance {
    rows: [BoqMaterialVarianceRow!]!
    totalVarianceValue: String!
    totalIssuedValue: String!
  }

  extend type Query {
    boqs(projectId: ID!): [Boq!]!
    boq(id: ID!): Boq
    boqMaterialVariance(projectId: ID!): BoqMaterialVariance!
  }

  extend type Mutation {
    createBoq(projectId: ID!): Boq!
    addBoqSection(input: BoqSectionInput!): BoqSection!
    addBoqItem(input: BoqItemInput!): BoqItem!
    updateBoqItem(id: ID!, input: BoqItemUpdateInput!): BoqItem!
    deleteBoqItem(id: ID!): Boolean!
    approveBoq(id: ID!): Boq!
  }

  # ---------- Cost control ----------

  type CostCode {
    id: ID!
    code: String!
    name: String!
    isActive: Boolean!
    parent: CostCode
  }

  type CostCommitment {
    id: ID!
    description: String!
    amount: String!
    currency: String!
    status: String!
    sourceType: String!
    createdAt: String!
    costCode: CostCode
  }

  type CostForecast {
    id: ID!
    costToComplete: String!
    note: String
    createdAt: String!
    updatedBy: User
  }

  type CostReportRow {
    costCode: CostCode
    budget: String!
    committed: String!
  }

  type CostReport {
    budget: String!
    committed: String!
    actual: String!
    ledgerActual: String!
    expenseActual: String!
    forecast: String!
    eac: String!
    variance: String!
    utilizationPct: String!
    rows: [CostReportRow!]!
  }

  input CostCodeInput {
    code: String!
    name: String!
    parentId: ID
  }

  input CostCodeUpdateInput {
    name: String
    parentId: ID
    isActive: Boolean
  }

  input CostCommitmentInput {
    projectId: ID!
    costCodeId: ID
    description: String!
    amount: String!
    currency: String
    sourceType: String
    sourceId: String
  }

  input CostForecastInput {
    projectId: ID!
    costToComplete: String!
    note: String
  }

  extend type Query {
    costCodes: [CostCode!]!
    costCommitments(projectId: ID!): [CostCommitment!]!
    costForecasts(projectId: ID!): [CostForecast!]!
    projectCostReport(projectId: ID!): CostReport!
  }

  extend type Mutation {
    createCostCode(input: CostCodeInput!): CostCode!
    updateCostCode(id: ID!, input: CostCodeUpdateInput!): CostCode!
    addCostCommitment(input: CostCommitmentInput!): CostCommitment!
    closeCostCommitment(id: ID!): CostCommitment!
    setCostForecast(input: CostForecastInput!): CostForecast!
  }

  # ---------- Inventory ----------

  enum WarehouseType {
    CENTRAL
    PROJECT
    SITE
  }

  enum StockMovementType {
    OPENING
    RECEIPT
    ISSUE
    TRANSFER_OUT
    TRANSFER_IN
    RETURN
    ADJUSTMENT
    CONSUMPTION
  }

  type MaterialCategory {
    id: ID!
    code: String!
    name: String!
    parent: MaterialCategory
  }

  type Warehouse {
    id: ID!
    code: String!
    name: String!
    type: WarehouseType!
    isActive: Boolean!
    createdAt: String!
    project: Project
    branch: Branch
  }

  type StockItem {
    id: ID!
    sku: String!
    name: String!
    description: String
    baseUom: String!
    valuationMethod: String!
    reorderLevel: String
    isStocked: Boolean!
    isActive: Boolean!
    createdAt: String!
    category: MaterialCategory
  }

  type StockBalance {
    id: ID!
    quantity: String!
    value: String!
    averageCost: String!
    warehouse: Warehouse!
    item: StockItem!
  }

  type StockMovement {
    id: ID!
    type: StockMovementType!
    quantity: String!
    unitCost: String!
    value: String!
    wastageQty: String!
    occurredAt: String!
    reference: String
    note: String
    reversalOfId: ID
    transferGroupId: ID
    createdAt: String!
    warehouse: Warehouse!
    item: StockItem!
    project: Project
    boqItem: BoqItem
  }

  input MaterialCategoryInput {
    code: String!
    name: String!
    parentId: ID
  }

  input WarehouseInput {
    code: String!
    name: String!
    type: WarehouseType
    branchId: ID
    projectId: ID
  }

  input StockItemInput {
    sku: String!
    name: String!
    description: String
    categoryId: ID
    baseUom: String
    reorderLevel: String
    isStocked: Boolean
  }

  input ReceiveStockInput {
    warehouseId: ID!
    itemId: ID!
    quantity: String!
    unitCost: String!
    projectId: ID
    boqItemId: ID
    costCodeId: ID
    reference: String
    note: String
    occurredAt: String
  }

  input IssueStockInput {
    warehouseId: ID!
    itemId: ID!
    quantity: String!
    wastageQty: String
    projectId: ID
    boqItemId: ID
    costCodeId: ID
    reference: String
    note: String
    occurredAt: String
  }

  input TransferStockInput {
    fromWarehouseId: ID!
    toWarehouseId: ID!
    itemId: ID!
    quantity: String!
    reference: String
    note: String
  }

  input AdjustStockInput {
    warehouseId: ID!
    itemId: ID!
    quantityDelta: String!
    unitCost: String
    reason: String!
  }

  extend type Query {
    materialCategories: [MaterialCategory!]!
    warehouses: [Warehouse!]!
    stockItems: [StockItem!]!
    stockBalances(warehouseId: ID, itemId: ID, skip: Int, take: Int): [StockBalance!]!
    stockMovements(warehouseId: ID, itemId: ID, skip: Int, take: Int): [StockMovement!]!
  }

  extend type Mutation {
    createMaterialCategory(input: MaterialCategoryInput!): MaterialCategory!
    createWarehouse(input: WarehouseInput!): Warehouse!
    createStockItem(input: StockItemInput!): StockItem!
    receiveStock(input: ReceiveStockInput!): StockMovement!
    issueStock(input: IssueStockInput!): StockMovement!
    transferStock(input: TransferStockInput!): [StockMovement!]!
    adjustStock(input: AdjustStockInput!): StockMovement!
    reverseStockMovement(id: ID!, reason: String!): StockMovement!
  }

  # ---------- Procurement ----------

  enum RequisitionStatus {
    DRAFT
    SUBMITTED
    APPROVED
    REJECTED
    CANCELLED
  }

  enum PurchaseOrderStatus {
    DRAFT
    PENDING_APPROVAL
    APPROVED
    PARTIALLY_RECEIVED
    RECEIVED
    CANCELLED
  }

  type PurchaseRequisitionLine {
    id: ID!
    description: String!
    quantity: String!
    uom: String!
    estimatedPrice: String
    amount: String
    item: StockItem
    costCode: CostCode
    boqItem: BoqItem
  }

  type PurchaseRequisition {
    id: ID!
    number: String!
    status: RequisitionStatus!
    neededBy: String
    notes: String
    rejectReason: String
    approvedAt: String
    createdAt: String!
    project: Project
    requestedBy: User!
    approvedBy: User
    lines: [PurchaseRequisitionLine!]!
  }

  type PurchaseOrderLine {
    id: ID!
    description: String!
    quantity: String!
    uom: String!
    unitPrice: String!
    amount: String!
    taxAmount: String!
    receivedQty: String!
    item: StockItem
    costCode: CostCode
    boqItem: BoqItem
  }

  type PurchaseOrder {
    id: ID!
    number: String!
    status: PurchaseOrderStatus!
    orderDate: String!
    expectedAt: String
    notes: String
    approvedAt: String
    createdAt: String!
    supplier: Client!
    project: Project
    requisition: PurchaseRequisition
    approvedBy: User
    lines: [PurchaseOrderLine!]!
  }

  input RequisitionLineInput {
    itemId: ID
    boqItemId: ID
    costCodeId: ID
    description: String!
    quantity: String!
    uom: String
    estimatedPrice: String
  }

  input RequisitionInput {
    projectId: ID
    departmentId: ID
    neededBy: String
    currencyId: ID
    notes: String
    lines: [RequisitionLineInput!]!
  }

  input PurchaseOrderLineInput {
    itemId: ID
    boqItemId: ID
    costCodeId: ID
    description: String!
    quantity: String!
    uom: String
    unitPrice: String!
    taxAmount: String
  }

  input PurchaseOrderInput {
    supplierId: ID!
    projectId: ID
    requisitionId: ID
    expectedAt: String
    currencyId: ID
    notes: String
    lines: [PurchaseOrderLineInput!]
  }

  input ProcurementDecisionInput {
    id: ID!
    approve: Boolean!
    reason: String
  }

  input CancelPurchaseOrderInput {
    id: ID!
    reason: String!
  }

  extend type Query {
    requisitions(status: RequisitionStatus, skip: Int, take: Int): [PurchaseRequisition!]!
    requisition(id: ID!): PurchaseRequisition
    purchaseOrders(status: PurchaseOrderStatus, skip: Int, take: Int): [PurchaseOrder!]!
    purchaseOrder(id: ID!): PurchaseOrder
  }

  extend type Mutation {
    createRequisition(input: RequisitionInput!): PurchaseRequisition!
    submitRequisition(id: ID!): PurchaseRequisition!
    decideRequisition(input: ProcurementDecisionInput!): PurchaseRequisition!
    createPurchaseOrder(input: PurchaseOrderInput!): PurchaseOrder!
    submitPurchaseOrder(id: ID!): PurchaseOrder!
    decidePurchaseOrder(input: ProcurementDecisionInput!): PurchaseOrder!
    cancelPurchaseOrder(input: CancelPurchaseOrderInput!): PurchaseOrder!
  }

  # ---------- Goods received ----------

  type GoodsReceivedNoteLine {
    id: ID!
    quantity: String!
    unitCost: String!
    item: StockItem!
    poLine: PurchaseOrderLine!
    stockMovement: StockMovement
  }

  type GoodsReceivedNote {
    id: ID!
    number: String!
    receivedAt: String!
    notes: String
    createdAt: String!
    purchaseOrder: PurchaseOrder!
    warehouse: Warehouse!
    receivedBy: User!
    lines: [GoodsReceivedNoteLine!]!
  }

  input GrnLineInput {
    poLineId: ID!
    quantity: String!
    unitCost: String
  }

  input GoodsReceivedInput {
    purchaseOrderId: ID!
    warehouseId: ID!
    receivedAt: String
    notes: String
    lines: [GrnLineInput!]!
  }

  extend type Query {
    goodsReceivedNotes(
      purchaseOrderId: ID
      skip: Int
      take: Int
    ): [GoodsReceivedNote!]!
    goodsReceivedNote(id: ID!): GoodsReceivedNote
  }

  extend type Mutation {
    receivePurchaseOrder(input: GoodsReceivedInput!): GoodsReceivedNote!
  }

  # ---------- Workforce ----------

  enum EmployeeStatus {
    ACTIVE
    INACTIVE
  }

  enum TimesheetStatus {
    DRAFT
    SUBMITTED
    APPROVED
  }

  type Employee {
    id: ID!
    employeeNo: String!
    firstName: String!
    lastName: String!
    phone: String
    email: String
    position: String
    hireDate: String
    status: EmployeeStatus!
    basicSalary: String
    hourlyRate: String
    currencyId: ID
    createdAt: String!
    user: User
    branch: Branch
    department: Department
  }

  type Attendance {
    id: ID!
    date: String!
    checkIn: String
    checkOut: String
    hours: String
    overtimeHours: String!
    source: String!
    createdAt: String!
    employee: Employee!
    project: Project
  }

  type TimesheetLine {
    id: ID!
    date: String!
    project: Project
    costCode: CostCode
    hours: String!
    overtimeHours: String!
    description: String
  }

  type Timesheet {
    id: ID!
    periodStart: String!
    periodEnd: String!
    status: TimesheetStatus!
    totalHours: String!
    overtimeHours: String!
    submittedAt: String
    approvedAt: String
    createdAt: String!
    employee: Employee!
    approvedBy: User
    lines: [TimesheetLine!]!
  }

  input EmployeeInput {
    employeeNo: String!
    firstName: String!
    lastName: String!
    phone: String
    email: String
    position: String
    hireDate: String
    branchId: ID
    departmentId: ID
    userId: ID
    basicSalary: String
    hourlyRate: String
    currencyId: ID
  }

  input EmployeeUpdateInput {
    employeeNo: String
    firstName: String
    lastName: String
    phone: String
    email: String
    position: String
    hireDate: String
    branchId: ID
    departmentId: ID
    basicSalary: String
    hourlyRate: String
    status: EmployeeStatus
  }

  input AttendanceInput {
    employeeId: ID!
    projectId: ID
    date: String!
    checkIn: String
    checkOut: String
    hours: String
    overtimeHours: String
    source: String
  }

  input TimesheetLineInput {
    date: String!
    projectId: ID
    costCodeId: ID
    hours: String!
    overtimeHours: String
    description: String
  }

  input TimesheetInput {
    employeeId: ID!
    periodStart: String!
    periodEnd: String!
    lines: [TimesheetLineInput!]!
  }

  extend type Query {
    employees(search: String, status: EmployeeStatus, skip: Int, take: Int): [Employee!]!
    myEmployee: Employee
    attendance(
      employeeId: ID
      projectId: ID
      from: String
      to: String
      skip: Int
      take: Int
    ): [Attendance!]!
    timesheets(
      employeeId: ID
      status: TimesheetStatus
      skip: Int
      take: Int
    ): [Timesheet!]!
  }

  extend type Mutation {
    createEmployee(input: EmployeeInput!): Employee!
    updateEmployee(id: ID!, input: EmployeeUpdateInput!): Employee!
    recordAttendance(input: AttendanceInput!): Attendance!
    createTimesheet(input: TimesheetInput!): Timesheet!
    submitTimesheet(id: ID!): Timesheet!
    approveTimesheet(id: ID!): Timesheet!
  }

  # ---------- Subcontractors ----------

  enum SubcontractStatus {
    DRAFT
    ACTIVE
    COMPLETED
    TERMINATED
  }

  enum ValuationStatus {
    DRAFT
    SUBMITTED
    APPROVED
  }

  type SubWorkPackage {
    id: ID!
    code: String!
    description: String!
    quantity: String!
    uom: String!
    rate: String!
    amount: String!
  }

  type SubValuationLine {
    id: ID!
    quantity: String!
    rate: String!
    amount: String!
    package: SubWorkPackage!
  }

  type SubValuation {
    id: ID!
    number: String!
    periodStart: String!
    periodEnd: String!
    grossAmount: String!
    retentionAmount: String!
    advanceRecovery: String!
    netAmount: String!
    status: ValuationStatus!
    approvedAt: String
    journalEntryId: ID
    createdAt: String!
    lines: [SubValuationLine!]!
  }

  type SubcontractAgreement {
    id: ID!
    number: String!
    title: String!
    value: String!
    retentionPct: String!
    advanceAmount: String!
    startDate: String
    endDate: String
    signedAt: String
    status: SubcontractStatus!
    createdAt: String!
    project: Project!
    subcontractor: Client!
    packages: [SubWorkPackage!]!
    valuations: [SubValuation!]!
  }

  input SubcontractInput {
    projectId: ID!
    subcontractorId: ID!
    title: String!
    value: String!
    retentionPct: String
    advanceAmount: String
    startDate: String
    endDate: String
  }

  input WorkPackageInput {
    agreementId: ID!
    code: String!
    description: String!
    quantity: String!
    uom: String
    rate: String!
  }

  input SubValuationLineInput {
    packageId: ID!
    quantity: String!
  }

  input SubValuationInput {
    agreementId: ID!
    periodStart: String!
    periodEnd: String!
    advanceRecovery: String
    lines: [SubValuationLineInput!]!
  }

  extend type Query {
    subcontracts(status: SubcontractStatus, skip: Int, take: Int): [SubcontractAgreement!]!
    subcontract(id: ID!): SubcontractAgreement
    subValuations(agreementId: ID, skip: Int, take: Int): [SubValuation!]!
  }

  extend type Mutation {
    createSubcontract(input: SubcontractInput!): SubcontractAgreement!
    activateSubcontract(id: ID!): SubcontractAgreement!
    addWorkPackage(input: WorkPackageInput!): SubWorkPackage!
    createSubValuation(input: SubValuationInput!): SubValuation!
    submitSubValuation(id: ID!): SubValuation!
    approveSubValuation(id: ID!): SubValuation!
  }

  # ---------- Equipment ----------

  enum EquipmentStatus {
    AVAILABLE
    ALLOCATED
    MAINTENANCE
    RETIRED
  }

  enum MaintenanceStatus {
    SCHEDULED
    DONE
    CANCELLED
  }

  type EquipmentAllocation {
    id: ID!
    fromDate: String!
    toDate: String
    createdAt: String!
    project: Project!
  }

  type EquipmentUsageLog {
    id: ID!
    date: String!
    hours: String!
    km: String
    note: String
    createdAt: String!
    project: Project
  }

  type EquipmentMaintenance {
    id: ID!
    description: String!
    dueAt: String
    completedAt: String
    cost: String
    status: MaintenanceStatus!
    createdAt: String!
  }

  type Equipment {
    id: ID!
    code: String!
    name: String!
    category: String
    ownership: String!
    registrationNo: String
    purchaseDate: String
    purchaseCost: String
    status: EquipmentStatus!
    createdAt: String!
    allocations: [EquipmentAllocation!]!
    usageLogs: [EquipmentUsageLog!]!
    maintenance: [EquipmentMaintenance!]!
  }

  input EquipmentInput {
    code: String!
    name: String!
    category: String
    ownership: String
    registrationNo: String
    purchaseDate: String
    purchaseCost: String
  }

  input EquipmentUpdateInput {
    name: String
    category: String
    registrationNo: String
  }

  input EquipmentAllocationInput {
    equipmentId: ID!
    projectId: ID!
    fromDate: String!
    toDate: String
  }

  input EquipmentUsageInput {
    equipmentId: ID!
    projectId: ID
    date: String!
    hours: String!
    km: String
    note: String
  }

  input EquipmentMaintenanceInput {
    equipmentId: ID!
    description: String!
    dueAt: String
  }

  input CompleteMaintenanceInput {
    id: ID!
    cost: String
  }

  extend type Query {
    equipmentList(
      search: String
      status: EquipmentStatus
      skip: Int
      take: Int
    ): [Equipment!]!
  }

  extend type Mutation {
    createEquipment(input: EquipmentInput!): Equipment!
    updateEquipment(id: ID!, input: EquipmentUpdateInput!): Equipment!
    allocateEquipment(input: EquipmentAllocationInput!): EquipmentAllocation!
    releaseEquipment(id: ID!): EquipmentAllocation!
    logEquipmentUsage(input: EquipmentUsageInput!): EquipmentUsageLog!
    scheduleMaintenance(input: EquipmentMaintenanceInput!): EquipmentMaintenance!
    completeMaintenance(input: CompleteMaintenanceInput!): EquipmentMaintenance!
  }

  # ---------- Site daily reports ----------

  enum DailyReportStatus {
    DRAFT
    SUBMITTED
    APPROVED
  }

  type SiteDailyReportLine {
    id: ID!
    description: String!
    quantity: String
    uom: String
    labourCount: Int!
    equipmentHours: String
    note: String
    activity: ProjectActivity
  }

  type SiteDailyReport {
    id: ID!
    date: String!
    weather: String
    labourCount: Int!
    plantCount: Int!
    notes: String
    status: DailyReportStatus!
    approvedAt: String
    createdAt: String!
    project: Project!
    lines: [SiteDailyReportLine!]!
  }

  input SiteDailyReportLineInput {
    activityId: ID
    description: String!
    quantity: String
    uom: String
    labourCount: Int
    equipmentHours: String
    note: String
  }

  input SiteDailyReportInput {
    projectId: ID!
    date: String!
    weather: String
    labourCount: Int
    plantCount: Int
    notes: String
    lines: [SiteDailyReportLineInput!]
  }

  input SiteDailyReportUpdateInput {
    weather: String
    labourCount: Int
    plantCount: Int
    notes: String
    lines: [SiteDailyReportLineInput!]
  }

  extend type Query {
    siteDailyReports(
      projectId: ID!
      from: String
      to: String
      status: DailyReportStatus
      skip: Int
      take: Int
    ): [SiteDailyReport!]!
    siteDailyReport(id: ID!): SiteDailyReport
  }

  extend type Mutation {
    createSiteDailyReport(input: SiteDailyReportInput!): SiteDailyReport!
    updateSiteDailyReport(id: ID!, input: SiteDailyReportUpdateInput!): SiteDailyReport!
    submitSiteDailyReport(id: ID!): SiteDailyReport!
    approveSiteDailyReport(id: ID!): SiteDailyReport!
  }

  # ---------- Collaboration ----------

  type Comment {
    id: ID!
    body: String!
    createdAt: String!
    editedAt: String
    archivedAt: String
    author: User!
    replies: [Comment!]!
    mentions: [User!]!
  }

  type ActivityEntry {
    id: ID!
    action: String!
    entityType: String!
    entityId: String!
    actor: User
    createdAt: String!
    before: String
    after: String
    reason: String
  }

  input AddCommentInput {
    entityType: String!
    entityId: ID!
    body: String!
    parentId: ID
    mentionedUserIds: [ID!]
  }

  input EditCommentInput {
    id: ID!
    body: String!
  }

  extend type Query {
    comments(
      entityType: String!
      entityId: ID!
      skip: Int
      take: Int
    ): [Comment!]!
    activityFeed(
      entityType: String
      entityId: ID
      skip: Int
      take: Int
    ): [ActivityEntry!]!
  }

  extend type Mutation {
    addComment(input: AddCommentInput!): Comment!
    editComment(input: EditCommentInput!): Comment!
    archiveComment(id: ID!): Boolean!
  }

  # ---------- Payroll ----------

  enum PayrollStatus {
    DRAFT
    APPROVED
    POSTED
  }

  type Payslip {
    id: ID!
    hours: String!
    overtimeHours: String!
    basicAmount: String!
    overtimeAmount: String!
    allowancesAmount: String!
    deductionsAmount: String!
    grossAmount: String!
    netAmount: String!
    note: String
    employee: Employee!
  }

  type PayrollRun {
    id: ID!
    periodStart: String!
    periodEnd: String!
    status: PayrollStatus!
    totalGross: String!
    totalDeductions: String!
    totalNet: String!
    approvedAt: String
    postedAt: String
    createdAt: String!
    payslips: [Payslip!]!
  }

  input GeneratePayrollInput {
    periodStart: String!
    periodEnd: String!
    overtimeMultiplier: String
  }

  input PayslipUpdateInput {
    allowancesAmount: String
    deductionsAmount: String
    note: String
  }

  extend type Query {
    payrollRuns(skip: Int, take: Int): [PayrollRun!]!
    payrollRun(id: ID!): PayrollRun
    payrollCsv(payrollRunId: ID!): String!
  }

  extend type Mutation {
    generatePayrollRun(input: GeneratePayrollInput!): PayrollRun!
    updatePayslip(id: ID!, input: PayslipUpdateInput!): Payslip!
    approvePayrollRun(id: ID!): PayrollRun!
    postPayrollRun(id: ID!): PayrollRun!
  }

  # ---------- Quality and corrective actions ----------

  enum NcrSeverity {
    LOW
    MEDIUM
    HIGH
    CRITICAL
  }

  enum NcrStatus {
    OPEN
    CLOSED
  }

  enum InspectionStatus {
    REQUESTED
    PASSED
    FAILED
  }

  enum ActionStatus {
    OPEN
    DONE
  }

  type QmsChecklistItem {
    id: ID!
    question: String!
    weight: Int!
    requiresPhoto: Boolean!
  }

  type QmsChecklist {
    id: ID!
    title: String!
    version: Int!
    isActive: Boolean!
    createdAt: String!
    items: [QmsChecklistItem!]!
  }

  type QmsInspection {
    id: ID!
    number: String!
    status: InspectionStatus!
    scheduledAt: String
    performedAt: String
    score: String
    answers: String
    notes: String
    createdAt: String!
    project: Project!
    checklist: QmsChecklist!
  }

  type QmsNcr {
    id: ID!
    number: String!
    title: String!
    description: String!
    severity: NcrSeverity!
    status: NcrStatus!
    dueAt: String
    closedAt: String
    closeNote: String
    createdAt: String!
    project: Project!
    actions: [CorrectiveAction!]!
  }

  type CorrectiveAction {
    id: ID!
    sourceType: String!
    sourceId: ID!
    description: String!
    dueAt: String
    status: ActionStatus!
    completedAt: String
    completionNote: String
    createdAt: String!
  }

  input ChecklistItemInput {
    question: String!
    weight: Int
    requiresPhoto: Boolean
  }

  input QualityChecklistInput {
    title: String!
    items: [ChecklistItemInput!]!
  }

  input InspectionRequestInput {
    projectId: ID!
    checklistId: ID!
    scheduledAt: String
  }

  input InspectionAnswerInput {
    itemId: ID!
    passed: Boolean!
    note: String
  }

  input PerformInspectionInput {
    id: ID!
    notes: String
    answers: [InspectionAnswerInput!]!
  }

  input NcrInput {
    projectId: ID!
    inspectionId: ID
    title: String!
    description: String!
    severity: NcrSeverity
    assignedToId: ID
    dueAt: String
  }

  input CloseNcrInput {
    id: ID!
    note: String!
  }

  input CorrectiveActionInput {
    sourceType: String!
    sourceId: ID!
    description: String!
    ownerId: ID
    dueAt: String
  }

  input CompleteActionInput {
    id: ID!
    note: String
  }

  extend type Query {
    qualityChecklists(skip: Int, take: Int): [QmsChecklist!]!
    qualityInspections(
      projectId: ID
      status: InspectionStatus
      skip: Int
      take: Int
    ): [QmsInspection!]!
    qualityNcrs(projectId: ID, status: NcrStatus, skip: Int, take: Int): [QmsNcr!]!
    correctiveActions(
      sourceType: String
      sourceId: ID
      status: ActionStatus
      skip: Int
      take: Int
    ): [CorrectiveAction!]!
  }

  extend type Mutation {
    createQualityChecklist(input: QualityChecklistInput!): QmsChecklist!
    requestInspection(input: InspectionRequestInput!): QmsInspection!
    performInspection(input: PerformInspectionInput!): QmsInspection!
    raiseNcr(input: NcrInput!): QmsNcr!
    closeNcr(input: CloseNcrInput!): QmsNcr!
    addCorrectiveAction(input: CorrectiveActionInput!): CorrectiveAction!
    completeCorrectiveAction(input: CompleteActionInput!): CorrectiveAction!
  }

  # ---------- Health, safety and environment ----------

  enum HseRiskStatus {
    DRAFT
    APPROVED
  }

  enum HseIncidentType {
    NEAR_MISS
    INJURY
    PROPERTY
    ENVIRONMENT
  }

  enum HseSeverity {
    MINOR
    MODERATE
    SERIOUS
    FATAL
  }

  enum HseIncidentStatus {
    OPEN
    INVESTIGATING
    CLOSED
  }

  enum HseSafetyInspectionStatus {
    PASSED
    ACTION_REQUIRED
  }

  enum HsePpeStatus {
    ISSUED
    RETURNED
  }

  enum HseEnvironmentCategory {
    AIR
    WATER
    NOISE
    WASTE
    OTHER
  }

  type HseHazard {
    id: ID!
    description: String!
    likelihood: Int!
    severity: Int!
    controls: String
    residualScore: Int
  }

  type HseRiskAssessment {
    id: ID!
    title: String!
    activity: String
    status: HseRiskStatus!
    approvedAt: String
    createdAt: String!
    project: Project
    hazards: [HseHazard!]!
  }

  type HseToolboxAttendance {
    id: ID!
    name: String
    signedAt: String!
    employee: Employee
  }

  type HseToolboxTalk {
    id: ID!
    date: String!
    topic: String!
    notes: String
    createdAt: String!
    project: Project!
    attendance: [HseToolboxAttendance!]!
  }

  type HseIncident {
    id: ID!
    number: String!
    type: HseIncidentType!
    severity: HseSeverity!
    occurredAt: String!
    description: String!
    status: HseIncidentStatus!
    regulatoryNotified: Boolean!
    closedAt: String
    closeNote: String
    createdAt: String!
    project: Project!
    actions: [CorrectiveAction!]!
  }

  type HseInspectionAnswer {
    question: String!
    passed: Boolean!
    note: String
  }

  type HseSafetyInspection {
    id: ID!
    number: String!
    title: String!
    inspectedAt: String!
    status: HseSafetyInspectionStatus!
    notes: String
    project: Project!
    answers: [HseInspectionAnswer!]!
    inspectorName: String!
    createdAt: String!
  }

  type HsePpeIssue {
    id: ID!
    item: String!
    quantity: Int!
    recipientName: String!
    issuedAt: String!
    expectedReturnAt: String
    returnedAt: String
    returnCondition: String
    status: HsePpeStatus!
    notes: String
    project: Project!
    issuedByName: String!
  }

  type HseEnvironmentReading {
    id: ID!
    category: HseEnvironmentCategory!
    metric: String!
    value: String!
    unit: String
    measuredAt: String!
    location: String
    notes: String
    project: Project!
    recordedByName: String!
  }

  input HseHazardInput {
    description: String!
    likelihood: Int!
    severity: Int!
    controls: String
  }

  input HseRiskInput {
    projectId: ID
    title: String!
    activity: String
    hazards: [HseHazardInput!]!
  }

  input HseAttendeeInput {
    employeeId: ID
    name: String
  }

  input HseToolboxInput {
    projectId: ID!
    date: String!
    topic: String!
    notes: String
    attendees: [HseAttendeeInput!]!
  }

  input HseIncidentInput {
    projectId: ID!
    type: HseIncidentType!
    severity: HseSeverity!
    occurredAt: String!
    description: String!
    regulatoryNotified: Boolean
  }

  input HseInspectionAnswerInput {
    question: String!
    passed: Boolean!
    note: String
  }

  input HseSafetyInspectionInput {
    projectId: ID!
    title: String!
    inspectedAt: String
    notes: String
    answers: [HseInspectionAnswerInput!]!
  }

  input HsePpeIssueInput {
    projectId: ID!
    item: String!
    quantity: Int!
    recipientName: String!
    issuedAt: String
    expectedReturnAt: String
    notes: String
  }

  input HsePpeReturnInput {
    id: ID!
    returnedAt: String
    returnCondition: String!
  }

  input HseEnvironmentReadingInput {
    projectId: ID!
    category: HseEnvironmentCategory!
    metric: String!
    value: String!
    unit: String
    measuredAt: String
    location: String
    notes: String
  }

  input CloseIncidentInput {
    id: ID!
    note: String!
  }

  extend type Query {
    hseRisks(projectId: ID, skip: Int, take: Int): [HseRiskAssessment!]!
    hseToolboxTalks(projectId: ID, skip: Int, take: Int): [HseToolboxTalk!]!
    hseIncidents(
      projectId: ID
      status: HseIncidentStatus
      skip: Int
      take: Int
    ): [HseIncident!]!
    hseSafetyInspections(projectId: ID, skip: Int, take: Int): [HseSafetyInspection!]!
    hsePpeIssues(projectId: ID, status: HsePpeStatus, skip: Int, take: Int): [HsePpeIssue!]!
    hseEnvironmentReadings(projectId: ID, category: HseEnvironmentCategory, skip: Int, take: Int): [HseEnvironmentReading!]!
  }

  extend type Mutation {
    createRiskAssessment(input: HseRiskInput!): HseRiskAssessment!
    approveRiskAssessment(id: ID!): HseRiskAssessment!
    recordToolboxTalk(input: HseToolboxInput!): HseToolboxTalk!
    reportIncident(input: HseIncidentInput!): HseIncident!
    investigateIncident(id: ID!): HseIncident!
    closeIncident(input: CloseIncidentInput!): HseIncident!
    recordHseSafetyInspection(input: HseSafetyInspectionInput!): HseSafetyInspection!
    issuePpe(input: HsePpeIssueInput!): HsePpeIssue!
    returnPpe(input: HsePpeReturnInput!): HsePpeIssue!
    recordEnvironmentalMonitoring(input: HseEnvironmentReadingInput!): HseEnvironmentReading!
  }

  # ---------- Jurisdiction compliance ----------

  enum ComplianceReviewStatus {
    LEGAL_REVIEW_REQUIRED
    UNDER_REVIEW
    VERIFIED
    RETIRED
  }

  enum ComplianceReviewOutcome {
    VERIFIED
    LEGAL_REVIEW_REQUIRED
  }

  type LegalJurisdiction {
    id: ID!
    code: String!
    name: String!
    isActive: Boolean!
  }

  type ComplianceRule {
    id: ID!
    code: String!
    title: String!
    jurisdiction: LegalJurisdiction!
    legalEntityId: ID
    versions: [ComplianceRuleVersion!]!
    createdAt: String!
  }

  type ComplianceRuleVersion {
    id: ID!
    version: Int!
    legalSource: String
    provision: String
    sourceUrl: String
    publicationDate: String
    effectiveFrom: String
    effectiveTo: String
    applicability: String
    responsibleRole: Role!
    evidenceType: String!
    workflowCode: String
    reviewStatus: ComplianceReviewStatus!
    lastVerifiedAt: String
    evidence: [ComplianceEvidence!]!
    reviews: [ComplianceReview!]!
    createdAt: String!
  }

  type ComplianceEvidence {
    id: ID!
    legalEntityId: ID!
    projectId: ID
    fileKey: String
    title: String!
    notes: String
    issuedAt: String
    expiresAt: String
    status: String!
    createdAt: String!
    recordedByName: String!
  }

  type ComplianceReview {
    id: ID!
    reviewerName: String!
    credentials: String
    outcome: ComplianceReviewOutcome!
    note: String!
    reviewedAt: String!
  }

  type ComplianceReport {
    generatedAt: String!
    totalRules: Int!
    verifiedRules: Int!
    reviewRequired: Int!
    missingEvidence: Int!
    expiredEvidence: Int!
    rules: [ComplianceRule!]!
  }

  input ComplianceRuleInput {
    jurisdiction: String!
    legalEntityId: ID
    code: String!
    title: String!
    legalSource: String
    provision: String
    sourceUrl: String
    publicationDate: String
    effectiveFrom: String
    effectiveTo: String
    applicability: String
    responsibleRole: Role!
    evidenceType: String!
    workflowCode: String
  }

  input ComplianceRuleVersionInput {
    ruleId: ID!
    legalSource: String
    provision: String
    sourceUrl: String
    publicationDate: String
    effectiveFrom: String
    effectiveTo: String
    applicability: String
    responsibleRole: Role!
    evidenceType: String!
    workflowCode: String
  }

  input ComplianceEvidenceInput {
    versionId: ID!
    legalEntityId: ID!
    projectId: ID
    fileKey: String
    title: String!
    notes: String
    issuedAt: String
    expiresAt: String
  }

  input ComplianceReviewInput {
    versionId: ID!
    reviewerName: String!
    credentials: String
    outcome: ComplianceReviewOutcome!
    note: String!
  }

  extend type Query {
    complianceJurisdictions: [LegalJurisdiction!]!
    complianceRules(jurisdiction: String, legalEntityId: ID, skip: Int, take: Int): [ComplianceRule!]!
    complianceReport(jurisdiction: String, legalEntityId: ID, projectId: ID): ComplianceReport!
  }

  extend type Mutation {
    createComplianceRule(input: ComplianceRuleInput!): ComplianceRule!
    createComplianceRuleVersion(input: ComplianceRuleVersionInput!): ComplianceRuleVersion!
    recordComplianceEvidence(input: ComplianceEvidenceInput!): ComplianceEvidence!
    reviewComplianceRule(input: ComplianceReviewInput!): ComplianceReview!
  }

  enum StockDraftKind { RECEIVE ISSUE TRANSFER ADJUST }
  enum StockDraftOutcome { ACCEPTED HELD REJECTED }

  input StockDraftInput {
    kind: StockDraftKind!
    warehouseId: ID
    fromWarehouseId: ID
    toWarehouseId: ID
    itemId: ID!
    quantity: String
    unitCost: String
    quantityDelta: String
    wastageQty: String
    reason: String
    projectId: ID
    boqItemId: ID
    costCodeId: ID
    reference: String
    note: String
    occurredAt: String
  }

  type StockDraftBalance {
    warehouseId: ID!
    itemId: ID!
    quantity: String!
    value: String!
    averageCost: String!
  }

  type StockDraftResult {
    outcome: StockDraftOutcome!
    code: String
    message: String
    kind: StockDraftKind!
    warehouseId: ID!
    itemId: ID!
    quantity: String!
    balance: StockDraftBalance
    movementIds: [ID!]!
    replayed: Boolean!
  }

  extend type Mutation {
    submitStockDraft(input: StockDraftInput!): StockDraftResult!
  }

  type KpiReconciliationCheck {
    code: String!
    label: String!
    baselineSource: String!
    baselineValue: String!
    comparedSource: String!
    comparedValue: String!
    variance: String!
    tolerance: String!
    reconciled: Boolean!
    detail: String
  }

  type KpiReconciliationReport {
    companyId: ID!
    from: String
    to: String
    generatedAt: String!
    reconciled: Boolean!
    checks: [KpiReconciliationCheck!]!
  }

  type ReportTotal {
    label: String!
    value: String!
  }

  type MaterialReconciliationRow {
    projectId: ID
    projectName: String
    warehouseId: ID
    warehouseName: String
    itemId: ID!
    itemCode: String!
    itemName: String!
    uom: String
    boqPlannedQuantity: String!
    receivedQuantity: String!
    issuedQuantity: String!
    consumedQuantity: String!
    wastageQuantity: String!
    returnedQuantity: String!
    transferNetQuantity: String!
    adjustmentQuantity: String!
    closingBalanceQuantity: String!
    computedClosingQuantity: String!
    varianceQuantity: String!
    reconciled: Boolean!
  }

  type MaterialReconciliationReport {
    generatedAt: String!
    reconciled: Boolean!
    totals: [ReportTotal!]!
    rows: [MaterialReconciliationRow!]!
  }

  type ReportCatalogItem {
    code: String!
    title: String!
    category: String!
    description: String
    permissions: [String!]!
    filters: [String!]!
    supportsCsv: Boolean!
  }

  type ReportColumn {
    key: String!
    label: String!
    numeric: Boolean!
  }

  type ReportRunResult {
    code: String!
    title: String!
    columns: [ReportColumn!]!
    rows: [String!]!
    totals: [ReportTotal!]!
    rowCount: Int!
    generatedAt: String!
  }

  type ReportReadModelStatus {
    modelName: String!
    rows: Int!
    refreshedAt: String!
    driftedRows: Int!
    lastReconciled: Boolean
  }

  extend type Query {
    kpiReconciliation(from: String, to: String, projectId: ID): KpiReconciliationReport!
    materialReconciliation(projectId: ID, warehouseId: ID, itemId: ID, from: String, to: String, skip: Int, take: Int): MaterialReconciliationReport!
    reportCatalog(category: String, search: String): [ReportCatalogItem!]!
    runReport(code: String!, params: String, skip: Int, take: Int): ReportRunResult!
  }

  extend type Mutation {
    exportReportCsv(code: String!, params: String): String!
    refreshReportReadModels: [ReportReadModelStatus!]!
  }
`;
