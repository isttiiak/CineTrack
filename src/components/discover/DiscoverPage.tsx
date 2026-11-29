import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Film, Tv, TrendingUp, Sparkles, CalendarClock, Trophy, ChevronDown, ChevronUp } from 'lucide-react';
import { useTMDBDiscover, fetchTMDBDetails, TMDB_IMG, type TMDBItem, type DiscoverTab } from '@/hooks/useTMDBDiscover';
import { useRecommendations } from '@/hooks/useRecommendations';
import type { MovieEntry, WatchMeta } from '@/types';
import { findDuplicate } from '@/lib/duplicates';
import { getRatings, TMDB_GENRES } from '@/lib/titleData';
import { AddFromDiscoverDialog, type DiscoverAddChoice } from './AddFromDiscoverDialog';
import { DiscoverCard } from './DiscoverCard';
import { AiAsk } from './AiAsk';
import { useAiSearch } from '@/hooks/useAiSearch';
import { aiMode, useAiVersion } from '@/lib/ai';
import { releaseDate, releaseGroupLabel, sortDiscoverItems, ERAS, eraStart, type DiscoverSort, type Era } from '@/lib/discoverFeeds';
import { LoadMore } from './LoadMore';
import { VirtualRows } from '@/components/ui/VirtualRows';
import { useColumns } from '@/hooks/useColumns';
import { buildRows, type VRow } from '@/lib/virtualRows';
import type { DiscoverGroup } from '@/lib/discoverSearch';
import {
  chartMetaOf, computeTopProgress, fetchTopList, filterTopList, JUMP_RANKS, TOP_CHARTS, TopListError,
  type ChartId, type TopDecade, type TopErrorCode, type TopListItem, type TopStatusFilter,
} from '@/lib/topList';

interface Props {
  existingEntries: MovieEntry[];
  meta: Record<string, WatchMeta>;
  sections: string[];
  search: string;            // the search box lives in the tab row (App)
  region: string;
  myServices: string[];
  openFirstResult: boolean;  // a shared link arrived: open the add dialog for it once loaded
  onOpenedFirstResult: () => void;
  onAdd: (entry: Omit<MovieEntry, 'id' | 'isCustom'>, meta: Partial<WatchMeta>) => void;
  onEdit: (entry: MovieEntry) => void;
  signedIn: boolean;
  aiEnabled: boolean;        // the "AI features" preference
  onSignIn: () => void;
  onOpenAiSettings: () => void;
  initialTab?: Tab;           // e.g. 'soon' when arriving from the Upcoming tab
  hideListed: boolean;        // leave titles that are already in the list out of the feeds
  onHideListedChange: (value: boolean) => void;
  movieEra: Era;
  tvEra: Era;
  onMovieEraChange: (era: Era) => void;
  onTvEraChange: (era: Era) => void;
}

type Tab = DiscoverTab | 'foryou';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'trending', label: 'Trending',    icon: <TrendingUp className="h-3.5 w-3.5" /> },
  { id: 'foryou',   label: 'For you',     icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'top',      label: 'Top 250',     icon: <Trophy className="h-3.5 w-3.5" /> },
  { id: 'soon',     label: 'Coming soon', icon: <CalendarClock className="h-3.5 w-3.5" /> },
  { id: 'movies',   label: 'Movies',      icon: <Film className="h-3.5 w-3.5" /> },
  { id: 'tv',       label: 'TV Shows',    icon: <Tv className="h-3.5 w-3.5" /> },
];

const REC_CHUNK = 18;
const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6';

