export type WatchStatus = 'plan' | 'watching' | 'watched';
export type MediaType = 'Film' | 'Series';

export type WatchPlatform =
  | 'Netflix'
  | 'Prime Video'
  | 'Apple TV+'
  | 'Disney+'
  | 'HBO Max'
  | 'YouTube'
  | 'Other'
  | '';

export type Section =
  | 'General'
  | 'K-Drama & Asian'
  | 'Crime & Gangster'
  | 'Racing'
  | 'Christopher Nolan'
  | 'Marvel'
  | 'World Cinema'
  | 'TV Series'
  | 'Animation & Family'
  | string;

export interface MovieEntry {
  id: string;
  section: Section;
  type: MediaType;
  title: string;
  year: string;
  country: string;
  genre: string;
  imdbRating: string;
  imdbUrl: string;
  posterUrl?: string;
  tmdbId?: number;              // set when added from Discover; strongest duplicate key
  ratingSource?: 'imdb' | 'tmdb'; // which site `imdbRating` came from; see ratingSourceOf()
  isCustom: boolean;
}

export interface WatchMeta {
  id: string;
  status: WatchStatus;
  personalRating?: number;
  notes?: string;
  watchedOn?: string;
  watchPlatform?: WatchPlatform;
  watchLink?: string;
  duration?: string;
  progressSeason?: number;      // series: last watched episode (season, episode)
  progressEpisode?: number;
  lists?: string;               // pipe-delimited personal list names (e.g. "Vacation|Weekend")
}

export interface WatchlistState {
  entries: MovieEntry[];
  meta: Record<string, WatchMeta>;
  sectionOrder: Section[];
  lastModified: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  avatar: string;
}

export type ViewMode = 'grid' | 'list';

export type SyncStatus = 'local' | 'loading' | 'saving' | 'saved' | 'error';

export interface FilterState {
  query: string;
  section: string;
  country: string;
  type: string;
  status: string;
  platform: string;
  sort: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
