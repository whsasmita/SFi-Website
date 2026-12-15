import { executeApqGraphQL } from '../graphql/apqClient.js';
import {
  GET_STATS_QUERY,
  GET_PROVINCES_QUERY,
  MAP_VIEWPORT_QUERY,
  LOCATION_POPUP_QUERY,
  PROVINCE_EVENTS_CONNECTION_QUERY,
  PROVINCE_EVACUATIONS_QUERY,
  LEGACY_SLIM_DRILLDOWN_QUERY,
  EVENT_DETAIL_BY_ID_QUERY,
  EVENT_TRIPLES_CONNECTION_QUERY,
  SEARCH_CONNECTION_QUERY,
  LEGACY_SEARCH_QUERY,
} from '../graphql/fragments.js';
import { entityStore, queryClient } from './queryClient.js';

let stage2SchemaSupported = true;

function isMissingSchemaFieldError(err) {
  const msg = String(err?.message || '');
  return (
    msg.includes('Cannot query field') ||
    msg.includes('Unknown type "BBoxInput"') ||
    msg.includes('Unknown argument')
  );
}

/**
 * Core GraphQL executor (APQ + HTTP GET + AbortSignal)
 */
export async function executeGraphQL(query, variables = {}, options = {}) {
  return executeApqGraphQL(query, variables, options);
}

/**
 * Level 1a: National Spatial Statistics (Split parallel request, < 0.2 KB)
 */
export async function fetchSpatialStatistics({ signal } = {}) {
  const data = await executeGraphQL(GET_STATS_QUERY, {}, { signal });
  return data.getSpatialStatistics;
}

/**
 * Level 1b: All 77 Provinces Summary Centroids & Counts (< 3.4 KB gzip)
 */
export async function fetchProvinces({ signal } = {}) {
  const data = await executeGraphQL(GET_PROVINCES_QUERY, {}, { signal });
  const list = data.getProvinces || [];
  return list.map((p) => entityStore.normalizeProvince(p));
}

/**
 * Level 1c: Viewport Spatial Summary (`bbox` + `zoom` + server aggregation + delta `updatedSince`)
 * Payload: ~1.0–2.5 KB gzip per pan/zoom!
 */
export async function fetchMapViewport(
  { bbox, zoom = 6, province, layers, limit = 500, updatedSince } = {},
  { signal } = {}
) {
  if (!stage2SchemaSupported) {
    return null;
  }

  try {
    const data = await executeGraphQL(
      MAP_VIEWPORT_QUERY,
      {
        bbox,
        zoom: Math.round(zoom),
        province: province || undefined,
        layers: layers?.length ? layers : undefined,
        limit,
        updatedSince: updatedSince || undefined,
      },
      { signal }
    );
    return data.mapViewport;
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (isMissingSchemaFieldError(err)) {
      stage2SchemaSupported = false;
      return null;
    }
    throw err;
  }
}

/**
 * Level 2: Single Marker Popup Summary (< 0.5 KB gzip, prefetched on hover/touchstart)
 */
export async function fetchLocationPopup(id, role = 'FLOOD', { signal } = {}) {
  if (!id || !stage2SchemaSupported) return null;

  try {
    const data = await executeGraphQL(
      LOCATION_POPUP_QUERY,
      { id: String(id), role: String(role).toUpperCase() },
      { signal }
    );
    if (data.locationPopup) {
      entityStore.upsert('Location', data.locationPopup.id, data.locationPopup);
    }
    return data.locationPopup || null;
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (isMissingSchemaFieldError(err)) {
      stage2SchemaSupported = false;
      return null;
    }
    return null;
  }
}

/**
 * Prefetch marker popup on hover / touchstart (cache-first, zero duplicate fetches)
 */
