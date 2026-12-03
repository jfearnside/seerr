export interface CalendarItem {
  mediaType: 'movie' | 'tv';
  tmdbId?: number;
  title: string;
  /** ISO date-time (episodes: air time in UTC; movies: release date) */
  date: string;
  posterUrl?: string;
  hasFile: boolean;
  // Episodes
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  network?: string;
  // Movies
  year?: number;
  releaseType?: 'cinema' | 'digital' | 'physical';
}

export interface CalendarResponse {
  start: string;
  end: string;
  items: CalendarItem[];
  failedServers: string[];
}
