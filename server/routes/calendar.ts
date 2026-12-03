import RadarrAPI from '@server/api/servarr/radarr';
import type { SonarrCalendarEpisode } from '@server/api/servarr/sonarr';
import SonarrAPI from '@server/api/servarr/sonarr';
import TheMovieDb from '@server/api/themoviedb';
import type {
  CalendarItem,
  CalendarResponse,
} from '@server/interfaces/api/calendarInterfaces';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { Router } from 'express';

const calendarRoutes = Router();

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 62;

const poster = (
  images: { coverType: string; url?: string; remoteUrl?: string }[]
): string | undefined =>
  images.find((image) => image.coverType === 'poster')?.remoteUrl;

const day = (iso: string): string => iso.slice(0, 10);

/**
 * Upcoming and recent episodes and movie releases from the configured
 * Sonarr and Radarr servers (monitored items only), for a date range.
 */
calendarRoutes.get('/', async (req, res, next) => {
  const start = String(req.query.start ?? '');
  const end = String(req.query.end ?? '');

  if (!DATE_PATTERN.test(start) || !DATE_PATTERN.test(end)) {
    return next({ status: 400, message: 'start and end must be YYYY-MM-DD.' });
  }

  const rangeDays =
    (Date.parse(end) - Date.parse(start)) / (24 * 60 * 60 * 1000);
  if (!(rangeDays >= 0 && rangeDays <= MAX_RANGE_DAYS)) {
    return next({ status: 400, message: 'Invalid date range.' });
  }

  const settings = getSettings();
  const tmdb = new TheMovieDb();
  const items: CalendarItem[] = [];
  const seen = new Set<string>();
  const failedServers: string[] = [];
  const tvdbToTmdb = new Map<number, number | undefined>();

  const resolveTmdbId = async (
    series: NonNullable<SonarrCalendarEpisode['series']>
  ): Promise<number | undefined> => {
    if (series.tmdbId) return series.tmdbId;
    if (!tvdbToTmdb.has(series.tvdbId)) {
      try {
        const show = await tmdb.getShowByTvdbId({ tvdbId: series.tvdbId });
        tvdbToTmdb.set(series.tvdbId, show.id);
      } catch {
        tvdbToTmdb.set(series.tvdbId, undefined);
      }
    }
    return tvdbToTmdb.get(series.tvdbId);
  };

  await Promise.all([
    ...settings.sonarr.map(async (server) => {
      try {
        const sonarr = new SonarrAPI({
          apiKey: server.apiKey,
          url: SonarrAPI.buildUrl(server, '/api/v3'),
        });
        const episodes = await sonarr.getCalendar(start, end);

        for (const episode of episodes) {
          if (!episode.series || !episode.airDateUtc) continue;
          const tmdbId = await resolveTmdbId(episode.series);
          const key = `tv-${episode.series.tvdbId}-${episode.seasonNumber}-${episode.episodeNumber}`;
          if (seen.has(key)) continue;
          seen.add(key);

          items.push({
            mediaType: 'tv',
            tmdbId,
            title: episode.series.title,
            date: episode.airDateUtc,
            seasonNumber: episode.seasonNumber,
            episodeNumber: episode.episodeNumber,
            episodeTitle: episode.title,
            network: episode.series.network,
            hasFile: episode.hasFile,
            posterUrl: poster(episode.series.images),
          });
        }
      } catch (e) {
        failedServers.push(server.name);
        logger.warn('Failed to load Sonarr calendar', {
          label: 'Calendar',
          server: server.name,
          errorMessage: e.message,
        });
      }
    }),
    ...settings.radarr.map(async (server) => {
      try {
        const radarr = new RadarrAPI({
          apiKey: server.apiKey,
          url: RadarrAPI.buildUrl(server, '/api/v3'),
        });
        const movies = await radarr.getCalendar(start, end);

        for (const movie of movies) {
          const releases: [CalendarItem['releaseType'], string | undefined][] =
            [
              ['cinema', movie.inCinemas],
              ['digital', movie.digitalRelease],
              ['physical', movie.physicalRelease],
            ];

          for (const [releaseType, date] of releases) {
            if (!date || day(date) < start || day(date) > end) continue;
            const key = `movie-${movie.tmdbId}-${releaseType}`;
            if (seen.has(key)) continue;
            seen.add(key);

            items.push({
              mediaType: 'movie',
              tmdbId: movie.tmdbId,
              title: movie.title,
              date,
              year: movie.year,
              releaseType,
              hasFile: movie.hasFile,
              posterUrl: poster(movie.images),
            });
          }
        }
      } catch (e) {
        failedServers.push(server.name);
        logger.warn('Failed to load Radarr calendar', {
          label: 'Calendar',
          server: server.name,
          errorMessage: e.message,
        });
      }
    }),
  ]);

  items.sort((a, b) => a.date.localeCompare(b.date));

  const response: CalendarResponse = { start, end, items, failedServers };
  return res.status(200).json(response);
});

export default calendarRoutes;