export function prefetchLocationPopup(id, role = 'FLOOD') {
  if (!id || !stage2SchemaSupported) return;
  const cleanId = String(id);
  queryClient.prefetchQuery({
    queryKey: ['locationPopup', cleanId, role],
    queryFn: ({ signal }) => fetchLocationPopup(cleanId, role, { signal }),
    staleTime: 10 * 60 * 1000,
  });
}

/**
 * Cursor-Paginated Province Events (`first: 20, after: cursor`) + Evacuations
 * Drops `contentSummary` & N+1 over-fetching (~7.4 KB gzip vs. 49.3 KB gzip previously!)
 */
export async function fetchProvinceEventsPage(
  { province, first = 20, after = null, updatedSince = null },
  { signal } = {}
) {
  if (stage2SchemaSupported) {
    try {
      const data = await executeGraphQL(
        PROVINCE_EVENTS_CONNECTION_QUERY,
        {
          province,
          first,
          after: after || undefined,
          updatedSince: updatedSince || undefined,
        },
        { signal }
      );
      const conn = data.eventsConnection;
      const events = (conn?.edges || []).map((e) =>
        entityStore.normalizeEvent(e.node)
      );
      return {
        events,
        pageInfo: conn?.pageInfo || {
          endCursor: null,
          hasNextPage: false,
          totalCount: events.length,
        },
      };
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      if (isMissingSchemaFieldError(err)) {
        stage2SchemaSupported = false;
      } else {
        throw err;
      }
    }
  }

  // Graceful fallback for older schema endpoints (still slim fragment without contentSummary!)
  const offset = after ? parseInt(after, 10) || 0 : 0;
  const fallback = await executeGraphQL(
    LEGACY_SLIM_DRILLDOWN_QUERY,
    { province, limit: first + 1, offset },
    { signal }
  );
  const raw = fallback.getFloodEvents || [];
  const hasNextPage = raw.length > first;
  const slice = (hasNextPage ? raw.slice(0, first) : raw).map((ev) =>
    entityStore.normalizeEvent(ev)
  );

  return {
    events: slice,
    evacuations: fallback.getEvacuationLocations || [],
    pageInfo: {
      endCursor: hasNextPage ? String(offset + first) : null,
      hasNextPage,
      totalCount: offset + raw.length,
    },
  };
}

/**
 * Internal network loader for province drilldown (isolated from `queryClient.fetchQuery`
 * so `prefetchProvinceDrilldown` never deadlocks on a re-entrant TanStack Query key).
 */
async function loadProvinceDrilldownData(
  provinceName,
  { first = 25, after = null, signal } = {}
) {
  if (stage2SchemaSupported) {
    try {
      const [eventsPage, evacData] = await Promise.all([
        fetchProvinceEventsPage(
          { province: provinceName, first, after },
          { signal }
        ),
        executeGraphQL(
          PROVINCE_EVACUATIONS_QUERY,
          { province: provinceName },
          { signal }
        ),
      ]);
      return {
        events: eventsPage?.events || [],
        evacuations: (evacData?.getEvacuationLocations || []).map((loc) =>
          entityStore.upsert('Location', loc.id || loc.uri, loc)
        ),
        pageInfo: eventsPage?.pageInfo || {
          endCursor: null,
          hasNextPage: false,
          totalCount: eventsPage?.events?.length || 0,
        },
      };
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      if (!isMissingSchemaFieldError(err)) throw err;
      stage2SchemaSupported = false;
    }
  }

  const slim = await executeGraphQL(
    LEGACY_SLIM_DRILLDOWN_QUERY,
    { province: provinceName, limit: first, offset: 0 },
    { signal }
  );
  const events = (slim?.getFloodEvents || []).map((ev) =>
    entityStore.normalizeEvent(ev)
  );
  return {
    events,
    evacuations: slim?.getEvacuationLocations || [],
    pageInfo: {
      endCursor: events.length >= first ? String(first) : null,
      hasNextPage: events.length >= first,
      totalCount: events.length,
    },
  };
}

