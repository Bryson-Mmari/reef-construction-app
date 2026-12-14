import { GraphQLError } from 'graphql';
import { prisma } from '../lib/prisma.js';

export const assertFileInProject = async (
  key: string,
  companyId: string,
  projectId: string
) => {
  const file = await prisma.storedFile.findFirst({
    where: { key, companyId, projectId },
  });
  if (!file) throw new GraphQLError('File not found in this project');
  return file;
};
