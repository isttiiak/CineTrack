# CineVisto: project guide

Context for anyone (human or AI) working on this repo. Keep it accurate: update it in the same
change whenever architecture, data shape, env vars or conventions change.

## What it is

A personal movie & TV watchlist web app. Works instantly as a guest (localStorage); signing in
with Google syncs the list to Firestore. Open source, one public deployment, every user's data
private. No custom backend beyond two small Vercel Functions that keep API keys server-side.

Principles: zero friction, never lose data, automatic over manual, private by default.

## Stack

React 18 + TypeScript · Vite 8 · Tailwind CSS 3 · Radix UI primitives (shadcn-style, `src/components/ui`)
· Framer Motion · Lucide icons · Firebase 13 (Auth, Firestore, optional App Check & Analytics)
· TMDB (titles, posters, providers) · MDBList / OMDb (ratings) · Vercel (hosting + Functions)
· vite-plugin-pwa · Vitest.

Scripts: `npm run dev` (5173) · `npm test` · `npm run lint` · `npm run build` ·
`npm run preview` (production build **with** the `vercel.json` security headers, for checking the CSP).

## Layout

```
api/                    Vercel Functions (files starting with _ are shared code, not functions).
                        Relative imports here MUST end in .js (Vercel runs native ES modules); `npm run check:api` verifies it
  tmdb.ts  _tmdb.ts       TMDB proxy: allowlisted paths/params, adds the key server-side
  ratings.ts _ratings.ts  IMDb/RT/Metacritic/Letterboxd ratings via MDBList, OMDb fallback
  toplist.ts _toplist.ts  GET /api/toplist: Top 250 (IMDb Films/TV, Letterboxd 250, Sight & Sound) + Awards (Oscars, Cannes, BAFTA, Globes, Emmy Drama), CDN 1 day + 6 h memory
  region.ts _region.ts    country from Vercel's x-vercel-ip-country header → does this visitor need consent?
  ai.ts _ai.ts            POST /api/ai {task, input}: the *shared key* path (signed-in only, daily allowance)
  _aiTasks.ts _groq.ts    pure, shared with the browser: one prompt + input validator + output parser per task; Groq transport + model list
src/
  App.tsx               Multi-page router (`/`, `/watchlist`, `/discover`, `/privacy`), toolbar, dialogs, wiring
  components/
    discover/           DiscoverPage (Trending, For you, Top 250, Awards, Upcoming [My Schedule + Coming Soon], Movies, TV), DiscoverCard, AddFromDiscoverDialog, LoadMore; ui/VirtualRows
    filters/            SearchBox (tab-row search), FilterBar (dropdown filters + sort)
    import/             ExternalImportDialog (Letterboxd / IMDb CSV & ZIP)
    layout/             Header, UserProfile, PwaStatus (offline chip, "new version" prompt), ConsentBanner
    pages/              LandingPage (`/`), PrivacyPage (`/privacy`)
    profile/            ProfilePage (Analytics)
    ratings/            RatingsRow, WhereToWatch
    settings/           SettingsPage (full page: Display, Streaming, Import & export, AI, Privacy, App & offline,
                        Delete data, About), AiSettings (own key, model picker, test), parts.tsx / styles.ts (shared bits)
    upcoming/           UpcomingPage
    watchlist/          EntryCard (grid), EntryRow (list), EntryDrawer (details), AddModal, PosterThumb, StatusBadge
    ui/                 Radix-based primitives, toast, dialogs, HighlightText, WatchDateField
  hooks/                useWatchlist (state + sync), useFirestore (debounced saves), useAuth,
                        usePreferences, useTMDB (posters), useTMDBDiscover, useRatings,
                        useColumns, useRecommendations, useUpcoming, useTitleSuggestions, useToast, useCursorGlow
  lib/
    firebase.ts firestore.ts   init (App Check optional) + load / transactional sync / profile
    merge.ts                   three-way merge of watchlist states (the sync algorithm)
    schema.ts                  normalizeState: sanitises ALL untrusted input (import, LS, Firestore)
    search.ts                  watchlist search: parse, filters, fuzzy match, ranking, highlight
    ai.ts                      AI client core: own key / model settings, runAiTask (own key → Groq directly, else /api/ai), local cache
    aiSearch.ts                AI search: fetchPlan → executePlan (names → TMDB ids → discover)
    aiFeatures.ts              what the AI features send (buildTonight, buildTasteStats) and how paste results become candidates
    discoverSearch.ts          Discover search: relevance tiers + popularity, typo recovery, people
    stats.ts                   everything on the Analytics page (pure, tested)
    duplicates.ts              findDuplicate (strict) / findSimilar (Add-form warning)
    titleData.ts               TMDB details/ratings/providers, id resolution, matching
    tmdb.ts                    client for /api/tmdb      links.ts  IMDb/TMDB link parsing
    csvImport.ts importMatch.ts  external import + pasted lists → candidates → TMDB matching
    exporters.ts download.ts     export formats (JSON v2, spreadsheet CSV, Letterboxd CSV)
    countries.ts                 split/fold country text for the country filter, search and analytics
    watchDate.ts                 "watched on" as YYYY / YYYY-MM / YYYY-MM-DD: parse, format, clamp to the past
    recommend.ts                 "For you" scoring (seed weights, taste profile, quality, variety)
    discoverFeeds.ts             Discover feeds: paging (mergePage, pullNextPage), movie/TV eras, Coming soon pages, isUnreleased()
    authDomain.ts signInFlag.ts  which host serves Firebase's sign-in helper (own domain on the iOS home-screen app); "sign-in did not finish" flag
    consent.ts                   analytics consent: region requirement, stored choice, useConsentVersion
    pwa.ts                       service-worker registration, install prompt, update nudge, online state, cache reset
    localData.ts                 storage keys (`cinevisto_*`), `migrateLegacyStorage()` (one-time copy from `cinetrack_*`), `wipeLocalDataAndReload` / `applyPendingWipe`
    router.ts                    zero-dependency History API router (`/`, `/watchlist`, `/discover`, `/privacy`) + legacy query intent forwarding
    sections.ts                  Marvel detection (TMDB production companies) → suggested section
    progress.ts ics.ts analytics.ts utils.ts
  types/index.ts        MovieEntry, WatchMeta, WatchlistState, …
firestore.rules         Security rules (deploy separately, see TODO.md)
vercel.json             Security headers incl. Content-Security-Policy
```

