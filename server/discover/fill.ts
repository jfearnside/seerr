import { applyPostFilter } from '@server/discover/postFilter';
import type { HonestPage, ListResult, PostFilterSpec } from './types';

interface TmdbPage<T> {
  results: T[];
  total_pages: number;
  total_results: number;
}

// TMDB serves at most 500 pages of discover results.
const TMDB_MAX_PAGE = 500;

/**
 * Fetch TMDB discover pages and return a result whose pagination tells the
 * truth about what the user will actually see.
 *
 * When no post-filter is active (common case), exactly one TMDB call is made
 * and the response is honest.
 *
 * When a post-filter IS active (language exclude, TV country exclude), each
 * requested page maps to its own fixed block of `batchSize` TMDB pages, so
 * consecutive pages never overlap and every TMDB result is seen exactly once.
 * The page returns whatever survives the filter (possibly fewer or more than
 * 20 results), and `paginationIsEstimate` tells the client not to treat a short
 * page as the end of the list.
 */
export async function fillPage<T extends ListResult>(
  fetch: (page: number) => Promise<TmdbPage<T>>,
  postFilter: PostFilterSpec,
  requestedPage: number,
  batchSize = 4
): Promise<HonestPage<T>> {
  const hasPostFilter =
    !!postFilter.excludeLanguages?.length ||
    !!postFilter.excludeCountries?.length;

  if (!hasPostFilter) {
    const res = await fetch(requestedPage);
    return {
      page: requestedPage,
      totalPages: res.total_pages,
      totalResults: res.total_results,
      results: res.results,
      paginationIsEstimate: false,
    };
  }

  const firstTmdbPage = (requestedPage - 1) * batchSize + 1;
  const first = await fetch(firstTmdbPage);
  const lastAvailable = Math.min(first.total_pages, TMDB_MAX_PAGE);
  const lastTmdbPage = Math.min(firstTmdbPage + batchSize - 1, lastAvailable);

  const rest = await Promise.all(
    Array.from({ length: Math.max(lastTmdbPage - firstTmdbPage, 0) }, (_, i) =>
      fetch(firstTmdbPage + 1 + i)
    )
  );

  const { filtered } = applyPostFilter(
    [first, ...rest].flatMap((res) => res.results),
    postFilter
  );

  return {
    page: requestedPage,
    totalPages: Math.ceil(lastAvailable / batchSize),
    totalResults: first.total_results,
    results: filtered,
    paginationIsEstimate: true,
  };
}
