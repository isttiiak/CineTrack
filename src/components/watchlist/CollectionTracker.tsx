import { useEffect, useMemo, useState } from 'react';
import { Check, Layers, Plus } from 'lucide-react';
import { buildCollectionProgress, getCollection, type CollectionPart, type TmdbCollection } from '@/lib/collections';
import { TMDB_IMG } from '@/lib/tmdb';
import { STATUS_CONFIG } from './StatusBadge';
import type { MovieEntry, WatchMeta } from '@/types';

interface Props {
  collectionId: number;
  currentEntryId: string;
  entries: MovieEntry[];
  meta: Record<string, WatchMeta>;
  onOpenEntry: (id: string) => void;
  onAddPart: (part: CollectionPart) => Promise<void>;
}

/**
 * Displays a film's TMDB franchise/collection inside EntryDrawer with completion progress,
 * 1-click navigation to entries already in the watchlist, and 1-click add for missing entries.
 */
export function CollectionTracker({ collectionId, currentEntryId, entries, meta, onOpenEntry, onAddPart }: Props) {
  const [collection, setCollection] = useState<TmdbCollection | null>(null);
  const [addingId, setAddingId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setCollection(null);
    getCollection(collectionId).then((c) => {
      if (active && c && c.parts.length >= 2) setCollection(c);
    });
    return () => { active = false; };
  }, [collectionId]);

  const progress = useMemo(
    () => (collection ? buildCollectionProgress(collection, entries, meta) : null),
    [collection, entries, meta],
  );

  if (!progress) return null;
  const denom = Math.max(progress.releasedTotal, progress.watched, 1);
  const pct = Math.min(100, Math.round((progress.watched / denom) * 100));

  return (
    <section className="mt-5">
      <h3 className="mb-2 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-disabled)' }}>
        <span className="flex items-center gap-1.5 truncate"><Layers className="h-3 w-3 flex-shrink-0" /> {progress.name}</span>
        <span className="flex-shrink-0 font-mono normal-case tracking-normal" style={{ color: 'var(--text-muted)' }}>
          {progress.watched}/{progress.releasedTotal || progress.total} watched
        </span>
      </h3>

      <div className="rounded-xl border p-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
        <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--bg-surface)' }}>
          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: 'var(--accent-gradient)' }} />
        </div>

        <div className="space-y-1.5">
          {progress.items.map(({ part, year, released, existing, status }) => {
            const isCurrent = existing?.id === currentEntryId;
            return (
              <div
                key={part.id}
                className="flex items-center gap-2.5 rounded-lg border px-2 py-1.5"
                style={{
                  borderColor: isCurrent ? 'var(--accent)' : 'var(--border-subtle)',
                  background: isCurrent ? 'color-mix(in srgb, var(--accent) 8%, transparent)' : 'var(--bg-surface)',
                }}
              >
                {part.poster_path ? (
                  <img
                    src={`${TMDB_IMG}${part.poster_path}`}
                    alt=""
                    loading="lazy"
                    className="h-10 w-7 flex-shrink-0 rounded object-cover"
                  />
                ) : (
                  <div className="h-10 w-7 flex-shrink-0 rounded" style={{ background: 'var(--bg-elevated)' }} />
                )}

                <div className="min-w-0 flex-1">
                  {existing && !isCurrent ? (
                    <button
                      type="button"
                      onClick={() => onOpenEntry(existing.id)}
                      className="block max-w-full truncate text-left text-xs font-semibold hover:underline"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {part.title}
                    </button>
                  ) : (
                    <div className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{part.title}</div>
                  )}
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {year || 'TBA'}{!released && year ? ' · Upcoming' : ''}
                  </div>
                </div>

                {status ? (
                  <span
                    className="flex flex-shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold"
                    style={STATUS_CONFIG[status].style}
                  >
                    {status === 'watched' && <Check className="h-2.5 w-2.5" />}
                    {STATUS_CONFIG[status].label}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={addingId === part.id}
                    onClick={async () => {
                      setAddingId(part.id);
                      try { await onAddPart(part); } finally { setAddingId(null); }
                    }}
                    className="flex flex-shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)] disabled:opacity-50"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    <Plus className="h-3 w-3" /> {addingId === part.id ? 'Adding…' : 'Add'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
