import type { TMDBItem } from '../hooks/useTMDBDiscover';
import type { DiscoverSort } from './discoverFeeds';
import type { MovieEntry, WatchMeta, WatchStatus } from '../types';
import { findDuplicate } from './duplicates';
import { findByImdb, getDetails, itemFromDetails, type TitleDetails, type TmdbKind } from './titleData';

/** The IMDb/curated chart item as /api/toplist serves it (api/_toplist.ts). */
export interface TopListItem { rank: number; tmdb?: number; imdb: string; title: string; year?: number }

export type TopChartId = 'imdb250' | 'imdb250-tv' | 'letterboxd250' | 'sight-and-sound';
export type AwardChartId = 'oscars' | 'cannes' | 'bafta' | 'golden-globes' | 'emmy-drama';
export type ChartId = TopChartId | AwardChartId;
export type TopStatusFilter = 'all' | 'unwatched' | 'inlist' | 'watched';
export type TopDecade = 'all' | '2020s' | '2010s' | '2000s' | '1990s' | 'classic';
export type TopErrorCode = 'rate_limit' | 'unconfigured' | 'upstream';

export interface ChartMeta {
  id: ChartId;
  group: 'top' | 'awards';
  label: string;
  shortLabel: string;
  kind: TmdbKind;
  subtitle: string;
  accent: string;
  gradient: string;
}

export const TOP_CHARTS: readonly ChartMeta[] = [
  {
    id: 'imdb250', group: 'top', label: 'IMDb Top 250', shortLabel: 'IMDb Films', kind: 'movie',
    subtitle: "IMDb's all-time top films, in IMDb's order · refreshed daily",
    accent: '#fbbf24', gradient: 'linear-gradient(135deg, #d97706 0%, #fbbf24 100%)',
  },
  {
    id: 'imdb250-tv', group: 'top', label: 'IMDb Top 250 TV', shortLabel: 'IMDb TV', kind: 'tv',
    subtitle: "IMDb's all-time top series, in IMDb's order · refreshed daily",
    accent: '#38bdf8', gradient: 'linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)',
  },
  {
    id: 'letterboxd250', group: 'top', label: 'Letterboxd Top 250', shortLabel: 'Letterboxd 250', kind: 'movie',
    subtitle: "Letterboxd's highest-rated narrative films · refreshed daily",
    accent: '#34d399', gradient: 'linear-gradient(135deg, #059669 0%, #34d399 100%)',
  },
  {
    id: 'sight-and-sound', group: 'top', label: 'Sight & Sound Greatest Films', shortLabel: 'Sight & Sound', kind: 'movie',
    subtitle: 'BFI Sight & Sound 2022 Critics’ Poll greatest films of all time · refreshed daily',
    accent: '#f472b6', gradient: 'linear-gradient(135deg, #c42d88 0%, #f472b6 100%)',
  },
];

export const AWARD_CHARTS: readonly ChartMeta[] = [
  {
    id: 'oscars', group: 'awards', label: 'Oscar Best Picture Winners', shortLabel: 'Oscar Winners', kind: 'movie',
    subtitle: 'Academy Award Best Picture winners across cinema history · refreshed daily',
    accent: '#fbbf24', gradient: 'linear-gradient(135deg, #ca8a04 0%, #fde047 100%)',
  },
  {
    id: 'cannes', group: 'awards', label: "Cannes Palme d'Or Winners", shortLabel: "Cannes Palme d'Or", kind: 'movie',
    subtitle: "Festival de Cannes Palme d'Or winners · refreshed daily",
    accent: '#f59e0b', gradient: 'linear-gradient(135deg, #b45309 0%, #fbbf24 100%)',
  },
  {
    id: 'bafta', group: 'awards', label: 'BAFTA Best Film Winners', shortLabel: 'BAFTA Best Film', kind: 'movie',
    subtitle: 'British Academy Film Award Best Film winners · refreshed daily',
    accent: '#a78bfa', gradient: 'linear-gradient(135deg, #7c3aed 0%, #a78bfa 100%)',
  },
  {
    id: 'golden-globes', group: 'awards', label: 'Golden Globes Best Motion Picture', shortLabel: 'Golden Globes', kind: 'movie',
    subtitle: 'Golden Globe Best Motion Picture winners · refreshed daily',
    accent: '#fb7185', gradient: 'linear-gradient(135deg, #e11d48 0%, #fb7185 100%)',
  },
  {
    id: 'emmy-drama', group: 'awards', label: 'Emmy Outstanding Drama Series', shortLabel: 'Emmy Drama', kind: 'tv',
    subtitle: 'Primetime Emmy Award Outstanding Drama Series winners · refreshed daily',
    accent: '#60a5fa', gradient: 'linear-gradient(135deg, #2563eb 0%, #60a5fa 100%)',
  },
];

