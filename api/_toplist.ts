/**
 * Curated top charts for Discover's "Top 250" tab (IMDb Top 250 Films & TV, Letterboxd Top 250,
 * Oscar Best Picture Winners).
 *
 * IMDb/Letterboxd have no free public API, so each chart is read from a public dynamic MDBList
 * list that mirrors it (MDBList is already our ratings provider). The key stays server-side.
 * Responses are cached for a day at the CDN and 6 h in memory, so a day of traffic costs only a
 * handful of the ~1000 daily MDBList requests shared with ratings.
 *
 * Automatic fallback: each chart defines an ordered list of public mirrors. If the primary list
 * returns 404/5xx or too few items, the next mirror is tried automatically (never on 429 quota).
 * `TOPLIST_IMDB250` (server-only, optional) overrides the primary list for `imdb250`.
 */

export type ChartId =
  | 'imdb250'
  | 'imdb250-tv'
  | 'letterboxd250'
  | 'sight-and-sound'
  | 'oscars'
  | 'cannes'
  | 'bafta'
  | 'golden-globes'
  | 'emmy-drama';

export interface ChartConfig {
  id: ChartId;
  mediaType: 'movie' | 'show';
  minItems: number;
  lists: readonly string[];
}

export const DEFAULT_LIST = 'snoak/imdb-top-250-movies';

export const CHARTS: Record<ChartId, ChartConfig> = {
  imdb250: {
    id: 'imdb250',
    mediaType: 'movie',
    minItems: 50,
    lists: [DEFAULT_LIST, 'aramil89/imdb-top-250'],
  },
  'imdb250-tv': {
    id: 'imdb250-tv',
    mediaType: 'show',
    minItems: 50,
    lists: ['treeman183/imdb-top-250-tv-shows', 'shebbyy/imdb-top-250-tv-shows'],
  },
  letterboxd250: {
    id: 'letterboxd250',
    mediaType: 'movie',
    minItems: 50,
    lists: ['slugfest201/letterboxd-top-250', 'abdulwahabaa/letterboxd-top-250'],
  },
  'sight-and-sound': {
    id: 'sight-and-sound',
    mediaType: 'movie',
    minItems: 50,
    lists: [
      'pgibbens/sight-and-sound-greatest-films-of-all-time-2022-edition',
      'indigo1837/sight-and-sounds-greatest-films-of-all-time-2022',
    ],
  },
  oscars: {
    id: 'oscars',
    mediaType: 'movie',
    minItems: 30,
    lists: ['apg2886/oscar-best-picture-winners'],
  },
  cannes: {
    id: 'cannes',
    mediaType: 'movie',
    minItems: 30,
    lists: ['kackebob/cannes-film-festival-palme-dor', 'qjao/cannes-film-festival-palme-dor'],
  },
  bafta: {
    id: 'bafta',
    mediaType: 'movie',
    minItems: 30,
    lists: ['imkaptain/bafta-best-film-all-time', '3lysium/bafta-best-film'],
  },
  'golden-globes': {
    id: 'golden-globes',
    mediaType: 'movie',
    minItems: 30,
    lists: ['wernerjoshua/golden-globes-best-motion-picture-winners'],
  },
  'emmy-drama': {
    id: 'emmy-drama',
    mediaType: 'show',
    minItems: 25,
    lists: ['johberg/emmy-awards-outstanding-drama-series-winners'],
  },
};

export interface TopListItem {
  rank: number;
  /** TMDB id when the list gave one (the client double-checks it against the IMDb id). */
  tmdb?: number;
  imdb: string;
  title: string;
  year?: number;
}

