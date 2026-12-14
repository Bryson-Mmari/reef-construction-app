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
    user: User!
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
    registerCompany(input: RegisterCompanyInput!): AuthPayload!
    login(phone: String!, password: String!): AuthPayload!
    loginWithGoogle(idToken: String!): AuthPayload!
    createInvitation(input: CreateInvitationInput!): InvitationResult!
    cancelInvitation(id: ID!): Boolean!
    joinWithCode(input: JoinWithCodeInput!): AuthPayload!
    acceptInvitation(code: String!): User!
    unlinkClientUser(userId: ID!, clientId: ID!): Boolean!
    setCompanyWideAccess(userId: ID!, enabled: Boolean!): User!
    addExpense(input: AddExpenseInput!): Expense!
  }
`;
