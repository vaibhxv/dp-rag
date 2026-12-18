import weaviate from 'weaviate-client';
import { describe, expect, it } from 'vitest';
import { scopeFilter } from './retrieval.service.js';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const filter = weaviate.filter;

describe('scopeFilter', () => {
  it('searches everything when nothing is archived', () => {
    expect(scopeFilter(filter, {}, [])).toEqual({ filters: undefined });
    expect(scopeFilter(filter, { archived: false }, [])).toEqual({
      filters: undefined,
    });
  });

  it('leaves archived documents out by default', () => {
    expect(scopeFilter(filter, {}, [A, B])).toEqual({
      filters: filter.byProperty('documentId').containsNone([A, B]),
    });
  });

  it('searches only archived documents when archived=true', () => {
    expect(scopeFilter(filter, { archived: true }, [A, B])).toEqual({
      filters: filter.byProperty('documentId').containsAny([A, B]),
    });
  });

  it('matches nothing in archive mode when the archive is empty', () => {
    expect(scopeFilter(filter, { archived: true }, [])).toBe('empty');
  });

  it('scopes to one document that is in the searched pool', () => {
    const one = { filters: filter.byProperty('documentId').equal(C) };
    expect(scopeFilter(filter, { documentId: C }, [A])).toEqual(one);
    expect(scopeFilter(filter, { documentId: A, archived: true }, [A])).toEqual(
      { filters: filter.byProperty('documentId').equal(A) },
    );
  });

  it('matches nothing when the scoped document is outside the pool', () => {
    // Archived document while searching active ones.
    expect(scopeFilter(filter, { documentId: A }, [A])).toBe('empty');
    // Active document while searching the archive.
    expect(scopeFilter(filter, { documentId: C, archived: true }, [A])).toBe(
      'empty',
    );
  });
});
