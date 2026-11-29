import { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Award, BarChart3, CalendarClock, CheckCircle2, Cloud, Compass, Dice5,
  Film, Code2, Globe, List, Lock, LogIn, Moon, ShieldCheck, Smartphone,
  Sparkles, Star, Trophy, Zap, ArrowRight,
} from 'lucide-react';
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

type PreviewTab = 'watchlist' | 'awards' | 'tonight';

const MARQUEE_ITEMS = [
  { label: 'IMDb Top 250 Films', color: '#fbbf24' },
  { label: 'IMDb Top 250 TV', color: '#38bdf8' },
  { label: 'Letterboxd 250', color: '#34d399' },
  { label: 'Sight & Sound', color: '#f472b6' },
  { label: 'Oscar Best Picture', color: '#fbbf24' },
  { label: "Cannes Palme d'Or", color: '#f59e0b' },
  { label: 'BAFTA Best Film', color: '#a78bfa' },
  { label: 'Golden Globes', color: '#fb7185' },
  { label: 'Emmy Drama', color: '#60a5fa' },
  { label: 'AI Tonight Picker', color: '#67e8f9' },
  { label: 'CineVisto Wrapped PNG', color: '#ea5fae' },
  { label: 'Upcoming .ics Calendar', color: '#34d399' },
];

const PREVIEW_WATCHLIST = [
  { title: 'Dune: Part Two', meta: '2024 · Film · 2h 46m', status: 'Watched', statusColor: '#34d399', rating: '9.0', accent: '#fbbf24' },
  { title: 'Severance', meta: '2022 · Series · S2 · E5', status: 'Watching', statusColor: '#fbbf24', rating: '8.7', accent: '#38bdf8' },
  { title: 'Past Lives', meta: '2023 · Film · 1h 46m', status: 'Plan to Watch', statusColor: '#a9b8cb', rating: '7.8', accent: '#ea5fae' },
];

const PREVIEW_AWARDS = [
  { name: 'Oscar Best Picture', watched: 68, total: 97, gradient: 'linear-gradient(135deg, #ca8a04, #fde047)', accent: '#fbbf24' },
  { name: "Cannes Palme d'Or", watched: 34, total: 82, gradient: 'linear-gradient(135deg, #b45309, #fbbf24)', accent: '#f59e0b' },
  { name: 'BAFTA Best Film', watched: 45, total: 78, gradient: 'linear-gradient(135deg, #7c3aed, #a78bfa)', accent: '#a78bfa' },
  { name: 'Emmy Drama Series', watched: 29, total: 64, gradient: 'linear-gradient(135deg, #2563eb, #60a5fa)', accent: '#60a5fa' },
];

const TONIGHT_PICKS = [
  { title: 'Arrival', year: '2016', runtime: '1h 56m', vibe: 'Mind-bending Sci-Fi · 8.0 IMDb', reason: 'Fits your 2-hour window and matches your top-rated Sci-Fi dramas.', color: '#67e8f9' },
  { title: 'Anatomy of a Fall', year: '2023', runtime: '2h 31m', vibe: "Palme d'Or Winner · 7.7 IMDb", reason: 'Gripping courtroom thriller from your Cannes shortlist.', color: '#fbbf24' },
  { title: 'Spider-Man: Across the Spider-Verse', year: '2023', runtime: '2h 20m', vibe: 'Animation · 8.6 IMDb', reason: 'High-energy visual feast waiting on your Weekend list.', color: '#ea5fae' },
];

const FEATURES = [
  {
    icon: List,
    color: '#ea5fae',
    badge: 'Watchlist',
    title: 'Personal Watchlists & Sub-Lists',
    body: 'Organize films and series with status cycling, episode progress, personal ratings, watch dates, franchise collection trackers, and custom sub-lists.',
  },
  {
    icon: Award,
    color: '#fbbf24',
    badge: '9 Curated Charts',
    title: 'Top 250 & Dedicated Awards Hub',
    body: "Track your progress across IMDb Films & TV, Letterboxd 250, Sight & Sound, Oscars, Cannes Palme d'Or, BAFTA, Golden Globes, and Emmy Drama.",
  },
  {
    icon: CalendarClock,
    color: '#34d399',
    badge: 'Unified Schedule',
    title: 'My Schedule + Global Coming Soon',
    body: 'Follow upcoming episodes, season premieres, and global monthly releases in one place — and export your schedule to Google or Apple Calendar (.ics).',
  },
  {
    icon: Sparkles,
    color: '#67e8f9',
    badge: 'Free Groq AI',
    title: 'Ask AI, Tonight Picker & Title Q&A',
    body: 'Describe a mood in plain English, roll a time-budget Tonight pick, or ask spoiler-free questions about any title — shared daily allowance or bring your own key.',
  },
  {
    icon: BarChart3,
    color: '#a78bfa',
    badge: 'Analytics & Wrapped',
    title: 'Cinema Stats & Shareable Taste Card',
    body: 'Explore watch-time breakdowns, activity heatmaps, your ratings vs IMDb, and export a high-res CineVisto Wrapped PNG right in your browser.',
  },
  {
    icon: Smartphone,
    color: '#fb7185',
    badge: 'Offline PWA',
    title: 'Instant Import, Export & Mobile App',
    body: 'Import from Letterboxd ZIP or IMDb CSV, paste any link anywhere, export lossless JSON/CSV backups, and install as an offline-ready PWA.',
  },
];

