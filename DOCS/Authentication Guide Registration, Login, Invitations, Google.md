# Authentication Guide: Company Registration, Login, Invitations, Google Sign-In

This guide adds authentication to the construction API. It builds on the backend setup and the Prisma schema. After it, a company can register, its owner can log in, admins can invite staff with a code, and people can also sign in with Google.

## 1. How it works

- The first person registers a company and becomes its OWNER.
- Users log in with phone and password, or with Google, and receive a token that holds their user ID, company ID and role.
- New staff, workers and clients join only through an invitation code created by an admin. The code decides their company and role.
- Every later request carries the token, so the server always knows the company and can filter data by it.

## 2. Install extra packages

```bash
npm install google-auth-library
```

Add the Google client ID to `.env`. You get it from the Google Cloud Console, under APIs and Services, Credentials, by creating an OAuth client ID.

```bash
GOOGLE_CLIENT_ID="your-google-client-id.apps.googleusercontent.com"
```

## 3. Invitation code helpers

Codes are short, easy to type, and stored only as a hash. Create `src/lib/invite.ts`.

```ts
import crypto from 'crypto';

// No 0, O, 1, I, so codes are easy to read and type
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const generateCode = (length = 8) => {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return code;
};

export const hashCode = (code: string) =>
  crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
```

## 4. Google token check

Create `src/lib/google.ts`.

```ts
import { OAuth2Client } from 'google-auth-library';

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

export const verifyGoogleToken = async (idToken: string) => {
  const ticket = await client.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.sub) throw new Error('Invalid Google token');
  return {
    googleId: payload.sub,
    email: payload.email ?? null,
    name: payload.name ?? 'User',
  };
};
```

## 5. GraphQL schema additions

Replace `src/graphql/typeDefs.ts` with this version.

```ts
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
    fullName: String!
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
    fullName: String!
    phone: String!
    email: String
    password: String!
  }

  input JoinWithCodeInput {
    code: String!
    fullName: String!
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
```

## 6. Auth resolvers

Create `src/graphql/resolvers/auth.ts`.

```ts
import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { signToken, hashPassword, checkPassword } from '../../lib/auth.js';
import { generateCode, hashCode } from '../../lib/invite.js';
import { verifyGoogleToken } from '../../lib/google.js';

const fail = (message: string, code = 'BAD_REQUEST') =>
  new GraphQLError(message, { extensions: { code } });

const tokenFor = (u: { id: string; companyId: string; role: string }) =>
  signToken({ userId: u.id, companyId: u.companyId, role: u.role });

const ADMIN_ROLES = ['OWNER', 'ENGINEER'];

const registerSchema = z.object({
  companyName: z.string().min(2),
  fullName: z.string().min(2),
  phone: z.string().min(9),
  email: z.string().email().optional().nullable(),
  password: z.string().min(8),
});

export const authResolvers = {
  Mutation: {
    // 1. First user creates a company and becomes OWNER
    registerCompany: async (_: unknown, { input }: any, ctx: Context) => {
      const data = registerSchema.parse(input);

      const existing = await ctx.prisma.user.findFirst({
        where: { phone: data.phone },
      });
      if (existing) throw fail('This phone is already registered');

      const passwordHash = await hashPassword(data.password);

      const user = await ctx.prisma.$transaction(async (tx) => {
        const company = await tx.company.create({
          data: { name: data.companyName, phone: data.phone, email: data.email },
        });
        return tx.user.create({
          data: {
            companyId: company.id,
            fullName: data.fullName,
            phone: data.phone,
            email: data.email,
            passwordHash,
            role: 'OWNER',
          },
        });
      });

      return { token: tokenFor(user), user };
    },

    // 2. Phone and password login
    login: async (_: unknown, { phone, password }: any, ctx: Context) => {
      const user = await ctx.prisma.user.findFirst({ where: { phone } });
      if (!user || !user.passwordHash || !user.isActive) {
        throw fail('Wrong phone or password', 'UNAUTHENTICATED');
      }
      const ok = await checkPassword(password, user.passwordHash);
      if (!ok) throw fail('Wrong phone or password', 'UNAUTHENTICATED');
      return { token: tokenFor(user), user };
    },

    // 3. Google login for people who already joined
    loginWithGoogle: async (_: unknown, { idToken }: any, ctx: Context) => {
      const g = await verifyGoogleToken(idToken);
      const user = await ctx.prisma.user.findUnique({
        where: { googleId: g.googleId },
      });
      if (!user || !user.isActive) {
        throw fail(
          'No account found. Ask your company for an invitation code.',
          'UNAUTHENTICATED'
        );
      }
      return { token: tokenFor(user), user };
    },

    // 4. Admin creates an invitation
    createInvitation: async (_: unknown, { input }: any, ctx: Context) => {
      if (!ctx.user) throw fail('Please log in', 'UNAUTHENTICATED');
      if (!ADMIN_ROLES.includes(ctx.user.role)) {
        throw fail('Only owners and engineers can invite', 'FORBIDDEN');
      }
      if (input.role === 'OWNER') throw fail('Cannot invite an owner', 'FORBIDDEN');

      if (input.projectId) {
        const project = await ctx.prisma.project.findFirst({
          where: { id: input.projectId, companyId: ctx.user.companyId },
        });
        if (!project) throw fail('Project not found', 'NOT_FOUND');
      }

      const code = generateCode();
      const expiresAt = new Date(
        Date.now() + (input.daysValid ?? 3) * 24 * 60 * 60 * 1000
      );

      const invite = await ctx.prisma.invitation.create({
        data: {
          companyId: ctx.user.companyId,
          projectId: input.projectId ?? null,
          role: input.role,
          codeHash: hashCode(code),
          maxUses: input.maxUses ?? 1,
          expiresAt,
          createdById: ctx.user.userId,
        },
      });

      // The plain code is shown only now. It is never stored.
      return {
        id: invite.id,
        code,
        role: invite.role,
        expiresAt: invite.expiresAt.toISOString(),
      };
    },

    cancelInvitation: async (_: unknown, { id }: any, ctx: Context) => {
      if (!ctx.user) throw fail('Please log in', 'UNAUTHENTICATED');
      if (!ADMIN_ROLES.includes(ctx.user.role)) throw fail('Not allowed', 'FORBIDDEN');
      const result = await ctx.prisma.invitation.updateMany({
        where: { id, companyId: ctx.user.companyId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      return result.count > 0;
    },

    // 5. New person joins with a code, by password or by Google
    joinWithCode: async (_: unknown, { input }: any, ctx: Context) => {
      const invite = await ctx.prisma.invitation.findUnique({
        where: { codeHash: hashCode(input.code) },
      });

      if (
        !invite ||
        invite.status !== 'PENDING' ||
        invite.expiresAt < new Date() ||
        invite.usedCount >= invite.maxUses
      ) {
        throw fail('This code is invalid or has expired');
      }

      let googleId: string | null = null;
      let email: string | null = input.email ?? null;
      let passwordHash: string | null = null;

      if (input.googleIdToken) {
        const g = await verifyGoogleToken(input.googleIdToken);
        googleId = g.googleId;
        email = g.email ?? email;
        const taken = await ctx.prisma.user.findUnique({ where: { googleId } });
        if (taken) throw fail('This Google account is already registered');
      } else {
        if (!input.phone || !input.password || input.password.length < 8) {
          throw fail('Phone and a password of 8 or more characters are required');
        }
        const taken = await ctx.prisma.user.findFirst({
          where: { phone: input.phone },
        });
        if (taken) throw fail('This phone is already registered');
        passwordHash = await hashPassword(input.password);
      }

      const user = await ctx.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            companyId: invite.companyId,
            fullName: input.fullName,
            phone: input.phone ?? null,
            email,
            passwordHash,
            googleId,
            role: invite.role,
          },
        });

        // If the invite is tied to one project, add the person to it only
        if (invite.projectId) {
          await tx.projectMember.create({
            data: {
              projectId: invite.projectId,
              userId: created.id,
              role: invite.role,
            },
          });
        }

        const used = invite.usedCount + 1;
        await tx.invitation.update({
          where: { id: invite.id },
          data: {
            usedCount: used,
            status: used >= invite.maxUses ? 'USED' : 'PENDING',
          },
        });

        return created;
      });

      return { token: tokenFor(user), user };
    },
  },
};
```

