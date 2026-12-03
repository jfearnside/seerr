import Badge from '@app/components/Common/Badge';
import Button from '@app/components/Common/Button';
import CachedImage from '@app/components/Common/CachedImage';
import Header from '@app/components/Common/Header';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import PageTitle from '@app/components/Common/PageTitle';
import defineMessages from '@app/utils/defineMessages';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FilmIcon,
  TvIcon,
} from '@heroicons/react/24/outline';
import type {
  CalendarItem,
  CalendarResponse,
} from '@server/interfaces/api/calendarInterfaces';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('components.Calendar', {
  calendar: 'Calendar',
  subtext:
    'Upcoming episodes and movie releases for everything Sonarr and Radarr are monitoring.',
  today: 'Today',
  tomorrow: 'Tomorrow',
  all: 'All',
  series: 'Series',
  movies: 'Movies',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  noItems: 'Nothing scheduled this month.',
  downloaded: 'Downloaded',
  inCinemas: 'In Cinemas',
  digital: 'Digital Release',
  physical: 'Physical Release',
  episode: 'S{season}E{episode}',
  failedServers: 'Could not reach: {servers}',
  loadError: 'Unable to load the calendar.',
});

type MediaFilter = 'all' | 'tv' | 'movie';

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local calendar day an item belongs to. Movie release dates are dates, not times. */
const itemDay = (item: CalendarItem) =>
  item.mediaType === 'movie'
    ? item.date.slice(0, 10)
    : isoDay(new Date(item.date));

const imageType = (url: string): 'tmdb' | 'tvdb' =>
  url.includes('thetvdb.com') ? 'tvdb' : 'tmdb';

