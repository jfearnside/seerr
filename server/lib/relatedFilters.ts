/**
 * Optional filters for the Recommendations and Similar lists. TMDB has no
 * filter parameters on those endpoints, so results are filtered here. When a
 * filter is active, each requested page covers BATCH TMDB pages so filtered
 * pages are not left nearly empty, and the page count is marked as estimated.
 */

export interface RelatedFilters {
  excludeLanguages?: string[];
  voteAverageGte?: number;
  voteCountGte?: number;
}

interface RelatedItem {
  original_language?: string;
  vote_average?: number;
  vote_count?: number;
}

interface TmdbPage<T> {
  page: number;
  total_pages: number;
  total_results: number;
  results: T[];
}

const BATCH = 2;
const TMDB_MAX_PAGE = 500;

const positive = (value: unknown): number | undefined => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export const parseRelatedFilters = (
  query: Record<string, unknown>
): RelatedFilters | undefined => {
  const excludeLanguages =
    typeof query.excludeLanguages === 'string'
      ? query.excludeLanguages
          .split(/[|,]/)
          .map((code) => code.trim())
          .filter(
            (code) =>
              /^[a-z]{2,3}$/.test(code) && code !== 'all' && code !== 'server'
          )
      : [];
  const filters: RelatedFilters = {
    excludeLanguages: excludeLanguages.length ? excludeLanguages : undefined,
    voteAverageGte: positive(query.voteAverageGte),
    voteCountGte: positive(query.voteCountGte),
  };

  return filters.excludeLanguages ||
    filters.voteAverageGte ||
    filters.voteCountGte
    ? filters
    : undefined;
};

export const matchesRelatedFilters = (
  item: RelatedItem,
  filters: RelatedFilters
): boolean =>
  !(
    filters.excludeLanguages &&
    item.original_language &&
    filters.excludeLanguages.includes(item.original_language)
  ) &&
  (filters.voteAverageGte === undefined ||
    (item.vote_average ?? 0) >= filters.voteAverageGte) &&
  (filters.voteCountGte === undefined ||
    (item.vote_count ?? 0) >= filters.voteCountGte);

/**
 * Fetches the requested page, applying filters when given. Without filters
 * this is a single pass-through TMDB request.
 */
export const fetchRelatedPage = async <T extends RelatedItem>(
  page: number,
  filters: RelatedFilters | undefined,
  fetchPage: (page: number) => Promise<TmdbPage<T>>
): Promise<TmdbPage<T> & { paginationIsEstimate?: boolean }> => {
  const requested = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;

  if (!filters) {
    return fetchPage(requested);
  }

  const firstTmdbPage = (requested - 1) * BATCH + 1;
  const first = await fetchPage(firstTmdbPage);
  const lastAvailable = Math.min(first.total_pages, TMDB_MAX_PAGE);
  const rest = await Promise.all(
    Array.from({ length: BATCH - 1 }, (_, i) => firstTmdbPage + i + 1)
      .filter((p) => p <= lastAvailable)
      .map((p) => fetchPage(p))
  );

  const seen = new Set<unknown>();
  const results = [first, ...rest]
    .flatMap((response) => response.results)
    .filter((item) => {
      const id = (item as { id?: unknown }).id;
      if (seen.has(id)) return false;
      seen.add(id);
      return matchesRelatedFilters(item, filters);
    });

  return {
    page: requested,
    total_pages: Math.max(1, Math.ceil(lastAvailable / BATCH)),
    total_results: first.total_results,
    results,
    paginationIsEstimate: true,
  };
};
