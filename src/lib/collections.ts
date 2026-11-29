import type { MovieEntry, WatchMeta, WatchStatus } from '../types';
import { tmdb } from './tmdb';
import { findDuplicate } from './duplicates';

export interface CollectionPart {
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
  vote_average?: number;
  genre_ids?: number[];
}

export interface TmdbCollection {
  id: number;
  name: string;
  parts: CollectionPart[];
}

export interface CollectionItemState {
  part: CollectionPart;
  year: string;
  released: boolean;
  existing: MovieEntry | null;
  status: WatchStatus | null;
}

export interface CollectionProgress {
  id: number;
  name: string;
  items: CollectionItemState[];
  total: number;
  releasedTotal: number;
  watched: number;
  inList: number;
}

const collectionCache = new Map<number, Promise<TmdbCollection | null>>();

/** Fetches a TMDB film collection (cached per session). */
export function getCollection(id: number): Promise<TmdbCollection | null> {
  let p = collectionCache.get(id);
  if (!p) {
    p = tmdb<TmdbCollection>(`collection/${id}`, { language: 'en-US' })
      .then((c) => (c && Array.isArray(c.parts) ? c : null))
      .catch(() => { collectionCache.delete(id); return null; });
    collectionCache.set(id, p);
  }
  return p;
}

/**
 * Maps a TMDB collection against the user's watchlist in release-date order,
 * reporting which films are watched, in the list, or missing.
 */
export function buildCollectionProgress(
  collection: TmdbCollection,
  entries: MovieEntry[],
  meta: Record<string, WatchMeta>,
  today = new Date().toISOString().slice(0, 10),
): CollectionProgress {
  const sorted = [...collection.parts].sort((a, b) => {
    const da = a.release_date || '9999-99-99';
    const db = b.release_date || '9999-99-99';
    return da.localeCompare(db);
  });

  let watched = 0;
  let inList = 0;
  let releasedTotal = 0;

  const items: CollectionItemState[] = sorted.map((part) => {
    const year = (part.release_date ?? '').slice(0, 4);
    const released = !!part.release_date && part.release_date <= today;
    if (released) releasedTotal += 1;
    const existing = findDuplicate(entries, {
      title: part.title,
      year,
      type: 'Film',
      imdbUrl: '',
      tmdbId: part.id,
    }) ?? null;
    const status = existing ? (meta[existing.id]?.status ?? 'plan') : null;
    if (existing) inList += 1;
    if (status === 'watched') watched += 1;
    return { part, year, released, existing, status };
  });

  return {
    id: collection.id,
    name: collection.name,
    items,
    total: items.length,
    releasedTotal,
    watched,
    inList,
  };
}
