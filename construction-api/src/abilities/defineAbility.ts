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

export type RoleAssignment = {
  role: string;
  scopeType: 'COMPANY' | 'BRANCH' | 'DEPARTMENT' | 'PROJECT';
  scopeId: string;
  permissions?: { action: string; subject: string }[];
  projectIds?: string[]; // resolved for branch/department scopes
};

export type AbilityUser = {
  userId: string;
  companyId: string;
  role: string;
  companyWide: boolean;
  projectIds: string[]; // projects the user is assigned to
  clientIds: string[]; // client records this login represents
  assignments?: RoleAssignment[]; // extra scoped roles
};

// Which projects a role application covers: 'all' or an explicit list.
type Scope = { companyId: string; projectIds: string[] | 'all' };

export function defineAbilityFor(u: AbilityUser): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createPrismaAbility);

  // Subjects that carry projectId, so a project scope can filter them.
  const PROJECT_SUBJECTS = new Set([
    'Document',
    'Stage',
    'Task',
    'ProgressReport',
    'Media',
    'BudgetLine',
    'Expense',
  ]);

  const applyRole = (
    role: string,
    scope: Scope,
    permissions: { action: string; subject: string }[] = []
  ) => {
    const company = { companyId: scope.companyId };
    const projectMatch =
      scope.projectIds === 'all'
        ? company
        : { companyId: scope.companyId, id: { in: scope.projectIds } };
    const childMatch =
      scope.projectIds === 'all'
        ? company
        : { companyId: scope.companyId, projectId: { in: scope.projectIds } };

    switch (role) {
      // Owner: everything in the company. An owner assignment is company-wide.
      case 'OWNER':
        // CASL types conditions for the built-in 'all' subject as undefined,
        // but the Prisma ability still applies these conditions at runtime.
        can('manage', 'all', company as any);
        return;

      // Company-wide accountant: all projects with amounts
      case 'ACCOUNTANT':
        can('read', 'Project', projectMatch);
        can('read', 'Client', company);
        can('read', 'Document', childMatch);
        can('read', 'Stage', childMatch);
        can('read', 'BudgetLine', childMatch);
        can(['read', 'create', 'update'], 'Expense', childMatch);
        return;

      // Engineer: manages assigned projects
      case 'ENGINEER':
        can(['read', 'update'], 'Project', projectMatch);
        can('manage', 'Document', childMatch);
        can('manage', 'Stage', childMatch);
        can('manage', 'BudgetLine', childMatch);
        can('read', 'Expense', childMatch);
        can('manage', 'Task', childMatch);
        can(['read', 'create', 'update'], 'ProgressReport', childMatch);
        can('create', 'Invitation', company);
        can('read', 'Client', company);
        return;

      // Supervisor: assigned projects, no budget amounts
      case 'SUPERVISOR':
        can('read', 'Project', projectMatch);
        can('read', 'Document', childMatch);
        can('read', 'Stage', childMatch);
        can('manage', 'Task', childMatch);
        can(['read', 'create', 'update'], 'ProgressReport', childMatch);
        return;

      // Worker: own tasks and own reports
      case 'WORKER':
        can('read', 'Project', projectMatch);
        can('read', 'Task', {
          companyId: scope.companyId,
          assigneeId: u.userId,
          ...(scope.projectIds === 'all' ? {} : { projectId: { in: scope.projectIds } }),
        });
        can('update', 'Task', {
          companyId: scope.companyId,
          assigneeId: u.userId,
          ...(scope.projectIds === 'all' ? {} : { projectId: { in: scope.projectIds } }),
        });
        can(['read', 'create'], 'ProgressReport', {
          companyId: scope.companyId,
          authorId: u.userId,
          ...(scope.projectIds === 'all' ? {} : { projectId: { in: scope.projectIds } }),
        });
        return;

      // Client: read-only on represented client records. Client access comes
      // from ClientUser links, so CLIENT assignments add nothing.
      case 'CLIENT':
        if (u.clientIds.length === 0) return;
        can('read', 'Project', {
          companyId: scope.companyId,
          clientId: { in: u.clientIds },
          ...(scope.projectIds === 'all' ? {} : { id: { in: scope.projectIds } }),
        });
        can('read', 'Client', {
          companyId: scope.companyId,
          id: { in: u.clientIds },
        });
        can('read', 'Stage', childMatch);
        // Clients must see a sent contract to sign it, plus anything signed.
        can('read', 'Document', {
          ...childMatch,
          status: { in: ['SENT', 'SIGNED'] },
        });
        can('update', 'Document', { ...childMatch, status: 'SENT' });
        can('read', 'ProgressReport', {
          ...childMatch,
          status: 'APPROVED',
        });
        return;

      // Custom roles carry their permissions from the database.
      default:
        for (const perm of permissions) {
          const cond =
            perm.subject === 'Project'
              ? projectMatch
              : PROJECT_SUBJECTS.has(perm.subject)
                ? childMatch
                : company;
          can(perm.action as Actions, perm.subject as any, cond as any);
        }
        return;
    }
  };

  // Primary role with today's effective scope.
  const primaryAll =
    u.role === 'OWNER' || (u.role === 'ACCOUNTANT' && u.companyWide);
  applyRole(u.role, {
    companyId: u.companyId,
    projectIds: primaryAll ? 'all' : u.projectIds,
  });

  // Scoped assignments add their role inside their scope. Branch and
  // department scopes were resolved to their project ids in the context.
  for (const a of u.assignments ?? []) {
    if (a.scopeType === 'COMPANY') {
      applyRole(
        a.role,
        { companyId: u.companyId, projectIds: 'all' },
        a.permissions ?? []
      );
      continue;
    }
    const ids =
      a.projectIds ?? (a.scopeType === 'PROJECT' ? [a.scopeId] : []);
    if (ids.length === 0) continue;
    applyRole(
      a.role,
      { companyId: u.companyId, projectIds: ids },
      a.permissions ?? []
    );
  }

  return build();
}
