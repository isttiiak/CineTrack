import type { MovieEntry } from '../types';
import { normalize } from './search';

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  keywords?: string;
  shortcut?: string;
}

/** Filters palette commands by multi-word, accent/case-insensitive match on label, group and keywords. */
export function filterCommands<T extends PaletteCommand>(commands: T[], query: string): T[] {
  const words = normalize(query).split(' ').filter(Boolean);
  if (words.length === 0) return commands;
  return commands.filter((cmd) => {
    const hay = normalize(`${cmd.label} ${cmd.group} ${cmd.keywords ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}

/** Fast title matcher for jumping straight to a watchlist entry from the command palette. */
export function matchEntriesForPalette(entries: MovieEntry[], query: string, limit = 6): MovieEntry[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  const words = q.split(' ').filter(Boolean);
  const scored: { entry: MovieEntry; score: number }[] = [];
  for (const entry of entries) {
    const title = normalize(entry.title);
    const hay = `${title} ${entry.year} ${normalize(entry.genre)} ${normalize(entry.section)}`;
    if (!words.every((w) => hay.includes(w))) continue;
    const score = title === q ? 100 : title.startsWith(q) ? 60 : title.includes(q) ? 30 : 10;
    scored.push({ entry, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry);
}
