import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./titleData', () => ({
  getDetails: vi.fn(),
  findByImdb: vi.fn(),
  itemFromDetails: (d: { id: number; title?: string }, kind: string) => ({ id: d.id, title: d.title, media_type: kind, poster_path: null, vote_average: 0, overview: '', genre_ids: [], original_language: '' }),
}));
import { findByImdb, getDetails } from './titleData';
import {
  clearTopListClientCache, computeTopProgress, detailsMatch, fetchTopPage, filterTopList,
  topPage, topRankLabel, TOP_PAGE_SIZE, type TopListItem,
} from './topList';
import type { MovieEntry, WatchMeta } from '../types';

const entry = (rank: number, extra: Partial<TopListItem> = {}): TopListItem => ({
  rank, tmdb: 100 + rank, imdb: `tt${1000000 + rank}`, title: `Film ${rank}`, year: 1985 + (rank % 40), ...extra,
});
const list = Array.from({ length: 60 }, (_, i) => entry(i + 1));
const details = (id: number, imdb: string) => ({ id, title: `T${id}`, external_ids: { imdb_id: imdb } });

describe('topPage', () => {
  it('slices in order and says when more follows', () => {
    expect(topPage(list, 1).items.map((i) => i.rank)).toEqual(Array.from({ length: TOP_PAGE_SIZE }, (_, i) => i + 1));
    expect(topPage(list, 2).items[0].rank).toBe(TOP_PAGE_SIZE + 1);
    expect(topPage(list, 3)).toMatchObject({ more: false });
    expect(topPage(list, 2).more).toBe(true);
    expect(topPage(list, 9).items).toEqual([]);
  });
  it('labels ranks per chart across Top 250 and Awards', () => {
    expect(topRankLabel(7)).toBe('#7 on IMDb Top 250');
    expect(topRankLabel(1, 'imdb250-tv')).toBe('#1 on IMDb Top 250 TV');
    expect(topRankLabel(2, 'sight-and-sound')).toBe('#2 on Sight & Sound Greatest Films');
    expect(topRankLabel(3, 'oscars')).toBe('#3 on Oscar Best Picture Winners');
    expect(topRankLabel(1, 'cannes')).toBe("#1 on Cannes Palme d'Or Winners");
    expect(topRankLabel(4, 'emmy-drama')).toBe('#4 on Emmy Outstanding Drama Series');
  });
});

describe('detailsMatch', () => {
  it('compares the IMDb id', () => {
    expect(detailsMatch({ external_ids: { imdb_id: 'tt1' } }, 'tt1')).toBe(true);
    expect(detailsMatch({ external_ids: { imdb_id: 'tt2' } }, 'tt1')).toBe(false);
    expect(detailsMatch({}, 'tt1')).toBe(false);
    expect(detailsMatch(undefined, 'tt1')).toBe(false);
  });
});

