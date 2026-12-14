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

  type Query {
    health: String!
    me: User
    projects: [Project!]!
    project(id: ID!): Project
    tasks: [Task!]!
    clients(search: String): [Client!]!
    client(id: ID!): Client
    budgetSummary(projectId: ID!): BudgetSummary!
    expenses(projectId: ID!, skip: Int, take: Int): [Expense!]!
    documents(projectId: ID!, category: DocumentCategory, includeOld: Boolean): [Document!]!
    mySessions: [DeviceSession!]!
  }

  type User {
    id: ID!
    companyId: ID!
    firstName: String!
    lastName: String!
    phone: String
    email: String
    role: Role!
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
    createdAt: String!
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
    dueDate: String
    createdAt: String!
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
  }

  type AuditEntry {
    id: ID!
    action: String!
    companyId: ID
    targetType: String
    targetId: String
    ipAddress: String
    userAgent: String
    createdAt: String!
  }

  type SuperAuthPayload {
    token: String!
    firstName: String!
    lastName: String!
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
    name: String!
    phone: String
    email: String
    address: String
  }

  input ProjectInput {
    clientId: ID!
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

  type Mutation {
    registerCompany(input: RegisterCompanyInput!, device: DeviceInput!): AuthPayload!
    login(phone: String!, password: String!, device: DeviceInput!): AuthPayload!
    loginWithGoogle(idToken: String!, device: DeviceInput!): AuthPayload!
    createInvitation(input: CreateInvitationInput!): InvitationResult!
    cancelInvitation(id: ID!): Boolean!
    joinWithCode(input: JoinWithCodeInput!): AuthPayload!
    acceptInvitation(code: String!): User!
    unlinkClientUser(userId: ID!, clientId: ID!): Boolean!
    setCompanyWideAccess(userId: ID!, enabled: Boolean!): User!
    createClient(input: ClientInput!): Client!
    updateClient(id: ID!, input: ClientInput!): Client!
    createProject(input: ProjectInput!): Project!
    updateProject(id: ID!, input: ProjectInput!): Project!
    changeProjectPhase(id: ID!, phase: ProjectPhase!): Project!
    addProjectMember(projectId: ID!, userId: ID!): ProjectMember!
    removeProjectMember(projectId: ID!, userId: ID!): Boolean!
    createBudgetLine(input: BudgetLineInput!): BudgetLine!
    changeBudgetLine(id: ID!, newAmount: String!, reason: String!): BudgetLine!
    addExpense(input: ExpenseInput!): Expense!
    uploadDocument(input: DocumentInput!): Document!
    changeDocumentStatus(id: ID!, status: DocumentStatus!): Document!
    refreshSession(refreshToken: String!, device: DeviceInput!): AuthPayload!
    logout(refreshToken: String!): Boolean!
    revokeSession(id: ID!): Boolean!
    logoutAllDevices: Boolean!
  }

  extend type Query {
    platformOverview: PlatformOverview!
    companies(search: String, skip: Int, take: Int): [CompanySummary!]!
    companyDetail(companyId: ID!, reason: String): CompanyDetail!
    auditLogs(companyId: ID, skip: Int, take: Int): [AuditEntry!]!
  }

  extend type Mutation {
    superLogin(email: String!, password: String!): SuperLoginStep!
    superVerifyCode(loginId: ID!, code: String!): SuperAuthPayload!
    setCompanyActive(companyId: ID!, active: Boolean!, reason: String!): Company!
  }
`;