export const ALL_CHARTS: readonly ChartMeta[] = [...TOP_CHARTS, ...AWARD_CHARTS];

export const chartMetaOf = (id: ChartId): ChartMeta => ALL_CHARTS.find((c) => c.id === id) ?? TOP_CHARTS[0];

export const TOP_PAGE_SIZE = 24;
export const JUMP_RANKS = [1, 51, 101, 151, 201] as const;

export const topRankLabel = (rank: number, chart: ChartId = 'imdb250') => `#${rank} on ${chartMetaOf(chart).label}`;

export class TopListError extends Error {
  code: TopErrorCode;
  constructor(code: TopErrorCode, message: string) {
    super(message);
    this.name = 'TopListError';
    this.code = code;
  }
}

/** The slice of the list for page `page` (1-based) and whether more follows. */
export function topPage(list: TopListItem[], page: number, size = TOP_PAGE_SIZE): { items: TopListItem[]; more: boolean } {
  const start = Math.max(0, (page - 1) * size);
  return { items: list.slice(start, start + size), more: start + size < list.length };
}

/** True when TMDB's record for `tmdbId` is the title the list means (the list's own ids are not trusted blindly). */
export const detailsMatch = (d: Pick<TitleDetails, 'external_ids'> | undefined, imdb: string) => d?.external_ids?.imdb_id === imdb;

export interface TopProgress {
  total: number;
  watched: number;
  watching: number;
  planned: number;
  inList: number;
  statusByImdb: Map<string, WatchStatus>;
}

/** Cross-references the raw chart list against the user's watchlist (0 extra API calls). */
export function computeTopProgress(
  list: TopListItem[],
  kind: TmdbKind,
  entries: MovieEntry[],
  meta: Record<string, WatchMeta>,
): TopProgress {
  const mediaType = kind === 'tv' ? 'Series' : 'Film';
  const statusByImdb = new Map<string, WatchStatus>();
  let watched = 0, watching = 0, planned = 0;

  for (const item of list) {
    const existing = findDuplicate(entries, {
      title: item.title,
      year: item.year ? String(item.year) : '',
      type: mediaType,
      imdbUrl: `https://www.imdb.com/title/${item.imdb}/`,
      tmdbId: item.tmdb,
    });
    if (!existing) continue;
    const st = meta[existing.id]?.status ?? 'plan';
    statusByImdb.set(item.imdb, st);
    if (st === 'watched') watched++;
    else if (st === 'watching') watching++;
    else planned++;
  }

  return { total: list.length, watched, watching, planned, inList: statusByImdb.size, statusByImdb };
}

export function matchesDecade(year: number | undefined, decade: TopDecade): boolean {
  if (decade === 'all') return true;
  if (!year) return false;
  switch (decade) {
    case '2020s': return year >= 2020 && year <= 2029;
    case '2010s': return year >= 2010 && year <= 2019;
    case '2000s': return year >= 2000 && year <= 2009;
    case '1990s': return year >= 1990 && year <= 1999;
    case 'classic': return year < 1990;
  }
}

export interface TopFilterOptions {
  status: TopStatusFilter;
  decade: TopDecade;
  startRank: number;
  sort?: DiscoverSort;
}

