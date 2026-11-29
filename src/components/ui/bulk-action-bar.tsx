import { motion, AnimatePresence } from 'framer-motion';
import { CheckSquare, Trash2, Eye, Clock, Bookmark, X, FolderInput, BookmarkCheck, Plus, BookmarkMinus } from 'lucide-react';
import type { WatchStatus } from '@/types';
import { SECTIONS, SECTION_COLORS, SECTION_EMOJIS } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './dropdown-menu';

interface Props {
  count: number;
  sections: string[];                      // the user's own sections, offered next to the built-in ones
  customLists: string[];
  activeList?: string;                     // when viewing a personal list, offer quick removal from it
  onStatusChange: (status: WatchStatus) => void;
  onMove: (section: string) => void;
  onAddToList: (listName: string) => void;
  onRemoveFromList?: () => void;
  onCreateList: () => void;
  onDelete: () => void;
  onClear: () => void;
}

export function BulkActionBar({ count, sections, customLists, activeList, onStatusChange, onMove, onAddToList, onRemoveFromList, onCreateList, onDelete, onClear }: Props) {
  const sectionOptions = [...new Set([...SECTIONS, ...sections])];
  return (
    <AnimatePresence>
      {count > 0 && (
        // Centring lives on a static wrapper: framer's `y` animation overwrites a Tailwind translate on the same node.
        <div key="bulk" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-2xl border shadow-2xl max-w-full overflow-x-auto"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            boxShadow: '0 8px 40px rgba(0,0,0,0.5)',
          }}
        >
          <div className="flex items-center gap-1.5 mr-2 text-xs font-semibold" style={{ color: 'var(--accent-text)' }}>
            <CheckSquare className="h-3.5 w-3.5" />
            {count} selected
          </div>

          <div className="w-px h-5" style={{ background: 'var(--border-subtle)' }} />

          <button
            onClick={() => onStatusChange('plan')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--status-plan-text)' }}
            title="Mark as Plan to Watch"
          >
            <Bookmark className="h-3.5 w-3.5" />
            Plan
          </button>

          <button
            onClick={() => onStatusChange('watching')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--status-watching-text)' }}
            title="Mark as Watching"
          >
            <Clock className="h-3.5 w-3.5" />
            Watching
          </button>

          <button
            onClick={() => onStatusChange('watched')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--status-watched-text)' }}
            title="Mark as Watched"
          >
            <Eye className="h-3.5 w-3.5" />
            Watched
          </button>

          <div className="w-px h-5" style={{ background: 'var(--border-subtle)' }} />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-secondary)' }}
                title="Move to a section"
              >
                <FolderInput className="h-3.5 w-3.5" />
                Move
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" className="z-[60] max-h-72 overflow-y-auto">
              {sectionOptions.map((s) => (
                <DropdownMenuItem key={s} onSelect={() => onMove(s)}>
                  <span>{SECTION_EMOJIS[s] ?? '🎬'}</span>
                  <span style={{ color: SECTION_COLORS[s] ?? 'var(--text-secondary)' }}>{s}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-secondary)' }}
                title="Add selected titles to a personal list"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                List
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" className="z-[60] max-h-72 overflow-y-auto">
              {customLists.map((name) => (
                <DropdownMenuItem key={name} onSelect={() => onAddToList(name)}>
                  <BookmarkCheck className="h-3.5 w-3.5 opacity-75" />
                  <span>{name}</span>
                </DropdownMenuItem>
              ))}
              {customLists.length > 0 && <DropdownMenuSeparator />}
              <DropdownMenuItem onSelect={onCreateList}>
                <Plus className="h-3.5 w-3.5" />
                <span>New personal list…</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {activeList && onRemoveFromList && (
            <button
              onClick={onRemoveFromList}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--accent-text)' }}
              title={`Remove from ${activeList}`}
            >
              <BookmarkMinus className="h-3.5 w-3.5" />
              Remove
            </button>
          )}

          <div className="w-px h-5" style={{ background: 'var(--border-subtle)' }} />

          <button
            onClick={onDelete}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors hover:bg-red-500/10"
            style={{ color: 'var(--accent-red)' }}
            title="Delete selected"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>

          <button
            onClick={onClear}
            className="ml-1 rounded-lg p-1 transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-muted)' }}
            title="Clear selection"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
