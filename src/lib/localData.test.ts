import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./analytics', () => ({ clearAnalyticsCookies: vi.fn() }));
vi.mock('./pwa', () => ({ resetOfflineCache: vi.fn(async () => {}) }));

import { applyPendingWipe, LS_STATE_KEY, migrateLegacyStorage } from './localData';

function makeStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
    _map: map,
  };
}

describe('localData migration and wipe', () => {
  const origLS = globalThis.localStorage;
  let store: ReturnType<typeof makeStorage>;

  beforeEach(() => {
    store = makeStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: new Proxy(store, {
        ownKeys: () => [...store._map.keys()],
        getOwnPropertyDescriptor: (_, k) =>
          typeof k === 'string' && store._map.has(k) ? { enumerable: true, configurable: true } : undefined,
      }),
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: origLS, configurable: true });
  });

  it('migrates legacy cinetrack_* keys to cinevisto_* without overwriting existing cinevisto_* keys', () => {
    store.setItem('cinetrack_state_v1', '{"entries":[]}');
    store.setItem('cinetrack_view', '"list"');
    store.setItem('cinevisto_view', '"grid"');
    store.setItem('unrelated_key', 'keep');

    migrateLegacyStorage();

    expect(store.getItem('cinevisto_state_v1')).toBe('{"entries":[]}');
    expect(store.getItem('cinevisto_view')).toBe('"grid"');
    expect(store.getItem('cinetrack_state_v1')).toBeNull();
    expect(store.getItem('cinetrack_view')).toBeNull();
    expect(store.getItem('unrelated_key')).toBe('keep');
  });

  it('applyPendingWipe clears both cinevisto_* and legacy cinetrack_* keys while preserving analytics choice', () => {
    store.setItem('cinevisto_wipe_pending', 'keep-empty-list');
    store.setItem('cinevisto_state_v1', '{"entries":[1]}');
    store.setItem('cinetrack_prefs', '{"cursorGlow":false}');
    store.setItem('cinevisto_analytics', 'off');

    applyPendingWipe();

    expect(store.getItem('cinevisto_analytics')).toBe('off');
    expect(store.getItem('cinetrack_prefs')).toBeNull();
    expect(store.getItem('cinevisto_wipe_pending')).toBeNull();
    expect(JSON.parse(store.getItem(LS_STATE_KEY)!).entries).toEqual([]);
  });
});
