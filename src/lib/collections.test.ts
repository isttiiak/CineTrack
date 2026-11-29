import { describe, expect, it } from 'vitest';
import type { MovieEntry, WatchMeta } from '../types';
import { buildCollectionProgress, type TmdbCollection } from './collections';

const entry = (id: string, title: string, year: string, tmdbId?: number): MovieEntry => ({
  id, title, year, type: 'Film', section: 'General', country: 'USA', genre: 'Sci-Fi',
  imdbRating: '8.0', imdbUrl: '', tmdbId, isCustom: true,
});

describe('buildCollectionProgress', () => {
  it('sorts parts by release date (TBA last) and tracks watched/in-list/missing status', () => {
    const col: TmdbCollection = {
      id: 726871,
      name: 'Dune Collection',
      parts: [
        { id: 3, title: 'Dune: Messiah', release_date: '2027-12-18' },
        { id: 1, title: 'Dune', release_date: '2021-09-15' },
        { id: 2, title: 'Dune: Part Two', release_date: '2024-02-27' },
        { id: 4, title: 'Untitled Sequel' },
      ],
    };
    const entries = [entry('e1', 'Dune', '2021', 1), entry('e2', 'Dune: Part Two', '2024')];
    const meta: Record<string, WatchMeta> = {
      e1: { id: 'e1', status: 'watched' },
      e2: { id: 'e2', status: 'plan' },
    };

    const progress = buildCollectionProgress(col, entries, meta, '2026-11-29');
    expect(progress.items.map((i) => i.part.title)).toEqual([
      'Dune',
      'Dune: Part Two',
      'Dune: Messiah',
      'Untitled Sequel',
    ]);
    expect(progress.total).toBe(4);
    expect(progress.releasedTotal).toBe(2);
    expect(progress.inList).toBe(2);
    expect(progress.watched).toBe(1);
    expect(progress.items[0].status).toBe('watched');
    expect(progress.items[1].existing?.id).toBe('e2');
    expect(progress.items[2].released).toBe(false);
    expect(progress.items[2].existing).toBeNull();
  });
});
