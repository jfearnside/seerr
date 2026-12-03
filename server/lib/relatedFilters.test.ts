import {
  fetchRelatedPage,
  matchesRelatedFilters,
  parseRelatedFilters,
} from '@server/lib/relatedFilters';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const item = (id: number, lang: string, avg: number, count: number) => ({
  id,
  original_language: lang,
  vote_average: avg,
  vote_count: count,
});

describe('parseRelatedFilters', () => {
  it('returns undefined when no filter is set', () => {
    assert.equal(parseRelatedFilters({ page: '1' }), undefined);
  });

  it('drops placeholder and invalid language codes', () => {
    assert.deepEqual(
      parseRelatedFilters({ excludeLanguages: 'hi|all|server|x|ta' })
        ?.excludeLanguages,
      ['hi', 'ta']
    );
  });

  it('ignores zero and non-numeric thresholds', () => {
    assert.equal(
      parseRelatedFilters({ voteAverageGte: '0', voteCountGte: 'abc' }),
      undefined
    );
  });
});

describe('matchesRelatedFilters', () => {
  it('applies language, rating and vote filters together', () => {
    const filters = {
      excludeLanguages: ['hi'],
      voteAverageGte: 7,
      voteCountGte: 100,
    };
    assert.equal(matchesRelatedFilters(item(1, 'en', 7.5, 500), filters), true);
    assert.equal(matchesRelatedFilters(item(2, 'hi', 9, 900), filters), false);
    assert.equal(
      matchesRelatedFilters(item(3, 'en', 6.9, 900), filters),
      false
    );
    assert.equal(matchesRelatedFilters(item(4, 'en', 8, 99), filters), false);
  });
});

describe('fetchRelatedPage', () => {
  const pages: Record<number, ReturnType<typeof item>[]> = {
    1: [item(1, 'en', 8, 1000), item(2, 'hi', 8, 1000)],
    2: [item(3, 'hi', 7, 10), item(4, 'en', 7, 10)],
    3: [item(5, 'en', 6, 10)],
  };
  const requested: number[] = [];
  const fetchPage = async (page: number) => {
    requested.push(page);
    return {
      page,
      total_pages: 3,
      total_results: 5,
      results: pages[page] ?? [],
    };
  };

  it('passes through unfiltered requests', async () => {
    requested.length = 0;
    const result = await fetchRelatedPage(2, undefined, fetchPage);
    assert.deepEqual(requested, [2]);
    assert.equal(result.paginationIsEstimate, undefined);
  });

  it('batches TMDB pages without overlap and filters them', async () => {
    requested.length = 0;
    const filters = { excludeLanguages: ['hi'] };
    const first = await fetchRelatedPage(1, filters, fetchPage);
    const second = await fetchRelatedPage(2, filters, fetchPage);
    assert.deepEqual(requested, [1, 2, 3]);
    assert.deepEqual(
      first.results.map((r) => r.id),
      [1, 4]
    );
    assert.deepEqual(
      second.results.map((r) => r.id),
      [5]
    );
    assert.equal(first.total_pages, 2);
    assert.equal(first.paginationIsEstimate, true);
  });
});
