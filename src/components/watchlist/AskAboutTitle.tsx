import { useRef, useState } from 'react';
import { KeyRound, Loader2, LogIn, Send, Sparkles } from 'lucide-react';
import { AI_MESSAGES, AiSearchError, aiMode, runAiTask, useAiVersion } from '@/lib/ai';
import { track } from '@/lib/analytics';
import type { MovieEntry, WatchMeta } from '@/types';

interface Props {
  entry: MovieEntry;
  meta: WatchMeta;
  overview?: string;
  signedIn: boolean;
  onSignIn: () => void;
  onOpenAiSettings: () => void;
}

/**
 * Spoiler-free AI companion inside EntryDrawer. Runs strictly on click using the existing
 * Groq pipeline (user's own key or signed-in shared daily allowance).
 */
export function AskAboutTitle({ entry, meta, overview, signedIn, onSignIn, onOpenAiSettings }: Props) {
  useAiVersion();
  const mode = aiMode(signedIn);
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [answer, setAnswer] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);

  const prompts = meta.status === 'watched'
    ? ['Themes worth revisiting', 'What makes it stand out?', 'Similar tone films/shows']
    : ['Spoiler-free vibe check', 'Good for a tired night?', 'Why is it worth watching?'];

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 3 || status === 'loading') return;
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    setStatus('loading');
    setError('');
    setLastQuestion(trimmed);
    try {
      const { result } = await runAiTask('title', {
        title: entry.title,
        year: entry.year || undefined,
        kind: entry.type === 'Series' ? 'series' : 'film',
        genres: entry.genre || undefined,
        overview: overview || undefined,
        rating: entry.imdbRating || undefined,
        status: meta.status,
        personalRating: meta.personalRating,
        question: trimmed,
      }, { signal: ctl.signal });
      track('ai_search', { ok: result ? 1 : 0 });
      if (!result) {
        setError('AI could not answer that. Try rephrasing your question.');
        setStatus('error');
        return;
      }
      setAnswer(result.answer);
      setQuestion('');
      setStatus('done');
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(AI_MESSAGES[err instanceof AiSearchError ? err.code : 'unavailable']);
      setStatus('error');
    }
  };

  return (
    <section className="mt-5">
      <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-disabled)' }}>
        <Sparkles className="h-3 w-3" style={{ color: 'var(--accent-text)' }} /> Ask about this title
      </h3>

      <div className="rounded-xl border p-3" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
        {mode === 'none' ? (
          <div className="space-y-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <p>Ask spoiler-free questions about tone, pacing, or vibe. Sign in or add your own free Groq key to use AI.</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button" onClick={onSignIn}
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)]"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <LogIn className="h-3.5 w-3.5" /> Sign in
              </button>
              <button
                type="button" onClick={onOpenAiSettings}
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)]"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <KeyRound className="h-3.5 w-3.5" /> Use my own key
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {prompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={status === 'loading'}
                  onClick={() => void ask(p)}
                  className="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)] disabled:opacity-50"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)', background: 'var(--bg-surface)' }}
                >
                  {p}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => { e.preventDefault(); void ask(question); }}
              className="flex items-center gap-1.5"
            >
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={180}
                placeholder="Ask a spoiler-free question…"
                aria-label="Ask about this title"
                className="h-8 flex-1 rounded-lg border bg-transparent px-2.5 text-xs outline-none focus:border-[var(--accent)]"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
              <button
                type="submit"
                disabled={status === 'loading' || question.trim().length < 3}
                aria-label="Send question"
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg transition-opacity disabled:opacity-40"
                style={{ background: 'var(--accent-gradient)', color: 'var(--accent-fg)' }}
              >
                {status === 'loading' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              </button>
            </form>

            {status === 'error' && <p role="alert" className="text-xs text-red-400">{error}</p>}

            {status === 'done' && answer && (
              <div className="rounded-lg border p-2.5 text-xs leading-relaxed" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }} aria-live="polite">
                {lastQuestion && <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-text)' }}>{lastQuestion}</p>}
                <p style={{ color: 'var(--text-secondary)' }}>{answer}</p>
              </div>
            )}

            <p className="text-[10px]" style={{ color: 'var(--text-disabled)' }}>
              Sends this title's public TMDB details and your question to Groq. Never notes or links.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
