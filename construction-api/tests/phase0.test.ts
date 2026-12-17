import { describe, it, expect } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser, makeClient, makeProject } from './helpers/factory.js';
import { normalizePhone, phoneVariants } from '../src/lib/phone.js';

describe('phone forms', () => {
  it('normalizes the ways a Tanzanian number is typed', () => {
    expect(normalizePhone('0712 345 678')).toBe('+255712345678');
    expect(normalizePhone('+255712345678')).toBe('+255712345678');
    expect(normalizePhone('255712345678')).toBe('+255712345678');
    expect(normalizePhone('00255712345678')).toBe('+255712345678');
  });

  it('searches the common stored forms', () => {
    expect(phoneVariants('0712345678')).toEqual(
      expect.arrayContaining(['0712345678', '+255712345678', '255712345678'])
    );
  });
});

const setup = async () => {
  const company = await makeCompany('Phase Zero Co');
  const client = await makeClient(company.id);
  const project = await makeProject(company.id, client.id);
  const owner = await makeUser(company.id, 'OWNER');
  return { company, client, project, owner };
};

describe('budget line changes', () => {
  const createLine = async (ctx: any, amount: string) => {
    const res = await gql(
      `mutation($input: BudgetLineInput!) { createBudgetLine(input: $input) { id } }`,
      { input: { projectId: ctx.project.id, category: 'Materials', plannedAmount: amount } },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    return res.data!.createBudgetLine.id as string;
  };

  it('refuses a change that would put the lines above the project budget', async () => {
    const ctx = await setup();
    const id = await createLine(ctx, '4000000');

    const res = await gql(
      `mutation($id: ID!, $newAmount: String!, $reason: String!) {
        changeBudgetLine(id: $id, newAmount: $newAmount, reason: $reason) { id }
      }`,
      { id, newAmount: '11000000', reason: 'Cement price rose' },
      ctx.owner
    );
    expect(res.errors?.[0].message).toContain('more than the project budget');
  });

  it('returns the real spent and remaining amounts', async () => {
    const ctx = await setup();
    const id = await createLine(ctx, '2000000');

    await gql(
      `mutation($input: ExpenseInput!) { addExpense(input: $input) { id } }`,
      {
        input: {
          projectId: ctx.project.id,
          budgetLineId: id,
          amount: '500000',
          description: 'Cement',
          spentOn: new Date().toISOString(),
        },
      },
      ctx.owner
    );

    const res = await gql(
      `mutation($id: ID!, $newAmount: String!, $reason: String!) {
        changeBudgetLine(id: $id, newAmount: $newAmount, reason: $reason) {
          plannedAmount spentAmount remaining
        }
      }`,
      { id, newAmount: '3000000', reason: 'More materials needed' },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.changeBudgetLine.spentAmount).toBe('500000');
    expect(res.data!.changeBudgetLine.remaining).toBe('2500000');
  });
});

describe('project updates', () => {
  it('does not require a clientId when editing', async () => {
    const ctx = await setup();
    const res = await gql(
      `mutation($id: ID!, $input: ProjectUpdateInput!) {
        updateProject(id: $id, input: $input) { id name }
      }`,
      {
        id: ctx.project.id,
        input: {
          name: 'Renamed project',
          type: 'HOUSE',
          siteLat: -6.8,
          siteLng: 39.28,
          totalBudget: '10000000',
        },
      },
      ctx.owner
    );
    expect(res.errors).toBeUndefined();
    expect(res.data!.updateProject.name).toBe('Renamed project');
  });
});
