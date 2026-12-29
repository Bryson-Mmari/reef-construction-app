import { ApolloServer } from '@apollo/server';
import { typeDefs } from '../../src/graphql/typeDefs.js';
import { resolvers } from '../../src/graphql/resolvers/index.js';
import { buildContext, Context } from '../../src/context.js';

const server = new ApolloServer<Context>({ typeDefs, resolvers });
let started = false;

export type Caller = { token?: string; superToken?: string; idempotencyKey?: string; res?: any };

// Sends one GraphQL request as a given user, and returns data and errors
export const gql = async <T = any>(
  query: string,
  variables: Record<string, unknown> = {},
  caller: Caller = {}
): Promise<{ data?: T; errors?: { message: string; code?: string }[] }> => {
  if (!started) {
    await server.start();
    started = true;
  }

  const req = {
    headers: {
      ...(caller.token ? { authorization: `Bearer ${caller.token}` } : {}),
      ...(caller.superToken
        ? { 'x-super-authorization': `Bearer ${caller.superToken}` }
        : {}),
      ...(caller.idempotencyKey ? { 'idempotency-key': caller.idempotencyKey } : {}),
    },
    socket: { remoteAddress: '127.0.0.1' },
  };
  const contextValue = await buildContext({ req, res: caller.res });

  const res = await server.executeOperation(
    { query, variables },
    { contextValue }
  );
  if (res.body.kind !== 'single') throw new Error('Unexpected response');

  const body = res.body.singleResult;
  return {
    data: body.data as T | undefined,
    errors: body.errors?.map((e) => ({
      message: e.message,
      code: e.extensions?.code as string | undefined,
    })),
  };
};