const json = (status: number, body: unknown, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

const CACHE_OK = 'public, s-maxage=86400, stale-while-revalidate=604800';
const MAX_ITEMS = 250;

/** "user/slug", letters, digits and a few separators only; anything else falls back to the default. */
export function listPath(configured: string | undefined): string {
  const v = configured?.trim() ?? '';
  return /^[A-Za-z0-9_.-]{1,60}\/[A-Za-z0-9_.-]{1,100}$/.test(v) ? v : DEFAULT_LIST;
}

const posInt = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/**
 * MDBList list-items response → our items, in rank order. Takes only what is needed, drops rows without
 * an IMDb id, repeats and wrong media types, and caps the length. The answer is untrusted.
 */
export function parseTopList(data: unknown, mediaType: 'movie' | 'show' = 'movie'): TopListItem[] {
  const container = data as { movies?: unknown; shows?: unknown } | null;
  const rows = mediaType === 'show' ? container?.shows : container?.movies;
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const out: { order: number; item: Omit<TopListItem, 'rank'> }[] = [];
  rows.forEach((raw) => {
    const m = (raw ?? {}) as { id?: unknown; ids?: { tmdb?: unknown }; rank?: unknown; imdb_id?: unknown; title?: unknown; release_year?: unknown; mediatype?: unknown };
    if (m.mediatype !== undefined && m.mediatype !== mediaType) return;
    const imdb = typeof m.imdb_id === 'string' && /^tt\d{5,10}$/.test(m.imdb_id) ? m.imdb_id : '';
    if (!imdb || seen.has(imdb)) return;
    seen.add(imdb);
    out.push({
      // MDBList returns `rank` in steps of 1000 (1000, 2000, …). Sort ascending (unranked last) and
      // renumber 1..N so cards show #1, #2, … instead of #1000, #2000, …
      order: posInt(m.rank) ?? Number.POSITIVE_INFINITY,
      item: {
        tmdb: posInt(m.ids?.tmdb) ?? posInt(m.id),
        imdb,
        title: typeof m.title === 'string' ? m.title.slice(0, 200) : '',
        year: posInt(m.release_year),
      },
    });
  });
  return out
    .sort((a, b) => a.order - b.order)
    .slice(0, MAX_ITEMS)
    .map(({ item }, i) => ({ rank: i + 1, ...item }));
}

const memory = new Map<string, { at: number; items: TopListItem[] }>();
const MEMORY_MS = 6 * 3600_000;

/** Test hook. */
export function clearTopListMemory() { memory.clear(); }

export async function handleTopListRequest(request: Request, keys: { mdblist?: string; list?: string }): Promise<Response> {
  if (request.method !== 'GET') return json(405, { error: 'Method not allowed' });
  if (!keys.mdblist) return json(503, { error: 'Top 250 needs MDBLIST_API_KEY', code: 'unconfigured' });

  const reqChart = new URL(request.url).searchParams.get('chart') ?? 'imdb250';
  if (!(reqChart in CHARTS)) return json(400, { error: 'Unknown chart' });
  const chart = CHARTS[reqChart as ChartId];

  const candidates = chart.id === 'imdb250'
    ? [...new Set([listPath(keys.list), ...chart.lists])]
    : [...chart.lists];
  const cacheKey = `${chart.id}:${candidates[0]}`;

  const hit = memory.get(cacheKey);
  if (hit && Date.now() - hit.at < MEMORY_MS) {
    return json(200, { chart: chart.id, mediaType: chart.mediaType, items: hit.items }, CACHE_OK);
  }

  for (const path of candidates) {
    try {
      const url = new URL(`https://api.mdblist.com/lists/${path}/items`);
      url.searchParams.set('limit', String(MAX_ITEMS));
      url.searchParams.set('mediatype', chart.mediaType);
      url.searchParams.set('sort', 'rank');
      url.searchParams.set('order', 'asc');
      url.searchParams.set('apikey', keys.mdblist);
      const res = await fetch(url, { headers: { accept: 'application/json' } });
      if (res.status === 429) {
        console.error(`Top 250 (${chart.id}): MDBList answered 429`);
        return json(429, { error: 'MDBList daily limit reached', code: 'rate_limit' });
      }
      if (!res.ok) {
        console.error(`Top 250 (${chart.id}): list ${path} answered ${res.status}`);
        continue;
      }
      const items = parseTopList(await res.json(), chart.mediaType);
      // A list that came back nearly empty is a wrong list or an outage: don't cache it, try fallback.
      if (items.length < chart.minItems) {
        console.error(`Top 250 (${chart.id}): list ${path} returned only ${items.length} items`);
        continue;
      }
      memory.set(cacheKey, { at: Date.now(), items });
      return json(200, { chart: chart.id, mediaType: chart.mediaType, items }, CACHE_OK);
    } catch {
      console.error(`Top 250 (${chart.id}): fetch failed for ${path}`);
    }
  }

  return json(502, { error: 'Chart unavailable', code: 'upstream' });
}
