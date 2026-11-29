import { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, KeyRound, Loader2, LogIn, Moon, Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { PosterThumb } from './PosterThumb';
import { AI_MESSAGES, AiSearchError, aiMode, runAiTask, useAiVersion } from '@/lib/ai';
import { buildTonight } from '@/lib/aiFeatures';
import { filterQuickPick, rollQuickPick } from '@/lib/quickPick';
import { track } from '@/lib/analytics';
import { PLATFORMS } from '@/lib/utils';
import type { MediaType, MovieEntry, WatchlistState } from '@/types';

const MOODS = ['Light and funny', 'Mind-bending', 'Something short', 'Edge of my seat', 'Cosy and gentle', 'Surprise me'];
const TIME_BUDGETS: { label: string; mins?: number }[] = [
  { label: 'Any length' },
  { label: '≤ 90m', mins: 90 },
  { label: '≤ 2h', mins: 120 },
  { label: '≤ 2.5h', mins: 150 },
];

interface Pick { entry: MovieEntry; why: string }

interface Props {
  open: boolean;
  onClose: () => void;
  state: WatchlistState;
  signedIn: boolean;
  aiEnabled: boolean;
  customLists: string[];
  activeList?: string;
  onOpenEntry: (id: string) => void;
  onSignIn: () => void;
  onOpenAiSettings: () => void;
}

/**
 * "What should I watch tonight?":
 *  - Quick Pick (instant, offline, zero quota): filters by time budget, type, platform, personal list & rating.
 *  - AI Pick (optional): asks Groq to choose up to 3 titles from your own unwatched list by mood.
 */
export function TonightDialog({ open, onClose, state, signedIn, aiEnabled, customLists, activeList = '', onOpenEntry, onSignIn, onOpenAiSettings }: Props) {
  useAiVersion();
  const mode = aiMode(signedIn);
  const { candidates, entryIds } = useMemo(() => buildTonight(state), [state]);
  const [tab, setTab] = useState<'quick' | 'ai'>('quick');

  // Quick Pick state
  const [maxMins, setMaxMins] = useState<number | undefined>();
  const [type, setType] = useState<MediaType | ''>('');
  const [platform, setPlatform] = useState('');
  const [listName, setListName] = useState(activeList);
  const [minRating, setMinRating] = useState<number | undefined>();
  const [rolled, setRolled] = useState<MovieEntry | null>(null);

  // AI Pick state
  const [mood, setMood] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [picks, setPicks] = useState<Pick[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setListName(activeList);
      setRolled(null);
      if (!aiEnabled) setTab('quick');
    } else {
      controller.current?.abort();
      setStatus('idle'); setPicks([]); setNote(''); setError('');
    }
  }, [open, activeList, aiEnabled]);

  const quickMatches = useMemo(
    () => filterQuickPick(state, { maxMins, type, platform, listName, minRating }),
    [state, maxMins, type, platform, listName, minRating],
  );

  const roll = () => setRolled((prev) => rollQuickPick(quickMatches, prev?.id));

  const ask = async () => {
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    setStatus('loading'); setError('');
    try {
      const { result } = await runAiTask('tonight', { mood: mood.trim(), candidates }, { signal: ctl.signal });
      const byId = new Map(state.entries.map((e) => [e.id, e]));
      const found = (result?.picks ?? []).flatMap((p) => {
        const entry = byId.get(entryIds[p.i]);
        return entry ? [{ entry, why: p.why }] : [];
      });
      track('ai_search', { ok: found.length ? 1 : 0 });
      setPicks(found); setNote(result?.note ?? ''); setStatus('done');
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(AI_MESSAGES[err instanceof AiSearchError ? err.code : 'unavailable']);
      setStatus('error');
    }
  };

  const chipStyle = (active: boolean) => active
    ? { color: 'var(--accent-text)', borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 12%, transparent)' }
    : { color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg" aria-describedby={undefined}>
        <div className="p-6">
          <div className="mb-3 flex items-center justify-between gap-2 pr-8">
            <div className="flex items-center gap-2">
              <Moon className="h-5 w-5" style={{ color: 'var(--accent-text)' }} />
              <DialogTitle className="text-lg">What should I watch tonight?</DialogTitle>
            </div>
          </div>

          {aiEnabled && (
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl p-1" style={{ background: 'var(--bg-elevated)' }}>
              <button
                type="button" onClick={() => setTab('quick')} aria-pressed={tab === 'quick'}
                className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all"
                style={{ background: tab === 'quick' ? 'var(--bg-surface)' : 'transparent', color: tab === 'quick' ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                <Dices className="h-3.5 w-3.5" /> Quick Pick
              </button>
              <button
                type="button" onClick={() => setTab('ai')} aria-pressed={tab === 'ai'}
                className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all"
                style={{ background: tab === 'ai' ? 'var(--bg-surface)' : 'transparent', color: tab === 'ai' ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                <Sparkles className="h-3.5 w-3.5" /> AI Pick
              </button>
            </div>
          )}

          {tab === 'quick' ? (
            <div className="space-y-3.5">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>Time budget</p>
                <div className="flex flex-wrap gap-1.5">
                  {TIME_BUDGETS.map((b) => (
                    <button
                      key={b.label} type="button" onClick={() => { setMaxMins(b.mins); setRolled(null); }}
                      className="rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors"
                      style={chipStyle(maxMins === b.mins)}
                    >{b.label}</button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>Type</p>
                  <div className="flex gap-1.5">
                    {([['', 'Any'], ['Film', 'Film'], ['Series', 'Series']] as const).map(([v, label]) => (
                      <button
                        key={label} type="button" onClick={() => { setType(v); setRolled(null); }}
                        className="rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors"
                        style={chipStyle(type === v)}
                      >{label}</button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>Rating</p>
                  <div className="flex gap-1.5">
                    {([[undefined, 'Any'], [7, '7+'], [8, '8+']] as const).map(([v, label]) => (
                      <button
                        key={label} type="button" onClick={() => { setMinRating(v); setRolled(null); }}
                        className="rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors"
                        style={chipStyle(minRating === v)}
                      >{label}</button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Platform"
                  value={platform}
                  onChange={(e) => { setPlatform(e.target.value); setRolled(null); }}
                  className="h-9 rounded-lg border px-2.5 text-xs font-medium"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                >
                  <option value="">Any platform</option>
                  {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>

                <select
                  aria-label="Personal list"
                  value={listName}
                  onChange={(e) => { setListName(e.target.value); setRolled(null); }}
                  disabled={customLists.length === 0}
                  className="h-9 rounded-lg border px-2.5 text-xs font-medium disabled:opacity-50"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                >
                  <option value="">{customLists.length === 0 ? 'No personal lists' : 'All unwatched'}</option>
                  {customLists.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>

              <Button type="button" onClick={roll} disabled={quickMatches.length === 0} className="w-full gap-1.5">
                <Dices className="h-4 w-4" />
                {quickMatches.length === 0
                  ? 'No unwatched titles match these filters'
                  : rolled ? `Roll again (${quickMatches.length} match)` : `Pick from ${quickMatches.length} matching title${quickMatches.length === 1 ? '' : 's'}`}
              </Button>

              {rolled && (
                <button
                  type="button"
                  onClick={() => { onClose(); onOpenEntry(rolled.id); }}
                  className="flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                  style={{ borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 8%, transparent)' }}
                >
                  <PosterThumb title={rolled.title} year={rolled.year} type={rolled.type} tmdbId={rolled.tmdbId} posterUrl={rolled.posterUrl} size="w92" className="h-20 w-14 flex-shrink-0 rounded" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      {rolled.title} <span className="font-normal" style={{ color: 'var(--text-muted)' }}>{rolled.year}</span>
                    </div>
                    <div className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {[rolled.type, state.meta[rolled.id]?.duration, rolled.imdbRating ? `★ ${rolled.imdbRating}` : null, state.meta[rolled.id]?.watchPlatform].filter(Boolean).join(' · ')}
                    </div>
                    {rolled.genre && <div className="mt-1 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>{rolled.genre}</div>}
                  </div>
                </button>
              )}
            </div>
          ) : (
            <>
              <p className="mb-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                AI chooses from your own list of {candidates.length} title{candidates.length === 1 ? '' : 's'} still to watch.
              </p>

              {candidates.length === 0 ? (
                <p className="py-6 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>Nothing left to pick from. Add a few titles to Plan to Watch first.</p>
              ) : mode === 'none' ? (
                <div className="space-y-3 py-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  <p>Sign in, or add your own free Groq key, to use AI.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => { onClose(); onSignIn(); }}><LogIn className="h-4 w-4" /> Sign in</Button>
                    <Button variant="outline" onClick={() => { onClose(); onOpenAiSettings(); }}><KeyRound className="h-4 w-4" /> Use my own key</Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); void ask(); }}>
                  <input
                    value={mood} onChange={(e) => setMood(e.target.value)} maxLength={120}
                    placeholder="What are you in the mood for? (optional)" aria-label="Your mood"
                    className="h-10 w-full rounded-lg border bg-transparent px-3 text-sm outline-none focus:ring-2 focus:ring-brand/40"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {MOODS.map((m) => (
                      <button
                        key={m} type="button" onClick={() => setMood(m === 'Surprise me' ? '' : m)}
                        className="rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >{m}</button>
                    ))}
                  </div>
                  <Button type="submit" className="mt-4 w-full" disabled={status === 'loading'}>
                    {status === 'loading' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {picks.length ? 'Pick again' : 'Pick for me'}
                  </Button>
                  <p className="mt-2 text-[11px]" style={{ color: 'var(--text-disabled)' }}>
                    Sends your mood and the titles, years, genres and ratings of this list to Groq. Never notes or links.
                  </p>
                </form>
              )}

              {status === 'error' && <p role="alert" className="mt-4 text-sm text-red-400">{error}</p>}

              {status === 'done' && (
                <div className="mt-5 space-y-2" aria-live="polite">
                  {picks.length === 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{note || 'AI could not pick anything. Try describing the mood differently.'}</p>}
                  {picks.map(({ entry, why }) => (
                    <button
                      key={entry.id}
                      onClick={() => { onClose(); onOpenEntry(entry.id); }}
                      className="flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <PosterThumb title={entry.title} year={entry.year} type={entry.type} tmdbId={entry.tmdbId} posterUrl={entry.posterUrl} size="w92" className="h-20 w-14" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{entry.title} <span className="font-normal" style={{ color: 'var(--text-muted)' }}>{entry.year}</span></span>
                        <span className="mt-0.5 block text-xs" style={{ color: 'var(--text-secondary)' }}>{why}</span>
                      </span>
                    </button>
                  ))}
                  {picks.length > 0 && note && <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{note}</p>}
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
