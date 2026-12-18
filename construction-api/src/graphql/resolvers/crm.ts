import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { Context } from '../../context.js';
import { requireUser, forbid } from '../../abilities/guard.js';
import { parseInput, moneyString, dateString } from '../../lib/validate.js';
import { toDecimal } from '../../lib/money.js';
import { page } from '../../lib/pagination.js';
import { normalizePhone } from '../../lib/phone.js';
import { withTx } from '../../lib/tenant.js';

const MANAGERS = ['OWNER', 'ENGINEER'];

const leadInput = z.object({
  name: z.string().min(2).max(200),
  contactName: z.string().max(200).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  email: z.string().email().max(200).optional().nullable(),
  source: z.string().max(100).optional().nullable(),
  title: z.string().max(200).optional().nullable(),
  value: moneyString.optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  nextFollowUpAt: dateString.optional().nullable(),
});

const leadUpdate = leadInput.partial().extend({
  stage: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'LOST']).optional(),
});

const opportunityInput = z.object({
  clientId: z.string().uuid(),
  title: z.string().min(2).max(200),
  value: moneyString.optional().nullable(),
  currencyId: z.string().uuid().optional().nullable(),
  probability: z.number().int().min(0).max(100).optional(),
  expectedCloseAt: dateString.optional().nullable(),
});

const stageInput = z.object({
  id: z.string().uuid(),
  stage: z.enum(['OPEN', 'WON', 'LOST']),
  lostReason: z.string().max(500).optional().nullable(),
});