export function DiscoverPage({ existingEntries, meta, sections, search, region, myServices, openFirstResult, onOpenedFirstResult, onAdd, onEdit, signedIn, aiEnabled, onSignIn, onOpenAiSettings, initialTab = 'trending', hideListed, onHideListedChange, movieEra, tvEra, onMovieEraChange, onTvEraChange }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab);
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  const listTab: DiscoverTab = tab === 'foryou' ? 'trending' : tab;
  const isSearching = search.trim().length > 1;
  const showForYou = tab === 'foryou' && !isSearching;
  const era: Era = tab === 'tv' ? tvEra : movieEra;
  const setEra = (next: Era) => (tab === 'tv' ? onTvEraChange(next) : onMovieEraChange(next));

  // Top 250 / Curated charts: chart switcher, personal progress bar, status/decade filters & jump-to-rank.
  const [sort, setSort] = useState<DiscoverSort>('default');
  const [chart, setChart] = useState<ChartId>('imdb250');
  const [topStatus, setTopStatus] = useState<TopStatusFilter>('all');
  const [topDecade, setTopDecade] = useState<TopDecade>('all');
  const [topStartRank, setTopStartRank] = useState<number>(1);
  const [topRaw, setTopRaw] = useState<TopListItem[] | null>(null);
  const [topRawError, setTopRawError] = useState<TopErrorCode | null>(null);
  const chartMeta = chartMetaOf(chart);

  useEffect(() => {
    if (tab !== 'top' || isSearching) return;
    const ctl = new AbortController();
    setTopRaw(null);
    setTopRawError(null);
    fetchTopList(chart, ctl.signal)
      .then((list) => { if (!ctl.signal.aborted) setTopRaw(list); })
      .catch((err) => {
        if (ctl.signal.aborted || (err as Error)?.name === 'AbortError') return;
        setTopRawError(err instanceof TopListError ? err.code : 'upstream');
      });
    return () => ctl.abort();
  }, [tab, isSearching, chart]);

  const topProgress = useMemo(
    () => (topRaw ? computeTopProgress(topRaw, chartMeta.kind, existingEntries, meta) : null),
    [topRaw, chartMeta.kind, existingEntries, meta],
  );
  const topFiltered = useMemo(
    () => (topRaw && topProgress ? filterTopList(topRaw, { status: topStatus, decade: topDecade, startRank: topStartRank, sort }, topProgress.statusByImdb) : null),
    [topRaw, topProgress, topStatus, topDecade, topStartRank, sort],
  );
  const topFilterKey = topFiltered ? `${chart}:${topStatus}:${topDecade}:${topStartRank}:${sort}:${topFiltered.length}` : 'pending';

  const { items: fetched, loading, loadingMore, error, errorCode, loadMoreError, hasMore, loadMore, fromLink, reasons, correctedTo, groups } = useTMDBDiscover(
    listTab,
    search,
    era,
    tab === 'top' ? { chart, filteredList: topFiltered, filterKey: topFilterKey } : undefined,
    sort,
  );
  const effectiveError = error || (tab === 'top' && !isSearching && topRawError !== null);
  const effectiveErrorCode = topRawError ?? errorCode;
  const { recs, loading: recsLoading, hasSeeds, seedTitles } = useRecommendations(existingEntries, meta, showForYou);
  // "For you" is computed in one go; it is shown a chunk at a time so it scrolls like the other tabs.
  const [recsShown, setRecsShown] = useState(REC_CHUNK);
  useEffect(() => setRecsShown(REC_CHUNK), [recs]);
  const ai = useAiSearch(search);
  useAiVersion();                                   // the AI mode changes when a key is added or removed
  const aiAvailability = aiMode(signedIn);
  const [pendingItem, setPendingItem] = useState<TMDBItem | null>(null);
  const [addState, setAddState] = useState<Record<number, 'loading' | 'done'>>({});

  const findExisting = useCallback((item: TMDBItem) => findDuplicate(existingEntries, {
    title: item.title ?? item.name ?? '',
    year: (item.release_date ?? item.first_air_date ?? '').slice(0, 4),
    type: item.media_type === 'movie' ? 'Film' : 'Series',
    imdbUrl: '',
    tmdbId: item.id,
  }), [existingEntries]);

  // Titles already in the list stay visible (marked "In list") unless the user hides them. Searching always shows everything.
  // Movies/TV sort server-side via TMDB `sort_by`; Top 250 sorts the whole chart before TMDB resolution; Trending/Coming soon sort here.
  const hiding = hideListed && !isSearching && !fromLink;
  const items = useMemo(() => {
    const base = hiding ? fetched.filter((i) => !findExisting(i)) : fetched;
    if (isSearching || fromLink || tab === 'movies' || tab === 'tv' || tab === 'top') return base;
    return sortDiscoverItems(base, sort);
  }, [hiding, fetched, findExisting, isSearching, fromLink, tab, sort]);

  const sortedRecs = useMemo(() => {
    if (sort === 'default') return recs;
    const ordered = sortDiscoverItems(recs.map((r) => r.item), sort);
    const byId = new Map(recs.map((r) => [`${r.item.media_type}-${r.item.id}`, r]));
    return ordered.map((item) => byId.get(`${item.media_type}-${item.id}`)!).filter(Boolean);
  }, [recs, sort]);

  // The long list is windowed: rows of cards (plus month headings on Coming soon), only those near the screen are rendered.
  const columns = useColumns();
  const feedRows = useMemo(
    () => buildRows(items, columns, tab === 'soon' && !isSearching ? (i) => releaseGroupLabel(releaseDate(i)) : undefined),
    [items, columns, tab, isSearching],
  );

  /** Opens the confirm dialog (status, watch date, rating…) instead of adding straight away. */
  function requestAdd(item: TMDBItem) {
    if (addState[item.id] || findExisting(item)) return;
    setPendingItem(item);
  }

  // A link shared to the app (or pasted) resolves to one title: open its add dialog directly.
  useEffect(() => {
    if (!openFirstResult || loading) return;
    if (fromLink && items.length === 1 && !findExisting(items[0])) setPendingItem(items[0]);
    onOpenedFirstResult();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openFirstResult, loading, fromLink, items]);

  async function handleAdd(item: TMDBItem, choice: DiscoverAddChoice) {
    setPendingItem(null);
    const title = item.title ?? item.name ?? '';
    if (addState[item.id] || findExisting(item)) return;

    setAddState(prev => ({ ...prev, [item.id]: 'loading' }));

    const year = (item.release_date ?? item.first_air_date ?? '').slice(0, 4);
    const genreStr = item.genre_ids.map(id => TMDB_GENRES[id]).filter(Boolean).join(', ') || '';
    const posterUrl = item.poster_path ? `${TMDB_IMG}${item.poster_path}` : undefined;
    const type = item.media_type === 'movie' ? 'Film' : 'Series';

    // Country, IMDb link, runtime and real ratings, in parallel (both usually cached already).
    const [details, ratings] = await Promise.all([fetchTMDBDetails(item.id, item.media_type), getRatings(item.media_type, item.id)]);

    // The IMDb id from details is the strongest duplicate key; re-check now that we have it.
    if (findDuplicate(existingEntries, { title, year, type, imdbUrl: details.imdbUrl, tmdbId: item.id })) {
      setAddState(prev => ({ ...prev, [item.id]: 'done' }));
      return;
    }

    // Prefer the real IMDb score; fall back to TMDB's (labelled as TMDB).
    const useImdb = !!ratings?.imdb;
    onAdd(
      {
        title, year,
        country: details.country,
        genre: genreStr,
        imdbRating: useImdb ? ratings!.imdb!.toFixed(1) : item.vote_average > 0 ? item.vote_average.toFixed(1) : '',
        ratingSource: useImdb ? 'imdb' : 'tmdb',
        imdbUrl: details.imdbUrl,
        section: choice.section, type, posterUrl,
        tmdbId: item.id,
      },
      {
        status: choice.status,
        duration: details.duration,
        watchedOn: choice.watchedOn,
        personalRating: choice.personalRating,
        watchPlatform: choice.watchPlatform,
      }
    );

    setAddState(prev => ({ ...prev, [item.id]: 'done' }));
  }

  const card = (item: TMDBItem, reason?: string) => {
    const existing = findExisting(item);
    return (
      <DiscoverCard
        key={item.id}
        item={item}
        inList={!!existing || addState[item.id] === 'done'}
        adding={addState[item.id] === 'loading'}
        reason={reason}
        listStatus={existing ? meta[existing.id]?.status ?? 'plan' : undefined}
        onAdd={() => requestAdd(item)}
        onEdit={existing ? () => onEdit(existing) : undefined}
      />
    );
  };

  const renderFeedRow = (row: VRow<TMDBItem>) => row.kind === 'heading'
    ? <h2 className="mb-0 mt-3 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-disabled)' }}>{row.label}</h2>
    : <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{row.items.map((item) => card(item, reasons[item.id]))}</div>;

  const skeleton = (n: number) => (
    <div className={GRID}>
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="animate-pulse overflow-hidden rounded-xl" style={{ background: 'var(--bg-surface)' }}>
          <div className="aspect-[2/3]" style={{ background: 'var(--bg-elevated)' }} />
          <div className="space-y-2 p-2.5">
            <div className="h-3 rounded" style={{ background: 'var(--bg-elevated)', width: '80%' }} />
            <div className="h-2.5 rounded" style={{ background: 'var(--bg-elevated)', width: '50%' }} />
          </div>
        </div>
      ))}
    </div>
  );

  const muted = (text: React.ReactNode) => <div className="py-16 text-center text-sm" style={{ color: 'var(--text-muted)' }}>{text}</div>;

  return (
    <div className="pb-20">
      <AddFromDiscoverDialog
        item={pendingItem} sections={sections} region={region} myServices={myServices}
        onCancel={() => setPendingItem(null)} onConfirm={handleAdd}
      />

      {!isSearching && (
        <div className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl p-1 [scrollbar-width:none]" style={{ background: 'var(--bg-elevated)' }}>
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className="flex flex-shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all"
              style={{
                background: tab === t.id ? 'var(--bg-surface)' : 'transparent',
                color: tab === t.id ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: tab === t.id ? '0 1px 4px rgba(0,0,0,0.3)' : 'none',
              }}
            >
              {t.icon}{t.label}
            </button>
          ))}
        </div>
      )}

      {!isSearching && (
        <div className="-mt-2 mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          {(tab === 'movies' || tab === 'tv') && (
            <div className="flex items-center gap-2">
              <div role="group" aria-label="How recent" className="flex gap-1 rounded-lg p-0.5" style={{ background: 'var(--bg-elevated)' }}>
                {ERAS.map((e) => (
                  <button
                    key={e.id} onClick={() => setEra(e.id)} aria-pressed={era === e.id}
                    className="whitespace-nowrap rounded-md px-2.5 py-1 font-semibold transition-colors"
                    style={{ background: era === e.id ? 'var(--bg-surface)' : 'transparent', color: era === e.id ? 'var(--text-primary)' : 'var(--text-muted)' }}
                  >{e.label}</button>
                ))}
              </div>
              <span style={{ color: 'var(--text-disabled)' }}>
                {era === 'all' ? 'Most popular ever' : `${tab === 'movies' ? 'Released' : 'First aired'} since ${new Date(eraStart(tab, era) + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`}
              </span>
            </div>
          )}
          {tab === 'top' && (
            <div className="w-full space-y-3">
              {/* Curated chart switcher (IMDb Films, IMDb TV, Letterboxd 250, Oscar Best Picture) */}
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Curated chart" className="flex flex-wrap gap-1 rounded-lg p-0.5" style={{ background: 'var(--bg-elevated)' }}>
                  {TOP_CHARTS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => { setChart(c.id); setTopStartRank(1); setTopDecade('all'); setTopStatus('all'); }}
                      aria-pressed={chart === c.id}
                      className="whitespace-nowrap rounded-md px-2.5 py-1 font-semibold transition-colors"
                      style={{ background: chart === c.id ? 'var(--bg-surface)' : 'transparent', color: chart === c.id ? 'var(--text-primary)' : 'var(--text-muted)' }}
                    >
                      {c.shortLabel}
                    </button>
                  ))}
                </div>
                <span style={{ color: 'var(--text-disabled)' }}>{chartMeta.subtitle}</span>
              </div>

              {/* Personal progress bar for the active chart (0 extra API calls) */}
              {topProgress && topProgress.total > 0 && (
                <div className="rounded-xl border px-3.5 py-2.5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {topProgress.watched} / {topProgress.total} watched ({Math.round((topProgress.watched / topProgress.total) * 100)}%)
                      </span>
                      {topProgress.planned > 0 && (
                        <span style={{ color: 'var(--text-muted)' }}>· {topProgress.planned} planned</span>
                      )}
                    </div>
                    {topFiltered && (
                      <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Showing {topFiltered.length} of {topProgress.total}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--bg-elevated)' }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.round((topProgress.watched / topProgress.total) * 100)}%`, background: 'var(--accent-gradient)' }}
                    />
                  </div>
                </div>
              )}

              {/* Status filter, decade filter & instant jump-to-rank */}
              {topRaw && topRaw.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <div role="group" aria-label="Filter by watch status" className="flex gap-1 rounded-lg p-0.5" style={{ background: 'var(--bg-elevated)' }}>
                    {([['all', 'All'], ['unwatched', 'Unwatched'], ['inlist', 'In my list'], ['watched', 'Watched']] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => { setTopStatus(id); setTopStartRank(1); }}
                        aria-pressed={topStatus === id}
                        className="whitespace-nowrap rounded-md px-2 py-1 font-semibold transition-colors"
                        style={{ background: topStatus === id ? 'var(--bg-surface)' : 'transparent', color: topStatus === id ? 'var(--text-primary)' : 'var(--text-muted)' }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Filter by decade"
                    value={topDecade}
                    onChange={(e) => { setTopDecade(e.target.value as TopDecade); setTopStartRank(1); }}
                    className="h-7 rounded-lg border px-2 text-xs font-semibold"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                  >
                    <option value="all">All decades</option>
                    <option value="2020s">2020s</option>
                    <option value="2010s">2010s</option>
                    <option value="2000s">2000s</option>
                    <option value="1990s">1990s</option>
                    <option value="classic">Classic (&lt;1990)</option>
                  </select>

                  {topRaw.length > 50 && topDecade === 'all' && topStatus === 'all' && sort === 'default' && (
                    <div role="group" aria-label="Jump to rank" className="flex items-center gap-1">
                      <span style={{ color: 'var(--text-disabled)' }}>Jump:</span>
                      {JUMP_RANKS.filter((r) => r <= topRaw.length).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setTopStartRank(r)}
                          aria-pressed={topStartRank === r}
                          className="rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors"
                          style={topStartRank === r
                            ? { color: 'var(--accent-text)', borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 12%, transparent)' }
                            : { color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
                        >
                          #{r}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <select
            aria-label="Sort by year"
            value={sort}
            onChange={(e) => setSort(e.target.value as DiscoverSort)}
            className="h-7 rounded-lg border px-2 text-xs font-semibold"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
          >
            <option value="default">{tab === 'top' ? 'Sort: Chart rank' : tab === 'soon' ? 'Sort: Soonest first' : tab === 'foryou' ? 'Sort: Best match' : 'Sort: Popular'}</option>
            <option value="year_desc">Sort: Newest year</option>
            <option value="year_asc">Sort: Oldest year</option>
          </select>
          {tab !== 'foryou' && (
            <label className="flex cursor-pointer items-center gap-1.5 select-none" style={{ color: 'var(--text-muted)' }}>
              <input type="checkbox" checked={hideListed} onChange={(e) => onHideListedChange(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--accent)]" />
              Hide titles already in my list
            </label>
          )}
        </div>
      )}

      {isSearching && !fromLink && aiEnabled && <AiAsk ai={ai} mode={aiAvailability} onSignIn={onSignIn} onOpenAiSettings={onOpenAiSettings} />}
      {isSearching && aiEnabled && ai.status === 'done' && ai.result && (
        ai.result.items.length > 0
          ? <GroupSection
              group={{ id: 'ai', title: ai.summary || 'AI results', subtitle: ['✨ AI', ...ai.result.chips].join(' · '), items: ai.result.items }}
              renderCard={card}
            />
          : <p className="mb-6 text-sm" style={{ color: 'var(--text-secondary)' }}>{ai.message ?? 'AI found nothing for that. Try other words, or see the regular results below.'}</p>
      )}
      {isSearching && aiEnabled && ai.status === 'done' && ai.result?.notes.length ? (
        <p className="-mt-4 mb-6 text-xs" style={{ color: 'var(--text-muted)' }}>{ai.result.notes.join(' · ')}</p>
      ) : null}

      {isSearching && !loading && !error && groups.map((g) => (
        <GroupSection key={g.id} group={g} renderCard={card} />
      ))}

      {isSearching && !loading && items.length > 0 && (
        <p className="mb-4 text-xs" style={{ color: 'var(--text-muted)' }}>
          {fromLink ? 'Title from link'
            : correctedTo ? <>No exact match for “{search.trim()}”, showing results for <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>“{correctedTo}”</span></>
            : groups.length > 0 ? <span className="font-semibold uppercase tracking-widest" style={{ color: 'var(--text-disabled)' }}>Other matches</span>
            : <>Best matches first, then the most popular · <span className="opacity-70">tip: try a director, actor, studio or franchise (nolan, marvel, star wars), or year:2024, is:series, rating&gt;7</span></>}
        </p>
      )}

      {showForYou ? (
        !hasSeeds ? muted(<>Rate a few titles 7+ (or mark them watched) and recommendations based on them will show up here.</>)
        : recsLoading ? skeleton(12)
        : recs.length === 0 ? muted('No recommendations yet — try rating more titles.')
        : <>
            <p className="mb-4 text-xs" style={{ color: 'var(--text-muted)' }}>
              Picked from what you rated highest and watched recently: <span style={{ color: 'var(--text-secondary)' }}>{seedTitles.slice(0, 5).join(', ')}{seedTitles.length > 5 ? '…' : ''}</span>.
              Titles you rated 4 or lower are ignored.
            </p>
            <div className={GRID}>{sortedRecs.slice(0, recsShown).map((r) => card(r.item, r.because))}</div>
            <LoadMore
              hasMore={recsShown < sortedRecs.length} loading={false} error={false} count={sortedRecs.length}
              onLoadMore={() => setRecsShown((n) => n + REC_CHUNK)}
              endText="That's every pick we could match. Rate or watch more titles for better ones."
            />
          </>
      ) : (
        <>
          {effectiveError && muted(tab === 'top' && !isSearching
            ? effectiveErrorCode === 'rate_limit'
              ? `${chartMeta.label} can't be loaded right now because MDBList's daily limit was reached (resets at midnight UTC). Try again later, or browse another tab.`
              : effectiveErrorCode === 'unconfigured'
                ? `${chartMeta.label} needs MDBLIST_API_KEY configured on the server.`
                : `${chartMeta.label} is temporarily unavailable from MDBList. Try another chart, or check back shortly.`
            : 'Could not load titles. Check your connection, or set TMDB_API_KEY on the server.')}
          {loading && !effectiveError && skeleton(isSearching ? 10 : 20)}
          {!loading && !effectiveError && items.length === 0 && tab === 'top' && !isSearching && (
            muted('No titles match these chart filters. Try clearing the status, decade, or jump filter.')
          )}
          {!loading && !effectiveError && items.length === 0 && groups.length === 0 && isSearching && (
            <NoResults
              text={fromLink ? 'No title found for that link.' : `Nothing found for “${search.trim()}”.`}
              entries={existingEntries} meta={meta} renderCard={card}
            />
          )}
          {!loading && !effectiveError && items.length > 0 && (
            <AnimatePresence mode="wait">
              <motion.div
                key={isSearching ? `search-${search}` : `${tab}-${era}-${topFilterKey}`}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <VirtualRows
                  count={feedRows.length}
                  rowKey={(i) => feedRows[i].key}
                  estimate={(i, average) => (feedRows[i].kind === 'heading' ? 40 : average)}
                  renderRow={(i) => renderFeedRow(feedRows[i])}
                />
              </motion.div>
            </AnimatePresence>
          )}
          {!loading && !effectiveError && !fromLink && (items.length > 0 || hasMore) && (
            <LoadMore
              hasMore={hasMore} loading={loadingMore} error={loadMoreError} count={Math.max(items.length, hasMore ? 1 : 0)}
              onLoadMore={loadMore}
              skeleton={skeleton(6)}
              endText={isSearching ? "That's all the matches for this search."
                : tab === 'top' ? `That's the end of ${chartMeta.label}.`
                : tab === 'soon' ? 'That is every release we have dates for, about a year ahead. Dates are TMDB\'s earliest release date and can differ by country.'
                : "That's the end of this list. Try another tab, or search for something specific."}
            />
          )}
        </>
      )}
    </div>
  );
}

const GROUP_PREVIEW = 12;

/** A person's work, a studio's titles or a franchise: the first dozen, with "Show all" for the rest. */
function GroupSection({ group, renderCard }: { group: DiscoverGroup; renderCard: (item: TMDBItem) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  const more = group.items.length - GROUP_PREVIEW;
  const visible = all ? group.items : group.items.slice(0, GROUP_PREVIEW);
  return (
    <section className="mb-8" aria-label={group.title}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold" style={{ color: 'var(--text-primary)', fontFamily: 'Syne, sans-serif' }}>{group.title}</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{group.subtitle}</p>
        </div>
        {more > 0 && (
          <button
            onClick={() => setAll((v) => !v)}
            aria-expanded={all}
            className="flex flex-shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--accent-text)' }}
          >
            {all ? <>Show less <ChevronUp className="h-3.5 w-3.5" /></> : <>Show all {group.items.length} <ChevronDown className="h-3.5 w-3.5" /></>}
          </button>
        )}
      </div>
      <div className={GRID}>{visible.map((item) => renderCard(item))}</div>
    </section>
  );
}

/**
 * Empty Discover search: one line saying so, then something worth adding instead: personal
 * recommendations when the user has rated titles, otherwise what's trending this week.
 */
function NoResults({ text, entries, meta, renderCard }: {
  text: string;
  entries: MovieEntry[];
  meta: Record<string, WatchMeta>;
  renderCard: (item: TMDBItem, reason?: string) => React.ReactNode;
}) {
  const { recs, hasSeeds } = useRecommendations(entries, meta, true);
  const { items: trending } = useTMDBDiscover('trending', '');
  const listed = new Set(entries.map((e) => e.tmdbId).filter(Boolean));
  const picks = (hasSeeds && recs.length ? recs.map((r) => ({ item: r.item, reason: r.because })) : trending.map((item) => ({ item, reason: undefined as string | undefined })))
    .filter(({ item }) => !listed.has(item.id))
    .slice(0, 12);
  return (
    <div className="pt-2">
      <p className="mb-5 text-sm" style={{ color: 'var(--text-secondary)' }}>{text} Check the spelling, or try a shorter title.</p>
      {picks.length > 0 && (
        <>
          <h2 className="mb-3 text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--text-disabled)' }}>
            {hasSeeds && recs.length ? 'You might like' : 'Popular this week'}
          </h2>
          <div className={GRID}>{picks.map(({ item, reason }) => renderCard(item, reason))}</div>
        </>
      )}
    </div>
  );
}