const CalendarEntry = ({ item }: { item: CalendarItem }) => {
  const intl = useIntl();
  const href = item.tmdbId
    ? `/${item.mediaType === 'movie' ? 'movie' : 'tv'}/${item.tmdbId}`
    : undefined;

  const releaseLabel =
    item.releaseType === 'cinema'
      ? messages.inCinemas
      : item.releaseType === 'digital'
        ? messages.digital
        : messages.physical;

  const content = (
    <div className="flex h-full items-center gap-3 rounded-lg bg-gray-800 p-2 ring-1 ring-gray-700 transition hover:bg-gray-700">
      <div className="relative h-20 w-14 flex-shrink-0 overflow-hidden rounded bg-gray-900">
        {item.posterUrl ? (
          <CachedImage
            type={imageType(item.posterUrl)}
            src={item.posterUrl}
            alt=""
            fill
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-gray-500">
            {item.mediaType === 'movie' ? (
              <FilmIcon className="h-6 w-6" />
            ) : (
              <TvIcon className="h-6 w-6" />
            )}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold text-white">{item.title}</div>
        {item.mediaType === 'tv' ? (
          <div className="truncate text-sm text-gray-300">
            {intl.formatMessage(messages.episode, {
              season: pad(item.seasonNumber ?? 0),
              episode: pad(item.episodeNumber ?? 0),
            })}
            {item.episodeTitle ? ` · ${item.episodeTitle}` : ''}
          </div>
        ) : (
          item.year && <div className="text-sm text-gray-300">{item.year}</div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {item.mediaType === 'tv' ? (
            <span className="text-xs text-gray-400">
              {intl.formatTime(item.date, {
                hour: 'numeric',
                minute: '2-digit',
              })}
              {item.network ? ` · ${item.network}` : ''}
            </span>
          ) : (
            <Badge badgeType="primary">
              {intl.formatMessage(releaseLabel)}
            </Badge>
          )}
          {item.hasFile && (
            <Badge badgeType="success">
              {intl.formatMessage(messages.downloaded)}
            </Badge>
          )}
        </div>
      </div>
    </div>
  );

  return href ? (
    <Link href={href} className="block">
      {content}
    </Link>
  ) : (
    content
  );
};

const Calendar = () => {
  const intl = useIntl();
  const now = new Date();
  const todayKey = isoDay(now);
  const [month, setMonth] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1)
  );
  const [filter, setFilter] = useState<MediaFilter>('all');
  const todayRef = useRef<HTMLDivElement>(null);

  const start = isoDay(month);
  const end = isoDay(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  const isCurrentMonth =
    month.getFullYear() === now.getFullYear() &&
    month.getMonth() === now.getMonth();

  const { data, error } = useSWR<CalendarResponse>(
    `/api/v1/calendar?start=${start}&end=${end}`
  );

  const days = useMemo(() => {
    const grouped = new Map<string, CalendarItem[]>();
    for (const item of data?.items ?? []) {
      if (filter !== 'all' && item.mediaType !== filter) continue;
      const key = itemDay(item);
      if (key < start || key > end) continue;
      grouped.set(key, [...(grouped.get(key) ?? []), item]);
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data, filter, start, end]);

  // The first day on or after today, so the current month opens there.
  const anchorDay = days.find(([key]) => key >= todayKey)?.[0];

  useEffect(() => {
    if (isCurrentMonth && todayRef.current) {
      todayRef.current.scrollIntoView({ block: 'start' });
    }
    // Only when the month's data first arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const dayLabel = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const tomorrow = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1
    );
    const weekday = intl.formatDate(date, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    if (key === todayKey)
      return `${intl.formatMessage(messages.today)} · ${weekday}`;
    if (key === isoDay(tomorrow))
      return `${intl.formatMessage(messages.tomorrow)} · ${weekday}`;
    return weekday;
  };

  const filters: { key: MediaFilter; label: string }[] = [
    { key: 'all', label: intl.formatMessage(messages.all) },
    { key: 'tv', label: intl.formatMessage(messages.series) },
    { key: 'movie', label: intl.formatMessage(messages.movies) },
  ];

  return (
    <>
      <PageTitle title={intl.formatMessage(messages.calendar)} />
      <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <Header subtext={intl.formatMessage(messages.subtext)}>
          {intl.formatMessage(messages.calendar)}
        </Header>
        <div className="flex flex-wrap items-center gap-2">
          <span className="isolate inline-flex rounded-md shadow-sm">
            {filters.map((f, i) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`relative inline-flex items-center border border-gray-500 px-3 py-2 text-sm font-medium focus:z-10 ${
                  i === 0 ? 'rounded-l-md' : '-ml-px'
                } ${i === filters.length - 1 ? 'rounded-r-md' : ''} ${
                  filter === f.key
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </span>
          <Button
            buttonType="ghost"
            aria-label={intl.formatMessage(messages.previousMonth)}
            onClick={() =>
              setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
            }
          >
            <ChevronLeftIcon />
          </Button>
          <span className="w-36 text-center text-lg font-semibold text-white">
            {intl.formatDate(month, { month: 'long', year: 'numeric' })}
          </span>
          <Button
            buttonType="ghost"
            aria-label={intl.formatMessage(messages.nextMonth)}
            onClick={() =>
              setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
            }
          >
            <ChevronRightIcon />
          </Button>
          {!isCurrentMonth && (
            <Button
              buttonType="default"
              onClick={() =>
                setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
              }
            >
              {intl.formatMessage(messages.today)}
            </Button>
          )}
        </div>
      </div>
      {data?.failedServers.length ? (
        <div className="mb-4 rounded-md bg-yellow-600/20 px-4 py-2 text-sm text-yellow-200 ring-1 ring-yellow-600/50">
          {intl.formatMessage(messages.failedServers, {
            servers: data.failedServers.join(', '),
          })}
        </div>
      ) : null}
      {error ? (
        <div className="py-24 text-center text-gray-400">
          {intl.formatMessage(messages.loadError)}
        </div>
      ) : !data ? (
        <LoadingSpinner />
      ) : days.length === 0 ? (
        <div className="py-24 text-center text-gray-400">
          {intl.formatMessage(messages.noItems)}
        </div>
      ) : (
        <div className="space-y-6">
          {days.map(([key, items]) => (
            <div
              key={key}
              ref={key === anchorDay ? todayRef : undefined}
              className={`scroll-mt-20 ${key < todayKey ? 'opacity-60' : ''}`}
            >
              <h3
                className={`mb-2 text-lg font-semibold ${
                  key === todayKey ? 'text-indigo-400' : 'text-gray-200'
                }`}
              >
                {dayLabel(key)}
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                  <CalendarEntry
                    key={`${item.mediaType}-${item.tmdbId}-${item.seasonNumber}-${item.episodeNumber}-${item.releaseType}-${item.title}`}
                    item={item}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default Calendar;
