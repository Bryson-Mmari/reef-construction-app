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

  type Project {
    id: ID!
    companyId: ID!
    clientId: ID!
    name: String!
    type: ProjectType!
    phase: ProjectPhase!
    description: String
    siteLat: Float!
    siteLng: Float!
    siteRadiusM: Int!
    totalBudget: Float
    startDate: String
    endDate: String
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
    amount: Float!
    description: String!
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

  input AddExpenseInput {
    projectId: ID!
    budgetLineId: ID
    amount: Float!
    description: String!
    spentOn: String!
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
    addExpense(input: AddExpenseInput!): Expense!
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
