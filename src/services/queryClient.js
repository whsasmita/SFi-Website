import { QueryClient } from '@tanstack/react-query';
import { get, set, del } from 'idb-keyval';

const IDB_CACHE_KEY = 'sifi-rq-cache-v2';

/**
 * Normalized Entity Store (Keyed by `Type:id`)
 * Ensures `Province`, `Location`, and `FloodEvent` entities fetched from any query
 * (`getProvinces`, `mapViewport`, `locationPopup`, `eventsConnection`) merge into a single
 * canonical reference without duplication.
 */
class NormalizedEntityStore {
  constructor() {
    this.entities = new Map();
  }

  upsert(type, id, partial) {
    if (!id || !partial) return partial;
    const key = `${type}:${id}`;
    const prev = this.entities.get(key);
    const merged = prev ? { ...prev, ...partial } : { ...partial };
    this.entities.set(key, merged);
    return merged;
  }

  get(type, id) {
    if (!id) return null;
    return this.entities.get(`${type}:${id}`) || null;
  }

  normalizeEvent(ev) {
    if (!ev || ev.articleId == null) return ev;
    const floodLocations = (ev.floodLocations || []).map((loc) =>
      this.upsert('Location', loc.id || loc.uri, loc)
    );
    const evacuationLocations = (ev.evacuationLocations || []).map((loc) =>
      this.upsert('Location', loc.id || loc.uri, loc)
    );
    return this.upsert('FloodEvent', ev.articleId, {
      ...ev,
      floodLocations,
      evacuationLocations,
    });
  }

  normalizeProvince(prov) {
    if (!prov) return prov;
    return this.upsert('Province', prov.id || prov.nameEn, prov);
  }
}

export const entityStore = new NormalizedEntityStore();

/**
 * Global TanStack QueryClient (`cache-first`: 5 min staleTime, 24h garbage collection)
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes cache-first (zero redundant network calls)
      gcTime: 24 * 60 * 60 * 1000, // 24 hours retained in memory & IndexedDB
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});

/**
 * Persistent IndexedDB Cache Persister (`idb-keyval`)
 * Reopening a previously visited province or event loads instantaneously from IndexedDB.
 */
let persistTimer = null;

export const idbPersister = {
  persistClient: async (client) => {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(async () => {
      try {
        await set(IDB_CACHE_KEY, client);
      } catch {
        // Ignore quota / private-browsing IndexedDB restrictions
      }
    }, 1200);
  },
  restoreClient: async () => {
    try {
      return await get(IDB_CACHE_KEY);
    } catch {
      return undefined;
    }
  },
  removeClient: async () => {
    try {
      await del(IDB_CACHE_KEY);
    } catch {
      // Ignore
    }
  },
};
