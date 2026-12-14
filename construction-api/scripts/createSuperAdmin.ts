import 'dotenv/config';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/auth.js';

const [firstName, lastName, email, password] = process.argv.slice(2);

if (!firstName || !lastName || !email || !password) {
  console.log('Usage: tsx scripts/createSuperAdmin.ts First Last email password');
  process.exit(1);
}

const existing = await prisma.superAdmin.findUnique({ where: { email } });
if (existing) {
  console.log('A super admin with that email already exists:', existing.id);
  process.exit(0);
}

const admin = await prisma.superAdmin.create({
  data: { firstName, lastName, email, passwordHash: await hashPassword(password) },
});

console.log('Super admin created:', admin.id);
process.exit(0);