function raceWithAbortAndTimeout(promise, { signal, timeoutMs = 25000 } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const abortErr = new Error('The operation was aborted.');
      abortErr.name = 'AbortError';
      reject(abortErr);
      return;
    }

    let settled = false;
    const cleanup = () => {
      if (timerId !== null) clearTimeout(timerId);
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const abortErr = new Error('The operation was aborted.');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };

    const timerId =
      timeoutMs > 0
        ? setTimeout(() => {
            if (settled) return;
            settled = true;
            cleanup();
            const timeoutErr = new Error(
              `Drilldown request timed out after ${Math.round(timeoutMs / 1000)}s`
            );
            timeoutErr.name = 'TimeoutError';
            reject(timeoutErr);
          }, timeoutMs)
        : null;

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    promise.then(
      (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    );
  });
}

/**
 * Province Drilldown Loader (Parallel split: first page of 25 events + province shelters)
 * Cached persistently in IndexedDB via `queryClient` so repeat province clicks take 0ms!
 */
export async function fetchProvinceDrilldown(
  provinceName,
  { first = 25, after = null, signal, timeoutMs = 25000 } = {}
) {
  const fetchPromise = queryClient.fetchQuery({
    queryKey: ['provinceDrilldown', provinceName, first, after || 'initial'],
    staleTime: 5 * 60 * 1000,
    queryFn: ({ signal: rqSignal }) =>
      loadProvinceDrilldownData(provinceName, {
        first,
        after,
        signal: rqSignal,
      }),
  });

  return raceWithAbortAndTimeout(fetchPromise, { signal, timeoutMs });
}

/**
 * Prefetch province drilldown on province badge hover / touchstart
 * Uses `loadProvinceDrilldownData` directly to avoid TanStack Query re-entrant key deadlock.
 */
