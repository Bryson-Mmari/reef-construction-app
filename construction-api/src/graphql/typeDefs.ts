export const typeDefs = `#graphql
  enum Role {
    OWNER
    ENGINEER
    SUPERVISOR
    ACCOUNTANT
    WORKER
    CLIENT
  }

  type Query {
    health: String!
    me: User
  }

  type User {
    id: ID!
    companyId: ID!
    firstName: String!
    lastName: String!
    phone: String
    email: String
    role: Role!
  }

  type Company {
    id: ID!
    name: String!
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
    maxUses: Int
    daysValid: Int
  }

  type Mutation {
    registerCompany(input: RegisterCompanyInput!): AuthPayload!
    login(phone: String!, password: String!): AuthPayload!
    loginWithGoogle(idToken: String!): AuthPayload!
    createInvitation(input: CreateInvitationInput!): InvitationResult!
    cancelInvitation(id: ID!): Boolean!
    joinWithCode(input: JoinWithCodeInput!): AuthPayload!
  }
`;