## 7. The me query

Update `src/graphql/resolvers/index.ts` so it merges the new resolvers and returns the full user.

```ts
import { Context } from '../../context.js';
import { authResolvers } from './auth.js';

export const resolvers = {
  Query: {
    health: () => 'Construction API is running',
    me: async (_: unknown, __: unknown, ctx: Context) => {
      if (!ctx.user) return null;
      return ctx.prisma.user.findFirst({
        where: { id: ctx.user.userId, companyId: ctx.user.companyId },
      });
    },
  },
  Mutation: {
    ...authResolvers.Mutation,
  },
};
```

## 8. Test it in the Apollo explorer

Start the server with `npm run dev` and open `http://localhost:4000/graphql`. Run these in order.

Register a company.

```graphql
mutation {
  registerCompany(input: {
    companyName: "Bryson Builders"
    fullName: "Test Engineer"
    phone: "0712345678"
    password: "password123"
  }) {
    token
    user { id fullName role companyId }
  }
}
```

Copy the token. In the explorer's Headers panel, add a header named `Authorization` with the value ` Bearer  ` followed by your token. Then check the current user.

```graphql
query {
  me { id fullName role companyId }
}
```

Create an invitation for a worker.

```graphql
mutation {
  createInvitation(input: { role: WORKER, daysValid: 3 }) {
    code
    role
    expiresAt
  }
}
```

Join with that code. Remove the Authorization header first, to act as a new person.

```graphql
mutation {
  joinWithCode(input: {
    code: "PASTE-CODE-HERE"
    fullName: "Test Worker"
    phone: "0755000111"
    password: "worker12345"
  }) {
    token
    user { id fullName role companyId }
  }
}
```

The worker's company ID must match the owner's. Then log in as the worker.

```graphql
mutation {
  login(phone: "0755000111", password: "worker12345") {
    token
    user { role }
  }
}
```

Using the same code a second time must fail with an invalid or expired message.

## 9. Safety notes

- Always filter queries by `ctx.user.companyId`. A user ID alone is never enough.
- Use a long random `JWT_SECRET` in production and serve the API only over HTTPS.
- Add rate limiting on `login` and `joinWithCode` to stop guessing of passwords and codes. The package `express-rate-limit` does this.
- Normalise phone numbers to one format, for example +255 followed by nine digits, before saving them.
- Send the invitation as a link too, for example a deep link that opens the app with the code filled in. This is added with the Flutter app.

## 10. Next steps

1. Add CASL so each role has exact permissions, instead of the simple role checks used here.
2. Build clients, projects, budget lines and the document library.
3. Add the upload link flow for photos and files.
4. Build the stages, tasks and progress reports with the location check.
5. Start the Flutter app with login and join-with-code screens.
