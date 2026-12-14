import { describe, it, expect } from 'vitest';
import { gql } from './helpers/server.js';

describe('setup', () => {
  it('answers the health query', async () => {
    const res = await gql('query { health }');
    expect(res.errors).toBeUndefined();
    expect(res.data?.health).toBe('Construction API is running');
  });

  it('returns nothing for me when not logged in', async () => {
    const res = await gql('query { me { id } }');
    expect(res.data?.me).toBeNull();
  });
});
