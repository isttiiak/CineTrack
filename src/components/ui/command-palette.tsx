import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { filterCommands, matchEntriesForPalette, type PaletteCommand } from '@/lib/commandPalette';
import { STATUS_CONFIG } from '@/components/watchlist/StatusBadge';
import type { MovieEntry, WatchMeta } from '@/types';

export interface CommandItem extends PaletteCommand {
  icon: React.ReactNode;
  run: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  commands: CommandItem[];
  entries: MovieEntry[];
  meta: Record<string, WatchMeta>;
  onOpenEntry: (id: string) => void;
}

interface Row {
  key: string;
  group: string;
  label: string;
  sub?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  run: () => void;
}

/**
 * Keyboard Command Palette (⌘K / Ctrl+K): fast launcher to jump to any title in your watchlist,
 * switch tabs, open personal lists, run Quick Pick / Tonight, or export a backup.
 */
export function CommandPalette({ open, onClose, commands, entries, meta, onOpenEntry }: Props) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const rows = useMemo<Row[]>(() => {
    const matchedEntries = matchEntriesForPalette(entries, query, 6).map<Row>((e) => {
      const st = meta[e.id]?.status ?? 'plan';
      return {
        key: `entry-${e.id}`,
        group: 'In your watchlist',
        label: e.title,
        sub: [e.year, e.type, e.imdbRating ? `★ ${e.imdbRating}` : null].filter(Boolean).join(' · '),
        badge: (
          <span className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold" style={STATUS_CONFIG[st].style}>
            {STATUS_CONFIG[st].label}
          </span>
        ),
        run: () => onOpenEntry(e.id),
      };
    });
    const matchedCommands = filterCommands(commands, query).map<Row>((c) => ({
      key: `cmd-${c.id}`,
      group: c.group,
      label: c.label,
      icon: c.icon,
      run: c.run,
    }));
    return [...matchedEntries, ...matchedCommands];
  }, [commands, entries, meta, query, onOpenEntry]);

  useEffect(() => { setActiveIndex(0); }, [query]);

  const execute = (row: Row | undefined) => {
    if (!row) return;
    onClose();
    row.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (rows.length ? (i + 1) % rows.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (rows.length ? (i - 1 + rows.length) % rows.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      execute(rows[activeIndex]);
    }
  };

  let lastGroup = '';

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg overflow-hidden p-0" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <div className="flex items-center gap-2.5 border-b px-4 py-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <Search className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Jump to a title, list, tab or action…"
            aria-label="Command palette search"
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <kbd className="hidden rounded border px-1.5 py-0.5 font-mono text-[10px] sm:inline" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {rows.length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>No matching commands or titles.</p>
          ) : (
            rows.map((row, idx) => {
              const showGroup = row.group !== lastGroup;
              lastGroup = row.group;
              const selected = idx === activeIndex;
              return (
                <div key={row.key}>
                  {showGroup && (
                    <div className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-disabled)' }}>
                      {row.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => execute(row)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors"
                    style={{
                      background: selected ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'transparent',
                      color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {row.icon && <span className="flex-shrink-0 opacity-80" style={{ color: selected ? 'var(--accent-text)' : 'var(--text-muted)' }}>{row.icon}</span>}
                    <span className="min-w-0 flex-1 truncate font-medium">{row.label}</span>
                    {row.sub && <span className="flex-shrink-0 text-xs" style={{ color: 'var(--text-muted)' }}>{row.sub}</span>}
                    {row.badge}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
