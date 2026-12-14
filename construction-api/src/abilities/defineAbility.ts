import { AbilityBuilder, PureAbility } from '@casl/ability';
import { createPrismaAbility, PrismaQuery, Subjects } from '@casl/prisma';
import {
  Project,
  Document,
  Stage,
  Task,
  ProgressReport,
  Media,
  BudgetLine,
  Expense,
  Invitation,
  User,
  Client,
} from '@prisma/client';

export type Actions = 'manage' | 'create' | 'read' | 'update' | 'delete';

export type AppSubjects =
  | 'all'
  | Subjects<{
      Project: Project;
      Document: Document;
      Stage: Stage;
      Task: Task;
      ProgressReport: ProgressReport;
      Media: Media;
      BudgetLine: BudgetLine;
      Expense: Expense;
      Invitation: Invitation;
      User: User;
      Client: Client;
    }>;

export type AppAbility = PureAbility<[Actions, AppSubjects], PrismaQuery>;

export type AbilityUser = {
  userId: string;
  companyId: string;
  role: string;
  companyWide: boolean;
  projectIds: string[]; // projects the user is assigned to
  clientIds: string[]; // client records this login represents
};

export function defineAbilityFor(u: AbilityUser): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createPrismaAbility);
  const company = { companyId: u.companyId };
  const inMyProjects = { companyId: u.companyId, projectId: { in: u.projectIds } };

  // Owner: everything in the company
  if (u.role === 'OWNER') {
    // CASL types conditions for the built-in 'all' subject as undefined,
    // but the Prisma ability still applies these conditions at runtime.
    can('manage', 'all', company as any);
    return build();
  }

  // Company-wide accountant: all projects with amounts
  if (u.role === 'ACCOUNTANT' && u.companyWide) {
    can('read', 'Project', company);
    can('read', 'Client', company);
    can('read', 'Document', company);
    can('read', 'Stage', company);
    can('read', 'BudgetLine', company);
    can(['read', 'create', 'update'], 'Expense', company);
    return build();
  }

  // Accountant: assigned projects only
  if (u.role === 'ACCOUNTANT') {
    can('read', 'Project', { companyId: u.companyId, id: { in: u.projectIds } });
    can('read', 'Document', inMyProjects);
    can('read', 'Stage', inMyProjects);
    can('read', 'BudgetLine', inMyProjects);
    can(['read', 'create', 'update'], 'Expense', inMyProjects);
    return build();
  }

  // Engineer: manages assigned projects
  if (u.role === 'ENGINEER') {
    can(['read', 'update'], 'Project', { companyId: u.companyId, id: { in: u.projectIds } });
    can('manage', 'Document', inMyProjects);
    can('manage', 'Stage', inMyProjects);
    can('manage', 'BudgetLine', inMyProjects);
    can('read', 'Expense', inMyProjects);
    can('manage', 'Task', inMyProjects);
    can(['read', 'update'], 'ProgressReport', inMyProjects);
    can('create', 'Invitation', company);
    can('read', 'Client', company);
    return build();
  }

  // Supervisor: assigned projects, no budget amounts
  if (u.role === 'SUPERVISOR') {
    can('read', 'Project', { companyId: u.companyId, id: { in: u.projectIds } });
    can('read', 'Document', inMyProjects);
    can('read', 'Stage', inMyProjects);
    can('manage', 'Task', inMyProjects);
    can(['read', 'update'], 'ProgressReport', inMyProjects);
    return build();
  }

  // Worker: own tasks and own reports
  if (u.role === 'WORKER') {
    can('read', 'Project', { companyId: u.companyId, id: { in: u.projectIds } });
    can('read', 'Task', { companyId: u.companyId, assigneeId: u.userId });
    can('update', 'Task', { companyId: u.companyId, assigneeId: u.userId });
    can(['read', 'create'], 'ProgressReport', { companyId: u.companyId, authorId: u.userId });
    return build();
  }

  // Client: read-only on the projects of every client record they represent
  if (u.role === 'CLIENT' && u.clientIds.length > 0) {
    can('read', 'Project', {
      companyId: u.companyId,
      clientId: { in: u.clientIds },
    });
    can('read', 'Client', {
      companyId: u.companyId,
      id: { in: u.clientIds },
    });
    can('read', 'Stage', inMyProjects);
    // Clients must see a sent contract to sign it, plus anything signed.
    can('read', 'Document', {
      ...inMyProjects,
      status: { in: ['SENT', 'SIGNED'] },
    });
    can('update', 'Document', { ...inMyProjects, status: 'SENT' });
    can('read', 'ProgressReport', {
      ...inMyProjects,
      status: 'APPROVED',
    });
    return build();
  }

  return build(); // no permissions
}