## Data model

```ts
MovieEntry  { id, title, year, type: 'Film'|'Series', section, country, genre, imdbRating,
              ratingSource?: 'imdb'|'tmdb', imdbUrl, posterUrl?, tmdbId?, isCustom }
WatchMeta   { id, status: 'plan'|'watching'|'watched', personalRating?, notes?, watchedOn?,  // 'YYYY' | 'YYYY-MM' | 'YYYY-MM-DD'
              watchPlatform?, watchLink?, duration?, progressSeason?, progressEpisode?, lists? } // lists: pipe-delimited personal list names
WatchlistState { entries[], meta: Record<id, WatchMeta>, sectionOrder[], lastModified }
```

- Firestore: `users/{uid}/data/watchlist` (the whole state, one document) and
  `users/{uid}/data/profile` (`{ uid, name, avatar, updatedAt }`, no email).
- Every field is a primitive: the merge compares fields with `!==`. Don't add nested objects to
  entries or meta (use flat fields like `progressSeason` / `progressEpisode`).
- New fields must be added to `schema.ts` (`normalizeEntry` / `normalizeMeta`), or they are
  dropped on load. Firestore rules check top-level keys and sizes only.
- `imdbRating` may hold a TMDB score: always label it via `ratingSourceOf(entry)`.

