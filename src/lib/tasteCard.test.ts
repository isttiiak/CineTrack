import { describe, expect, it } from 'vitest';
import type { WatchlistState } from '../types';
import { computeStats } from './stats';
import { buildTasteCardData } from './tasteCard';

const sampleState: WatchlistState = {
  entries: [
    { id: '1', title: 'Dune', year: '2021', type: 'Film', section: 'General', country: 'USA', genre: 'Sci-Fi, Adventure', imdbRating: '8.0', imdbUrl: '', isCustom: true },
    { id: '2', title: 'Parasite', year: '2019', type: 'Film', section: 'World Cinema', country: 'South Korea', genre: 'Thriller, Drama', imdbRating: '8.5', imdbUrl: '', isCustom: true },
    { id: '3', title: 'Inception', year: '2010', type: 'Film', section: 'Christopher Nolan', country: 'USA', genre: 'Sci-Fi, Action', imdbRating: '8.8', imdbUrl: '', isCustom: true },
  ],
  meta: {
    '1': { id: '1', status: 'watched', personalRating: 9, watchedOn: '2026-03-10', duration: '2h 35m' },
    '2': { id: '2', status: 'watched', personalRating: 10, watchedOn: '2026-04-12', duration: '2h 12m' },
    '3': { id: '3', status: 'plan', duration: '2h 28m' },
  },
  sectionOrder: ['General', 'World Cinema', 'Christopher Nolan'],
  lastModified: '2026-11-29T00:00:00.000Z',
};

describe('buildTasteCardData', () => {
  it('builds a yearly CineVisto Wrapped card with period-specific title, filename and metrics', () => {
    const stats = computeStats(sampleState, '2026', new Date('2026-11-29T00:00:00Z'));
    const card = buildTasteCardData(stats, '2026', 'Izhaan');
    expect(card.eyebrow).toBe('CINEVISTO WRAPPED · 2026');
    expect(card.title).toBe("Izhaan's 2026 in Film & TV");
    expect(card.filename).toBe('cinevisto-wrapped-2026.png');
    expect(card.tiles[0].value).toBe('2');
    expect(card.tiles[2].value).toBe('9.5/10');
    expect(card.topGenres.length).toBeGreaterThan(0);
  });

  it('builds an all-time taste card when period is all', () => {
    const stats = computeStats(sampleState, 'all', new Date('2026-11-29T00:00:00Z'));
    const card = buildTasteCardData(stats, 'all');
    expect(card.eyebrow).toBe('CINEVISTO · TASTE CARD');
    expect(card.filename).toBe('cinevisto-taste-card.png');
    expect(card.title).toBe('My Cinema Profile');
  });
});
