# Change: First Name and Last Name on Users

Users now have a required first name and a required last name instead of one full name field. This file lists only the changes. The earlier schema, setup and authentication documents are unchanged.

## 1. Prisma schema

In the `User` model, remove `fullName` and add two required fields.

```prisma
model User {
  id           String   @id @default(uuid())
  companyId    String
  firstName    String
  lastName     String
  phone        String?
  email        String?
  passwordHash String?
  googleId     String?   @unique
  role         Role
  isActive     Boolean  @default(true)
  language     String   @default("en")
  createdAt    DateTime @default(now())
  // all other fields and relations stay the same
}
```

## 2. Migration for existing data

If you already created test users, a plain migration will fail because the new fields are required. In development, the simplest fix is to reset the database.

```bash
npx prisma migrate reset
npx prisma migrate dev --name user_first_last_name
```

The reset deletes all data. If you must keep existing users, create the migration with `--create-only`, then edit the SQL so it adds both columns with a default, copies the first word of the old full name into first name and the rest into last name, and drops the old column.

## 3. GraphQL type definitions

In `src/graphql/typeDefs.ts`, replace `fullName` in three places.

```ts
type User {
  id: ID!
  companyId: ID!
  firstName: String!
  lastName: String!
  phone: String
  email: String
  role: Role!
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
```

## 4. Resolvers in auth.ts

In `src/graphql/resolvers/auth.ts`, update the validation schema.

```ts
const registerSchema = z.object({
  companyName: z.string().min(2),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().min(9),
  email: z.string().email().optional().nullable(),
  password: z.string().min(8),
});
```

In `registerCompany`, change the user creation.

```ts
return tx.user.create({
  data: {
    companyId: company.id,
    firstName: data.firstName,
    lastName: data.lastName,
    phone: data.phone,
    email: data.email,
    passwordHash,
    role: 'OWNER',
  },
});
```

In `joinWithCode`, add a check before creating the user, then change the creation.

```ts
if (!input.firstName?.trim() || !input.lastName?.trim()) {
  throw fail('First name and last name are required');
}
```

```ts
const created = await tx.user.create({
  data: {
    companyId: invite.companyId,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    phone: input.phone ?? null,
    email,
    passwordHash,
    googleId,
    role: invite.role,
  },
});
```

## 5. Google sign-in

Google returns a given name and a family name. In `src/lib/google.ts`, return them instead of one name.

```ts
return {
  googleId: payload.sub,
  email: payload.email ?? null,
  firstName: payload.given_name ?? '',
  lastName: payload.family_name ?? '',
};
```

In the app, show the join screen with first and last name pre-filled from Google, and let the person fix them before submitting. Some Google accounts have no family name, so the form must still require both fields.

## 6. Updated test queries

Register a company.

```graphql
mutation {
  registerCompany(input: {
    companyName: "Bryson Builders"
    firstName: "Test"
    lastName: "Engineer"
    phone: "0712345678"
    password: "password123"
  }) {
    token
    user { id firstName lastName role companyId }
  }
}
```

Join with a code.

```graphql
mutation {
  joinWithCode(input: {
    code: "PASTE-CODE-HERE"
    firstName: "Test"
    lastName: "Worker"
    phone: "0755000111"
    password: "worker12345"
  }) {
    token
    user { id firstName lastName role companyId }
  }
}
```

Current user.

```graphql
query {
  me { id firstName lastName role companyId }
}
```

## 7. Later features

Anywhere the app shows a person's name, such as task assignees, report authors and project members, display first name followed by last name. A small helper that joins the two keeps this consistent across the Flutter app and the web dashboard.