const activityInput = z.object({
  entityType: z.enum(['LEAD', 'OPPORTUNITY']),
  entityId: z.string().uuid(),
  type: z.enum(['CALL', 'EMAIL', 'MEETING', 'VISIT']),
  dueAt: dateString.optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

const idInput = z.object({ id: z.string().uuid() });

const manager = (ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!MANAGERS.includes(user.role)) throw forbid();
  return user;
};

const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

export const crmResolvers = {
  Query: {
    crmLeads: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      return ctx.prisma.crmLead.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.stage ? { stage: args.stage } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    crmLead: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);
      return ctx.prisma.crmLead.findFirst({ where: { id, companyId: user.companyId } });
    },

    crmOpportunities: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      return ctx.prisma.crmOpportunity.findMany({
        where: {
          companyId: user.companyId,
          ...(args?.stage ? { stage: args.stage } : {}),
        },
        orderBy: { createdAt: 'desc' },
        ...page(args),
      });
    },

    crmActivities: async (
      _: unknown,
      { entityType, entityId }: any,
      ctx: Context
    ) => {
      const user = manager(ctx);
      await assertEntity(ctx, user.companyId, entityType, entityId);
      return ctx.prisma.crmActivity.findMany({
        where: { companyId: user.companyId, entityType, entityId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    },
  },

  Mutation: {
    createLead: async (_: unknown, { input }: any, ctx: Context) => {
      const user = manager(ctx);
      const data = parseInput(leadInput, input);
      if (data.branchId) {
        const b = await ctx.prisma.branch.findFirst({
          where: { id: data.branchId, companyId: user.companyId },
        });
        if (!b) throw new GraphQLError('Branch not found');
      }
      return ctx.prisma.crmLead.create({
        data: {
          companyId: user.companyId,
          branchId: data.branchId ?? null,
          name: data.name,
          contactName: data.contactName ?? null,
          phone: data.phone ? normalizePhone(data.phone) : null,
          email: data.email ?? null,
          source: data.source ?? null,
          title: data.title ?? null,
          value: data.value ? toDecimal(data.value) : null,
          currencyId: data.currencyId ?? null,
          notes: data.notes ?? null,
          nextFollowUpAt: data.nextFollowUpAt ? new Date(data.nextFollowUpAt) : null,
          ownerId: user.userId,
        },
      });
    },

    updateLead: async (_: unknown, { id, input }: any, ctx: Context) => {
      const user = manager(ctx);
      const data = parseInput(leadUpdate, input);
      const existing = await ctx.prisma.crmLead.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!existing) throw new GraphQLError('Lead not found');
      return ctx.prisma.crmLead.update({
        where: { id },
        data: {
          ...data,
          phone: data.phone ? normalizePhone(data.phone) : data.phone,
          value: data.value ? toDecimal(data.value) : undefined,
          nextFollowUpAt: data.nextFollowUpAt
            ? new Date(data.nextFollowUpAt)
            : data.nextFollowUpAt === null
              ? null
              : undefined,
        } as any,
      });
    },

    // Turns a lead into a client (if needed) and an open opportunity.
    convertLead: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);

      return withTx(ctx, async (tx) => {
        const lead = await tx.crmLead.findFirst({
          where: { id, companyId: user.companyId },
        });
        if (!lead) throw new GraphQLError('Lead not found');
        if (lead.stage === 'CONVERTED') throw new GraphQLError('This lead was already converted');
        if (lead.stage === 'LOST') throw new GraphQLError('A lost lead cannot be converted');

        const client = lead.clientId
          ? await tx.client.findFirstOrThrow({
              where: { id: lead.clientId, companyId: user.companyId },
            })
          : await tx.client.create({
              data: {
                companyId: user.companyId,
                type: lead.contactName ? 'COMPANY' : 'PERSON',
                name: lead.name,
                phone: lead.phone,
                email: lead.email,
              },
            });

        const opportunity = await tx.crmOpportunity.create({
          data: {
            companyId: user.companyId,
            leadId: lead.id,
            clientId: client.id,
            title: lead.title ?? `Opportunity for ${lead.name}`,
            value: lead.value,
            currencyId: lead.currencyId,
            probability: 10,
            ownerId: user.userId,
          },
        });

        await tx.crmLead.update({
          where: { id: lead.id },
          data: {
            stage: 'CONVERTED',
            clientId: client.id,
            convertedOpportunityId: opportunity.id,
          },
        });
        return opportunity;
      });
    },

    createOpportunity: async (_: unknown, { input }: any, ctx: Context) => {
      const user = manager(ctx);
      const data = parseInput(opportunityInput, input);
      const client = await ctx.prisma.client.findFirst({
        where: { id: data.clientId, companyId: user.companyId },
      });
      if (!client) throw new GraphQLError('Client not found');
      return ctx.prisma.crmOpportunity.create({
        data: {
          companyId: user.companyId,
          clientId: client.id,
          title: data.title,
          value: data.value ? toDecimal(data.value) : null,
          currencyId: data.currencyId ?? null,
          probability: data.probability ?? 10,
          expectedCloseAt: data.expectedCloseAt ? new Date(data.expectedCloseAt) : null,
          ownerId: user.userId,
        },
      });
    },

    setOpportunityStage: async (
      _: unknown,
      { input }: any,
      ctx: Context
    ) => {
      const user = manager(ctx);
      const data = parseInput(stageInput, input);
      const opp = await ctx.prisma.crmOpportunity.findFirst({
        where: { id: data.id, companyId: user.companyId },
      });
      if (!opp) throw new GraphQLError('Opportunity not found');
      if (data.stage === 'LOST' && !data.lostReason?.trim()) {
        throw new GraphQLError('Write why it was lost');
      }
      return ctx.prisma.crmOpportunity.update({
        where: { id: opp.id },
        data: {
          stage: data.stage,
          wonAt: data.stage === 'WON' ? new Date() : null,
          lostReason: data.stage === 'LOST' ? data.lostReason ?? null : null,
          probability: data.stage === 'WON' ? 100 : data.stage === 'LOST' ? 0 : opp.probability,
        },
      });
    },

    addCrmActivity: async (_: unknown, { input }: any, ctx: Context) => {
      const user = manager(ctx);
      const data = parseInput(activityInput, input);
      await assertEntity(ctx, user.companyId, data.entityType, data.entityId);
      return ctx.prisma.crmActivity.create({
        data: {
          companyId: user.companyId,
          entityType: data.entityType,
          entityId: data.entityId,
          type: data.type,
          dueAt: data.dueAt ? new Date(data.dueAt) : null,
          notes: data.notes ?? null,
          ownerId: user.userId,
        },
      });
    },

    completeCrmActivity: async (_: unknown, args: any, ctx: Context) => {
      const user = manager(ctx);
      const { id } = parseInput(idInput, args);
      const row = await ctx.prisma.crmActivity.findFirst({
        where: { id, companyId: user.companyId },
      });
      if (!row) throw new GraphQLError('Activity not found');
      return ctx.prisma.crmActivity.update({
        where: { id },
        data: { doneAt: new Date() },
      });
    },
  },

  CrmLead: {
    value: (l: any) => l.value?.toString() ?? null,
    nextFollowUpAt: (l: any) => isoDate(l.nextFollowUpAt ? new Date(l.nextFollowUpAt) : null),
    createdAt: (l: any) => l.createdAt.toISOString(),
    client: (l: any, _: unknown, ctx: Context) =>
      l.clientId ? ctx.prisma.client.findUnique({ where: { id: l.clientId } }) : null,
    owner: (l: any, _: unknown, ctx: Context) =>
      l.ownerId ? ctx.prisma.user.findUnique({ where: { id: l.ownerId } }) : null,
    convertedOpportunity: (l: any, _: unknown, ctx: Context) =>
      l.convertedOpportunityId
        ? ctx.prisma.crmOpportunity.findUnique({ where: { id: l.convertedOpportunityId } })
        : null,
  },

  CrmOpportunity: {
    value: (o: any) => o.value?.toString() ?? null,
    expectedCloseAt: (o: any) =>
      isoDate(o.expectedCloseAt ? new Date(o.expectedCloseAt) : null),
    wonAt: (o: any) => o.wonAt?.toISOString() ?? null,
    createdAt: (o: any) => o.createdAt.toISOString(),
    client: (o: any, _: unknown, ctx: Context) =>
      o.clientId ? ctx.prisma.client.findUnique({ where: { id: o.clientId } }) : null,
    lead: (o: any, _: unknown, ctx: Context) =>
      o.leadId ? ctx.prisma.crmLead.findUnique({ where: { id: o.leadId } }) : null,
    owner: (o: any, _: unknown, ctx: Context) =>
      o.ownerId ? ctx.prisma.user.findUnique({ where: { id: o.ownerId } }) : null,
  },

  CrmActivity: {
    dueAt: (a: any) => a.dueAt?.toISOString() ?? null,
    doneAt: (a: any) => a.doneAt?.toISOString() ?? null,
    createdAt: (a: any) => a.createdAt.toISOString(),
    owner: (a: any, _: unknown, ctx: Context) =>
      a.ownerId ? ctx.prisma.user.findUnique({ where: { id: a.ownerId } }) : null,
  },
};

// A lead or opportunity must belong to the caller's company.
async function assertEntity(
  ctx: Context,
  companyId: string,
  entityType: string,
  entityId: string
) {
  const found =
    entityType === 'LEAD'
      ? await ctx.prisma.crmLead.findFirst({ where: { id: entityId, companyId } })
      : await ctx.prisma.crmOpportunity.findFirst({
          where: { id: entityId, companyId },
        });
  if (!found) throw new GraphQLError('Not found');
}
