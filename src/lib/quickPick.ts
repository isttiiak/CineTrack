import type { MediaType, MovieEntry, WatchlistState } from '../types';
import { parseMins } from './utils';
import { hasList } from './customLists';

export interface QuickPickOptions {
  maxMins?: number;
  type?: MediaType | '';
  platform?: string;
  listName?: string;
  minRating?: number;
}

/**
 * Single-sitting runtime in minutes: full film length, or one episode for a series
 * (e.g. "45 min/ep · 10 eps" → 45), so time-budget filtering works for both.
 */
export function singleSittingMins(duration: string | undefined, type: MediaType): number | null {
  if (!duration) return null;
  if (type === 'Series') {
    const ep = duration.match(/(\d+)\s*min/i);
    if (ep) return parseInt(ep[1], 10);
  }
  return parseMins(duration);
}

/** Filters Plan-to-Watch / Watching entries by time budget, type, platform, personal list and rating. */
export function filterQuickPick(state: WatchlistState, opts: QuickPickOptions): MovieEntry[] {
  return state.entries.filter((e) => {
    const m = state.meta[e.id];
    const status = m?.status ?? 'plan';
    if (status === 'watched') return false;
    if (opts.type && e.type !== opts.type) return false;
    if (opts.platform && m?.watchPlatform !== opts.platform) return false;
    if (opts.listName && !hasList(m, opts.listName)) return false;
    if (opts.minRating && opts.minRating > 0) {
      const r = parseFloat(e.imdbRating);
      if (!Number.isFinite(r) || r < opts.minRating) return false;
    }
    if (opts.maxMins && opts.maxMins > 0) {
      const mins = singleSittingMins(m?.duration, e.type);
      if (mins === null || mins > opts.maxMins) return false;
    }
    return true;
  });
}

/**
 * Weighted random pick: favors higher-rated titles and older backlog items slightly,
 * and avoids repeating `excludeId` whenever there are 2+ candidates.
 */
export function rollQuickPick(
  candidates: MovieEntry[],
  excludeId?: string | null,
  rng: () => number = Math.random,
): MovieEntry | null {
  if (candidates.length === 0) return null;
  const pool = candidates.length > 1 && excludeId
    ? candidates.filter((e) => e.id !== excludeId)
    : candidates;
  const weights = pool.map((e, i) => {
    const r = parseFloat(e.imdbRating);
    const ratingBoost = Number.isFinite(r) ? Math.max(0.5, (r - 4) / 2) : 1.2;
    const ageBoost = 1 + (pool.length - i) / Math.max(pool.length * 2, 1);
    return ratingBoost * ageBoost;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let target = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    target -= weights[i];
    if (target <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}
