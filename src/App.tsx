import { lazy, Suspense, useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, ArrowUp, Compass, List, CheckSquare, LayoutGrid, Rows3, CalendarClock, Moon, Trophy, Award, BarChart3, Settings as SettingsIcon, Download, BookmarkCheck, ListPlus, ClipboardPaste, ShieldCheck } from 'lucide-react';
import { CommandPalette, type CommandItem } from '@/components/ui/command-palette';
import { useAuth } from '@/hooks/useAuth';
import { saveUserProfile } from '@/lib/firestore';
import { track } from '@/lib/analytics';
import { useWatchlist, type ImportMode, type ExportFormat } from '@/hooks/useWatchlist';
import { useToast } from '@/hooks/useToast';
import { useCursorGlow } from '@/hooks/useCursorGlow';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { usePreferences } from '@/hooks/usePreferences';
import { Header } from '@/components/layout/Header';
import { PwaStatus } from '@/components/layout/PwaStatus';
import { ConsentBanner } from '@/components/layout/ConsentBanner';
import { AuthBanner } from '@/components/auth/AuthBanner';
import { FilterBar } from '@/components/filters/FilterBar';
import { SearchBox } from '@/components/filters/SearchBox';
import { parseQuery, searchEntries, freeText } from '@/lib/search';
import { EntryCard } from '@/components/watchlist/EntryCard';
import { EntryRow } from '@/components/watchlist/EntryRow';
import { EntryDrawer } from '@/components/watchlist/EntryDrawer';
import { AddModal } from '@/components/watchlist/AddModal';
import { CustomListsBar } from '@/components/watchlist/CustomListsBar';
import { CustomListNameDialog, PickForListDialog } from '@/components/watchlist/CustomListModal';
import { collectCustomLists, hasList, LS_EMPTY_LISTS_KEY } from '@/lib/customLists';
import { BulkActionBar } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ImportDialog } from '@/components/ui/import-dialog';
import type { ImportSource } from '@/components/import/ExternalImportDialog';
import type { DiscoverViewTab, UpcomingSubTab } from '@/components/discover/DiscoverPage';
import { LandingPage } from '@/components/pages/LandingPage';
import { PrivacyPage } from '@/components/pages/PrivacyPage';
import { ToastContainer } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { SECTION_COLORS, SECTION_EMOJIS, cn } from '@/lib/utils';
import { wipeLocalDataAndReload } from '@/lib/localData';
import { AI_MESSAGES, AiSearchError, aiMode, runAiTask } from '@/lib/ai';
import { TonightDialog } from '@/components/watchlist/TonightDialog';
import { defaultRegion, getRatings, TMDB_GENRES } from '@/lib/titleData';
import { fetchTMDBDetails, TMDB_IMG } from '@/hooks/useTMDBDiscover';
import type { CollectionPart } from '@/lib/collections';
import { parseTitleLink } from '@/lib/links';
import { countryOptions, hasCountry } from '@/lib/countries';
import { navigate, resolveRouteIntent, useRoute, type AppRoute } from '@/lib/router';
import { isStandalone } from '@/lib/pwa';
import type { FilterState, MovieEntry, WatchMeta, WatchStatus, ViewMode, WatchlistState } from '@/types';

