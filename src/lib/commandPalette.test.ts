import { describe, expect, it } from 'vitest';
import type { MovieEntry } from '../types';
import { filterCommands, matchEntriesForPalette, type PaletteCommand } from './commandPalette';

const entry = (id: string, title: string, year: string): MovieEntry => ({
  id, title, year, type: 'Film', section: 'General', country: 'USA', genre: 'Sci-Fi',
  imdbRating: '8.0', imdbUrl: '', isCustom: true,
});

describe('commandPalette', () => {
  const cmds: PaletteCommand[] = [
    { id: 'top250', label: 'Open IMDb Top 250', group: 'Navigate', keywords: 'discover chart' },
    { id: 'tonight', label: 'What should I watch tonight?', group: 'Actions', keywords: 'quick pick random' },
    { id: 'export', label: 'Export JSON backup', group: 'Actions', keywords: 'download save' },
  ];

  it('filters commands across label, group and keywords', () => {
    expect(filterCommands(cmds, '')).toHaveLength(3);
    expect(filterCommands(cmds, 'quick pick').map((c) => c.id)).toEqual(['tonight']);
    expect(filterCommands(cmds, 'top 250').map((c) => c.id)).toEqual(['top250']);
    expect(filterCommands(cmds, 'nope')).toEqual([]);
  });

  it('ranks matching watchlist entries with exact and prefix matches first', () => {
    const list = [
      entry('1', 'Dune: Part Two', '2024'),
      entry('2', 'Dune', '2021'),
      entry('3', 'Jodorowsky\'s Dune', '2013'),
    ];
    expect(matchEntriesForPalette(list, 'dune').map((e) => e.id)).toEqual(['2', '1', '3']);
    expect(matchEntriesForPalette(list, 'a')).toEqual([]);
  });
});
