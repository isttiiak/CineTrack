import { describe, expect, it } from 'vitest';
import { normalizeRoute, resolveRouteIntent } from './router';

describe('normalizeRoute', () => {
  it('maps known routes and trailing slashes', () => {
    expect(normalizeRoute('/')).toBe('/');
    expect(normalizeRoute('/watchlist')).toBe('/watchlist');
    expect(normalizeRoute('/watchlist/')).toBe('/watchlist');
    expect(normalizeRoute('/discover')).toBe('/discover');
    expect(normalizeRoute('/privacy')).toBe('/privacy');
    expect(normalizeRoute('/unknown/path')).toBe('/');
  });
});

describe('resolveRouteIntent', () => {
  it('forwards Android share target / bookmarklet ?url= to /discover with query', () => {
    const intent = resolveRouteIntent('/', '?url=https%3A%2F%2Fwww.imdb.com%2Ftitle%2Ftt1375666%2F');
    expect(intent).toEqual({
      target: '/discover',
      discoverTab: 'trending',
      sharedQuery: 'https://www.imdb.com/title/tt1375666/',
    });
  });

  it('forwards legacy /?tab=discover and /?tab=upcoming to /discover', () => {
    expect(resolveRouteIntent('/', '?tab=discover')).toEqual({ target: '/discover', discoverTab: 'trending' });
    expect(resolveRouteIntent('/', '?tab=upcoming')).toEqual({
      target: '/discover',
      discoverTab: 'upcoming',
      upcomingMode: 'schedule',
    });
    expect(resolveRouteIntent('/', '?tab=awards')).toEqual({ target: '/discover', discoverTab: 'awards' });
  });

  it('returns null when no query intent is present', () => {
    expect(resolveRouteIntent('/', '')).toBeNull();
    expect(resolveRouteIntent('/watchlist', '')).toBeNull();
  });
});
