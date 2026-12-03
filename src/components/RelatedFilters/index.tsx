import defineMessages from '@app/utils/defineMessages';
import type { Language } from '@server/lib/settings';
import { sortBy } from 'lodash';
import { useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import Select from 'react-select';
import useSWR from 'swr';

const messages = defineMessages('components.RelatedFilters', {
  hideLanguages: 'Hide Languages',
  noLanguagesHidden: 'None',
  minRating: 'Minimum Rating',
  minVotes: 'Minimum Votes',
  any: 'Any',
  ratingOption: '{rating}+',
  votesOption: '{votes}+',
});

export interface RelatedFilterValues {
  excludeLanguages?: string;
  voteAverageGte?: number;
  voteCountGte?: number;
}

const STORAGE_KEY = 'related-filters';
const RATINGS = [5, 6, 6.5, 7, 7.5, 8];
const VOTES = [50, 100, 500, 1000, 2000, 5000];

const readStored = (): RelatedFilterValues => {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    return {
      excludeLanguages:
        typeof parsed.excludeLanguages === 'string' && parsed.excludeLanguages
          ? parsed.excludeLanguages
          : undefined,
      voteAverageGte: Number(parsed.voteAverageGte) || undefined,
      voteCountGte: Number(parsed.voteCountGte) || undefined,
    };
  } catch {
    return {};
  }
};

/**
 * Filters for the Recommendations and Similar lists. Remembered in this
 * browser, so the same choices apply on every title's lists.
 */
export const useRelatedFilters = () => {
  const [filters, setFiltersState] = useState<RelatedFilterValues>({});

  useEffect(() => {
    setFiltersState(readStored());
  }, []);

  const setFilters = (next: RelatedFilterValues) => {
    setFiltersState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage unavailable; the filters still apply for this page.
    }
  };

  // Only defined values, so the request carries no empty parameters.
  const queryOptions = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined)
  );

  return { filters, setFilters, queryOptions };
};

const selectClass =
  'w-full rounded-md border border-gray-500 bg-gray-700 text-sm text-white';

const RelatedFilters = ({
  filters,
  setFilters,
}: {
  filters: RelatedFilterValues;
  setFilters: (next: RelatedFilterValues) => void;
}) => {
  const intl = useIntl();
  const { data: languages } = useSWR<Language[]>('/api/v1/languages');
  const languageOptions = useMemo(
    () =>
      sortBy(
        (languages ?? []).map((language) => ({
          value: language.iso_639_1,
          label:
            intl.formatDisplayName(language.iso_639_1, {
              type: 'language',
              fallback: 'none',
            }) ?? language.english_name,
        })),
        'label'
      ),
    [intl, languages]
  );
  const hidden = filters.excludeLanguages?.split('|') ?? [];

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-4">
      <div className="sm:col-span-2">
        <span className="mb-1 block text-sm font-semibold text-gray-300">
          {intl.formatMessage(messages.hideLanguages)}
        </span>
        <Select<{ value: string; label: string }, true>
          isMulti
          className="react-select-container"
          classNamePrefix="react-select"
          placeholder={intl.formatMessage(messages.noLanguagesHidden)}
          options={languageOptions}
          value={languageOptions.filter((option) =>
            hidden.includes(option.value)
          )}
          onChange={(selected) =>
            setFilters({
              ...filters,
              excludeLanguages:
                selected.map((option) => option.value).join('|') || undefined,
            })
          }
        />
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-gray-300">
          {intl.formatMessage(messages.minRating)}
        </span>
        <select
          className={selectClass}
          value={filters.voteAverageGte ?? ''}
          onChange={(e) =>
            setFilters({
              ...filters,
              voteAverageGte: Number(e.target.value) || undefined,
            })
          }
        >
          <option value="">{intl.formatMessage(messages.any)}</option>
          {RATINGS.map((rating) => (
            <option key={rating} value={rating}>
              {intl.formatMessage(messages.ratingOption, { rating })}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-gray-300">
          {intl.formatMessage(messages.minVotes)}
        </span>
        <select
          className={selectClass}
          value={filters.voteCountGte ?? ''}
          onChange={(e) =>
            setFilters({
              ...filters,
              voteCountGte: Number(e.target.value) || undefined,
            })
          }
        >
          <option value="">{intl.formatMessage(messages.any)}</option>
          {VOTES.map((votes) => (
            <option key={votes} value={votes}>
              {intl.formatMessage(messages.votesOption, {
                votes: intl.formatNumber(votes),
              })}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
};

export default RelatedFilters;
