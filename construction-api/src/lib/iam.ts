import { Prisma } from '@prisma/client';

// The built-in roles mirror the Role enum. Custom roles can be added later.
const STANDARD_ROLES: [string, string][] = [
  ['OWNER', 'Owner'],
  ['ENGINEER', 'Engineer'],
  ['SUPERVISOR', 'Supervisor'],
  ['ACCOUNTANT', 'Accountant'],
  ['WORKER', 'Worker'],
  ['CLIENT', 'Client'],
];

export const ensureRoles = async (
  db: Prisma.TransactionClient | any,
  companyId: string
) => {
  for (const [code, name] of STANDARD_ROLES) {
    await db.iamRole.upsert({
      where: { companyId_code: { companyId, code } },
      update: {},
      create: { companyId, code, name, isSystem: true },
    });
  }
};