### localStorage keys (per device)

`cinevisto_state_v1` list cache / guest data · `cinevisto_base_v1` last cloud version seen (merge
base) · `cinevisto_last_uid` · `cinevisto_prefs` display prefs · `cinevisto_theme` ·
`cinevisto_view` · `cinevisto_ratings_v1` ratings cache (7 days) · `cinevisto_analytics` (`on`/`off`,
the visitor's usage-statistics choice) · `cinevisto_region` (last `/api/region` answer) ·
`cinevisto_banner_dismissed_until` · `cinevisto_signin_pending` (a redirect sign-in was started) · `cinevisto_ai_key` (the user's own Groq key) · `cinevisto_ai_model` ·
`cinevisto_ai_cache` (7 days) · `cinevisto_empty_lists` (locally created empty personal lists before their first title) · `cinevisto_custom_genres` · `cinevisto_wipe_pending` (transient, see below).
Everything CineVisto stores starts with `cinevisto_` (with automatic one-time migration from legacy `cinetrack_*` keys in `migrateLegacyStorage()`); keep it that way, the erase function relies on it.

## Sync (read before touching useWatchlist / useFirestore / merge)

- Edits update React state + localStorage immediately, then mark the list dirty; saves are
  debounced (1.5 s), serialized, and flushed on tab hide, unload, reconnect and sign-out.
- A save is a Firestore **transaction**: read cloud copy → `mergeWatchlist(base, local, cloud)` →
  write. `base` = last cloud version this device saw. Field-level: a field changed locally wins,
  otherwise the cloud value is kept; deletes win over edits. **Device clocks are never compared.**
- Snapshot listener merges other devices' changes into local state the same way.
- First load per account: same user → merge with the stored base; local guest data → add the
  guest's custom entries; another account's data → use the cloud list. Cloud writes are blocked
  until a load succeeds, so a stale cache can never overwrite the cloud.

## External services

| Service | How | Notes |
|---|---|---|
| TMDB | `/api/tmdb?path=…` only (never call api.themoviedb.org from the browser) | Allowlist in `api/_tmdb.ts`; add paths/params there. Non-commercial terms; attribution in Settings → About |
| Watch providers | TMDB `append_to_response=watch/providers` | Must be credited to **JustWatch** wherever shown |
| Groq (AI search) | `/api/ai` only; the browser never sees the key | Free tier, shared by everyone; request text goes to Groq, so it is sent only when the user clicks **Ask AI**; see PRIVACY.md |
| Ratings | `/api/ratings?tmdb=&type=` | MDBList preferred, OMDb fallback; ~1000 req/day per account shared by all users → CDN cache 1 day, device cache 7 days; app hides ratings without a key |
| Posters | `https://image.tmdb.org/t/p/{w92,w185,w342,w500}` | `posterAt(url, size)` resizes |
| Firebase | client SDK | Config is public by design; protection = rules + App Check + API key referrer restriction |

Environment variables (`.env.example`): `VITE_FIREBASE_*` (public), `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`
(optional App Check), `TMDB_API_KEY`, `MDBLIST_API_KEY`, `OMDB_API_KEY`, `GROQ_API_KEY` (+ optional `GROQ_MODEL`,
`AI_DAILY_LIMIT`), optional `TOPLIST_IMDB250` (server-only, **never** prefix server keys with `VITE_`, which would ship them in the bundle). `.env.local` is gitignored.

## Features (where they live)

- Watchlist: flat grid/list, optional grouping by section (Settings), section tag on cards,
  filters (section, country, type, status, platform) + sort (`FilterBar`), bulk select,
  analytics (`ProfilePage`). Country (not language) is the filter: it's already stored for every
  title, works for manual/imported entries, and is what search and analytics use.
- Two searches, two jobs. **Watchlist** = find what you have: precision, ranked by match
  quality (never popularity), one-line "not in your list" + link to Discover, no suggestions.
  **Discover** = explore: `lib/discoverSearch.ts` ranks by relevance tier (exact > starts with >
  all words > word prefixes > typo) then popularity (log popularity + log vote count); retries
  shortened words when TMDB finds little (TMDB has no fuzzy search) and reports "showing results
  for …"; supports `year:`, `is:series|film`, `rating>`; empty results → one line + recommendations or
  trending. **Smart groups** (`DiscoverGroup`, shown above the normal results, never AI): a matched person →
  filmography (`person/{id}/combined_credits`: Directing/Writing → director/writer credits with ≥100 votes;
  otherwise main cast roles, no "Self"/talk shows, ≥300 votes), only when no title matches strongly or the
  person is ≥3× as popular (`personShouldLead`); a studio → `discover/*?with_companies=` (exact company name;
  all same-named entries are combined; `STUDIO_ALIASES` for Marvel's split catalogue); a franchise →
  `collection/{id}` only when the *whole* name matches. Groups need ≥3 titles. The pickers are pure and tested.
- Watchlist search (`lib/search.ts`, `SearchBox`): all words must match; accent/case/punctuation-insensitive;
  typo-tolerant (1 edit from 4 letters, 2 from 8; never for numbers); ranked (exact title > prefix
  > word > other fields > notes) unless an explicit sort is chosen; filters `year:2020-2024`,
  `year>2015`, `status:`/`is:watched`, `type:`/`is:series`, `genre:`, `country:`, `section:`,
  `platform:`, `rating>8`, `my>=7`, `is:rated`, `has:notes|link|date|progress`, `"exact phrase"`;
  title highlighting; `/` or ⌘K focuses; no results → offer the same search on Discover.
- Sections: built-in list in `SECTIONS` (utils.ts) incl. **Marvel**; the Discover add dialog preselects Marvel
  for titles whose TMDB production companies start with "Marvel" (`lib/sections.ts`) unless the user picked a
  section; the bulk bar's **Move** changes the section of the selection.
- Duplicates (`lib/duplicates.ts`): strict = same IMDb id / TMDB id+type / normalized title+type
  with compatible years ("Part Two" = "Part 2" = "Part II"). Add form uses `findSimilar` (also
  other type, spacing, typos) and TMDB suggestions; Discover cards show in-list status + Edit.
- Detail drawer (`EntryDrawer`): built around daily edits, all in place: status, **watched on** (year /
  month / day via `WatchDateField`, never in the future; marking watched auto-fills today and pulses the
  card with the `.attention` animation), rating, episode progress, platform chips, notes (save/cancel,
  Esc cancels the editor not the drawer). Below: ratings and where to watch. "Edit details" (AddModal)
  is for rarely-changed facts. Partial dates count in year/month totals but not the daily heatmap or
  streaks; Letterboxd export only gets full dates. Auto-enrichment resolves tmdbId and swaps TMDB
  score for the live IMDb rating.
- Discover paging & freshness (`lib/discoverFeeds.ts`, `useTMDBDiscover`, `LoadMore`): every tab pages (infinite scroll via an
  IntersectionObserver with a visible **Load more** fallback, skeletons, an end-of-list line). `mergePage` de-duplicates by media
  type + id (TMDB lists shift while you scroll), `pullNextPage` fetches on when a page adds nothing new, `canLoadMore` caps at
  `MAX_PAGES` (40; TMDB itself stops at 500). **Trending** = `trending/all/week` pages. **Movies / TV** are `discover/*` (`feedRequest`):
  released/aired up to today, inside an era window, `popularity.desc`, with a vote floor. Eras (chips under the tabs): **New** (films
  ~18 months, series ~30), **Last 5 years**, **All time**. The old `movie/popular` / `tv/popular` lists were mostly old titles
  (TV page 1: 17 of 20 first aired before 2020). **Coming soon** pages by *date*: one 30-day window per page (`fetchComingSoonPage`,
  14 pages), so the list stays in release order as it grows. **For you** is computed once (up to 60) and revealed 18 at a time.
  **Search** pages the plain title matches (`searchDiscoverMore`, up to 5 pages; not after typo recovery). Preference
  `hideListedInDiscover` (in `cinetrack_prefs`, toggle under the tabs) hides titles already in the list; they are otherwise
  marked "In list". Cards load ratings only after 0.5 s in view (`useSeen(500)`), so scrolling fast doesn't spend the ratings quota.
  **Windowed list**: the Movies/TV/Trending/Coming soon/search grid renders only the rows near the screen (`components/ui/VirtualRows`,
  pure helpers in `lib/virtualRows.ts`, `useColumns` mirrors the `grid-cols-2…xl:6` breakpoints). Rows are measured with a
  ResizeObserver and estimated from the average until then; spacers stand in for the rest; a row that changes height above the viewport
  scrolls the page by the difference (`overflow-anchor: none`, so native anchoring doesn't add to it). Measured: Movies at 598 titles
  went from 16,400 DOM nodes / a 95 ms re-render to ~900 nodes / ~10 ms. Trade-off: off-screen cards are not in the DOM, so Tab and
  Ctrl-F don't reach them. The For-you tab and the person/studio groups are short and stay as plain grids.
  Not used on purpose: TMDB's `region` param (no effect without a release type) and `air_date` (mixes in old long-running shows).
- **Top 250** (Discover tab, `lib/topList.ts`, `api/_toplist.ts`): IMDb has no free API, so `/api/toplist` reads a public MDBList list
  that mirrors the chart (`GET api.mdblist.com/lists/<user>/<slug>/items?mediatype=movie`; default `snoak/imdb-top-250-movies`,
  override with the server-only `TOPLIST_IMDB250`, validated as `user/slug`). MDBList returns `rank` in steps of 1000 (`1000`, `2000`, …),
  so `parseTopList` sorts by it and renumbers `1..N`. One request returns the whole list; it is cached a day
  at the CDN and 6 h in memory, never cached on failure, and refused if fewer than 50 films come back (wrong list / outage). The
  client pages it 24 at a time (`topPage`), resolves each title through TMDB (`getDetails`) and **checks TMDB's `external_ids.imdb_id`
  against the list's IMDb id**, falling back to `find/{imdb_id}` when the list's TMDB id is missing, unknown or someone else's
  (the list's `id` field is not documented as a TMDB id, so it is never trusted blindly). Ranks show as the card's `reason` line. It
  spends MDBList quota (~1000/day, shared with ratings): when that is used up the tab shows a specific message and nothing else breaks.
- Discover: trending / for-you / **coming soon** / movies / TV, search or pasted IMDb/TMDB link, add
  dialog (status, optional date, rating, platform pre-filled from your services, section).
  Trending is TMDB attention-based, so unreleased blockbusters appear there; cards show
  "Releases <date>" and the add dialog only allows Plan to Watch for them. Coming soon =
  `discover/movie|tv` by release date + popularity (allowlisted in the proxy).
- For you (`lib/recommend.ts`): up to 8 seeds weighted by rating (10→3 … watched-unrated→1; ≤4 never
  seeds and counts against its genres), TMDB recommendations per seed, score = multi-seed affinity ×
  quality (Bayesian-damped votes) + genre fit + small popularity; drops listed/obscure/poorly reviewed
  titles; no seed fills more than 7 of the list; seeds without a tmdbId get one resolved.
- **AI features**, all through `lib/ai.ts` `runAiTask(task, input)`: **search** (Discover "Ask AI"), **filter** (✨ in the
  watchlist search box: a sentence → the list's own filter syntax, sanitized by token whitelist), **tonight** (pick up to
  3 from the user's own Plan-to-Watch/Watching list; ids are checked against the list), **taste** (Analytics card, from
  aggregate stats), **paste** ("Read with AI" in the paste dialog → candidates with status/rating/date → the normal
  match-and-review step; a year is trusted only when written next to the title in the text, because models guess years).
  Each task is one definition in `api/_aiTasks.ts` (prompt, `validate`, `parse`) used by both paths. Every AI button
  respects the `aiFeatures` preference and runs only on click.
  **Two ways to be served:** *own key* (Settings → AI): the browser calls Groq directly (`api.groq.com` is in the CSP
  `connect-src`; Groq allows CORS), so the key never reaches our server, there is no allowance and no sign-in is needed;
  the key lives in `localStorage` only (never Firestore, never synced, never in exports). *Shared*: `/api/ai` below.
  The model picker lists `usableModels()` of the key's own `/models` (active, text, `json_mode`, no guard/speech models);
  default `openai/gpt-oss-20b`; an own-key request tries the chosen model, then `DEFAULT_MODELS`; a chosen model that
  disappears resets to the default. "Test AI" runs a real `filter` request.
- **AI search** (Discover → "Ask AI"; the task details below): `api/_ai.ts` asks Groq (JSON mode, temperature 0) for a
  plan `{type, genres, years, country, language, people, companies, keywords, minRating, sort, similarTo, summary}`;
  `parsePlan` whitelists/clamps everything. The model **never names titles**: `lib/aiSearch.ts` resolves names to TMDB
  ids (`search/person|company|keyword`) and runs `discover/*` (films/series have different genre ids; series have no
  `with_people` → the person's credits are used; series without a genre like Horror use a keyword stand-in), plus
  `{kind}/{id}/recommendations` for "like X". Chips show the interpretation. Only on click, never while typing.
  Models: `DEFAULT_MODELS` / `GROQ_MODEL` (comma separated) are tried in order; 404/400/503 from one moves to the next
  (Groq retires models: the original default `llama-3.1-8b-instant` vanished). `reasoning_effort: low` is sent only to
  gpt-oss models. The allowance is **read first and charged only after the model answered**, so a failed call costs
  nothing (rules can't allow refunds without letting users refund themselves). Failures log `AI search: <model>
  answered <status>` and return `{error, upstream: status}`.
  Quota: the function writes `users/{uid}/data/aiUsage` **as the user** (their ID token, Firestore REST), so
  Firestore verifies the token and `firestore.rules` enforce +1 per call, today's UTC day only, cap 100 (the function
  stops at `AI_DAILY_LIMIT`, default 20). Cache hits (browser 7 days, server memory) cost nothing. Known limits: a
  user can delete their own counter doc (needed for account deletion) so the quota is a guard, not a vault; App Check
  is compatible: the browser sends its App Check token in `X-Firebase-AppCheck` (`getAppCheckToken()` in `lib/firebase.ts`) and
  `api/_ai.ts` forwards it, unverified and unlogged, to the two Firestore REST calls, so enforcing Cloud Firestore does not break
  the shared key (and a script without a token can't use it). If Firestore ever stops accepting the forwarded token, the fallback is
  the Admin SDK (service account) to verify tokens and own the counter; see TODO.md → App Check.
  Failure of any kind (limit, Groq down, rules not published) leaves the regular search untouched.
- Upcoming: next episodes, premieres, releases, just aired, returning; `.ics` export.
- Adding titles: Discover (+ dialog), Add form with TMDB suggestions, **paste a list** (one title
  per line; `candidatesFromText`), paste an IMDb/TMDB link or a list **anywhere** in the app,
  Android share target and the desktop **bookmarklet** (Settings) — both open `/?url=&title=`,
  handled by `sharedTextFrom` (links, Letterboxd slugs, cleaned page titles).
- Import: CineVisto JSON (merge/replace; legacy CineTrack JSON also supported), Letterboxd ZIP/CSV, IMDb CSV, pasted lists — all go
  through match + review (`ExternalImportDialog`), which flags titles already in the list.
- Export (`lib/exporters.ts`): **JSON backup v2** = `{ app, version: 2, exportedAt, source,
  summary, titles[], data }` — `titles` are readable self-contained records (details + your data,
  ids, links, `publicRating {value, source}`), `data` is the exact state for lossless restore.
  Import prefers `data`, falls back to `titles`, still reads v1 (`data` only). **Spreadsheet CSV**
  (UTF-8 BOM, formula-safe cells) re-imports with status/rating/date/TMDB id intact.
  **Letterboxd CSV** (films only): watched (Rating10, WatchedDate, Review) and watchlist.
  Change the format → bump `EXPORT_VERSION` and keep older versions importable.
- Analytics (`lib/stats.ts`, `ProfilePage`): period picker (all time / year), insights, watched,
  time watched (film vs series), weekly streaks, backlog + time to clear at your pace, monthly
  bars, day heatmap, rating histogram, you vs the crowd (IMDb/TMDB), genres with your avg
  rating, decades, countries, platforms, section completion.
- PWA (`vite-plugin-pwa`, `public/manifest.json`): the service worker exists only in production builds, so test
  with `npm run build && npm run preview`, never `npm run dev`. It precaches the app shell and caches posters
  (CacheFirst, opaque, 150 max), Google Fonts and `/api/tmdb` + `/api/ratings` + `/api/toplist` (NetworkFirst) at runtime. The new
  worker activates immediately (`skipWaiting`); open tabs get a "Reload" nudge (`PwaStatus`) instead of a forced
  reload. A service worker's `fetch()` is governed by CSP `connect-src`, so any origin added to a runtime cache
  must also be in `connect-src` (not only `img-src`/`font-src`). App shortcuts use `/?tab=discover|upcoming`.
  Android share target: `manifest.json` → `?url=` → Discover.

## Conventions

- Treat all external/stored data as untrusted: run it through `normalizeState`; only `safeUrl()`
  values go into `href`/`src`. Never use `dangerouslySetInnerHTML`.
- Auto "watched on" date: only for one-tap status changes (`setStatuses`, progress); forms keep an
  empty date (= unknown).
- Analytics: `track(event, params)` from `lib/analytics.ts`; no titles, notes or links in params.
  **Consent**: in the EU/EEA, UK and Switzerland nothing is collected until the visitor clicks Allow
  (`lib/consent.ts`, `ConsentBanner`); elsewhere it is on with an opt-out. One stored value (`cinevisto_analytics`)
  serves both the banner and Settings → Privacy. Until the region is known, nothing is collected.
- **Sign-in on the iOS home-screen app**: it can't use pop-ups, so it uses `signInWithRedirect`, which keeps its state
  in a hidden iframe on Firebase's `authDomain` (`<project>.firebaseapp.com`). That is a different site from the app, and
  Safari 16.1+ blocks the shared storage, so the result was lost and the user came back signed out with no error. Fix
  (Firebase's "reverse proxy" option): `vercel.json` rewrites `/__/auth/*` to `https://<project>.firebaseapp.com/__/auth/*`
  (a rewrite is a transparent proxy; a redirect would not work) and, when `VITE_FIREBASE_AUTH_PROXY=true`, the **iOS
  home-screen app only** uses the app's own host as `authDomain` (`lib/authDomain.ts`); every other browser keeps the
  default. Needed alongside it: the redirect URI `https://<app domain>/__/auth/handler` in the Google OAuth client; the
  service worker must never answer `/__/*` navigations (`navigateFallbackDenylist`); and the headers are split in
  `vercel.json`: the app keeps `DENY` / `frame-ancestors 'none'` / no nonce, while `/__/auth/*` (Google's own static pages)
  gets `SAMEORIGIN` / `frame-ancestors 'self'` and the helper's fixed nonce (`api/_vercelConfig.test.ts` guards that no
  path matches both rules). `useAuth` marks a started redirect (`cinevisto_signin_pending`) and, if it comes back with no
  result and no user, shows "Sign-in did not finish" instead of failing silently. For a fork: change the rewrite
  destination to your own project's firebaseapp.com, add your redirect URI, then set the flag. `npm run dev|preview`
  mirror the rewrite when `VITE_FIREBASE_AUTH_DOMAIN` is a firebaseapp.com host (Firebase builds the helper URL as
  `https://<authDomain>/…`, so the final hop needs https; test the handler over http by hand).
- Deleting data (Settings → Delete data): delete-all is an ordinary `mutate` (syncs like any edit). Erase /
  account deletion go through `wipeLocalDataAndReload`: it only sets a flag; `applyPendingWipe()` (first line
  of `main.tsx`) removes the `cinevisto_*` (and any legacy `cinetrack_*`) keys on the next load, so late writes from the dying page can't
  bring data back. It keeps `cinevisto_analytics` on purpose (a privacy choice must survive an erase). Account
  deletion order: `confirmRecentSignIn` (Google pop-up) → `eraseCloudData` (halts sync, deletes both Firestore
  docs) → `deleteAccount` (Auth record) → wipe. Never delete the cloud docs without halting sync first, or a
  queued save recreates them.
- Tailwind: never add a colour named `base` (or any size keyword: `sm`, `lg`, …) to `theme.extend.colors`:
  `text-base` would become a text colour and collide with the font size (this made dialog Cancel buttons invisible).
- New third-party origins must be added to the CSP in `vercel.json`.
- Dark only: there is no light theme. Colours come from tokens in `index.css` (`--accent` pink #d43795,
  `--accent-text` for small text on dark, `--accent-gradient`, `--accent-fg` for text on it, `--status-*`, `--viz-*`); use Tailwind `brand`
  (`text-brand`, `bg-brand/10`) or the CSS variables, never hard-coded colours. The open title is highlighted twice: its card/row gets `active` (accent border + glow, `aria-current`) and the drawer has an accent border.
- Hover-only UI must use the `mouse:` variant (and touch alternatives `touch:` / `mouse:hidden`),
  not `sm:` — phones "hover" on tap (custom screens in `tailwind.config.ts`).
- Charts use the `--viz-*` tokens in `index.css` (validated for colour-blind separation and
  contrast in both themes); single series = `--viz-seq`, two series = `--viz-1` / `--viz-2`,
  heatmap = `--viz-heat-1..4`. Labels and values use text colours, never the series colour.
- Stored values that get renamed or removed need a legacy map + migration in `schema.ts` (see
  `LEGACY_PLATFORMS`): `normalizeState` converts on every read and flags the state in
  `migratedStates` so local storage and the cloud copy are rewritten. Never just drop the value.
- Privacy: `PRIVACY.md` must match what the code collects/sends; update it with any new analytics
  event, third-party origin or stored field. Analytics honours the Settings opt-out and DNT/GPC.
- Releases: update `CHANGELOG.md`, bump `package.json`, tag `vX.Y.Z` on `main`, publish a GitHub release with that section.
- Heavy panels (Discover, Upcoming, Settings, Analytics, external import) are `lazy()` in `App.tsx`;
  `main.tsx` wraps the app in `ErrorBoundary`. A list is capped at `MAX_ENTRIES` (1200, `schema.ts`):
  that is what fits in the single Firestore document (1 MB); going beyond needs sharding the list.
- Maintenance: Dependabot opens one grouped monthly PR (majors for React, Tailwind, ESLint and
  TypeScript are held back on purpose); Node is pinned in `.nvmrc` / `engines`.
- Tests live next to the code (`*.test.ts`); pure logic goes in `lib/` so it can be tested.
- Keep CLAUDE.md, README.md and TODO.md in sync with the code.

## Not in scope

Custom auth or servers, image uploads, social features, SSR, paid APIs.
