import { prisma } from '../lib/prisma.js';

// Members of the project with one of the given roles
export const projectStaff = async (
  projectId: string,
  roles: string[]
): Promise<string[]> => {
  const rows = await prisma.projectMember.findMany({
    where: { projectId, role: { in: roles as any } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
};

// Owners always get project news for their company
export const companyOwners = async (companyId: string): Promise<string[]> => {
  const rows = await prisma.user.findMany({
    where: { companyId, role: 'OWNER', isActive: true },
    select: { id: true },
  });
  return rows.map((r) => r.id);
};

// Company-wide accountants also hear about money events on any project
export const companyWideAccountants = async (
  companyId: string
): Promise<string[]> => {
  const rows = await prisma.user.findMany({
    where: {
      companyId,
      role: 'ACCOUNTANT',
      companyWideAccess: true,
      isActive: true,
    },
    select: { id: true },
  });
  return rows.map((r) => r.id);
};

// Client users linked to the project's client
export const projectClientUsers = async (
  projectId: string
): Promise<string[]> => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { clientId: true },
  });
  if (!project) return [];
  const links = await prisma.clientUser.findMany({
    where: { clientId: project.clientId, isActive: true },
    select: { userId: true },
  });
  return links.map((l) => l.userId);
};
