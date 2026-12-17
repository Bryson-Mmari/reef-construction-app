import 'dotenv/config';
import express from 'express';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import depthLimit from 'graphql-depth-limit';
import { typeDefs } from './graphql/typeDefs.js';
import { resolvers } from './graphql/resolvers/index.js';
import { buildContext, Context } from './context.js';
import { prisma } from './lib/prisma.js';
import { checkEnv } from './lib/env.js';
import { fileRoutes } from './routes/files.js';
import { reportRoutes } from './routes/reports.js';
import { startOverdueJob } from './jobs/overdue.js';
import { securityHeaders, corsPolicy } from './security/headers.js';
import { generalLimit, uploadLimit } from './security/limits.js';

const app = express();
const isProd = process.env.NODE_ENV === 'production';
checkEnv();

const server = new ApolloServer<Context>({
  typeDefs,
  resolvers,
  validationRules: [depthLimit(8)],
  introspection: !isProd, // hides the schema in production
  includeStacktraceInErrorResponses: !isProd,
  formatError: (formatted, error) => {
    // Hide internal details of unexpected errors from outside users
    const code = formatted.extensions?.code;
    if (isProd && (!code || code === 'INTERNAL_SERVER_ERROR')) {
      console.error(error);
      return {
        message: 'Something went wrong',
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      };
    }
    return formatted;
  },
});
await server.start();

app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY) || 0);

// Health check for the hosting platform and uptime monitors
app.get('/healthz', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

// In development, skip the strict headers so the Apollo explorer works
if (isProd) app.use(securityHeaders);
app.use(corsPolicy);
app.use(generalLimit);

app.use('/files/upload', uploadLimit);
app.use('/files', fileRoutes);
app.use('/reports', reportRoutes);

app.use(
  '/graphql',
  express.json({ limit: '1mb' }),
  expressMiddleware(server, { context: buildContext })
);

// Last: any error that slipped through, with no details for outsiders
app.use((err: any, _req: any, res: any, _next: any) => {
  console.error(err);
  res.status(err.status || 500).json({ error: 'Request failed' });
});

const port = Number(process.env.PORT) || 4000;
const httpServer = app.listen(port, () => {
  console.log(`API ready at http://localhost:${port}/graphql`);
  startOverdueJob();
});

// Finish open requests before exiting, so a new version replaces this one cleanly.
const stop = async () => {
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
