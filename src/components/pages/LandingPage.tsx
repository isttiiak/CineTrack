import { motion } from 'framer-motion';
import { Compass, Film, List, LogIn, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { UserProfile } from '@/types';

interface Props {
  user: UserProfile | null;
  entryCount: number;
  onStartGuest: () => void;
  onSignIn: () => void;
  onExploreDiscover: () => void;
  onOpenPrivacy: () => void;
}

/**
 * Clean Phase 1 placeholder landing page on `/`.
 * Phase 2 will expand this into the full animated showcase.
 */
export function LandingPage({ user, entryCount, onStartGuest, onSignIn, onExploreDiscover, onOpenPrivacy }: Props) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-4xl flex-col justify-between px-4 py-12 sm:py-20">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="mx-auto flex max-w-2xl flex-col items-center text-center"
      >
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold" style={{ borderColor: 'color-mix(in srgb, var(--accent) 40%, var(--border-subtle))', background: 'color-mix(in srgb, var(--accent) 10%, var(--bg-surface))', color: 'var(--accent-text)' }}>
          <Sparkles className="h-3.5 w-3.5" />
          <span>CineVisto v2.0 · Free &amp; Open Source</span>
        </div>

        <div className="mb-5 flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="h-12 w-12 rounded-2xl shadow-lg" />
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl" style={{ fontFamily: 'Syne, sans-serif' }}>
            Cine<span style={{ color: 'var(--accent-text)' }}>Visto</span>
          </h1>
        </div>

        <p className="mb-8 max-w-xl text-base leading-relaxed sm:text-lg" style={{ color: 'var(--text-secondary)' }}>
          Your personal movie &amp; TV watchlist, awards tracker, and cinema discovery hub.
          Start instantly as a guest on this device, or sign in with Google to sync everywhere.
        </p>

        <div className="flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <Button size="lg" onClick={onStartGuest} className="w-full gap-2 sm:w-auto">
            <List className="h-4 w-4" />
            {user || entryCount > 0 ? 'Open Watchlist' : 'Start as Guest'}
          </Button>

          {!user && (
            <Button variant="outline" size="lg" onClick={onSignIn} className="w-full gap-2 sm:w-auto">
              <LogIn className="h-4 w-4" />
              Sign in with Google
            </Button>
          )}

          <Button variant="outline" size="lg" onClick={onExploreDiscover} className="w-full gap-2 sm:w-auto">
            <Compass className="h-4 w-4" />
            Explore Discover
          </Button>
        </div>

        <div className="mt-12 grid w-full gap-3 text-left sm:grid-cols-3">
          {[
            { icon: Film, color: 'var(--accent-text)', title: 'Private Watchlist', body: 'Personal lists, quick filters, episode progress, ratings, and offline-ready PWA.' },
            { icon: Trophy, color: 'var(--accent-yellow)', title: 'Top 250 & Awards', body: 'Track IMDb, Letterboxd, Sight & Sound, Oscars, Cannes, BAFTA, Globes, and Emmys.' },
            { icon: Sparkles, color: 'var(--accent-cyan)', title: 'Smart Discovery', body: 'Unified upcoming schedule, AI search & Tonight picks, and streaming availability.' },
          ].map(({ icon: Icon, color, title, body }) => (
            <div
              key={title}
              className="rounded-2xl border p-4"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <Icon className="mb-2 h-5 w-5" style={{ color }} />
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>{title}</h2>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>{body}</p>
            </div>
          ))}
        </div>
      </motion.div>

      <footer className="mt-14 flex flex-wrap items-center justify-center gap-4 border-t pt-6 text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
        <button onClick={onOpenPrivacy} className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--text-primary)]">
          <ShieldCheck className="h-3.5 w-3.5" /> Privacy Policy &amp; Terms
        </button>
        <span>·</span>
        <a href="https://github.com/isttiiak/CineVisto" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-[var(--text-primary)]">
          GitHub (MIT)
        </a>
        <span>·</span>
        <span>Data by TMDB, JustWatch &amp; MDBList</span>
      </footer>
    </div>
  );
}
