import { useEffect, useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PosterThumb } from './PosterThumb';
import { cleanListName, hasList, MAX_LIST_NAME } from '@/lib/customLists';
import type { MovieEntry, WatchMeta } from '@/types';

interface NameDialogProps {
  open: boolean;
  mode: 'create' | 'rename';
  initialName?: string;
  existingNames: string[];
  onSave: (name: string) => void;
  onCancel: () => void;
}

/** Small dialog to create a new personal list or rename an existing one. */
export function CustomListNameDialog({ open, mode, initialName = '', existingNames, onSave, onCancel }: NameDialogProps) {
  const [name, setName] = useState(initialName);
  useEffect(() => { if (open) setName(initialName); }, [open, initialName]);

  const cleaned = cleanListName(name);
  const duplicate = cleaned.length > 0
    && cleaned.toLowerCase() !== cleanListName(initialName).toLowerCase()
    && existingNames.some((n) => n.toLowerCase() === cleaned.toLowerCase());

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleaned || duplicate) return;
    onSave(cleaned);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'New personal list' : `Rename “${initialName}”`}</DialogTitle>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {mode === 'create'
              ? 'Group titles from your watchlist for a trip, weekend marathon, or mood. Your main watchlist stays untouched.'
              : 'Every title in this list will move to the new name.'}
          </p>
        </DialogHeader>
        <form onSubmit={submit} className="mt-2 space-y-3">
          <div>
            <Input
              autoFocus
              value={name}
              maxLength={MAX_LIST_NAME}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Vacation Watchlist"
              aria-label="List name"
            />
            {duplicate && (
              <p className="mt-1 text-xs text-red-400">A list with that name already exists.</p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
            <Button type="submit" size="sm" disabled={!cleaned || duplicate}>
              {mode === 'create' ? 'Create & pick titles' : 'Rename'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface PickerProps {
  listName: string | null;
  entries: MovieEntry[];
  meta: Record<string, WatchMeta>;
  onToggle: (id: string, listName: string) => void;
  onClose: () => void;
}

/** Fast modal for picking titles from the main watchlist into a personal list. */
export function PickForListDialog({ listName, entries, meta, onToggle, onClose }: PickerProps) {
  const [query, setQuery] = useState('');
  const [onlyPlanned, setOnlyPlanned] = useState(true);

  useEffect(() => {
    if (listName) setQuery('');
  }, [listName]);

  const visible = useMemo(() => {
    if (!listName) return [];
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      const m = meta[e.id];
      const inList = hasList(m, listName);
      if (onlyPlanned && !inList && (m?.status ?? 'plan') !== 'plan') return false;
      if (!q) return true;
      return e.title.toLowerCase().includes(q)
        || e.genre.toLowerCase().includes(q)
        || e.year.includes(q);
    });
  }, [entries, meta, listName, query, onlyPlanned]);

  const inListCount = useMemo(
    () => (listName ? entries.filter((e) => hasList(meta[e.id], listName)).length : 0),
    [entries, meta, listName],
  );

  return (
    <Dialog open={listName !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[82vh] max-w-lg flex-col">
        <DialogHeader>
          <DialogTitle>Add titles to “{listName}”</DialogTitle>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Tap titles to include or remove them ({inListCount} selected).
          </p>
        </DialogHeader>

        <div className="mt-2 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your watchlist…"
              className="pl-8"
              aria-label="Search watchlist"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyPlanned((v) => !v)}
            aria-pressed={onlyPlanned}
            className="flex-shrink-0 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors"
            style={onlyPlanned
              ? { color: 'var(--accent-text)', borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 12%, transparent)' }
              : { color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
          >
            Plan to Watch
          </button>
        </div>

        <div className="mt-2 flex-1 space-y-1 overflow-y-auto pr-1">
          {visible.length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No matching titles.{onlyPlanned ? ' Try turning off "Plan to Watch" to see all titles.' : ''}
            </p>
          ) : (
            visible.map((e) => {
              const checked = !!listName && hasList(meta[e.id], listName);
              const status = meta[e.id]?.status ?? 'plan';
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => listName && onToggle(e.id, listName)}
                  aria-pressed={checked}
                  className="flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    borderColor: checked ? 'var(--accent)' : 'var(--border-subtle)',
                    background: checked ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent',
                  }}
                >
                  <PosterThumb
                    title={e.title} year={e.year} type={e.type} tmdbId={e.tmdbId} posterUrl={e.posterUrl}
                    size="w92" className="h-11 w-8 flex-shrink-0 rounded"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{e.title}</div>
                    <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {[e.year, e.type, meta[e.id]?.duration, status === 'watched' ? 'Watched' : status === 'watching' ? 'Watching' : null].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <span
                    className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border"
                    style={checked
                      ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-fg)' }
                      : { borderColor: 'var(--border-subtle)' }}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="mt-3 flex justify-end border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <Button type="button" size="sm" onClick={onClose}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