/** Filters and optionally sorts the raw chart by year before resolving TMDB details. */
export function filterTopList(
  list: TopListItem[],
  opts: TopFilterOptions,
  statusByImdb: Map<string, WatchStatus>,
): TopListItem[] {
  const sort = opts.sort ?? 'default';
  const filtered = list.filter((item) => {
    if (sort === 'default' && item.rank < opts.startRank) return false;
    if (!matchesDecade(item.year, opts.decade)) return false;
    const st = statusByImdb.get(item.imdb);
    if (opts.status === 'watched' && st !== 'watched') return false;
    if (opts.status === 'inlist' && !st) return false;
    if (opts.status === 'unwatched' && st === 'watched') return false;
    return true;
  });
  if (sort === 'default') return filtered;
  return [...filtered].sort((a, b) => {
    const ya = a.year ?? (sort === 'year_desc' ? -1 : 9999);
    const yb = b.year ?? (sort === 'year_desc' ? -1 : 9999);
    return (sort === 'year_desc' ? yb - ya : ya - yb) || a.rank - b.rank;
  });
}

const cached = new Map<ChartId, Promise<TopListItem[]>>();

/** Test hook. */
export function clearTopListClientCache() { cached.clear(); }

/** The whole chart, once per page load per chart (the server caches it for a day). Failures are not remembered. */
export function fetchTopList(chart: ChartId = 'imdb250', signal?: AbortSignal): Promise<TopListItem[]> {
  let p = cached.get(chart);
  if (!p) {
    const qs = chart === 'imdb250' ? '' : `?chart=${encodeURIComponent(chart)}`;
    p = fetch(`/api/toplist${qs}`, { signal })
      .then(async (res) => {
        if (!res.ok) {
          const code: TopErrorCode = res.status === 429 ? 'rate_limit' : res.status === 503 ? 'unconfigured' : 'upstream';
          throw new TopListError(code, `Top 250 ${res.status}`);
        }
        const data = await res.json() as { items?: unknown };
        const items = Array.isArray(data.items) ? data.items as TopListItem[] : [];
        if (items.length === 0) throw new TopListError('upstream', 'Top 250 empty');
        return items;
      })
      .catch((err) => { cached.delete(chart); throw err; });
    cached.set(chart, p);
  }
  return p;
}

/** One title of the list as a Discover card, or null when TMDB doesn't know it. */
async function resolveOne(entry: TopListItem, kind: TmdbKind): Promise<TMDBItem | null> {
  // The list's own TMDB id first; if it is missing, unknown to TMDB or names a different title, go by the IMDb id.
  if (entry.tmdb) {
    try {
      const d = await getDetails(kind, entry.tmdb);
      if (detailsMatch(d, entry.imdb)) return itemFromDetails(d, kind);
    } catch { /* fall through to the IMDb id */ }
  }
  try {
    const found = await findByImdb(entry.imdb);
    if (!found || found.kind !== kind) return null;
    return itemFromDetails(await getDetails(kind, found.id), kind);
  } catch {
    return null;
  }
}

/** One page of a curated chart: the cards in rank order and a rank label for each. */
export async function fetchTopPage(
  page: number,
  signal?: AbortSignal,
  chart: ChartId = 'imdb250',
  filteredList?: TopListItem[],
): Promise<{ items: TMDBItem[]; reasons: Record<number, string>; more: boolean }> {
  const list = filteredList ?? await fetchTopList(chart, signal);
  const slice = topPage(list, page);
  const kind = chartMetaOf(chart).kind;
  const resolved = await Promise.all(slice.items.map((e) => resolveOne(e, kind)));
  const items: TMDBItem[] = [];
  const reasons: Record<number, string> = {};
  resolved.forEach((item, i) => {
    if (!item) return;
    items.push(item);
    reasons[item.id] = topRankLabel(slice.items[i].rank, chart);
  });
  return { items, reasons, more: slice.more };
}
