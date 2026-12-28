import { accessibleBy } from '@casl/prisma';
import { Context } from '../../context.js';
import { requireUser } from '../../abilities/guard.js';
import { GraphQLError } from 'graphql';
import { toDecimal } from '../../lib/money.js';
import { recordActivity } from '../../lib/activity.js';

export const overviewResolvers = {
  Mutation: {
    logReportExport: async (_: unknown, { template, filters }: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ACCOUNTANT'].includes(user.role)) {
        throw new GraphQLError('Only owners and accountants can export financial reports', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      if (!['EXECUTIVE_DASHBOARD', 'TRIAL_BALANCE', 'INCOME_STATEMENT', 'AR_AGING', 'AP_AGING'].includes(template)) {
        throw new GraphQLError('Unsupported report export');
      }
      if (typeof filters === 'string' && filters.length > 1000) {
        throw new GraphQLError('Export filters are too long');
      }
      await recordActivity(ctx, {
        action: 'report.exported',
        entityType: 'Report',
        entityId: template,
        after: filters ? { filters } : {},
      });
      return true;
    },
  },
  Query: {
    executiveDashboard: async (_: unknown, args: any, ctx: Context) => {
      const { user } = requireUser(ctx);
      if (!['OWNER', 'ACCOUNTANT'].includes(user.role)) {
        throw new GraphQLError('Only owners and accountants can view financial dashboards', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      const asOf = args.asOf ? new Date(args.asOf) : new Date();
      const from = args.from ? new Date(args.from) : new Date(asOf.getFullYear(), asOf.getMonth(), 1);
      const to = args.to ? new Date(args.to) : asOf;
      if ([asOf, from, to].some((date) => Number.isNaN(date.getTime()))) {
        throw new GraphQLError('Invalid dashboard date');
      }
      if (from > to) throw new GraphQLError('The start date is after the end date');

      const companyId = user.companyId;
      const lineWhere = {
        companyId,
        entry: { companyId, status: { in: ['POSTED', 'REVERSED'] as any }, date: { lte: asOf } },
      };
      const monthLineWhere = {
        ...lineWhere,
        entry: { ...lineWhere.entry, date: { gte: from, lte: to } },
      };
      const [accounts, allLines, periodLines, stock, activeProjects, openIncidents, openNcrs, ar, ap, projects] =
        await Promise.all([
          ctx.prisma.account.findMany({ where: { companyId }, select: { id: true, code: true, type: true } }),
          ctx.prisma.journalLine.groupBy({ by: ['accountId'], where: lineWhere, _sum: { debit: true, credit: true } }),
          ctx.prisma.journalLine.groupBy({ by: ['accountId'], where: monthLineWhere, _sum: { debit: true, credit: true } }),
          ctx.prisma.stockBalance.aggregate({ where: { companyId }, _sum: { value: true } }),
          ctx.prisma.project.count({ where: { companyId, phase: { in: ['CONSTRUCTION', 'HANDOVER'] } } }),
          ctx.prisma.hseIncident.count({ where: { companyId, status: { not: 'CLOSED' } } }),
          ctx.prisma.qmsNcr.count({ where: { companyId, status: { not: 'CLOSED' } } }),
          ctx.prisma.customerInvoice.findMany({ where: { companyId, status: { in: ['POSTED', 'PARTIALLY_PAID'] } }, select: { total: true, paidAmount: true } }),
          ctx.prisma.supplierInvoice.findMany({ where: { companyId, status: { in: ['POSTED', 'PARTIALLY_PAID'] } }, select: { total: true, paidAmount: true } }),
          ctx.prisma.project.findMany({
            where: { companyId },
            orderBy: { createdAt: 'desc' },
            take: 100,
            select: {
              id: true, name: true, phase: true, totalBudget: true,
              startDate: true, endDate: true,
              tasks: { select: { progressPercent: true } },
              activities: { select: { progressPct: true, weight: true } },
              contracts: {
                where: { status: { in: ['ACTIVE', 'COMPLETED'] } },
                select: {
                  value: true,
                  variations: { where: { status: 'APPROVED' }, select: { amount: true } },
                  certificates: {
                    where: { status: { in: ['APPROVED', 'INVOICED'] } },
                    select: { netAmount: true },
                  },
                },
              },
            },
          }),
        ]);

      const projectIds = projects.map((project) => project.id);
      const [projectCosts, projectRevenue] = projectIds.length
        ? await Promise.all([
            ctx.prisma.journalLine.groupBy({
              by: ['projectId'],
              where: { ...monthLineWhere, projectId: { in: projectIds }, account: { type: 'EXPENSE' } },
              _sum: { debit: true, credit: true },
            }),
            ctx.prisma.journalLine.groupBy({
              by: ['projectId'],
              where: { ...monthLineWhere, projectId: { in: projectIds }, account: { type: 'REVENUE' } },
              _sum: { debit: true, credit: true },
            }),
          ])
        : [[], []];

      const accountById = new Map(accounts.map((account) => [account.id, account]));
      const balanceByCode = new Map<string, any>();
      let trialDebit = toDecimal(0);
      let trialCredit = toDecimal(0);
      for (const line of allLines) {
        const debit = line._sum.debit ?? toDecimal(0);
        const credit = line._sum.credit ?? toDecimal(0);
        trialDebit = trialDebit.add(debit);
        trialCredit = trialCredit.add(credit);
        const account = accountById.get(line.accountId);
        if (account) balanceByCode.set(account.code, debit.sub(credit));
      }

      let revenue = toDecimal(0);
      let expenses = toDecimal(0);
      for (const line of periodLines) {
        const account = accountById.get(line.accountId);
        if (!account) continue;
        const debit = line._sum.debit ?? toDecimal(0);
        const credit = line._sum.credit ?? toDecimal(0);
        if (account.type === 'REVENUE') revenue = revenue.add(credit.sub(debit));
        if (account.type === 'EXPENSE') expenses = expenses.add(debit.sub(credit));
      }

      const outstanding = (rows: { total: any; paidAmount: any }[]) =>
        rows.reduce((sum, row) => sum.add(row.total.sub(row.paidAmount)), toDecimal(0));
      const inventoryValue = stock._sum.value ?? toDecimal(0);
      const inventoryGlValue = balanceByCode.get('1200') ?? toDecimal(0);
      const portfolio = projects.map((project) => {
        const costLine = projectCosts.find((line) => line.projectId === project.id);
        const revenueLine = projectRevenue.find((line) => line.projectId === project.id);
        const cost = (costLine?._sum.debit ?? toDecimal(0)).sub(costLine?._sum.credit ?? toDecimal(0));
        const projectRevenueValue = (revenueLine?._sum.credit ?? toDecimal(0)).sub(revenueLine?._sum.debit ?? toDecimal(0));
        const contractValue = project.contracts.reduce((sum, contract) => {
          const variations = contract.variations.reduce((amount, variation) => amount.add(variation.amount), toDecimal(0));
          return sum.add(contract.value).add(variations);
        }, toDecimal(0));
        const certifiedRevenue = project.contracts.reduce(
          (sum, contract) => sum.add(contract.certificates.reduce((amount, certificate) => amount.add(certificate.netAmount), toDecimal(0))),
          toDecimal(0),
        );
        const activityWeight = project.activities.reduce((sum, activity) => sum + activity.weight, 0);
        const progressPercent = activityWeight > 0
          ? project.activities.reduce((sum, activity) => sum + activity.progressPct * activity.weight, 0) / activityWeight
          : project.tasks.length
            ? project.tasks.reduce((sum, task) => sum + task.progressPercent, 0) / project.tasks.length
            : 0;
        let health = 'UNPLANNED';
        if (project.phase === 'COMPLETED') {
          health = 'GREEN';
        } else if (project.startDate && project.endDate && project.endDate >= project.startDate) {
          const duration = project.endDate.getTime() - project.startDate.getTime();
          const elapsed = Math.max(0, Math.min(duration, asOf.getTime() - project.startDate.getTime()));
          const plannedProgress = duration === 0 ? 100 : (elapsed / duration) * 100;
          const progressVariance = progressPercent - plannedProgress;
          health = asOf > project.endDate && progressPercent < 100
            ? 'RED'
            : progressVariance >= -10
              ? 'GREEN'
              : progressVariance >= -20
                ? 'AMBER'
                : 'RED';
        }
        const profit = projectRevenueValue.sub(cost);
        return {
          projectId: project.id,
          name: project.name,
          phase: project.phase,
          progressPercent,
          contractValue: contractValue.toString(),
          certifiedRevenue: certifiedRevenue.toString(),
          cost: cost.toString(),
          profit: profit.toString(),
          marginPct: projectRevenueValue.eq(0) ? 0 : Number(profit.div(projectRevenueValue).mul(100).toString()),
          budget: project.totalBudget.toString(),
          health,
        };
      });
      return {
        asOf: asOf.toISOString().slice(0, 10),
        from: from.toISOString().slice(0, 10),
        to: to.toISOString().slice(0, 10),
        currency: (await ctx.prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { currency: true } })).currency,
        activeProjects,
        revenue: revenue.toString(),
        expenses: expenses.toString(),
        netProfit: revenue.sub(expenses).toString(),
        cashPosition: ['1000', '1010', '1020'].reduce((sum, code) => sum.add(balanceByCode.get(code) ?? toDecimal(0)), toDecimal(0)).toString(),
        receivables: outstanding(ar).toString(),
        payables: outstanding(ap).toString(),
        inventoryValue: inventoryValue.toString(),
        openIncidents,
        openNcrs,
        portfolio,
        reconciliation: {
          trialBalanceDifference: trialDebit.sub(trialCredit).toString(),
          inventoryGlValue: inventoryGlValue.toString(),
          inventoryVariance: inventoryValue.sub(inventoryGlValue).toString(),
          trialBalanceBalanced: trialDebit.eq(trialCredit),
          inventoryBalanced: inventoryValue.eq(inventoryGlValue),
        },
      };
    },

    companyOverview: async (_: unknown, __: unknown, ctx: Context) => {
      const { ability } = requireUser(ctx);
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const projects = accessibleBy(ability, 'read').Project;
      const reports = accessibleBy(ability, 'read').ProgressReport;
      const tasks = accessibleBy(ability, 'read').Task;

      const [activeProjects, pendingReviews, unverifiedReports, overdueTasks, reportsThisWeek] =
        await Promise.all([
          ctx.prisma.project.count({ where: { AND: [projects, { phase: 'CONSTRUCTION' }] } }),
          ctx.prisma.progressReport.count({
            where: { AND: [reports, { status: 'PENDING_REVIEW' }] },
          }),
          ctx.prisma.progressReport.count({
            where: { AND: [reports, { status: 'PENDING_REVIEW', locationVerified: false }] },
          }),
          ctx.prisma.task.count({
            where: {
              AND: [
                tasks,
                { dueDate: { lt: new Date() } },
                { status: { in: ['NOT_STARTED', 'IN_PROGRESS', 'DELAYED'] } },
              ],
            },
          }),
          ctx.prisma.progressReport.count({
            where: { AND: [reports, { capturedAt: { gte: weekAgo } }] },
          }),
        ]);

      return { activeProjects, pendingReviews, unverifiedReports, overdueTasks, reportsThisWeek };
    },
  },
};
