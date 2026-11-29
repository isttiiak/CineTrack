import type { WatchlistState } from '../types';
import { SECTIONS } from './utils';
import { clearAnalyticsCookies } from './analytics';
import { resetOfflineCache } from './pwa';

/** Everything CineVisto keeps in this browser lives under this prefix (see CLAUDE.md for the keys). */
const PREFIX = 'cinevisto_';
const LEGACY_PREFIX = 'cinetrack_';
export const LS_STATE_KEY = 'cinevisto_state_v1';     // list cache / guest data
export const LS_BASE_KEY = 'cinevisto_base_v1';       // last cloud version seen (merge base)
export const LS_UID_KEY = 'cinevisto_last_uid';
const WIPE_FLAG = 'cinevisto_wipe_pending';
const KEEP_KEY = 'cinevisto_analytics';               // the visitor's usage-statistics choice (lib/consent.ts)

export function emptyWatchlist(): WatchlistState {
  return { entries: [], meta: {}, sectionOrder: [...SECTIONS], lastModified: new Date().toISOString() };
}

export type WipeMode =
  | 'keep-empty-list'   // guest "erase everything": settings, caches and cookies reset; the list stays, empty
  | 'everything';       // after account deletion: back to a brand-new visitor

/**
 * Erases what CineVisto stored in this browser: local storage, the offline copy and cached
 * posters/API answers, and the analytics cookies; then reloads.
 *
 * The actual removal of local storage happens at the next startup (`applyPendingWipe`, called
 * before anything reads storage). Doing it here would race with the page's own late writes
 * (React effects, a debounced save) that could put data straight back.
 */
export async function wipeLocalDataAndReload(mode: WipeMode): Promise<void> {
  try { localStorage.setItem(WIPE_FLAG, mode); } catch { /* storage unavailable: nothing to wipe */ }
  clearAnalyticsCookies();
  await resetOfflineCache();
  window.location.replace(mode === 'keep-empty-list' ? '/watchlist' : '/');
}

/** Runs first thing at startup; finishes a wipe started by `wipeLocalDataAndReload`. */
export function applyPendingWipe(): void {
  try {
    const mode = localStorage.getItem(WIPE_FLAG);
    if (!mode) return;
    // The analytics choice is a privacy preference, not user data: erasing everything must not
    // silently turn tracking back on for someone who had opted out.
    for (const key of Object.keys(localStorage)) {
      if ((key.startsWith(PREFIX) || key.startsWith(LEGACY_PREFIX)) && key !== KEEP_KEY) {
        localStorage.removeItem(key);
      }
    }
    try { sessionStorage.clear(); } catch { /* ignore */ }
    if (mode === 'keep-empty-list') localStorage.setItem(LS_STATE_KEY, JSON.stringify(emptyWatchlist()));
  } catch { /* storage blocked */ }
}

/**
 * One-time migration from legacy `cinetrack_*` localStorage keys to `cinevisto_*`.
 * Runs right after `applyPendingWipe()` so existing browser data carries over seamlessly.
 */
export function migrateLegacyStorage(): void {
  try {
    const legacyKeys = Object.keys(localStorage).filter((k) => k.startsWith(LEGACY_PREFIX));
    for (const oldKey of legacyKeys) {
      const newKey = `${PREFIX}${oldKey.slice(LEGACY_PREFIX.length)}`;
      if (localStorage.getItem(newKey) === null) {
        const val = localStorage.getItem(oldKey);
        if (val !== null) localStorage.setItem(newKey, val);
      }
      localStorage.removeItem(oldKey);
    }
  } catch { /* storage blocked */ }
}
