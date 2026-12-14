import { prisma } from '../../src/lib/prisma.js';
import { hashPassword, signToken } from '../../src/lib/auth.js';

let counter = 0;
const next = () => ++counter;

export const makeCompany = (name = `Company ${next()}`) =>
  prisma.company.create({ data: { name } });

export const makeUser = async (
  companyId: string,
  role: 'OWNER' | 'ENGINEER' | 'SUPERVISOR' | 'ACCOUNTANT' | 'WORKER' | 'CLIENT',
  extra: { companyWideAccess?: boolean } = {}
) => {
  const n = next();
  const user = await prisma.user.create({
    data: {
      companyId,
      firstName: role,
      lastName: `User ${n}`,
      phone: `0700${String(n).padStart(6, '0')}`,
      passwordHash: await hashPassword('password123'),
      role,
      companyWideAccess: extra.companyWideAccess ?? false,
    },
  });
  const token = signToken({
    userId: user.id,
    companyId,
    role,
    companyWide: user.companyWideAccess,
  });
  return { user, token };
};

export const makeClient = (companyId: string, name = `Client ${next()}`) =>
  prisma.client.create({ data: { companyId, type: 'PERSON', name } });

// Site is placed near Dar es Salaam city centre
export const SITE = { lat: -6.8, lng: 39.28 };

export const makeProject = (
  companyId: string,
  clientId: string,
  extra: { phase?: any; name?: string } = {}
) =>
  prisma.project.create({
    data: {
      companyId,
      clientId,
      name: extra.name ?? `Project ${next()}`,
      type: 'HOUSE',
      phase: extra.phase ?? 'CONSTRUCTION',
      siteLat: SITE.lat,
      siteLng: SITE.lng,
      siteRadiusM: 200,
      totalBudget: 10_000_000,
    },
  });

export const addMember = (projectId: string, userId: string, role: any) =>
  prisma.projectMember.create({ data: { projectId, userId, role } });

export const makeStage = (
  companyId: string,
  projectId: string,
  name = 'Foundation'
) => prisma.stage.create({ data: { companyId, projectId, name, position: 1 } });

export const makeTask = (
  companyId: string,
  projectId: string,
  stageId: string,
  assigneeId?: string
) =>
  prisma.task.create({
    data: {
      companyId,
      projectId,
      stageId,
      title: `Task ${next()}`,
      assigneeId: assigneeId ?? null,
    },
  });
