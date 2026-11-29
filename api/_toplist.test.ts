import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearTopListMemory, DEFAULT_LIST, handleTopListRequest, listPath, parseTopList } from './_toplist';

const film = (rank: number, extra: Record<string, unknown> = {}) => ({
  id: 1000 + rank, rank, title: `Film ${rank}`, imdb_id: `tt${String(1000000 + rank)}`, release_year: 1990 + (rank % 30), mediatype: 'movie', ...extra,
});
const show = (rank: number, extra: Record<string, unknown> = {}) => ({
  id: 2000 + rank, rank: rank * 1000, title: `Show ${rank}`, imdb_id: `tt${String(2000000 + rank)}`, release_year: 2000 + (rank % 25), mediatype: 'show', ...extra,
});
const list = (n: number) => ({ movies: Array.from({ length: n }, (_, i) => film(i + 1)), shows: [], pagination: {} });
const showList = (n: number) => ({ movies: [], shows: Array.from({ length: n }, (_, i) => show(i + 1)), pagination: {} });
const req = (qs = '', method = 'GET') => new Request(`http://localhost/api/toplist${qs ? `?${qs}` : ''}`, { method });

describe('listPath', () => {
  it('accepts user/slug and falls back otherwise', () => {
    expect(listPath('someone/imdb-top-250')).toBe('someone/imdb-top-250');
    expect(listPath(undefined)).toBe(DEFAULT_LIST);
    expect(listPath('../../lists/user')).toBe(DEFAULT_LIST);
    expect(listPath('a/b?apikey=x')).toBe(DEFAULT_LIST);
    expect(listPath('only-one-part')).toBe(DEFAULT_LIST);
  });
});

describe('parseTopList', () => {
  it('maps films in rank order and normalizes MDBList 1000-step ranks to 1..N', () => {
    const items = parseTopList({ movies: [film(2, { rank: 2000 }), film(1, { rank: 1000 })] });
    expect(items.map((i) => i.rank)).toEqual([1, 2]);
    expect(items[0]).toEqual({ rank: 1, tmdb: 1001, imdb: 'tt1000001', title: 'Film 1', year: 1991 });
  });

  it('parses shows array when mediaType is show', () => {
    const items = parseTopList({ shows: [show(2), show(1)] }, 'show');
    expect(items.map((i) => i.rank)).toEqual([1, 2]);
    expect(items[0].title).toBe('Show 1');
  });

  it('prefers ids.tmdb over id', () => {
    expect(parseTopList({ movies: [film(1, { ids: { tmdb: 278 } })] })[0].tmdb).toBe(278);
  });

  it('drops rows without a valid IMDb id, repeats and non-films; puts unranked rows after ranked ones', () => {
    const items = parseTopList({ movies: [
      film(1, { rank: 1000 }), film(1, { rank: 1000 }), film(2, { imdb_id: 'nope' }), film(3, { imdb_id: undefined }), film(4, { mediatype: 'show' }),
      { title: 'No rank', imdb_id: 'tt9999999' },
    ] });
    expect(items.map((i) => i.imdb)).toEqual(['tt1000001', 'tt9999999']);
    expect(items.map((i) => i.rank)).toEqual([1, 2]);
  });

  it('survives junk and caps the length', () => {
    expect(parseTopList(null)).toEqual([]);
    expect(parseTopList({ movies: 'x' })).toEqual([]);
    expect(parseTopList({ movies: [null, 5, 'a'] })).toEqual([]);
    expect(parseTopList(list(400))).toHaveLength(250);
  });
});

describe('handleTopListRequest', () => {
  beforeEach(() => clearTopListMemory());
  afterEach(() => vi.unstubAllGlobals());

  it('rejects other methods, unknown charts and a missing key', async () => {
    expect((await handleTopListRequest(req('', 'POST'), { mdblist: 'k' })).status).toBe(405);
    expect((await handleTopListRequest(req(), {})).status).toBe(503);
    expect((await handleTopListRequest(req('chart=bogus'), { mdblist: 'k' })).status).toBe(400);
  });

  it('asks MDBList for the configured list with the key, and caches the answer', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(list(250)), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await handleTopListRequest(req(), { mdblist: 'secret', list: 'someone/top' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage=86400');
    expect((await res.json() as { items: unknown[] }).items).toHaveLength(250);
    const url = new URL((fetchMock.mock.calls[0] as unknown as [URL])[0]);
    expect(url.pathname).toBe('/lists/someone/top/items');
    expect(url.searchParams.get('apikey')).toBe('secret');
    expect(url.searchParams.get('mediatype')).toBe('movie');
    await handleTopListRequest(req(), { mdblist: 'secret', list: 'someone/top' });
    expect(fetchMock).toHaveBeenCalledTimes(1);          // the second one came from memory
  });

  it('supports TV chart via ?chart=imdb250-tv and Awards TV chart via ?chart=emmy-drama', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(showList(100)), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await handleTopListRequest(req('chart=imdb250-tv'), { mdblist: 'secret' });
    expect(res.status).toBe(200);
    const body = await res.json() as { chart: string; mediaType: string; items: unknown[] };
    expect(body.chart).toBe('imdb250-tv');
    expect(body.mediaType).toBe('show');
    expect(body.items).toHaveLength(100);

    const emmyRes = await handleTopListRequest(req('chart=emmy-drama'), { mdblist: 'secret' });
    expect(emmyRes.status).toBe(200);
    const emmyBody = await emmyRes.json() as { chart: string; mediaType: string; items: unknown[] };
    expect(emmyBody.chart).toBe('emmy-drama');
    expect(emmyBody.mediaType).toBe('show');
    expect(emmyBody.items).toHaveLength(100);
  });

  it('supports Sight & Sound and festival/awards movie charts with fallback', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{"error":"not found"}', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(list(60)), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await handleTopListRequest(req('chart=cannes'), { mdblist: 'secret' });
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body = await res.json() as { chart: string; mediaType: string; items: unknown[] };
    expect(body.chart).toBe('cannes');
    expect(body.mediaType).toBe('movie');
  });

  it('falls back to the secondary list when the primary returns 404', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{"error":"List Not found"}', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(list(250)), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await handleTopListRequest(req(), { mdblist: 'secret' });
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never puts the key in the response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(list(250)), { status: 200 })));
    const text = await (await handleTopListRequest(req(), { mdblist: 'secret-key-123' })).text();
    expect(text).not.toContain('secret-key-123');
  });

  it('reports quota immediately without trying fallbacks or caching', async () => {
    const fetchMock = vi.fn(async () => new Response('{"error":"Daily API limit exceeded!"}', { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    const limited = await handleTopListRequest(req(), { mdblist: 'k' });
    expect(limited.status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(limited.headers.get('cache-control')).toBe('no-store');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect((await handleTopListRequest(req(), { mdblist: 'k' })).status).toBe(502);
  });

  it('refuses a list that came back nearly empty', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(list(3)), { status: 200 })));
    expect((await handleTopListRequest(req(), { mdblist: 'k' })).status).toBe(502);
  });
});
