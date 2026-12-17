import { describe, it, expect, beforeAll } from 'vitest';
import { gql } from './helpers/server.js';
import { makeCompany, makeUser, makeClient } from './helpers/factory.js';
import { page, MAX_PAGE_SIZE } from '../src/lib/pagination.js';

let ctx: any;

beforeAll(async () => {
  const company = await makeCompany('Paging Co');
  const owner = await makeUser(company.id, 'OWNER');
  for (let i = 0; i < 55; i++) await makeClient(company.id, `Client ${String(i).padStart(2, '0')}`);
  ctx = { company, owner };
});

const list = (args = '') =>
  gql(`query { clients${args} { id } }`, {}, ctx.owner);

describe('pagination', () => {
  it('bounds and normalizes arguments', () => {
    expect(page({})).toEqual({ skip: 0, take: 50 });
    expect(page({ skip: -5, take: 1000 })).toEqual({ skip: 0, take: MAX_PAGE_SIZE });
    expect(page({ skip: '10' as any, take: 25 })).toEqual({ skip: 10, take: 25 });
  });

  it('returns one bounded page by default and honors skip/take', async () => {
    expect((await list()).data!.clients).toHaveLength(50);

    const all = await list('(take: 100)');
    expect(all.data!.clients).toHaveLength(55);

    const second = await list('(skip: 50, take: 10)');
    expect(second.data!.clients).toHaveLength(5);

    const capped = await list('(take: 1000)');
    expect(capped.data!.clients).toHaveLength(55); // 55 rows, capped at 100
  });
});
