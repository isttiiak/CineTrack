import { useCallback } from 'react';
import { useLocalStorage } from './useLocalStorage';
import type { Era } from '@/lib/discoverFeeds';

/** Per-device display preferences (not synced — a phone and a laptop may want different layouts). */
export interface Preferences {
  groupBySection: boolean;    // show section headers/dividers on the watchlist
  showSectionTag: boolean;    // small section tag on each card/row
  showCardDetails: boolean;   // runtime + notes indicators on cards/rows
  cursorGlow: boolean;        // mouse spotlight background effect
  region: string;             // ISO country for "where to watch"; '' = from the browser locale
  myServices: string[];       // streaming platforms the user has (highlighted, used to pre-fill Platform)
  aiFeatures: boolean;        // show the AI buttons (Ask AI, Tonight, taste summary, read with AI)
  hideListedInDiscover: boolean;   // leave titles already in the list out of the Discover feeds
  discoverMovieEra: Era;      // remembered era chip on Discover → Movies
  discoverTvEra: Era;         // remembered era chip on Discover → TV Shows
}

export const DEFAULT_PREFERENCES: Preferences = {
  groupBySection: false,
  showSectionTag: true,
  showCardDetails: true,
  cursorGlow: true,
  region: '',
  myServices: [],
  aiFeatures: true,
  hideListedInDiscover: false,
  discoverMovieEra: 'recent',
  discoverTvEra: 'recent',
};

export function usePreferences() {
  const [stored, setStored] = useLocalStorage<Partial<Preferences>>('cinetrack_prefs', {});
  // Merge with defaults so preferences added in later versions get sensible values.
  const prefs: Preferences = { ...DEFAULT_PREFERENCES, ...(stored && typeof stored === 'object' ? stored : {}) };

  const setPref = useCallback(<K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setStored((prev) => ({ ...(prev && typeof prev === 'object' ? prev : {}), [key]: value }));
  }, [setStored]);

  /** Back to the defaults (Settings → Display → Reset). */
  const resetPrefs = useCallback(() => setStored({}), [setStored]);

  return { prefs, setPref, resetPrefs };
}
