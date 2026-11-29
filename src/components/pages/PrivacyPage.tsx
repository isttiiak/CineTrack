import { motion } from 'framer-motion';
import { ArrowLeft, Compass, List, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  onBack: () => void;
  onGoWatchlist: () => void;
  onGoDiscover: () => void;
}

export function PrivacyPage({ onBack, onGoWatchlist, onGoDiscover }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="mx-auto max-w-3xl px-4 py-8 pb-20"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to CineVisto
        </button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onGoWatchlist} className="gap-1.5">
            <List className="h-3.5 w-3.5" /> Watchlist
          </Button>
          <Button variant="outline" size="sm" onClick={onGoDiscover} className="gap-1.5">
            <Compass className="h-3.5 w-3.5" /> Discover
          </Button>
        </div>
      </div>

      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'color-mix(in srgb, var(--accent) 14%, var(--bg-surface))', color: 'var(--accent-text)' }}>
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: 'Syne, sans-serif' }}>
            Privacy Policy &amp; Terms of Use
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            CineVisto is private by default, free, and open source under the MIT License.
          </p>
        </div>
      </div>

      <div className="space-y-4 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="mb-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>1. Your Watchlist Data</h2>
          <p>
            When you use CineVisto as a guest, your watchlist, personal lists, ratings, notes, and display preferences stay
            solely in your browser&apos;s <code className="font-mono text-xs">localStorage</code> (under the <code className="font-mono text-xs">cinevisto_</code> prefix).
            Nothing is sent to our servers.
          </p>
          <p className="mt-2">
            If you choose to sign in with Google, your watchlist and basic display profile (name and avatar URL, never your
            email address in Firestore) are synced to your own private Firebase Firestore document so you can access them
            across devices. Your data is never sold, shared, or made public.
          </p>
        </section>

        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="mb-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>2. External Services &amp; AI Features</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li><b style={{ color: 'var(--text-primary)' }}>TMDB &amp; JustWatch:</b> Title metadata, posters, and streaming availability are fetched via our serverless proxy so API keys remain server-side. This product uses the TMDB API but is not endorsed or certified by TMDB.</li>
            <li><b style={{ color: 'var(--text-primary)' }}>MDBList &amp; OMDb:</b> Public ratings and curated Top 250 / Awards charts are fetched via serverless proxies and cached to stay within free quotas.</li>
            <li><b style={{ color: 'var(--text-primary)' }}>Groq AI (optional, click-only):</b> AI features only run when you explicitly click an AI button. You can use the shared daily allowance (when signed in) or provide your own free Groq API key stored only in your browser.</li>
          </ul>
        </section>

        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="mb-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>3. Usage Statistics &amp; Consent</h2>
          <p>
            CineVisto may collect anonymous feature-usage counts via Google Analytics to understand which features are helpful.
            No movie titles, personal notes, or private links are ever included in analytics events. Visitors in the EU/EEA,
            UK, and Switzerland must explicitly opt in; visitors elsewhere can opt out at any time in <b>Settings → Privacy</b>.
            Browser Do Not Track (DNT) and Global Privacy Control (GPC) signals are always respected.
          </p>
        </section>

        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="mb-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>4. Deleting Your Data</h2>
          <p>
            You can export your full library as JSON, CSV, or Letterboxd CSV at any time, erase all local browser data, or
            permanently delete your cloud data and Firebase account directly from <b>Settings → Delete data</b>.
          </p>
        </section>

        <section className="rounded-2xl border p-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="mb-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>5. Terms of Use</h2>
          <p>
            CineVisto is provided free of charge, &ldquo;as is&rdquo;, without warranty of any kind, for personal non-commercial use.
            You retain full ownership of your watchlist data. Source code is available on{' '}
            <a href="https://github.com/isttiiak/CineVisto" target="_blank" rel="noopener noreferrer" className="underline hover:text-[var(--text-primary)]">
              GitHub
            </a>{' '}
            under the MIT License.
          </p>
        </section>
      </div>
    </motion.div>
  );
}
