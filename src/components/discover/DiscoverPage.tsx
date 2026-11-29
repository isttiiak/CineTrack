import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Film, Tv, TrendingUp, Sparkles, CalendarClock, Trophy, Award, ChevronDown, ChevronUp, CalendarHeart, Globe } from 'lucide-react';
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
import { UpcomingPage } from '@/components/upcoming/UpcomingPage';
import {
  AWARD_CHARTS, chartMetaOf, computeTopProgress, fetchTopList, filterTopList, JUMP_RANKS, TOP_CHARTS, TopListError,
  type AwardChartId, type ChartId, type TopChartId, type TopDecade, type TopErrorCode, type TopListItem, type TopStatusFilter,
} from '@/lib/topList';

export type DiscoverViewTab = 'trending' | 'foryou' | 'top' | 'awards' | 'upcoming' | 'movies' | 'tv';
export type UpcomingSubTab = 'schedule' | 'soon';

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
  onOpenEntry: (entryId: string) => void;
  onResolvedEntry: (entryId: string, tmdbId: number) => void;
  onExportedCalendar: (count: number) => void;
  signedIn: boolean;
  aiEnabled: boolean;        // the "AI features" preference
  onSignIn: () => void;
  onOpenAiSettings: () => void;
  initialTab?: DiscoverViewTab;
  initialUpcomingMode?: UpcomingSubTab;
  hideListed: boolean;        // leave titles that are already in the list out of the feeds
  onHideListedChange: (value: boolean) => void;
  movieEra: Era;
  tvEra: Era;
  onMovieEraChange: (era: Era) => void;
  onTvEraChange: (era: Era) => void;
}

const TABS: { id: DiscoverViewTab; label: string; icon: React.ReactNode; accent: string }[] = [
  { id: 'trending', label: 'Trending',  icon: <TrendingUp className="h-3.5 w-3.5" />,    accent: '#ea5fae' },
  { id: 'foryou',   label: 'For you',   icon: <Sparkles className="h-3.5 w-3.5" />,      accent: '#67e8f9' },
  { id: 'top',      label: 'Top 250',   icon: <Trophy className="h-3.5 w-3.5" />,        accent: '#fbbf24' },
  { id: 'awards',   label: 'Awards',    icon: <Award className="h-3.5 w-3.5" />,         accent: '#a78bfa' },
  { id: 'upcoming', label: 'Upcoming',  icon: <CalendarClock className="h-3.5 w-3.5" />, accent: '#34d399' },
  { id: 'movies',   label: 'Movies',    icon: <Film className="h-3.5 w-3.5" />,          accent: '#5aa9ff' },
  { id: 'tv',       label: 'TV Shows',  icon: <Tv className="h-3.5 w-3.5" />,            accent: '#fb7185' },
];

const REC_CHUNK = 18;
const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6';

