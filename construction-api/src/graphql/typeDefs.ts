export const typeDefs = `#graphql
  type Query {
    health: String!
    me: Me
  }

  type Me {
    id: ID!
    companyId: ID!
    role: String!
  }
`;
