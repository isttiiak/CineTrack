import { useSyncExternalStore } from 'react';
import { sharedTextFrom } from './links';

export type AppRoute = '/' | '/watchlist' | '/discover' | '/privacy';

export type DiscoverInitialTab = 'trending' | 'foryou' | 'top' | 'awards' | 'upcoming' | 'movies' | 'tv';

export interface RouteIntent {
  target: AppRoute;
  discoverTab?: DiscoverInitialTab;
  upcomingMode?: 'schedule' | 'soon';
  sharedQuery?: string;
}

export function normalizeRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/watchlist' || clean.startsWith('/watchlist/')) return '/watchlist';
  if (clean === '/discover' || clean.startsWith('/discover/')) return '/discover';
  if (clean === '/privacy' || clean.startsWith('/privacy/')) return '/privacy';
  return '/';
}

/**
 * Resolves legacy query-param entry points (`/?url=...`, `/?tab=discover|upcoming|top|awards|soon`,
 * or `/discover?tab=...`) into a target route + initial Discover tab.
 */
export function resolveRouteIntent(pathname: string, search: string): RouteIntent | null {
  const params = new URLSearchParams(search);
  const shared = sharedTextFrom(params);
  if (shared) {
    return { target: '/discover', discoverTab: 'trending', sharedQuery: shared };
  }
  const tab = params.get('tab');
  if (tab === 'discover') return { target: '/discover', discoverTab: 'trending' };
  if (tab === 'upcoming') return { target: '/discover', discoverTab: 'upcoming', upcomingMode: 'schedule' };
  if (tab === 'soon') return { target: '/discover', discoverTab: 'upcoming', upcomingMode: 'soon' };
  if (tab === 'top') return { target: '/discover', discoverTab: 'top' };
  if (tab === 'awards') return { target: '/discover', discoverTab: 'awards' };
  if (tab === 'movies' || tab === 'tv' || tab === 'foryou' || tab === 'trending') {
    return { target: '/discover', discoverTab: tab };
  }
  // Keep unknown paths on `/` cleanly.
  void pathname;
  return null;
}

const listeners = new Set<() => void>();
let bound = false;

function emit() {
  listeners.forEach((l) => l());
}

function ensureBound() {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  window.addEventListener('popstate', emit);
}

export function navigate(to: string, opts: { replace?: boolean } = {}): void {
  if (typeof window === 'undefined') return;
  const prevPath = window.location.pathname;
  const currentFull = `${window.location.pathname}${window.location.search}`;
  if (currentFull !== to) {
    if (opts.replace) window.history.replaceState(null, '', to);
    else window.history.pushState(null, '', to);
  }
  if (window.location.pathname !== prevPath) {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }
  emit();
}

function getSnapshot(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}`;
}

function subscribe(cb: () => void): () => void {
  ensureBound();
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function useRoute(): { route: AppRoute; pathname: string; search: string } {
  const full = useSyncExternalStore(subscribe, getSnapshot, () => '/');
  const qIdx = full.indexOf('?');
  const pathname = qIdx >= 0 ? full.slice(0, qIdx) : full;
  const search = qIdx >= 0 ? full.slice(qIdx) : '';
  return { route: normalizeRoute(pathname), pathname, search };
}
