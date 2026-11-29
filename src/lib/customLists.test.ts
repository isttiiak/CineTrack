import { describe, expect, it } from 'vitest';
import type { MovieEntry, WatchMeta } from '../types';
import {
  addListToMeta, cleanListName, collectCustomLists, formatLists, hasList,
  MAX_LIST_NAME, MAX_LISTS_PER_ENTRY, parseLists, removeListFromMeta, renameListInMeta,
} from './customLists';

const entry = (id: string): MovieEntry => ({
  id, title: `Title ${id}`, year: '2024', type: 'Film', section: 'General',
  country: 'USA', genre: 'Drama', imdbRating: '8.0', imdbUrl: '', isCustom: true,
});

describe('customLists', () => {
  it('cleans list names by stripping pipes, collapsing whitespace and capping length', () => {
    expect(cleanListName('  Vacation |  Watchlist  ')).toBe('Vacation Watchlist');
    expect(cleanListName('a'.repeat(100))).toHaveLength(MAX_LIST_NAME);
  });

  it('parses and formats pipe-delimited lists with case-insensitive dedup and cap', () => {
    expect(parseLists('Vacation|weekend|VACATION||Date Night')).toEqual(['Vacation', 'weekend', 'Date Night']);
    expect(parseLists(undefined)).toEqual([]);
    expect(formatLists([])).toBeUndefined();
    expect(formatLists(['A', 'a', 'B'])).toBe('A|B');
    const many = Array.from({ length: 20 }, (_, i) => `List ${i + 1}`);
    expect(parseLists(many.join('|'))).toHaveLength(MAX_LISTS_PER_ENTRY);
  });

  it('adds, removes, checks and renames lists on WatchMeta', () => {
    const m: WatchMeta = { id: '1', status: 'plan', lists: 'Vacation|Weekend' };
    expect(hasList(m, 'vacation')).toBe(true);
    expect(hasList(m, 'Other')).toBe(false);
    expect(addListToMeta(m, 'Flight')).toBe('Vacation|Weekend|Flight');
    expect(addListToMeta(m, 'VACATION')).toBe('Vacation|Weekend');
    expect(removeListFromMeta(m, 'vacation')).toBe('Weekend');
    expect(removeListFromMeta({ id: '1', status: 'plan', lists: 'Only' }, 'only')).toBeUndefined();
    expect(renameListInMeta(m, 'vacation', '3-Day Trip')).toBe('3-Day Trip|Weekend');
    // Renaming into an already-present list deduplicates cleanly
    expect(renameListInMeta(m, 'vacation', 'weekend')).toBe('weekend');
  });

  it('collects custom lists with total and watched counts plus local empty lists', () => {
    const entries = [entry('1'), entry('2'), entry('3')];
    const meta: Record<string, WatchMeta> = {
      '1': { id: '1', status: 'watched', lists: 'Vacation|Date Night' },
      '2': { id: '2', status: 'plan', lists: 'vacation' },
      '3': { id: '3', status: 'plan' },
    };
    expect(collectCustomLists(entries, meta, ['Empty Trip', 'Vacation'])).toEqual([
      { name: 'Date Night', count: 1, watched: 1 },
      { name: 'Empty Trip', count: 0, watched: 0 },
      { name: 'Vacation', count: 2, watched: 1 },
    ]);
  });
});
