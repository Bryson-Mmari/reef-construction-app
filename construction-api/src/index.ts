import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { typeDefs } from './graphql/typeDefs.js';
import { resolvers } from './graphql/resolvers/index.js';
import { buildContext, Context } from './context.js';
import { fileRoutes } from './routes/files.js';
import { startOverdueJob } from './jobs/overdue.js';

const app = express();

const server = new ApolloServer<Context>({ typeDefs, resolvers });
await server.start();

app.use(cors());
app.use('/files', cors(), fileRoutes);
app.use(
  '/graphql',
  express.json({ limit: '2mb' }),
  expressMiddleware(server, { context: buildContext })
);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => {
  console.log(`API ready at http://localhost:${port}/graphql`);
  startOverdueJob();
});
