# Backend Setup: Node, Express, TypeScript, Apollo Server, Prisma

This guide sets up the backend for the construction tracking app so that it starts, connects to PostgreSQL, and answers a first GraphQL query. Requirements: Node.js 20 or newer, PostgreSQL with the PostGIS extension, and a code editor.

## 1. Create the project

```bash
mkdir construction-api
cd construction-api
npm init -y
git init
```

## 2. Install packages

```bash
npm install express cors dotenv graphql @apollo/server @prisma/client jsonwebtoken bcrypt zod
npm install -D typescript tsx prisma @types/node @types/express @types/cors @types/jsonwebtoken @types/bcrypt
```

- **express, cors**: the web server and cross-origin access for the web dashboard.
- **graphql, @apollo/server**: the GraphQL API.
- **@prisma/client, prisma**: the database layer.
- **jsonwebtoken, bcrypt**: login tokens and password hashing.
- **zod**: validation of inputs such as invitation codes.
- **typescript, tsx**: TypeScript and a runner that restarts on change.

## 3. TypeScript configuration

Create a file named `tsconfig.json` in the project root.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

## 4. Package scripts

In `package.json`, set the module type and add these scripts.

```json
{
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "db:migrate": "prisma migrate dev",
    "db:generate": "prisma generate",
    "db:studio": "prisma studio"
  }
}
```

## 5. Folder structure

```text
construction-api/
  prisma/
    schema.prisma
  src/
    index.ts            server entry point
    context.ts          builds the request context (user, company, prisma)
    graphql/
      typeDefs.ts       GraphQL schema
      resolvers/
        index.ts        merges all resolvers
        health.ts       first test query
    lib/
      prisma.ts         single Prisma client
      auth.ts           token and password helpers
  .env
  .gitignore
  tsconfig.json
  package.json
```

Later we add `resolvers` files for auth, projects, documents, budgets, tasks and reports, plus an `abilities` folder for the CASL rules.

## 6. Environment file

Create `.env` and add it to `.gitignore`, so secrets never reach your repository.

```bash
DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/construction?schema=public"
JWT_SECRET="replace-with-a-long-random-string"
PORT=4000
```

Create the `.gitignore` file with these lines.

```text
node_modules
dist
.env
```

## 7. Database and Prisma

Create the database in PostgreSQL, then enable PostGIS.

```sql
CREATE DATABASE construction;
\c construction
CREATE EXTENSION IF NOT EXISTS postgis;
```

Next, copy the schema from the Prisma Database Schema document into `prisma/schema.prisma`, then run the first migration.

```bash
npx prisma migrate dev --name init
```

This creates all tables. Open `npx prisma studio` to see them in the browser.

## 8. Prisma client

Create `src/lib/prisma.ts`.

```ts
import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();
```

## 9. Auth helpers

Create `src/lib/auth.ts`.

```ts
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';

const secret = process.env.JWT_SECRET as string;

export type TokenPayload = {
  userId: string;
  companyId: string;
  role: string;
};

export const signToken = (payload: TokenPayload) =>
  jwt.sign(payload, secret, { expiresIn: '7d' });

export const verifyToken = (token: string): TokenPayload | null => {
  try {
    return jwt.verify(token, secret) as TokenPayload;
  } catch {
    return null;
  }
};

export const hashPassword = (password: string) => bcrypt.hash(password, 10);
export const checkPassword = (password: string, hash: string) =>
  bcrypt.compare(password, hash);
```

## 10. Request context

The context runs on every request. It reads the login token and gives each resolver the current user and company. This is the base of the multi-company protection.

Create `src/context.ts`.

```ts
import { prisma } from './lib/prisma.js';
import { verifyToken, TokenPayload } from './lib/auth.js';

export type Context = {
  prisma: typeof prisma;
  user: TokenPayload | null;
};

export const buildContext = async ({ req }: { req: any }): Promise<Context> => {
  const header = req.headers.authorization || '';
  const token = header.replace('Bearer ', '');
  const user = token ? verifyToken(token) : null;
  return { prisma, user };
};
```

## 11. GraphQL schema and first resolver

Create `src/graphql/typeDefs.ts`.

```ts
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
```

Create `src/graphql/resolvers/index.ts`.

```ts
import { Context } from '../../context.js';

export const resolvers = {
  Query: {
    health: () => 'Construction API is running',
    me: (_: unknown, __: unknown, ctx: Context) => {
      if (!ctx.user) return null;
      return {
        id: ctx.user.userId,
        companyId: ctx.user.companyId,
        role: ctx.user.role,
      };
    },
  },
};
```

## 12. Server entry point

Create `src/index.ts`.

```ts
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { typeDefs } from './graphql/typeDefs.js';
import { resolvers } from './graphql/resolvers/index.js';
import { buildContext, Context } from './context.js';

const app = express();

const server = new ApolloServer<Context>({ typeDefs, resolvers });
await server.start();

app.use(cors());
app.use(
  '/graphql',
  express.json({ limit: '2mb' }),
  expressMiddleware(server, { context: buildContext })
);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => {
  console.log(`API ready at http://localhost:${port}/graphql`);
});
```

## 13. Run and test

```bash
npm run dev
```

Open `http://localhost:4000/graphql` in a browser. Apollo's explorer opens, and this query should answer with the health message.

```graphql
query {
  health
}
```

## 14. File uploads

Photos, videos and blueprints do not go through GraphQL. The plan is a separate step: the app asks the API for a short-lived upload link, uploads the file straight to cloud storage such as Cloudflare R2 or Amazon S3, then sends the file link in a GraphQL mutation. We add this after authentication.

## 15. Next steps

1. Authentication: phone and password login, Google sign-in, and the invitation code flow.
2. CASL permissions per role, enforced in every resolver.
3. Projects, clients, documents and budgets.
4. Stages, tasks, and progress reports with the location check.
5. Flutter app.
