import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser } from './helpers/factory.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('CRM Co');
  const other = await makeCompany('Other CRM Co');
  const owner = await makeUser(company.id, 'OWNER');
  const engineer = await makeUser(company.id, 'ENGINEER');
  const worker = await makeUser(company.id, 'WORKER');
  const otherOwner = await makeUser(other.id, 'OWNER');
  ctx = { company, other, owner, engineer, worker, otherOwner };
});

describe('CRM', () => {
  let leadId = '';
  let opportunityId = '';

  it('creates a lead and normalizes the phone', async () => {
    const res = await gql(
      `mutation($input: LeadInput!) {
        createLead(input: $input) { id name stage phone }
      }`,
      {
        input: {
          name: 'Acme Ltd',
          contactName: 'Juma',
          phone: '0712 345 678',
          value: '5000000',
          title: 'New warehouse',
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.createLead.stage).toBe('NEW');
    expect(res.data!.createLead.phone).toBe('+255712345678');
    leadId = res.data!.createLead.id;
  });

  it('a worker cannot see or create leads', async () => {
    const read = await gql(`query { crmLeads { id } }`, {}, ctx.worker);
    expect(read.errors?.[0].code).toBe('FORBIDDEN');
    const write = await gql(
      `mutation($input: LeadInput!) { createLead(input: $input) { id } }`,
      { input: { name: 'Nope' } },
      ctx.worker
    );
    expect(write.errors?.[0].code).toBe('FORBIDDEN');
  });

  it('converts a lead into a client and an opportunity', async () => {
    const res = await gql(
      `mutation($id: ID!) {
        convertLead(id: $id) { id title stage client { name } }
      }`,
      { id: leadId },
      ctx.engineer
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.convertLead.client.name).toBe('Acme Ltd');
    expect(res.data!.convertLead.stage).toBe('OPEN');
    opportunityId = res.data!.convertLead.id;

    const lead = await gql(
      `query($id: ID!) {
        crmLead(id: $id) { stage convertedOpportunity { id } }
      }`,
      { id: leadId },
      ctx.owner
    );
    expect(lead.data!.crmLead.stage).toBe('CONVERTED');
    expect(lead.data!.crmLead.convertedOpportunity.id).toBe(opportunityId);

    const again = await gql(
      `mutation($id: ID!) { convertLead(id: $id) { id } }`,
      { id: leadId },
      ctx.owner
    );
    expect(again.errors).toBeDefined();
  });

  it('a lost opportunity needs a reason, a won one gets a date', async () => {
    const noReason = await gql(
      `mutation($input: OpportunityStageInput!) {
        setOpportunityStage(input: $input) { id }
      }`,
      { input: { id: opportunityId, stage: 'LOST' } },
      ctx.owner
    );
    expect(noReason.errors).toBeDefined();

    const lost = await gql(
      `mutation($input: OpportunityStageInput!) {
        setOpportunityStage(input: $input) { stage lostReason }
      }`,
      { input: { id: opportunityId, stage: 'LOST', lostReason: 'Price too high' } },
      ctx.owner
    );
    expect(lost.data!.setOpportunityStage.stage).toBe('LOST');
    expect(lost.data!.setOpportunityStage.lostReason).toBe('Price too high');

    const created = await gql(
      `mutation($input: OpportunityInput!) {
        createOpportunity(input: $input) { id }
      }`,
      {
        input: {
          clientId: (await gql(`query { clients(take: 10) { id } }`, {}, ctx.owner)).data!.clients[0].id,
          title: 'Road works',
          value: '9000000',
        },
      },
      ctx.owner
    );
    const won = await gql(
      `mutation($input: OpportunityStageInput!) {
        setOpportunityStage(input: $input) { stage wonAt probability }
      }`,
      { input: { id: created.data!.createOpportunity.id, stage: 'WON' } },
      ctx.owner
    );
    expect(won.data!.setOpportunityStage.stage).toBe('WON');
    expect(won.data!.setOpportunityStage.wonAt).toBeTruthy();
    expect(won.data!.setOpportunityStage.probability).toBe(100);
  });

  it('records and completes a follow-up activity', async () => {
    const added = await gql(
      `mutation($input: CrmActivityInput!) {
        addCrmActivity(input: $input) { id type doneAt }
      }`,
      {
        input: {
          entityType: 'OPPORTUNITY',
          entityId: opportunityId,
          type: 'CALL',
          notes: 'Call the client',
        },
      },
      ctx.owner
    );
    expect(added.errors).toBeUndefined();

    const done = await gql(
      `mutation($id: ID!) { completeCrmActivity(id: $id) { doneAt } }`,
      { id: added.data!.addCrmActivity.id },
      ctx.owner
    );
    expect(done.data!.completeCrmActivity.doneAt).toBeTruthy();

    const list = await gql(
      `query($id: ID!) { crmActivities(entityType: "OPPORTUNITY", entityId: $id) { id doneAt } }`,
      { id: opportunityId },
      ctx.owner
    );
    expect(list.data!.crmActivities).toHaveLength(1);
  });

  it('is tenant isolated', async () => {
    const leads = await gql(`query { crmLeads { id } }`, {}, ctx.otherOwner);
    const opps = await gql(`query { crmOpportunities { id } }`, {}, ctx.otherOwner);
    expect(leads.data!.crmLeads).toHaveLength(0);
    expect(opps.data!.crmOpportunities).toHaveLength(0);
  });
});