describe('computeTopProgress & filterTopList', () => {
  const sample: TopListItem[] = [
    entry(1, { year: 1994 }),
    entry(2, { year: 1972 }),
    entry(51, { year: 2021 }),
  ];
  const watchlist: MovieEntry[] = [
    { id: 'w1', title: 'Film 1', year: '1994', type: 'Film', section: 'General', country: 'USA', genre: 'Drama', imdbRating: '9.3', imdbUrl: 'https://www.imdb.com/title/tt1000001/', tmdbId: 101, isCustom: true },
    { id: 'w2', title: 'Film 2', year: '1972', type: 'Film', section: 'General', country: 'USA', genre: 'Crime', imdbRating: '9.2', imdbUrl: 'https://www.imdb.com/title/tt1000002/', tmdbId: 102, isCustom: true },
  ];
  const meta: Record<string, WatchMeta> = {
    w1: { id: 'w1', status: 'watched' },
    w2: { id: 'w2', status: 'plan' },
  };

  it('tracks watched, planned and in-list counts without extra API calls', () => {
    const p = computeTopProgress(sample, 'movie', watchlist, meta);
    expect(p.total).toBe(3);
    expect(p.watched).toBe(1);
    expect(p.planned).toBe(1);
    expect(p.inList).toBe(2);
    expect(filterTopList(sample, { status: 'watched', decade: 'all', startRank: 1 }, p.statusByImdb).map((i) => i.rank)).toEqual([1]);
    expect(filterTopList(sample, { status: 'unwatched', decade: 'all', startRank: 1 }, p.statusByImdb).map((i) => i.rank)).toEqual([2, 51]);
    expect(filterTopList(sample, { status: 'all', decade: 'classic', startRank: 1 }, p.statusByImdb).map((i) => i.rank)).toEqual([2]);
    expect(filterTopList(sample, { status: 'all', decade: 'all', startRank: 51 }, p.statusByImdb).map((i) => i.rank)).toEqual([51]);
    expect(filterTopList(sample, { status: 'all', decade: 'all', startRank: 1, sort: 'year_desc' }, p.statusByImdb).map((i) => i.year)).toEqual([2021, 1994, 1972]);
    expect(filterTopList(sample, { status: 'all', decade: 'all', startRank: 1, sort: 'year_asc' }, p.statusByImdb).map((i) => i.year)).toEqual([1972, 1994, 2021]);
  });
});

describe('fetchTopPage', () => {
  beforeEach(() => {
    clearTopListClientCache();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: list }), { status: 200 })));
    vi.mocked(getDetails).mockReset(); vi.mocked(findByImdb).mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('returns the cards in rank order with a rank label each', async () => {
    vi.mocked(getDetails).mockImplementation(async (_k, id) => details(id, `tt${1000000 + id - 100}`) as never);
    const r = await fetchTopPage(1);
    expect(r.items).toHaveLength(TOP_PAGE_SIZE);
    expect(r.items[0].id).toBe(101);
    expect(r.reasons[101]).toBe('#1 on IMDb Top 250');
    expect(r.more).toBe(true);
  });

  it("falls back to the IMDb id when the list's TMDB id points at a different title", async () => {
    vi.mocked(getDetails).mockImplementation(async (_k, id) => (id === 101 ? details(101, 'tt9999999') : details(id, `tt${1000000 + id - 100}`)) as never);
    vi.mocked(findByImdb).mockResolvedValue({ id: 555, kind: 'movie', hit: {} as never });
    const r = await fetchTopPage(1);
    expect(findByImdb).toHaveBeenCalledWith('tt1000001');
    expect(r.items[0].id).toBe(555);                    // the film the IMDb id really belongs to, not the list's id 101
  });

  it("falls back to the IMDb id when the list's TMDB id does not exist at TMDB", async () => {
    vi.mocked(getDetails).mockImplementation(async (_k, id) => { if (id === 101) throw new Error('404'); return details(id, `tt${1000000 + id - 100}`) as never; });
    vi.mocked(findByImdb).mockResolvedValue({ id: 555, kind: 'movie', hit: {} as never });
    const r = await fetchTopPage(1);
    expect(findByImdb).toHaveBeenCalledWith('tt1000001');
    expect(r.items).toHaveLength(TOP_PAGE_SIZE);
    expect(r.reasons[555]).toBe('#1 on IMDb Top 250');
  });

  it('skips a title TMDB cannot resolve instead of failing the page', async () => {
    vi.mocked(getDetails).mockImplementation(async (_k, id) => { if (id === 102) throw new Error('boom'); return details(id, `tt${1000000 + id - 100}`) as never; });
    vi.mocked(findByImdb).mockResolvedValue(null);
    const r = await fetchTopPage(1);
    expect(r.items).toHaveLength(TOP_PAGE_SIZE - 1);
    expect(r.items.find((i) => i.id === 102)).toBeUndefined();
  });
});