export function DiscoverPage({
  existingEntries, meta, sections, search, region, myServices,
  openFirstResult, onOpenedFirstResult, onAdd, onEdit,
  onOpenEntry, onResolvedEntry, onExportedCalendar,
  signedIn, aiEnabled, onSignIn, onOpenAiSettings,
  initialTab = 'trending', initialUpcomingMode = 'schedule',
  hideListed, onHideListedChange, movieEra, tvEra, onMovieEraChange, onTvEraChange,
}: Props) {
  const [tab, setTab] = useState<DiscoverViewTab>(initialTab);
  const [upcomingMode, setUpcomingMode] = useState<UpcomingSubTab>(initialUpcomingMode);
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  useEffect(() => { setUpcomingMode(initialUpcomingMode); }, [initialUpcomingMode]);

  const isSearching = search.trim().length > 1;
  const showForYou = tab === 'foryou' && !isSearching;
  const showMySchedule = tab === 'upcoming' && upcomingMode === 'schedule' && !isSearching;
  const isChartTab = (tab === 'top' || tab === 'awards') && !isSearching;

  const listTab: DiscoverTab =
    tab === 'foryou' ? 'trending'
      : tab === 'upcoming' ? (upcomingMode === 'soon' ? 'soon' : 'trending')
        : tab;

  const era: Era = tab === 'tv' ? tvEra : movieEra;
  const setEra = (next: Era) => (tab === 'tv' ? onTvEraChange(next) : onMovieEraChange(next));

  // Top 250 & Awards curated charts: chart switcher, personal progress bar, status/decade filters & jump-to-rank.
  const [sort, setSort] = useState<DiscoverSort>('default');
  const [topChart, setTopChart] = useState<TopChartId>('imdb250');
  const [awardChart, setAwardChart] = useState<AwardChartId>('oscars');
  const activeChart: ChartId = tab === 'awards' ? awardChart : topChart;
  const chartList = tab === 'awards' ? AWARD_CHARTS : TOP_CHARTS;

  const [topStatus, setTopStatus] = useState<TopStatusFilter>('all');
  const [topDecade, setTopDecade] = useState<TopDecade>('all');
  const [topStartRank, setTopStartRank] = useState<number>(1);
  const [topRaw, setTopRaw] = useState<TopListItem[] | null>(null);
  const [topRawError, setTopRawError] = useState<TopErrorCode | null>(null);
  const chartMeta = chartMetaOf(activeChart);

  useEffect(() => {
    if (!isChartTab) return;
    const ctl = new AbortController();
    setTopRaw(null);
    setTopRawError(null);
    fetchTopList(activeChart, ctl.signal)
      .then((list) => { if (!ctl.signal.aborted) setTopRaw(list); })
      .catch((err) => {
        if (ctl.signal.aborted || (err as Error)?.name === 'AbortError') return;
        setTopRawError(err instanceof TopListError ? err.code : 'upstream');
      });
    return () => ctl.abort();
  }, [isChartTab, activeChart]);

  const topProgress = useMemo(
    () => (topRaw ? computeTopProgress(topRaw, chartMeta.kind, existingEntries, meta) : null),
    [topRaw, chartMeta.kind, existingEntries, meta],
  );
  const topFiltered = useMemo(
    () => (topRaw && topProgress ? filterTopList(topRaw, { status: topStatus, decade: topDecade, startRank: topStartRank, sort }, topProgress.statusByImdb) : null),
    [topRaw, topProgress, topStatus, topDecade, topStartRank, sort],
  );
  const topFilterKey = topFiltered ? `${activeChart}:${topStatus}:${topDecade}:${topStartRank}:${sort}:${topFiltered.length}` : 'pending';

  const { items: fetched, loading, loadingMore, error, errorCode, loadMoreError, hasMore, loadMore, fromLink, reasons, correctedTo, groups } = useTMDBDiscover(
    listTab,
    search,
    era,
    tab === 'top' || tab === 'awards' ? { chart: activeChart, filteredList: topFiltered, filterKey: topFilterKey } : undefined,
    sort,
  );
  const effectiveError = error || (isChartTab && topRawError !== null);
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
  const hiding = hideListed && !isSearching && !fromLink;
  const items = useMemo(() => {
    const base = hiding ? fetched.filter((i) => !findExisting(i)) : fetched;
    if (isSearching || fromLink || tab === 'movies' || tab === 'tv' || tab === 'top' || tab === 'awards') return base;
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
  const isComingSoon = tab === 'upcoming' && upcomingMode === 'soon' && !isSearching;
  const feedRows = useMemo(
    () => buildRows(items, columns, isComingSoon ? (i) => releaseGroupLabel(releaseDate(i)) : undefined),
    [items, columns, isComingSoon],
  );

  function requestAdd(item: TMDBItem) {
    if (addState[item.id] || findExisting(item)) return;
    setPendingItem(item);
  }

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

    const [details, ratings] = await Promise.all([fetchTMDBDetails(item.id, item.media_type), getRatings(item.media_type, item.id)]);

    if (findDuplicate(existingEntries, { title, year, type, imdbUrl: details.imdbUrl, tmdbId: item.id })) {
      setAddState(prev => ({ ...prev, [item.id]: 'done' }));
      return;
    }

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
      },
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

  const selectChart = (id: ChartId) => {
    if (tab === 'awards') setAwardChart(id as AwardChartId);
    else setTopChart(id as TopChartId);
    setTopStartRank(1);
    setTopDecade('all');
    setTopStatus('all');
  };

  return (
    <div className="pb-20">
      <AddFromDiscoverDialog
        item={pendingItem} sections={sections} region={region} myServices={myServices}
        onCancel={() => setPendingItem(null)} onConfirm={handleAdd}
      />

      {!isSearching && (
        <div className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border p-1 [scrollbar-width:none]" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
          {TABS.map(t => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  if (t.id === 'top' || t.id === 'awards') {
                    setTopStartRank(1);
                    setTopDecade('all');
                    setTopStatus('all');
                  }
                }}
                aria-pressed={active}
                className="relative flex flex-shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                {active && (
                  <motion.span
                    layoutId="discover-tab-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-lg"
                    style={{
                      background: 'var(--bg-surface)',
                      boxShadow: `0 2px 10px color-mix(in srgb, ${t.accent} 22%, rgba(0,0,0,0.4))`,
                      border: `1px solid color-mix(in srgb, ${t.accent} 40%, var(--border-subtle))`,
                    }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <span style={{ color: active ? t.accent : undefined }}>{t.icon}</span>
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Unified Upcoming 2-pill toggle: My Schedule vs Coming Soon */}
      {!isSearching && tab === 'upcoming' && (
        <div className="-mt-1 mb-5 flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Upcoming view" className="inline-flex gap-1 rounded-xl border p-1" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
            {([
              ['schedule', 'My Schedule', CalendarHeart, '#34d399'],
              ['soon', 'Coming Soon', Globe, '#38bdf8'],
            ] as const).map(([id, label, Icon, accent]) => {
              const active = upcomingMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setUpcomingMode(id)}
                  aria-pressed={active}
                  className="relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
                  style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
                >
                  {active && (
                    <motion.span
                      layoutId="upcoming-sub-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-lg"
                      style={{
                        background: 'var(--bg-surface)',
                        border: `1px solid color-mix(in srgb, ${accent} 45%, var(--border-subtle))`,
                      }}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5" style={{ color: active ? accent : undefined }} />
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-xs" style={{ color: 'var(--text-disabled)' }}>
            {upcomingMode === 'schedule'
              ? 'Next episodes, premieres & returning shows from your watchlist'
              : 'Global upcoming film & series releases by month'}
          </span>
        </div>
      )}

      {!isSearching && !showMySchedule && (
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

          {isChartTab && (
            <div className="w-full space-y-3">
              {/* Curated chart / award switcher */}
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label={tab === 'awards' ? 'Award list' : 'Curated chart'} className="flex flex-wrap gap-1 rounded-xl border p-1" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  {chartList.map((c) => {
                    const active = activeChart === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selectChart(c.id)}
                        aria-pressed={active}
                        className="relative whitespace-nowrap rounded-lg px-2.5 py-1 font-semibold transition-colors"
                        style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
                      >
                        {active && (
                          <motion.span
                            layoutId={tab === 'awards' ? 'award-chart-pill' : 'top-chart-pill'}
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-lg"
                            style={{
                              background: 'var(--bg-surface)',
                              border: `1px solid color-mix(in srgb, ${c.accent} 55%, var(--border-subtle))`,
                              boxShadow: `0 2px 10px color-mix(in srgb, ${c.accent} 18%, rgba(0,0,0,0.35))`,
                            }}
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.accent, opacity: active ? 1 : 0.45 }} />
                          {c.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span style={{ color: 'var(--text-disabled)' }}>{chartMeta.subtitle}</span>
              </div>

              {/* Personal progress bar for the active chart/award (0 extra API calls) */}
              {topProgress && topProgress.total > 0 && (
                <div
                  className="rounded-xl border px-3.5 py-2.5"
                  style={{
                    background: `linear-gradient(135deg, color-mix(in srgb, ${chartMeta.accent} 8%, var(--bg-surface)), var(--bg-surface))`,
                    borderColor: `color-mix(in srgb, ${chartMeta.accent} 30%, var(--border-subtle))`,
                  }}
                >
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
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.round((topProgress.watched / topProgress.total) * 100)}%` }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      className="h-full rounded-full"
                      style={{ background: chartMeta.gradient }}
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
                            ? { color: chartMeta.accent, borderColor: chartMeta.accent, background: `color-mix(in srgb, ${chartMeta.accent} 14%, transparent)` }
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
            <option value="default">{isChartTab ? 'Sort: Chart rank' : isComingSoon ? 'Sort: Soonest first' : tab === 'foryou' ? 'Sort: Best match' : 'Sort: Popular'}</option>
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

      {showMySchedule ? (
        <motion.div key="my-schedule" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
          <UpcomingPage
            entries={existingEntries}
            meta={meta}
            onOpen={onOpenEntry}
            onResolved={onResolvedEntry}
            onBrowseComingSoon={() => setUpcomingMode('soon')}
            onExported={onExportedCalendar}
          />
        </motion.div>
      ) : showForYou ? (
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
          {effectiveError && muted(isChartTab
            ? effectiveErrorCode === 'rate_limit'
              ? `${chartMeta.label} can't be loaded right now because MDBList's daily limit was reached (resets at midnight UTC). Try again later, or browse another tab.`
              : effectiveErrorCode === 'unconfigured'
                ? `${chartMeta.label} needs MDBLIST_API_KEY configured on the server.`
                : `${chartMeta.label} is temporarily unavailable from MDBList. Try another chart, or check back shortly.`
            : 'Could not load titles. Check your connection, or set TMDB_API_KEY on the server.')}
          {loading && !effectiveError && skeleton(isSearching ? 10 : 20)}
          {!loading && !effectiveError && items.length === 0 && isChartTab && (
            muted('No titles match these filters. Try clearing the status, decade, or jump filter.')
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
                key={isSearching ? `search-${search}` : `${tab}-${upcomingMode}-${era}-${topFilterKey}`}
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
                : isChartTab ? `That's the end of ${chartMeta.label}.`
                : isComingSoon ? 'That is every release we have dates for, about a year ahead. Dates are TMDB\'s earliest release date and can differ by country.'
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
