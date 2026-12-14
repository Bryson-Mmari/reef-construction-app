import { GraphQLError } from 'graphql';
import { accessibleBy } from '@casl/prisma';
import { Context } from '../context.js';
import { requireUser } from '../abilities/guard.js';

// Confirm the caller can reach a project before any work on it. Using the
// same rules as reading means a missing project and a forbidden project get
// the same not found answer.
export const loadProject = async (ctx: Context, projectId: string) => {
  const { ability } = requireUser(ctx);
  const project = await ctx.prisma.project.findFirst({
    where: { AND: [{ id: projectId }, accessibleBy(ability, 'read').Project] },
  });
  if (!project) {
    throw new GraphQLError('Project not found', {
      extensions: { code: 'NOT_FOUND' },
    });
  }
  return project;
};
