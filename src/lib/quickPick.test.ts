import { describe, expect, it } from 'vitest';
import type { WatchlistState } from '../types';
import { filterQuickPick, rollQuickPick, singleSittingMins } from './quickPick';

const state: WatchlistState = {
  entries: [
    { id: '1', title: 'Short Film', year: '2022', type: 'Film', section: 'General', country: 'USA', genre: 'Comedy', imdbRating: '7.5', imdbUrl: '', isCustom: true },
    { id: '2', title: 'Long Epic', year: '2023', type: 'Film', section: 'General', country: 'USA', genre: 'Drama', imdbRating: '8.8', imdbUrl: '', isCustom: true },
    { id: '3', title: 'Sitcom', year: '2021', type: 'Series', section: 'TV Series', country: 'USA', genre: 'Comedy', imdbRating: '8.1', imdbUrl: '', isCustom: true },
    { id: '4', title: 'Already Watched', year: '2020', type: 'Film', section: 'General', country: 'USA', genre: 'Action', imdbRating: '9.0', imdbUrl: '', isCustom: true },
  ],
  meta: {
    '1': { id: '1', status: 'plan', duration: '1h 25m', watchPlatform: 'Netflix', lists: 'Vacation' },
    '2': { id: '2', status: 'plan', duration: '3h 0m', watchPlatform: 'Prime Video' },
    '3': { id: '3', status: 'watching', duration: '30 min/ep · 20 eps', watchPlatform: 'Netflix' },
    '4': { id: '4', status: 'watched', duration: '1h 30m', watchPlatform: 'Netflix' },
  },
  sectionOrder: ['General', 'TV Series'],
  lastModified: '2026-11-29T00:00:00.000Z',
};

describe('quickPick', () => {
  it('parses single-sitting runtime for both films and series episodes', () => {
    expect(singleSittingMins('1h 25m', 'Film')).toBe(85);
    expect(singleSittingMins('30 min/ep · 20 eps', 'Series')).toBe(30);
    expect(singleSittingMins(undefined, 'Film')).toBeNull();
  });

  it('filters unwatched titles by runtime budget, type, platform, personal list and rating', () => {
    expect(filterQuickPick(state, { maxMins: 90 }).map((e) => e.id)).toEqual(['1', '3']);
    expect(filterQuickPick(state, { maxMins: 90, type: 'Film' }).map((e) => e.id)).toEqual(['1']);
    expect(filterQuickPick(state, { platform: 'Netflix', minRating: 8 }).map((e) => e.id)).toEqual(['3']);
    expect(filterQuickPick(state, { listName: 'Vacation' }).map((e) => e.id)).toEqual(['1']);
  });

  it('rolls a weighted pick and avoids repeating the previous pick when possible', () => {
    const candidates = filterQuickPick(state, {});
    const pick = rollQuickPick(candidates, '1', () => 0.01);
    expect(pick).not.toBeNull();
    expect(pick!.id).not.toBe('1');
    expect(rollQuickPick([])).toBeNull();
  });
});