export function prefetchProvinceDrilldown(provinceName) {
  if (!provinceName) return;
  queryClient.prefetchQuery({
    queryKey: ['provinceDrilldown', provinceName, 25, 'initial'],
    queryFn: ({ signal }) =>
      loadProvinceDrilldownData(provinceName, { first: 25, signal }),
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Level 3a: Fetch Visual Subgraph ONLY when KGDetailPanel opens
 */
export async function fetchVisualGraph(
  { eventId, province, limit = 50 },
  { signal } = {}
) {
  const query = /* GraphQL */ `
    query GetVisualGraph($eventId: Int, $province: String, $limit: Int) {
      getVisualGraph(eventId: $eventId, province: $province, limit: $limit) {
        nodes {
          id
          label
          type
          adminLevel
        }
        edges {
          source
          target
          label
        }
      }
    }
  `;
  const data = await executeGraphQL(query, { eventId, province, limit }, { signal });
  return data.getVisualGraph || { nodes: [], edges: [] };
}

/**
 * Level 3b: Cursor-Paginated RDF Triples & On-Demand Turtle ONLY when Triples/Turtle tab opens
 */
export async function fetchEventTriplesConnection(
  { articleId, first = 50, after = null, includeTurtle = false },
  { signal } = {}
) {
  if (!articleId || !stage2SchemaSupported) return null;
  try {
    const data = await executeGraphQL(
      EVENT_TRIPLES_CONNECTION_QUERY,
      {
        articleId: Number(articleId),
        first,
        after: after || undefined,
        includeTurtle,
      },
      { signal }
    );
    return data.eventTriplesConnection || null;
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (isMissingSchemaFieldError(err)) {
      stage2SchemaSupported = false;
    }
    return null;
  }
}

/**
 * Fetch single FloodEvent by Article ID (checks NormalizedEntityStore first!)
 */
export async function fetchFloodEventById(id, { signal } = {}) {
  const numId = parseInt(id, 10);
  const cached = entityStore.get('FloodEvent', numId);
  if (cached && Array.isArray(cached.floodLocations)) {
    return cached;
  }

  const data = await executeGraphQL(
    EVENT_DETAIL_BY_ID_QUERY,
    { id: numId },
    { signal }
  );
  return data.getFloodEventById
    ? entityStore.normalizeEvent(data.getFloodEventById)
    : null;
}

/**
 * Cursor-Paginated Semantic Search (`first` + `after` + `AbortSignal`)
 */
export async function searchKnowledgeGraph(
  keyword,
  limit = 15,
  { after = null, signal } = {}
) {
  if (stage2SchemaSupported) {
    try {
      const data = await executeGraphQL(
        SEARCH_CONNECTION_QUERY,
        { keyword, first: limit, after: after || undefined },
        { signal }
      );
      const conn = data.searchConnection;
      if (conn) {
        const items = (conn.edges || []).map((e) => e.node);
        items._pageInfo = conn.pageInfo;
        return items;
      }
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      if (isMissingSchemaFieldError(err)) {
        stage2SchemaSupported = false;
      } else {
        throw err;
      }
    }
  }

  const data = await executeGraphQL(
    LEGACY_SEARCH_QUERY,
    { keyword, limit },
    { signal }
  );
  return data.searchKnowledgeGraph || [];
}

/**
 * Fetch total flood events count with optional filters (DataExportModal)
 */
export async function fetchFloodEventsCount(
  { province, startDate, endDate, impactType } = {},
  { signal } = {}
) {
  const query = /* GraphQL */ `
    query GetEventsCount(
      $province: String
      $startDate: String
      $endDate: String
      $impactType: String
    ) {
      getFloodEventsCount(
        province: $province
        startDate: $startDate
        endDate: $endDate
        impactType: $impactType
      )
    }
  `;
  const data = await executeGraphQL(
    query,
    {
      province: province && province !== 'ALL' ? province : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      impactType: impactType && impactType !== 'ALL' ? impactType : undefined,
    },
    { signal }
  );
  return data.getFloodEventsCount || 0;
}

/**
 * Fetch flood events dataset for research export (Lazy DataExportModal ONLY)
 */
export async function fetchExportFloodEvents(
  { province, startDate, endDate, impactType, limit = 100, offset = 0 } = {},
  { signal } = {}
) {
  const query = /* GraphQL */ `
    query GetExportEvents(
      $province: String
      $startDate: String
      $endDate: String
      $impactType: String
      $limit: Int
      $offset: Int
    ) {
      getFloodEvents(
        province: $province
        startDate: $startDate
        endDate: $endDate
        impactType: $impactType
        limit: $limit
        offset: $offset
      ) {
        id
        uri
        articleId
        title
        titleEn
        titleTh
        publishDate
        url
        floodLocations {
          id
          uri
          nameEn
          nameTh
          adminLevel
          category
          lat
          lng
          formattedAddress
        }
        evacuationLocations {
          id
          uri
          nameEn
          nameTh
          adminLevel
          category
          lat
          lng
          formattedAddress
        }
        impacts {
          id
          uri
          impactType
          rawExpression
          quantityValue
          unit
        }
        times {
          id
          uri
          timeExpression
          calendarSystem
        }
      }
    }
  `;
  const data = await executeGraphQL(
    query,
    {
      province: province && province !== 'ALL' ? province : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      impactType: impactType && impactType !== 'ALL' ? impactType : undefined,
      limit,
      offset,
    },
    { signal }
  );
  return data.getFloodEvents || [];
}

/**
 * Execute raw SPARQL query against GraphDB (POST only — never cached publicly)
 */
export async function executeCustomSparql(sparql, { signal } = {}) {
  const query = /* GraphQL */ `
    query ExecuteSPARQL($sparql: String!) {
      executeCustomSparql(sparql: $sparql) {
        query
        executionTimeMs
        totalResults
        headers
        rows
      }
    }
  `;
  const data = await executeGraphQL(
    query,
    { sparql },
    { signal, preferGet: false }
  );
  return data.executeCustomSparql;
}
