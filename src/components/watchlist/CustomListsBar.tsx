import { ListPlus, Pencil, Plus, Trash2, BookmarkCheck } from 'lucide-react';
import type { CustomListSummary } from '@/lib/customLists';

interface Props {
  lists: CustomListSummary[];
  activeList: string;                         // '' = All titles
  totalCount: number;
  onSelect: (name: string) => void;
  onCreate: () => void;
  onPickTitles: (listName: string) => void;
  onRename: (listName: string) => void;
  onDelete: (listName: string) => void;
}

/**
 * Horizontal pill bar for personal sub-watchlists (e.g. "Vacation Watchlist", "Weekend").
 * Selecting a list filters the Watchlist view and shows its progress + quick management actions.
 */
export function CustomListsBar({ lists, activeList, totalCount, onSelect, onCreate, onPickTitles, onRename, onDelete }: Props) {
  const current = activeList ? lists.find((l) => l.name.toLowerCase() === activeList.toLowerCase()) ?? null : null;
  const pct = current && current.count > 0 ? Math.round((current.watched / current.count) * 100) : 0;

  return (
    <div className="mb-3 space-y-2.5">
      <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        {lists.length > 0 && (
          <button
            type="button"
            onClick={() => onSelect('')}
            aria-pressed={!activeList}
            className="flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
            style={!activeList
              ? { color: 'var(--accent-text)', borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 12%, transparent)' }
              : { color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
          >
            All <span className="font-mono text-[10px] opacity-75">{totalCount}</span>
          </button>
        )}

        {lists.map((l) => {
          const active = l.name.toLowerCase() === activeList.toLowerCase();
          return (
            <button
              key={l.name}
              type="button"
              onClick={() => onSelect(active ? '' : l.name)}
              aria-pressed={active}
              className="flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors hover:border-[var(--accent)]"
              style={active
                ? { color: 'var(--accent-text)', borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 12%, transparent)' }
                : { color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
            >
              <BookmarkCheck className="h-3 w-3 opacity-80" />
              <span>{l.name}</span>
              <span className="font-mono text-[10px] opacity-75">{l.count}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onCreate}
          className="flex flex-shrink-0 items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs font-semibold transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          title="Create a personal sub-watchlist (e.g. Vacation Watchlist)"
        >
          <ListPlus className="h-3.5 w-3.5" />
          {lists.length === 0 ? 'New personal list' : 'New list'}
        </button>
      </div>

      {current && (
        <div
          className="flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-2.5"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-bold" style={{ color: 'var(--text-primary)' }}>{current.name}</h2>
              <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                {current.watched}/{current.count} watched{current.count > 0 ? ` (${pct}%)` : ''}
              </span>
            </div>
            {current.count > 0 && (
              <div className="mt-1.5 h-1.5 w-full max-w-xs overflow-hidden rounded-full" style={{ background: 'var(--bg-elevated)' }}>
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: 'var(--accent-gradient)' }} />
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPickTitles(current.name)}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-[filter] hover:brightness-110"
              style={{ background: 'var(--accent-gradient)', color: 'var(--accent-fg)' }}
            >
              <Plus className="h-3.5 w-3.5" /> Add titles
            </button>
            <button
              type="button"
              onClick={() => onRename(current.name)}
              className="rounded-lg border p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              title="Rename list"
              aria-label={`Rename ${current.name}`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(current.name)}
              className="rounded-lg border p-1.5 text-red-400 transition-colors hover:bg-red-500/10"
              style={{ borderColor: 'var(--border-subtle)' }}
              title="Delete list (keeps all titles in your watchlist)"
              aria-label={`Delete ${current.name}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