const PRINCIPLES = [
  { icon: Zap, color: '#fbbf24', title: '$0 & Open Source', body: 'Built on a free, transparent MIT-licensed stack. No paywalls, no pro tiers, no ads.' },
  { icon: Lock, color: '#34d399', title: 'Private by Default', body: 'Works instantly in your browser as a guest. Your notes, ratings, and lists stay yours.' },
  { icon: Cloud, color: '#67e8f9', title: 'Conflict-Free Sync', body: 'Sign in with Google for field-level three-way merge across phones, tablets, and desktops.' },
  { icon: Globe, color: '#ea5fae', title: 'Own Your Data', body: 'Export to JSON, spreadsheet CSV, or Letterboxd CSV anytime — or erase everything in one click.' },
];

export function LandingPage({ user, entryCount, onStartGuest, onSignIn, onExploreDiscover, onOpenPrivacy }: Props) {
  const reducedMotion = useReducedMotion();
  const [previewTab, setPreviewTab] = useState<PreviewTab>('watchlist');
  const [pickIdx, setPickIdx] = useState(0);
  const currentPick = TONIGHT_PICKS[pickIdx];

  return (
    <div className="relative overflow-x-clip">
      {/* Moving ambient aurora orbs */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <motion.div
          animate={reducedMotion ? undefined : { x: [0, 48, -24, 0], y: [0, -32, 24, 0], scale: [1, 1.12, 0.96, 1] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full blur-[110px]"
          style={{ background: 'radial-gradient(circle, rgba(212,55,149,0.22) 0%, transparent 70%)' }}
        />
        <motion.div
          animate={reducedMotion ? undefined : { x: [0, -44, 28, 0], y: [0, 36, -18, 0], scale: [1, 0.94, 1.1, 1] }}
          transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -right-24 top-16 h-[460px] w-[460px] rounded-full blur-[120px]"
          style={{ background: 'radial-gradient(circle, rgba(103,232,249,0.16) 0%, transparent 70%)' }}
        />
        <motion.div
          animate={reducedMotion ? undefined : { x: [0, 30, -36, 0], y: [0, -24, 30, 0] }}
          transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute left-1/3 top-[520px] h-[360px] w-[360px] rounded-full blur-[120px]"
          style={{ background: 'radial-gradient(circle, rgba(251,191,36,0.11) 0%, transparent 70%)' }}
        />
      </div>

      {/* Top navigation bar */}
      <header className="sticky top-0 z-30 border-b backdrop-blur-xl" style={{ borderColor: 'var(--border-subtle)', background: 'color-mix(in srgb, var(--bg-base) 82%, transparent)' }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img src="/favicon.svg" alt="" className="h-8 w-8 rounded-lg shadow-md" />
            <span className="text-lg font-extrabold tracking-tight" style={{ fontFamily: 'Syne, sans-serif' }}>
              Cine<span style={{ color: 'var(--accent-text)' }}>Visto</span>
            </span>
          </div>

          <nav aria-label="Landing" className="hidden items-center gap-5 text-xs font-semibold sm:flex" style={{ color: 'var(--text-muted)' }}>
            <a href="#features" className="transition-colors hover:text-[var(--text-primary)]">Features</a>
            <a href="#why" className="transition-colors hover:text-[var(--text-primary)]">Why CineVisto</a>
            <button onClick={onExploreDiscover} className="transition-colors hover:text-[var(--text-primary)]">Discover</button>
            <button onClick={onOpenPrivacy} className="transition-colors hover:text-[var(--text-primary)]">Privacy</button>
          </nav>

          <div className="flex items-center gap-2">
            {!user && (
              <Button variant="outline" size="sm" onClick={onSignIn} className="hidden gap-1.5 min-[420px]:inline-flex">
                <LogIn className="h-3.5 w-3.5" /> Sign in
              </Button>
            )}
            <Button size="sm" onClick={onStartGuest} className="gap-1.5">
              {user || entryCount > 0 ? 'Open Watchlist' : 'Start Free'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      <div className="relative z-10">
        {/* Hero section */}
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-12 sm:pt-16 lg:grid-cols-12 lg:gap-8 lg:pb-16 lg:pt-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6"
          >
            <div
              className="mb-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold"
              style={{
                borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--border-subtle))',
                background: 'color-mix(in srgb, var(--accent) 12%, var(--bg-surface))',
                color: 'var(--accent-text)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>CineVisto v2.0 · Free, Private &amp; Open Source</span>
            </div>

            <h1
              className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.35rem]"
              style={{ fontFamily: 'Syne, sans-serif' }}
            >
              Every film you love.{' '}
              <span
                className="bg-clip-text text-transparent"
                style={{ backgroundImage: 'linear-gradient(120deg, #ea5fae 0%, #fbbf24 52%, #67e8f9 100%)' }}
              >
                Every award you chase.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg" style={{ color: 'var(--text-secondary)' }}>
              Your personal movie &amp; TV watchlist, Top 250 &amp; Awards tracker, unified release schedule, and AI-powered cinema companion.
              Start instantly as a guest — or sign in with Google to sync everywhere.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <motion.div whileHover={reducedMotion ? undefined : { scale: 1.03 }} whileTap={reducedMotion ? undefined : { scale: 0.97 }}>
                <Button size="lg" onClick={onStartGuest} className="gap-2 shadow-[0_10px_30px_-8px_rgb(var(--accent-rgb)/0.65)]">
                  <List className="h-4 w-4" />
                  {user || entryCount > 0 ? 'Open Watchlist' : 'Start as Guest'}
                </Button>
              </motion.div>

              {!user && (
                <motion.div whileHover={reducedMotion ? undefined : { scale: 1.03 }} whileTap={reducedMotion ? undefined : { scale: 0.97 }}>
                  <Button variant="outline" size="lg" onClick={onSignIn} className="gap-2">
                    <LogIn className="h-4 w-4" />
                    Sign in with Google
                  </Button>
                </motion.div>
              )}

              <motion.div whileHover={reducedMotion ? undefined : { scale: 1.03 }} whileTap={reducedMotion ? undefined : { scale: 0.97 }}>
                <Button variant="outline" size="lg" onClick={onExploreDiscover} className="gap-2">
                  <Compass className="h-4 w-4 text-[#67e8f9]" />
                  Explore Discover
                </Button>
              </motion.div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {['100% Free ($0)', 'No Ads or Trackers', 'Offline PWA', 'MIT Open Source'].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {item}
                </span>
              ))}
            </div>
          </motion.div>

          {/* Interactive floating preview showcase */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <motion.div
              animate={reducedMotion ? undefined : { y: [0, -8, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              className="relative rounded-3xl border p-4 shadow-2xl sm:p-5"
              style={{
                background: 'linear-gradient(155deg, color-mix(in srgb, var(--bg-elevated) 92%, #d43795), var(--bg-surface) 58%)',
                borderColor: 'color-mix(in srgb, var(--accent) 32%, var(--border-subtle))',
                boxShadow: '0 24px 60px -20px rgba(0,0,0,0.7), 0 0 40px -16px rgba(212,55,149,0.28)',
              }}
            >
              {/* Mock window bar + interactive tabs */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                  <span className="ml-2 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>cinevisto.vercel.app</span>
                </div>

                <div className="flex gap-1 rounded-xl border p-1" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)' }}>
                  {([
                    ['watchlist', 'Watchlist', Film, '#ea5fae'],
                    ['awards', 'Awards', Trophy, '#fbbf24'],
                    ['tonight', 'Tonight AI', Moon, '#67e8f9'],
                  ] as const).map(([id, label, Icon, color]) => {
                    const active = previewTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPreviewTab(id)}
                        className="relative flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors"
                        style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
                      >
                        {active && (
                          <motion.span
                            layoutId="hero-preview-tab"
                            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                            className="absolute inset-0 rounded-lg"
                            style={{ background: 'var(--bg-elevated)', border: `1px solid color-mix(in srgb, ${color} 45%, var(--border-subtle))` }}
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-1">
                          <Icon className="h-3 w-3" style={{ color: active ? color : undefined }} />
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <AnimatePresence mode="wait">
                {previewTab === 'watchlist' && (
                  <motion.div
                    key="pv-watchlist"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-2.5"
                  >
                    {PREVIEW_WATCHLIST.map((item) => (
                      <div
                        key={item.title}
                        className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3"
                        style={{ background: 'color-mix(in srgb, var(--bg-base) 75%, var(--bg-surface))', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-10 w-8 flex-shrink-0 items-center justify-center rounded-lg border"
                            style={{
                              background: `linear-gradient(145deg, color-mix(in srgb, ${item.accent} 28%, var(--bg-elevated)), var(--bg-surface))`,
                              borderColor: `color-mix(in srgb, ${item.accent} 40%, var(--border-subtle))`,
                            }}
                          >
                            <Film className="h-4 w-4" style={{ color: item.accent }} />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold" style={{ color: 'var(--text-primary)' }}>{item.title}</p>
                            <p className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>{item.meta}</p>
                          </div>
                        </div>
                        <div className="flex flex-shrink-0 items-center gap-2">
                          <span className="inline-flex items-center gap-0.5 font-mono text-xs font-bold text-amber-300">
                            <Star className="h-3 w-3 fill-current" /> {item.rating}
                          </span>
                          <span
                            className="rounded-md px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              color: item.statusColor,
                              background: `color-mix(in srgb, ${item.statusColor} 14%, transparent)`,
                            }}
                          >
                            {item.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </motion.div>
                )}

                {previewTab === 'awards' && (
                  <motion.div
                    key="pv-awards"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-3"
                  >
                    {PREVIEW_AWARDS.map((a) => {
                      const pct = Math.round((a.watched / a.total) * 100);
                      return (
                        <div
                          key={a.name}
                          className="rounded-2xl border px-3.5 py-2.5"
                          style={{ background: 'color-mix(in srgb, var(--bg-base) 75%, var(--bg-surface))', borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{a.name}</span>
                            <span className="font-mono text-[11px]" style={{ color: a.accent }}>{a.watched}/{a.total} ({pct}%)</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'var(--bg-elevated)' }}>
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{ duration: 0.6, ease: 'easeOut' }}
                              className="h-full rounded-full"
                              style={{ background: a.gradient }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </motion.div>
                )}

                {previewTab === 'tonight' && (
                  <motion.div
                    key="pv-tonight"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="rounded-2xl border p-4"
                    style={{
                      background: `linear-gradient(145deg, color-mix(in srgb, ${currentPick.color} 10%, var(--bg-base)), var(--bg-surface))`,
                      borderColor: `color-mix(in srgb, ${currentPick.color} 38%, var(--border-subtle))`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: currentPick.color }}>
                        <Sparkles className="h-3.5 w-3.5" /> Tonight&apos;s Pick
                      </span>
                      <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>{currentPick.runtime}</span>
                    </div>
                    <h3 className="mt-2 text-lg font-extrabold" style={{ fontFamily: 'Syne, sans-serif', color: 'var(--text-primary)' }}>
                      {currentPick.title} <span className="font-normal opacity-60">({currentPick.year})</span>
                    </h3>
                    <p className="mt-0.5 text-xs font-medium" style={{ color: currentPick.color }}>{currentPick.vibe}</p>
                    <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{currentPick.reason}</p>
                    <button
                      type="button"
                      onClick={() => setPickIdx((i) => (i + 1) % TONIGHT_PICKS.length)}
                      className="mt-3.5 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <Dice5 className="h-3.5 w-3.5" style={{ color: currentPick.color }} /> Roll another pick
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        </section>

        {/* Continuous moving cinema ticker marquee */}
        <section aria-label="Curated charts and features" className="my-4 border-y py-3.5" style={{ borderColor: 'var(--border-subtle)', background: 'color-mix(in srgb, var(--bg-surface) 72%, transparent)' }}>
          <div className="overflow-hidden">
            <motion.div
              animate={reducedMotion ? undefined : { x: ['0%', '-50%'] }}
              transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
              className="flex w-max gap-3 pr-3"
            >
              {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
                <span
                  key={`${item.label}-${idx}`}
                  className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold whitespace-nowrap"
                  style={{
                    background: 'var(--bg-elevated)',
                    borderColor: `color-mix(in srgb, ${item.color} 32%, var(--border-subtle))`,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
                  {item.label}
                </span>
              ))}
            </motion.div>
          </div>
        </section>

        {/* Feature Bento Grid */}
        <section id="features" className="mx-auto max-w-6xl px-4 py-16">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.35 }}
            className="mb-10 max-w-2xl"
          >
            <span className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--accent-text)' }}>
              Built for movie &amp; TV lovers
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl" style={{ fontFamily: 'Syne, sans-serif' }}>
              Everything you need to track, discover, and celebrate cinema.
            </h2>
          </motion.div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, idx) => {
              const Icon = f.icon;
              return (
                <motion.div
                  key={f.title}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.32, delay: idx * 0.05 }}
                  whileHover={reducedMotion ? undefined : { y: -4 }}
                  className="group relative overflow-hidden rounded-2xl border p-5 transition-[border-color,box-shadow] duration-200"
                  style={{
                    background: `linear-gradient(155deg, color-mix(in srgb, ${f.color} 7%, var(--bg-surface)), var(--bg-surface) 60%)`,
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110"
                      style={{
                        background: `color-mix(in srgb, ${f.color} 15%, var(--bg-elevated))`,
                        color: f.color,
                      }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                      style={{
                        color: f.color,
                        background: `color-mix(in srgb, ${f.color} 12%, transparent)`,
                      }}
                    >
                      {f.badge}
                    </span>
                  </div>
                  <h3 className="text-base font-bold" style={{ fontFamily: 'Syne, sans-serif', color: 'var(--text-primary)' }}>
                    {f.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                    {f.body}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Why CineVisto */}
        <section id="why" className="mx-auto max-w-6xl px-4 pb-16">
          <div className="rounded-3xl border p-6 sm:p-8" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            <div className="mb-7 max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">Why CineVisto</span>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl" style={{ fontFamily: 'Syne, sans-serif' }}>
                Zero friction. Never lose data. Private by default.
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PRINCIPLES.map((p, idx) => {
                const Icon = p.icon;
                return (
                  <motion.div
                    key={p.title}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.3, delay: idx * 0.06 }}
                    className="rounded-2xl border p-4"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <Icon className="mb-2.5 h-5 w-5" style={{ color: p.color }} />
                    <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>{p.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>{p.body}</p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final CTA banner */}
        <section className="mx-auto max-w-6xl px-4 pb-16">
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.35 }}
            className="relative overflow-hidden rounded-3xl border px-6 py-10 text-center sm:px-10"
            style={{
              background: 'linear-gradient(135deg, color-mix(in srgb, var(--accent) 18%, var(--bg-surface)), color-mix(in srgb, #38bdf8 10%, var(--bg-surface)))',
              borderColor: 'color-mix(in srgb, var(--accent) 40%, var(--border-subtle))',
            }}
          >
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl" style={{ fontFamily: 'Syne, sans-serif' }}>
              Ready to build your cinema archive?
            </h2>
            <p className="mx-auto mt-2.5 max-w-lg text-sm" style={{ color: 'var(--text-secondary)' }}>
              No credit card, no account required to start. Jump right into your watchlist or browse Top 250 and major film awards.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button size="lg" onClick={onStartGuest} className="gap-2">
                <List className="h-4 w-4" />
                {user || entryCount > 0 ? 'Go to My Watchlist' : 'Start as Guest'}
              </Button>
              <Button variant="outline" size="lg" onClick={onExploreDiscover} className="gap-2">
                <Compass className="h-4 w-4" />
                Browse Discover
              </Button>
            </div>
          </motion.div>
        </section>

        {/* Footer */}
        <footer className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-7 text-xs" style={{ color: 'var(--text-muted)' }}>
            <div className="flex items-center gap-2">
              <img src="/favicon.svg" alt="" className="h-5 w-5 rounded" />
              <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>CineVisto</span>
              <span>· Data by TMDB, JustWatch &amp; MDBList</span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button onClick={onStartGuest} className="transition-colors hover:text-[var(--text-primary)]">Watchlist</button>
              <button onClick={onExploreDiscover} className="transition-colors hover:text-[var(--text-primary)]">Discover</button>
              <button onClick={onOpenPrivacy} className="inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]">
                <ShieldCheck className="h-3.5 w-3.5" /> Privacy &amp; Terms
              </button>
              <a href="https://github.com/isttiiak/CineVisto" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]">
                <Code2 className="h-3.5 w-3.5" /> GitHub
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