// Code-split: these load when first needed, which keeps the first paint small.
const SettingsPage = lazy(() => import('@/components/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const ProfilePage = lazy(() => import('@/components/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const DiscoverPage = lazy(() => import('@/components/discover/DiscoverPage').then((m) => ({ default: m.DiscoverPage })));
const ExternalImportDialog = lazy(() => import('@/components/import/ExternalImportDialog').then((m) => ({ default: m.ExternalImportDialog })));

function PageLoading() {
  return <div className="py-20 text-center text-sm" style={{ color: 'var(--text-muted)' }} role="status">Loading…</div>;
}

const EMPTY_FILTERS: FilterState = { query: '', section: '', country: '', type: '', status: '', platform: '', sort: '' };
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;          // CineVisto JSON backups
const MAX_EXTERNAL_IMPORT_BYTES = 25 * 1024 * 1024; // Letterboxd .zip / IMDb .csv exports

const num = (v: string, fallback: number) => { const n = parseFloat(v); return Number.isFinite(n) ? n : fallback; };
// '' (default) is "Recently added": newest first, handled separately because it needs insertion order.
const SORTERS: Record<string, (a: MovieEntry, b: MovieEntry) => number> = {
  title_asc:  (a, b) => a.title.localeCompare(b.title),
  title_desc: (a, b) => b.title.localeCompare(a.title),
  year_desc:  (a, b) => num(b.year, 0) - num(a.year, 0),
  year_asc:   (a, b) => num(a.year, 9999) - num(b.year, 9999),
  imdb_desc:  (a, b) => num(b.imdbRating, -1) - num(a.imdbRating, -1),
  imdb_asc:   (a, b) => num(a.imdbRating, 99) - num(b.imdbRating, 99),
};

export default function App() {
  const { user, loading, signIn, signOut, confirmRecentSignIn, deleteAccount, signInFailed, ackSignInFailed } = useAuth();
  const uid = user?.uid ?? null;
  const {
    state, initialised, cloudError, retrySync,
    addEntry, updateEntry, deleteEntries, deleteAllEntries, eraseCloudData,
    setStatus, setStatuses, moveToSection, setMeta, setProgress, reorderSections, updatePoster,
    addToCustomList, removeFromCustomList, toggleCustomList, renameCustomList, deleteCustomList,
    exportData, parseImport, applyImport, forceSync,
    flush, lastSync, syncStatus,
  } = useWatchlist(uid);

  const { route, pathname, search } = useRoute();
  const explicitHomeRef = useRef(false);
  const autoRoutedRef = useRef(false);
  const { toasts, addToast, removeToast } = useToast();
  const { glowRef, pulse } = useCursorGlow();
  const [view, setView] = useLocalStorage<ViewMode>('cinevisto_view', 'grid');
  const { prefs, setPref, resetPrefs } = usePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'ai' | undefined>();
  const [tonightOpen, setTonightOpen] = useState(false);
  const [aiFilterBusy, setAiFilterBusy] = useState(false);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [shareIntent, setShareIntent] = useState(false);
  const [discoverStart, setDiscoverStart] = useState<DiscoverViewTab>('trending');
  const [upcomingStart, setUpcomingStart] = useState<UpcomingSubTab>('schedule');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const region = prefs.region || defaultRegion();
  const [modalOpen, setModalOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<MovieEntry | null>(null);
  const [editMeta, setEditMeta] = useState<WatchMeta | null>(null);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [pendingImport, setPendingImport] = useState<WatchlistState | null>(null);
  const [importSource, setImportSource] = useState<ImportSource | null>(null);
  const openPasteList = useCallback((text = '') => { setModalOpen(false); setSettingsOpen(false); setImportSource({ kind: 'text', text }); }, []);
  const openAiSettings = useCallback(() => { setSettingsTab('ai'); setSettingsOpen(true); }, []);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [emptyLists, setEmptyLists] = useLocalStorage<string[]>(LS_EMPTY_LISTS_KEY, []);
  const [activeList, setActiveList] = useState('');
  const [listNameModal, setListNameModal] = useState<{ mode: 'create' | 'rename'; current?: string; addIds?: string[] } | null>(null);
  const [pickListName, setPickListName] = useState<string | null>(null);
  const [pendingDeleteList, setPendingDeleteList] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  // The import dialog loads on first use and stays mounted afterwards so its close animation still plays.
  const importSeen = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const goTo = useCallback((target: AppRoute, opts?: { discoverTab?: DiscoverViewTab; upcomingMode?: UpcomingSubTab; explicitHome?: boolean }) => {
    if (opts?.explicitHome) explicitHomeRef.current = true;
    if (opts?.discoverTab) setDiscoverStart(opts.discoverTab);
    if (opts?.upcomingMode) setUpcomingStart(opts.upcomingMode);
    setSelectMode(false);
    setSelectedIds(new Set());
    navigate(target);
  }, []);

  useEffect(() => {
    if (user) saveUserProfile(user).catch(() => {});
  }, [user]);

  // A redirect sign-in that came back without a result (see useAuth): say so, don't leave it looking like nothing happened.
  useEffect(() => {
    if (!signInFailed) return;
    addToast('Sign-in did not finish. Please try again. Your list on this device is safe.', 'error');
    ackSignInFailed();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signInFailed]);

  // Android "Share → CineVisto" (Web Share Target), bookmarklet ?url= links, and legacy ?tab= links
  // forward cleanly to /discover with the right sub-tab or search query.
  useEffect(() => {
    const intent = resolveRouteIntent(pathname, search);
    if (!intent) return;
    if (intent.discoverTab) setDiscoverStart(intent.discoverTab);
    if (intent.upcomingMode) setUpcomingStart(intent.upcomingMode);
    if (intent.sharedQuery) {
      setDiscoverQuery(intent.sharedQuery);
      setShareIntent(true);
    }
    navigate(intent.target, { replace: true });
  }, [pathname, search]);

  // Auto-route returning signed-in or installed PWA users from `/` → `/watchlist` on initial load,
  // while keeping `/` accessible whenever they click the Home / About link.
  useEffect(() => {
    if (loading || !initialised || autoRoutedRef.current) return;
    if (route === '/' && !explicitHomeRef.current && !resolveRouteIntent(pathname, search)) {
      if (user || isStandalone()) {
        autoRoutedRef.current = true;
        navigate('/watchlist', { replace: true });
      }
    }
  }, [loading, initialised, route, pathname, search, user]);

  // Paste anywhere (outside a text field): an IMDb/TMDB link opens that title ready to add; a list
  // of several lines opens "Add a list of titles" with it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const text = e.clipboardData?.getData('text')?.trim();
      if (!text) return;
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length >= 2) { e.preventDefault(); openPasteList(text); return; }
      if (parseTitleLink(text)) {
        e.preventDefault();
        setDiscoverQuery(text);
        setShareIntent(true);
        navigate('/discover');
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [openPasteList]);

  // ⌘K / Ctrl+K opens the command palette; "/" focuses the search box (unless typing somewhere else).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      const cmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
      if (cmdK) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (route !== '/watchlist' && route !== '/discover') navigate('/watchlist');
        requestAnimationFrame(() => { searchRef.current?.focus(); searchRef.current?.select(); });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route]);

  useEffect(() => {
    const handler = () => setShowScrollTop(window.scrollY > 300);
    window.addEventListener('scroll', handler, { passive: true });
    return () => window.removeEventListener('scroll', handler);
  }, []);

  // ── Auth ────────────────────────────────────────────────────────────────
  const handleSignIn = async (redirectToWatchlist = false) => {
    try {
      if (await signIn()) {
        addToast('Signed in — syncing your list', 'success');
        track('sign_in');
        if (redirectToWatchlist) navigate('/watchlist');
      }
    } catch {
      addToast('Sign-in failed. Check pop-up blockers and try again.', 'error');
    }
  };

  const handleSignOut = async () => {
    // Push queued edits while we are still authenticated; afterwards the rules reject the write.
    await flush();
    try {
      track('sign_out');
      await signOut();
      setDrawerId(null);
      addToast('Signed out', 'info');
    } catch {
      addToast('Sign-out failed', 'error');
    }
  };

  // ── Entry actions ───────────────────────────────────────────────────────
  const openAdd = () => { setEditEntry(null); setEditMeta(null); setModalOpen(true); };
  const openEdit = useCallback((entry: MovieEntry) => {
    setDrawerId(null);
    setEditEntry(entry);
    setEditMeta(state.meta[entry.id] ?? { id: entry.id, status: 'plan' });
    setModalOpen(true);
  }, [state.meta]);

  const handleSave = (entryData: Omit<MovieEntry, 'id' | 'isCustom'>, metaData: Partial<WatchMeta>) => {
    const before = editMeta ?? undefined;
    if (editEntry) {
      updateEntry(editEntry.id, entryData, metaData);
      addToast('Entry updated', 'success');
      track('watchlist_entry_edited');
    } else {
      addEntry(entryData, metaData);
      addToast('Entry added', 'success');
      track('watchlist_entry_added', { source: 'manual', type: entryData.type });
    }
    if (metaData.personalRating != null && metaData.personalRating !== before?.personalRating) track('personal_rating_set', { rating: metaData.personalRating });
    if (metaData.notes && metaData.notes !== before?.notes) track('notes_saved');
    if (metaData.watchPlatform && metaData.watchPlatform !== before?.watchPlatform) track('platform_set', { platform: metaData.watchPlatform });
    pulse();
  };

  const handleStatus = (id: string, s: WatchStatus) => {
    track('status_changed', { from: state.meta[id]?.status ?? 'plan', to: s });
    setStatus(id, s);
    pulse();
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    deleteEntries(pendingDelete);
    track('watchlist_entry_deleted', { count: pendingDelete.length });
    addToast(pendingDelete.length === 1 ? 'Entry deleted' : `${pendingDelete.length} entries deleted`, 'info');
    if (drawerId && pendingDelete.includes(drawerId)) setDrawerId(null);
    setSelectedIds(new Set());
    setPendingDelete(null);
    pulse();
  };

  // ── AI: the watchlist search box turns a sentence into the list's own filters ──
  const handleAiFilter = async () => {
    const text = filters.query.trim();
    if (text.length < 3 || aiFilterBusy) return;
    if (aiMode(!!user) === 'none') { addToast('Sign in, or add your own Groq key in Settings → AI, to use AI.', 'info'); openAiSettings(); return; }
    setAiFilterBusy(true);
    try {
      const { result } = await runAiTask('filter', { query: text });
      track('ai_search', { ok: result ? 1 : 0 });
      if (!result) { addToast('AI could not turn that into a filter. Try other words.', 'info'); return; }
      setFilters((f) => ({ ...f, query: result.query }));
      addToast(`Showing: ${result.summary || result.query}`, 'success');
    } catch (err) {
      addToast(AI_MESSAGES[err instanceof AiSearchError ? err.code : 'unavailable'], 'error');
    } finally {
      setAiFilterBusy(false);
    }
  };

  // ── Deleting data (Settings → Delete data) ──────────────────────────────
  const handleSelectToDelete = () => {
    setSettingsOpen(false);
    navigate('/watchlist');
    setSelectMode(true);
    addToast('Tap the titles to delete, then choose Delete', 'info');
  };

  const handleDeleteAll = () => {
    const n = deleteAllEntries();
    track('watchlist_entry_deleted', { count: n });
    setDrawerId(null);
    exitSelect();
    addToast(`${n} ${n === 1 ? 'title' : 'titles'} deleted`, 'info');
    pulse();
  };

  /** Resolves with a message to show when something went wrong (nothing is left half-deleted that can't be retried). */
  const handleDeleteAccount = async (): Promise<string | null> => {
    try {
      // Google first: the sign-in must be recent, and nothing should be deleted if that fails.
      if (await confirmRecentSignIn() === 'resign') {
        return 'For security, Google needs a fresh sign-in first. Sign out, sign in again, then delete your account right away.';
      }
      await eraseCloudData();       // list + profile in Firestore (sync is halted so nothing recreates them)
      await deleteAccount();        // the sign-in record
      await wipeLocalDataAndReload('everything');
      return null;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Cancelled. Nothing was deleted.';
      if (code === 'auth/requires-recent-login') return 'Your list and profile are deleted, but Google needs a fresh sign-in to remove the account itself. Sign out, sign in again and delete the account once more.';
      if ((err as Error).message === 'offline' || code === 'unavailable') return 'You are offline. Nothing was deleted; try again when you are connected.';
      console.error('Account deletion failed:', err);
      return 'Something went wrong and the account could not be fully deleted. Check your connection and try again; deleting again is safe.';
    }
  };

  // ── Import / export / sync ──────────────────────────────────────────────
  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // Letterboxd / IMDb exports go through matching + review; JSON is a CineVisto backup.
    if (/\.(csv|zip)$/i.test(file.name)) {
      if (file.size > MAX_EXTERNAL_IMPORT_BYTES) { addToast('File is too large (max 25 MB)', 'error'); return; }
      setImportSource({ kind: 'file', file });
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) { addToast('File is too large (max 5 MB)', 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImport(String(reader.result ?? ''));
      if (parsed) setPendingImport(parsed);
      else addToast('Not a valid CineVisto export', 'error');
    };
    reader.onerror = () => addToast('Could not read file', 'error');
    reader.readAsText(file);
  };

  const handleImportChoice = (mode: ImportMode) => {
    if (!pendingImport) return;
    const res = applyImport(pendingImport, mode);
    setPendingImport(null);
    track('import_json', { mode, added: res.added });
    if (mode === 'replace') addToast(`Replaced list with ${res.added} titles`, 'success');
    else addToast(res.added ? `Imported ${res.added} new${res.skipped ? `, skipped ${res.skipped} duplicates` : ''}` : 'Nothing new — all titles already in your list', res.added ? 'success' : 'info');
    if (res.added) pulse();
  };

  const handleExport = (format: ExportFormat = 'json') => {
    const n = exportData(format);
    const what = { json: 'Backup', csv: 'Spreadsheet', 'letterboxd-watched': 'Letterboxd diary', 'letterboxd-watchlist': 'Letterboxd watchlist' }[format];
    if (format.startsWith('letterboxd')) {
      addToast(n ? `${what} saved (${n} films) — import it at letterboxd.com/import` : 'No films to export for Letterboxd (it only tracks films)', n ? 'success' : 'info');
    } else addToast(`${what} saved (${n} titles)`, 'success');
    track('export_json', { format });
  };

  const handleForceSync = async () => {
    try {
      await forceSync();
      addToast('Synced to cloud!', 'success');
    } catch {
      addToast('Sync failed — check connection', 'error');
    }
  };

  // ── Selection ───────────────────────────────────────────────────────────
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const exitSelect = () => { setSelectMode(false); setSelectedIds(new Set()); };

  const handleBulkMove = (section: string) => {
    const n = selectedIds.size;
    moveToSection([...selectedIds], section);
    addToast(`${n} ${n === 1 ? 'title' : 'titles'} moved to ${section}`, 'success');
    setSelectedIds(new Set());
    pulse();
  };

  const handleBulkStatus = (status: WatchStatus) => {
    setStatuses([...selectedIds], status);
    track('status_changed', { to: status, count: selectedIds.size });
    addToast(`${selectedIds.size} entries → ${status}`, 'success');
    setSelectedIds(new Set());
    pulse();
  };

  // ── Custom personal lists ───────────────────────────────────────────────
  const customLists = useMemo(
    () => collectCustomLists(state.entries, state.meta, emptyLists),
    [state.entries, state.meta, emptyLists],
  );
  const customListNames = useMemo(() => customLists.map((l) => l.name), [customLists]);
  const effectiveList = activeList && customLists.some((l) => l.name.toLowerCase() === activeList.toLowerCase()) ? activeList : '';

  const handleSaveListName = (name: string) => {
    const modal = listNameModal;
    setListNameModal(null);
    if (!modal) return;
    if (modal.mode === 'rename' && modal.current) {
      renameCustomList(modal.current, name);
      setEmptyLists((prev) => prev.map((x) => (x.toLowerCase() === modal.current!.toLowerCase() ? name : x)));
      if (activeList.toLowerCase() === modal.current.toLowerCase()) setActiveList(name);
      addToast(`Renamed list to “${name}”`, 'success');
      return;
    }
    if (modal.addIds && modal.addIds.length > 0) {
      addToCustomList(modal.addIds, name);
      setEmptyLists((prev) => prev.filter((x) => x.toLowerCase() !== name.toLowerCase()));
      setSelectedIds(new Set());
      addToast(`Added ${modal.addIds.length} ${modal.addIds.length === 1 ? 'title' : 'titles'} to “${name}”`, 'success');
      pulse();
      return;
    }
    setEmptyLists((prev) => (prev.some((x) => x.toLowerCase() === name.toLowerCase()) ? prev : [...prev, name]));
    setActiveList(name);
    setPickListName(name);
    addToast(`Created “${name}”`, 'success');
  };

  const handleConfirmDeleteList = () => {
    if (!pendingDeleteList) return;
    const name = pendingDeleteList;
    deleteCustomList(name);
    setEmptyLists((prev) => prev.filter((x) => x.toLowerCase() !== name.toLowerCase()));
    if (activeList.toLowerCase() === name.toLowerCase()) setActiveList('');
    setPendingDeleteList(null);
    addToast(`Deleted list “${name}” (your titles were kept)`, 'info');
  };

  const handleBulkAddToList = (listName: string) => {
    const ids = [...selectedIds];
    addToCustomList(ids, listName);
    setEmptyLists((prev) => prev.filter((x) => x.toLowerCase() !== listName.toLowerCase()));
    addToast(`Added ${ids.length} ${ids.length === 1 ? 'title' : 'titles'} to “${listName}”`, 'success');
    setSelectedIds(new Set());
    pulse();
  };

  const handleBulkRemoveFromList = () => {
    if (!effectiveList) return;
    const ids = [...selectedIds];
    removeFromCustomList(ids, effectiveList);
    addToast(`Removed ${ids.length} ${ids.length === 1 ? 'title' : 'titles'} from “${effectiveList}”`, 'info');
    setSelectedIds(new Set());
  };

  // ── Derived view data ──────────────────────────────────────────────────
  const { query, type: tFilter, status: stFilter, platform: pFilter, country: cFilter, sort } = filters;
  const countries = useMemo(() => countryOptions(state.entries), [state.entries]);
  // A country that no longer exists in the list (last title deleted) must not leave an empty view.
  const activeCountry = countries.some((c) => c.name === cFilter) ? cFilter : '';

  // Search: typo-tolerant, accent-insensitive, ranked, with filters like year:2024 (src/lib/search.ts).
  const parsedQuery = useMemo(() => parseQuery(query), [query]);
  const { filtered, scoreOf } = useMemo(() => {
    const ranked = parsedQuery.hasCriteria
      ? searchEntries(state.entries, state.meta, parsedQuery)
      : state.entries.map((entry) => ({ entry, score: 0 }));
    const scores = new Map<string, number>();
    const list: MovieEntry[] = [];
    for (const { entry: e, score } of ranked) {
      const m = state.meta[e.id];
      if (effectiveList && !hasList(m, effectiveList)) continue;
      if (tFilter && e.type !== tFilter) continue;
      if (stFilter && (m?.status ?? 'plan') !== stFilter) continue;
      if (pFilter && m?.watchPlatform !== pFilter) continue;
      if (activeCountry && !hasCountry(e, activeCountry)) continue;
      scores.set(e.id, score);
      list.push(e);
    }
    return { filtered: list, scoreOf: scores };
  }, [state.entries, state.meta, parsedQuery, effectiveList, tFilter, stFilter, pFilter, activeCountry]);
  const rankByRelevance = !sort && (parsedQuery.terms.length > 0 || parsedQuery.phrases.length > 0);

  const navSections = useMemo(
    () => state.sectionOrder.filter((s) => state.entries.some((e) => e.section === s)),
    [state.sectionOrder, state.entries],
  );
  const sectionCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of filtered) c[e.section] = (c[e.section] ?? 0) + 1;
    return c;
  }, [filtered]);

  const activeSection = navSections.includes(filters.section) ? filters.section : '';
  const grouped = prefs.groupBySection && !activeSection;

  const groups = useMemo(() => {
    let list = activeSection ? filtered.filter((e) => e.section === activeSection) : filtered;
    if (sort && SORTERS[sort]) list = [...list].sort(SORTERS[sort]);
    // While searching (with the default sort), best matches first; ties keep "recently added".
    else if (rankByRelevance) list = [...list].reverse().sort((a, b) => (scoreOf.get(b.id) ?? 0) - (scoreOf.get(a.id) ?? 0));
    else list = [...list].reverse();   // default: recently added
    // Default view is one flat list; section headers only when the user turns grouping on.
    if (!grouped) return [{ section: null as string | null, entries: list }];
    return navSections
      .map((section) => ({ section: section as string | null, entries: list.filter((e) => e.section === section) }))
      .filter((g) => g.entries.length > 0);
  }, [filtered, activeSection, sort, navSections, grouped, rankByRelevance, scoreOf]);

  const handleReorder = (order: string[]) => {
    // Fires on every drag frame, so no analytics event here.
    reorderSections([...order, ...state.sectionOrder.filter((s) => !order.includes(s))]);
  };

  const drawerEntry = drawerId ? state.entries.find((e) => e.id === drawerId) ?? null : null;
  const drawerMeta = drawerEntry ? state.meta[drawerEntry.id] ?? { id: drawerEntry.id, status: 'plan' as WatchStatus } : null;
  const hasFilters = !!(parsedQuery.hasCriteria || tFilter || stFilter || pFilter || activeCountry || activeSection);
  const highlight = parsedQuery.terms.length || parsedQuery.phrases.length ? parsedQuery : null;

  const paletteCommands = useMemo<CommandItem[]>(() => [
    ...customLists.map<CommandItem>((l) => ({
      id: `list-${l.name}`,
      label: `Open list: ${l.name} (${l.count})`,
      group: 'Personal lists',
      keywords: 'personal sub watchlist collection',
      icon: <BookmarkCheck className="h-4 w-4" />,
      run: () => { goTo('/watchlist'); setActiveList(l.name); },
    })),
    {
      id: 'new-list', label: 'New personal list', group: 'Personal lists', keywords: 'create vacation sub watchlist',
      icon: <ListPlus className="h-4 w-4" />, run: () => { goTo('/watchlist'); setListNameModal({ mode: 'create' }); },
    },
    {
      id: 'tonight', label: 'What should I watch tonight? (Quick Pick / AI)', group: 'Actions', keywords: 'random roll picker time budget',
      icon: <Moon className="h-4 w-4" />, run: () => setTonightOpen(true),
    },
    {
      id: 'add', label: 'Add a movie or series', group: 'Actions', keywords: 'new create entry',
      icon: <Plus className="h-4 w-4" />, run: () => { setEditEntry(null); setEditMeta(null); setModalOpen(true); },
    },
    {
      id: 'paste', label: 'Paste a list of titles', group: 'Actions', keywords: 'import bulk text',
      icon: <ClipboardPaste className="h-4 w-4" />, run: () => openPasteList(),
    },
    {
      id: 'view', label: view === 'grid' ? 'Switch to List view' : 'Switch to Grid view', group: 'Actions', keywords: 'layout compact',
      icon: view === 'grid' ? <Rows3 className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />,
      run: () => setView(view === 'grid' ? 'list' : 'grid'),
    },
    {
      id: 'export', label: 'Export JSON backup', group: 'Actions', keywords: 'download save backup',
      icon: <Download className="h-4 w-4" />, run: () => handleExport('json'),
    },
    {
      id: 'tab-watchlist', label: 'Go to Watchlist', group: 'Navigate', keywords: 'home my list',
      icon: <List className="h-4 w-4" />, run: () => { goTo('/watchlist'); setActiveList(''); },
    },
    {
      id: 'tab-discover', label: 'Go to Discover', group: 'Navigate', keywords: 'trending movies tv explore',
      icon: <Compass className="h-4 w-4" />, run: () => goTo('/discover', { discoverTab: 'trending' }),
    },
    {
      id: 'tab-top250', label: 'Open Top 250 Charts', group: 'Navigate', keywords: 'discover imdb letterboxd sight sound best films',
      icon: <Trophy className="h-4 w-4" />, run: () => goTo('/discover', { discoverTab: 'top' }),
    },
    {
      id: 'tab-awards', label: 'Open Awards (Oscars, Cannes, BAFTA, Globes, Emmys)', group: 'Navigate', keywords: 'awards oscars palme bafta golden globes emmy',
      icon: <Award className="h-4 w-4" />, run: () => goTo('/discover', { discoverTab: 'awards' }),
    },
    {
      id: 'tab-upcoming', label: 'Go to Upcoming (Schedule & Coming Soon)', group: 'Navigate', keywords: 'episodes calendar releases schedule',
      icon: <CalendarClock className="h-4 w-4" />, run: () => goTo('/discover', { discoverTab: 'upcoming', upcomingMode: 'schedule' }),
    },
    {
      id: 'analytics', label: 'Open Analytics & Wrapped', group: 'Navigate', keywords: 'stats profile share card wrapped',
      icon: <BarChart3 className="h-4 w-4" />, run: () => setProfileOpen(true),
    },
    {
      id: 'settings', label: 'Open Settings', group: 'Navigate', keywords: 'preferences ai backup privacy',
      icon: <SettingsIcon className="h-4 w-4" />, run: () => { setSettingsTab(undefined); setSettingsOpen(true); },
    },
    {
      id: 'privacy', label: 'Privacy Policy & Terms', group: 'Navigate', keywords: 'legal terms privacy',
      icon: <ShieldCheck className="h-4 w-4" />, run: () => goTo('/privacy'),
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [customLists, view, goTo]);

  if (loading || !initialised) {
    return (
      <div className="app-bg flex h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading CineVisto…</span>
        </div>
      </div>
    );
  }

  const renderItems = (entries: MovieEntry[]) => {
    const Item = view === 'grid' ? EntryCard : EntryRow;
    return (
      <div className={view === 'grid' ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6' : 'flex flex-col gap-0.5'}>
        <AnimatePresence initial={false}>
          {entries.map((entry) => (
            <Item
              key={entry.id}
              entry={entry}
              meta={state.meta[entry.id] ?? { id: entry.id, status: 'plan' }}
              selectMode={selectMode}
              selected={selectedIds.has(entry.id)}
              onOpen={() => setDrawerId(entry.id)}
              onToggleSelect={() => toggleSelect(entry.id)}
              onStatusChange={(s) => handleStatus(entry.id, s)}
              onPosterLoaded={(url) => updatePoster(entry.id, url)}
              showSection={prefs.showSectionTag && !grouped && !activeSection}
              showDetails={prefs.showCardDetails}
              highlight={highlight}
              active={entry.id === drawerId}
            />
          ))}
        </AnimatePresence>
      </div>
    );
  };

  const isAppRoute = route === '/watchlist' || route === '/discover';
  const navBtn = (target: '/watchlist' | '/discover', icon: React.ReactNode, label: string, accent: string) => {
    const active = route === target;
    return (
      <button
        onClick={() => goTo(target, target === '/discover' ? { discoverTab: 'trending' } : undefined)}
        title={label}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className="relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
        style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
      >
        {active && (
          <motion.span
            layoutId="app-nav-pill"
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="absolute inset-0 rounded-lg"
            style={{
              background: 'var(--bg-surface)',
              border: `1px solid color-mix(in srgb, ${accent} 45%, var(--border-subtle))`,
              boxShadow: `0 2px 10px color-mix(in srgb, ${accent} 22%, rgba(0,0,0,0.35))`,
            }}
          />
        )}
        <span className="relative z-10 flex items-center gap-1.5">
          <span style={{ color: active ? accent : undefined }}>{icon}</span>
          <span>{label}</span>
        </span>
      </button>
    );
  };

  return (
    <div className="app-bg relative min-h-screen">
      {/* Always mounted (the glow hook binds to it once); hidden when the effect is off. */}
      <div ref={glowRef} className={cn('pointer-events-none fixed inset-0 z-0', !prefs.cursorGlow && 'hidden')} />

      <div className="relative z-10">
        {route === '/' && (
          <LandingPage
            user={user}
            entryCount={state.entries.length}
            onStartGuest={() => goTo('/watchlist')}
            onSignIn={() => void handleSignIn(true)}
            onExploreDiscover={() => goTo('/discover', { discoverTab: 'trending' })}
            onOpenPrivacy={() => goTo('/privacy')}
          />
        )}

        {route === '/privacy' && (
          <PrivacyPage
            onBack={() => goTo(user || state.entries.length > 0 ? '/watchlist' : '/', { explicitHome: !(user || state.entries.length > 0) })}
            onGoWatchlist={() => goTo('/watchlist')}
            onGoDiscover={() => goTo('/discover', { discoverTab: 'trending' })}
          />
        )}

        {isAppRoute && (
          <>
            <Header
              state={state}
              user={user}
              lastSync={lastSync}
              syncStatus={syncStatus}
              cloudError={cloudError}
              onSignIn={() => void handleSignIn(false)}
              onSignOut={handleSignOut}
              onSettings={() => { setSettingsTab(undefined); setSettingsOpen(true); }}
              onProfile={() => setProfileOpen(true)}
              onForceSync={handleForceSync}
              onRetrySync={retrySync}
              onBrandClick={() => goTo('/watchlist')}
            />

            <main className="mx-auto max-w-7xl px-4 py-6">
              {!user && <AuthBanner onSignIn={() => void handleSignIn(false)} />}

              {/* Row 1: primary routes · search (applies to the active route) · actions */}
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <nav aria-label="Primary" className="flex flex-shrink-0 gap-1 rounded-xl border p-1" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  {navBtn('/watchlist', <List className="h-3.5 w-3.5" />, 'Watchlist', '#ea5fae')}
                  {navBtn('/discover', <Compass className="h-3.5 w-3.5" />, 'Discover', '#67e8f9')}
                </nav>

                <SearchBox
                  ref={searchRef}
                  mode={route === '/watchlist' ? 'watchlist' : 'discover'}
                  value={route === '/watchlist' ? query : discoverQuery}
                  onChange={(v) => route === '/watchlist' ? setFilters((f) => ({ ...f, query: v })) : setDiscoverQuery(v)}
                  matchCount={route === '/watchlist' && parsedQuery.hasCriteria ? groups.reduce((n, g) => n + g.entries.length, 0) : null}
                  onAskAi={prefs.aiFeatures ? handleAiFilter : undefined}
                  aiBusy={aiFilterBusy}
                  className="order-last w-full sm:order-none sm:w-auto sm:flex-1"
                />

                {route === '/watchlist' && (
                  <div className="ml-auto flex items-center gap-2 sm:ml-0">
                    <button
                      onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
                      aria-label={selectMode ? 'Done selecting' : 'Select entries'}
                      title={selectMode ? 'Done selecting' : 'Select entries'}
                      className="flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors"
                      style={{
                        color: selectMode ? 'var(--accent-text)' : 'var(--text-muted)',
                        borderColor: selectMode ? 'var(--accent)' : 'var(--border-subtle)',
                        background: selectMode ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent',
                      }}
                    >
                      <CheckSquare className="h-3.5 w-3.5" /> <span className={selectMode ? '' : 'hidden min-[420px]:inline'}>{selectMode ? 'Done' : 'Select'}</span>
                    </button>
                    <button
                      onClick={() => setTonightOpen(true)}
                      aria-label="What should I watch tonight?" title="What should I watch tonight?"
                      className="flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
                    >
                      <Moon className="h-3.5 w-3.5" /> <span className="hidden min-[420px]:inline">Tonight</span>
                    </button>
                    <Button onClick={openAdd} size="sm" className="h-9 gap-1.5">
                      <Plus className="h-4 w-4" /> Add
                    </Button>
                  </div>
                )}
              </div>

              {route === '/discover' && (
                <motion.div key="route-discover" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
                  <Suspense fallback={<PageLoading />}>
                    <DiscoverPage
                      existingEntries={state.entries}
                      meta={state.meta}
                      sections={navSections}
                      search={discoverQuery}
                      region={region}
                      myServices={prefs.myServices}
                      openFirstResult={shareIntent}
                      onOpenedFirstResult={() => setShareIntent(false)}
                      onEdit={openEdit}
                      onOpenEntry={(id) => setDrawerId(id)}
                      onResolvedEntry={(id, tmdbId) => {
                        const e = state.entries.find((x) => x.id === id);
                        updateEntry(id, { tmdbId, ratingSource: e?.ratingSource ?? 'imdb' });
                      }}
                      onExportedCalendar={(n) => addToast(`Calendar file with ${n} date${n === 1 ? '' : 's'} downloaded`, 'success')}
                      signedIn={!!user}
                      aiEnabled={prefs.aiFeatures}
                      onSignIn={() => void handleSignIn(false)}
                      onOpenAiSettings={openAiSettings}
                      initialTab={discoverStart}
                      initialUpcomingMode={upcomingStart}
                      hideListed={prefs.hideListedInDiscover}
                      onHideListedChange={(v) => setPref('hideListedInDiscover', v)}
                      movieEra={prefs.discoverMovieEra}
                      tvEra={prefs.discoverTvEra}
                      onMovieEraChange={(e) => setPref('discoverMovieEra', e)}
                      onTvEraChange={(e) => setPref('discoverTvEra', e)}
                      onAdd={(entryData, metaData) => {
                        addEntry(entryData, metaData);
                        addToast(`Added to watchlist${metaData.status && metaData.status !== 'plan' ? ` as ${metaData.status}` : ''}`, 'success');
                        track('watchlist_entry_added', { source: 'discover', type: entryData.type, status: metaData.status ?? 'plan' });
                        pulse();
                      }}
                    />
                  </Suspense>
                </motion.div>
              )}

              {route === '/watchlist' && (
                <motion.div key="route-watchlist" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="pb-14">
                  <CustomListsBar
                    lists={customLists}
                    activeList={effectiveList}
                    totalCount={state.entries.length}
                    onSelect={setActiveList}
                    onCreate={() => setListNameModal({ mode: 'create' })}
                    onPickTitles={(name) => setPickListName(name)}
                    onRename={(name) => setListNameModal({ mode: 'rename', current: name })}
                    onDelete={(name) => setPendingDeleteList(name)}
                  />

                  {/* Row 2: filters + sort + layout */}
                  <div className="mb-5">
                    <FilterBar filters={{ ...filters, country: activeCountry }} onChange={setFilters} sections={navSections} sectionCounts={sectionCounts} total={filtered.length} countries={countries}>
                      <div className="ml-auto flex flex-shrink-0 rounded-lg border p-0.5" style={{ borderColor: 'var(--border-subtle)' }} role="group" aria-label="Layout">
                        {([['grid', LayoutGrid, 'Grid view'], ['list', Rows3, 'List view']] as const).map(([mode, Icon, label]) => (
                          <button
                            key={mode}
                            onClick={() => setView(mode)}
                            aria-pressed={view === mode}
                            title={label}
                            aria-label={label}
                            className={cn('rounded-md p-1.5 transition-colors', view === mode ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]')}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>
                    </FilterBar>
                  </div>

                  {groups.every((g) => g.entries.length === 0) ? (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-20 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                      {hasFilters ? (
                        // Watchlist search is for finding what you already have: one line, no suggestions,
                        // just a shortcut to look the title up on Discover if it isn't in the list yet.
                        <p>
                          Not in your list{query.trim() ? <>: “<b style={{ color: 'var(--text-primary)' }}>{query.trim()}</b>”</> : ' with these filters'}.
                          {freeText(parsedQuery) && (
                            <>
                              {' '}
                              <button
                                onClick={() => { setDiscoverQuery(freeText(parsedQuery)); goTo('/discover'); }}
                                className="font-semibold underline-offset-2 hover:underline"
                                style={{ color: 'var(--accent-text)' }}
                              >
                                Find it on Discover →
                              </button>
                            </>
                          )}
                        </p>
                      ) : effectiveList ? (
                        <div className="space-y-3">
                          <p>No titles in “<b style={{ color: 'var(--text-primary)' }}>{effectiveList}</b>” yet.</p>
                          <Button size="sm" onClick={() => setPickListName(effectiveList)} className="gap-1.5">
                            <Plus className="h-4 w-4" /> Add titles from your watchlist
                          </Button>
                        </div>
                      ) : 'No entries yet. Click "+ Add" or explore the Discover page.'}
                    </motion.div>
                  ) : (
                    <div className="space-y-8">
                      {groups.map(({ section, entries }) => (
                        <section key={section ?? '_flat'}>
                          {section && (
                            <button
                              onClick={() => setFilters((f) => ({ ...f, section }))}
                              className="mb-3 flex w-full items-center gap-2 text-left"
                              title={`Show only ${section}`}
                            >
                              <span className="text-base">{SECTION_EMOJIS[section] ?? '🎬'}</span>
                              <h2 className="text-sm font-semibold tracking-wide" style={{ color: SECTION_COLORS[section] ?? '#ea5fae' }}>{section}</h2>
                              <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>{entries.length}</span>
                              <span className="h-px flex-1" style={{ background: 'var(--border-subtle)' }} />
                            </button>
                          )}
                          {renderItems(entries)}
                        </section>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t pb-10 pt-5 text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <span>CineVisto · Personal movie &amp; TV tracker</span>
                <div className="flex flex-wrap items-center gap-3">
                  <button onClick={() => goTo('/', { explicitHome: true })} className="transition-colors hover:text-[var(--text-primary)]">
                    About / Home
                  </button>
                  <span>·</span>
                  <button onClick={() => goTo('/privacy')} className="transition-colors hover:text-[var(--text-primary)]">
                    Privacy &amp; Terms
                  </button>
                  <span>·</span>
                  <a href="https://github.com/isttiiak/CineVisto" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-[var(--text-primary)]">
                    GitHub
                  </a>
                </div>
              </footer>
            </main>
          </>
        )}
      </div>

      <EntryDrawer
        entry={drawerEntry}
        meta={drawerMeta}
        onClose={() => setDrawerId(null)}
        onStatusChange={(s) => drawerEntry && handleStatus(drawerEntry.id, s)}
        onRatingChange={(r) => { if (!drawerEntry) return; setMeta(drawerEntry.id, { personalRating: r }); if (r != null) track('personal_rating_set', { rating: r }); }}
        onEdit={() => drawerEntry && openEdit(drawerEntry)}
        onDelete={() => { if (drawerEntry) { setDrawerId(null); setPendingDelete([drawerEntry.id]); } }}
        region={region}
        myServices={prefs.myServices}
        onEnrich={(patch) => { if (drawerEntry) updateEntry(drawerEntry.id, patch); }}
        onProgress={(pos, status) => {
          if (!drawerEntry) return;
          const before = state.meta[drawerEntry.id]?.status ?? 'plan';
          setProgress(drawerEntry.id, pos, status);
          if (status !== before) { addToast(status === 'watched' ? 'Finished — marked as watched' : `Marked as ${status}`, 'success'); pulse(); }
        }}
        onPlatformChange={(p) => { if (drawerEntry) { setMeta(drawerEntry.id, { watchPlatform: p }); if (p) track('platform_set', { platform: p }); } }}
        onWatchedOnChange={(d) => { if (drawerEntry) setMeta(drawerEntry.id, { watchedOn: d }); }}
        onNotesChange={(n) => {
          if (!drawerEntry) return;
          setMeta(drawerEntry.id, { notes: n || undefined });
          if (n) track('notes_saved');
        }}
        customLists={customListNames}
        onToggleList={(listName) => {
          if (!drawerEntry) return;
          toggleCustomList(drawerEntry.id, listName);
          setEmptyLists((prev) => prev.filter((x) => x.toLowerCase() !== listName.toLowerCase()));
        }}
        onCreateList={() => {
          if (!drawerEntry) return;
          setListNameModal({ mode: 'create', addIds: [drawerEntry.id] });
        }}
        allEntries={state.entries}
        allMeta={state.meta}
        onOpenEntry={(id) => setDrawerId(id)}
        onAddCollectionPart={async (part: CollectionPart, section: string) => {
          const year = (part.release_date ?? '').slice(0, 4);
          const [details, ratings] = await Promise.all([fetchTMDBDetails(part.id, 'movie'), getRatings('movie', part.id)]);
          const useImdb = !!ratings?.imdb;
          addEntry({
            title: part.title,
            year,
            country: details.country,
            genre: (part.genre_ids ?? []).map((id) => TMDB_GENRES[id]).filter(Boolean).join(', '),
            imdbRating: useImdb ? ratings!.imdb!.toFixed(1) : (part.vote_average ?? 0) > 0 ? part.vote_average!.toFixed(1) : '',
            ratingSource: useImdb ? 'imdb' : 'tmdb',
            imdbUrl: details.imdbUrl,
            section: section || 'General',
            type: 'Film',
            posterUrl: part.poster_path ? `${TMDB_IMG}${part.poster_path}` : undefined,
            tmdbId: part.id,
          }, { status: 'plan', duration: details.duration });
          addToast(`Added “${part.title}” to Plan to Watch`, 'success');
          track('watchlist_entry_added', { source: 'collection', type: 'Film', status: 'plan' });
          pulse();
        }}
        aiEnabled={prefs.aiFeatures}
        signedIn={!!user}
        onSignIn={() => void handleSignIn(false)}
        onOpenAiSettings={openAiSettings}
      />

      <AddModal
        onPasteList={openPasteList}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        onOpenExisting={(dup) => setDrawerId(dup.id)}
        editEntry={editEntry}
        editMeta={editMeta}
        existingEntries={state.entries}
        sections={state.sectionOrder}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={paletteCommands}
        entries={state.entries}
        meta={state.meta}
        onOpenEntry={(id) => { goTo('/watchlist'); setDrawerId(id); }}
      />

      <TonightDialog
        open={tonightOpen}
        onClose={() => setTonightOpen(false)}
        state={state}
        signedIn={!!user}
        aiEnabled={prefs.aiFeatures}
        customLists={customListNames}
        activeList={effectiveList}
        onOpenEntry={(id) => setDrawerId(id)}
        onSignIn={() => void handleSignIn(false)}
        onOpenAiSettings={openAiSettings}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete?.length === 1
          ? `Delete "${state.entries.find((e) => e.id === pendingDelete[0])?.title ?? 'entry'}"?`
          : `Delete ${pendingDelete?.length ?? 0} entries?`}
        description="This permanently removes them from your watchlist. Export a backup first if unsure."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <AnimatePresence>
        {settingsOpen && (
          <Suspense fallback={null}>
            <SettingsPage
              key="settings"
              onClose={() => { setSettingsOpen(false); setSettingsTab(undefined); }}
              initialTab={settingsTab}
              prefs={prefs}
              onPrefChange={setPref}
              onResetPrefs={() => { resetPrefs(); setView('grid'); addToast('Display settings reset', 'info'); }}
              view={view}
              onViewChange={setView}
              sections={navSections}
              onReorderSections={handleReorder}
              entryCount={state.entries.length}
              region={region}
              user={user}
              onExport={handleExport}
              onImport={() => { setSettingsOpen(false); importRef.current?.click(); }}
              onPasteList={() => openPasteList()}
              onSelectToDelete={handleSelectToDelete}
              onDeleteAllTitles={handleDeleteAll}
              onEraseThisBrowser={() => wipeLocalDataAndReload('keep-empty-list')}
              onDeleteAccount={handleDeleteAccount}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {(importSeen.current ||= importSource !== null) && (
      <Suspense fallback={null}>
      <ExternalImportDialog
        source={importSource}
        onCancel={() => setImportSource(null)}
        existing={state.entries}
        aiEnabled={prefs.aiFeatures}
        signedIn={!!user}
        onOpenAiSettings={openAiSettings}
        onImport={(items) => {
          setImportSource(null);
          const imported: WatchlistState = {
            entries: items.map((i) => i.entry),
            meta: Object.fromEntries(items.map((i) => [i.entry.id, i.meta])),
            sectionOrder: [],
            lastModified: new Date().toISOString(),
          };
          const res = applyImport(imported, 'merge');
          track('import_json', { mode: 'external', added: res.added });
          addToast(res.added ? `Imported ${res.added} titles${res.skipped ? `, skipped ${res.skipped} already in your list` : ''}` : 'Nothing new — all titles already in your list', res.added ? 'success' : 'info');
          if (res.added) pulse();
        }}
      />
      </Suspense>
      )}

      <ImportDialog
        pending={pendingImport}
        currentCount={state.entries.length}
        onChoose={handleImportChoice}
        onCancel={() => setPendingImport(null)}
      />

      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <PwaStatus />
      <ConsentBanner />

      <AnimatePresence>
        {profileOpen && (
          <Suspense fallback={null}>
            <ProfilePage key="profile" state={state} user={user} aiEnabled={prefs.aiFeatures} onOpenAiSettings={() => { setProfileOpen(false); openAiSettings(); }} onClose={() => setProfileOpen(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      <input ref={importRef} type="file" accept=".json,.csv,.zip,application/json,text/csv,application/zip" className="hidden" onChange={handleImportFile} />

      <ConfirmDialog
        open={pendingDeleteList !== null}
        title={pendingDeleteList ? `Delete list “${pendingDeleteList}”?` : 'Delete list?'}
        description="This only removes the personal list. Every title stays in your main watchlist."
        confirmLabel="Delete list"
        onConfirm={handleConfirmDeleteList}
        onCancel={() => setPendingDeleteList(null)}
      />

      <CustomListNameDialog
        open={listNameModal !== null}
        mode={listNameModal?.mode ?? 'create'}
        initialName={listNameModal?.current ?? ''}
        existingNames={customListNames}
        onSave={handleSaveListName}
        onCancel={() => setListNameModal(null)}
      />

      <PickForListDialog
        listName={pickListName}
        entries={state.entries}
        meta={state.meta}
        onToggle={(id, listName) => {
          toggleCustomList(id, listName);
          setEmptyLists((prev) => prev.filter((x) => x.toLowerCase() !== listName.toLowerCase()));
        }}
        onClose={() => setPickListName(null)}
      />

      <BulkActionBar
        count={selectedIds.size}
        sections={state.sectionOrder}
        customLists={customListNames}
        activeList={effectiveList}
        onStatusChange={handleBulkStatus}
        onMove={handleBulkMove}
        onAddToList={handleBulkAddToList}
        onRemoveFromList={effectiveList ? handleBulkRemoveFromList : undefined}
        onCreateList={() => setListNameModal({ mode: 'create', addIds: [...selectedIds] })}
        onDelete={() => setPendingDelete([...selectedIds])}
        onClear={exitSelect}
      />

      <AnimatePresence>
        {showScrollTop && selectedIds.size === 0 && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-6 right-6 z-40 flex h-10 w-10 items-center justify-center rounded-full bg-[image:var(--accent-gradient)] text-[var(--accent-fg)] shadow-lg transition-[filter] hover:brightness-110"
            aria-label="Scroll to top"
          >
            <ArrowUp className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
