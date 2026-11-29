import type { MovieEntry, WatchMeta } from '../types';

/**
 * Custom personal lists (e.g. "Vacation Watchlist", "Weekend Marathon").
 *
 * Stored as a pipe-delimited string on WatchMeta (`meta[id].lists`), keeping every WatchMeta field
 * a flat primitive so field-level three-way merge (src/lib/merge.ts) and the existing Firestore
 * security rules work without schema changes or migrations.
 */

export const MAX_LIST_NAME = 40;
export const MAX_LISTS_PER_ENTRY = 12;
export const LS_EMPTY_LISTS_KEY = 'cinevisto_empty_lists';

/** Trims, collapses spaces, removes the delimiter `|` and caps length. */
export function cleanListName(raw: string): string {
  return raw.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LIST_NAME);
}

const keyOf = (name: string) => cleanListName(name).toLowerCase();

/** Parses a stored `meta.lists` string into unique, cleaned list names. */
export function parseLists(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split('|')) {
    const clean = cleanListName(part);
    if (!clean) continue;
    const k = clean.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(clean);
    if (out.length >= MAX_LISTS_PER_ENTRY) break;
  }
  return out;
}

/** Encodes list names back into the primitive `meta.lists` string (or undefined if empty). */
export function formatLists(names: string[]): string | undefined {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of names) {
    const clean = cleanListName(n);
    if (!clean) continue;
    const k = clean.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(clean);
    if (out.length >= MAX_LISTS_PER_ENTRY) break;
  }
  return out.length > 0 ? out.join('|') : undefined;
}

export function hasList(meta: WatchMeta | undefined, listName: string): boolean {
  const target = keyOf(listName);
  if (!target) return false;
  return parseLists(meta?.lists).some((n) => n.toLowerCase() === target);
}

export function addListToMeta(meta: WatchMeta | undefined, listName: string): string | undefined {
  const clean = cleanListName(listName);
  const current = parseLists(meta?.lists);
  if (!clean) return formatLists(current);
  if (current.some((n) => n.toLowerCase() === clean.toLowerCase())) return formatLists(current);
  return formatLists([...current, clean]);
}

export function removeListFromMeta(meta: WatchMeta | undefined, listName: string): string | undefined {
  const target = keyOf(listName);
  if (!target) return formatLists(parseLists(meta?.lists));
  return formatLists(parseLists(meta?.lists).filter((n) => n.toLowerCase() !== target));
}

export function renameListInMeta(meta: WatchMeta | undefined, oldName: string, newName: string): string | undefined {
  const from = keyOf(oldName);
  const to = cleanListName(newName);
  const current = parseLists(meta?.lists);
  if (!from || !to) return formatLists(current);
  return formatLists(current.map((n) => (n.toLowerCase() === from ? to : n)));
}

export interface CustomListSummary {
  name: string;
  count: number;
  watched: number;
}

/**
 * Collects every custom list across the watchlist plus any locally-created empty lists,
 * returning counts and watched progress, sorted by name.
 */
export function collectCustomLists(
  entries: MovieEntry[],
  meta: Record<string, WatchMeta>,
  emptyLists: string[] = [],
): CustomListSummary[] {
  const map = new Map<string, CustomListSummary>();
  for (const raw of emptyLists) {
    const name = cleanListName(raw);
    if (!name) continue;
    const k = name.toLowerCase();
    if (!map.has(k)) map.set(k, { name, count: 0, watched: 0 });
  }
  for (const e of entries) {
    const m = meta[e.id];
    const watched = m?.status === 'watched' ? 1 : 0;
    for (const name of parseLists(m?.lists)) {
      const k = name.toLowerCase();
      const existing = map.get(k);
      if (existing) {
        existing.count += 1;
        existing.watched += watched;
      } else {
        map.set(k, { name, count: 1, watched });
      }
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
