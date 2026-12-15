import { API_CONFIG } from '../config/api.js';

const sha256Memo = new Map();
let gatewaySupportsGetApq = true;
const DEFAULT_REQUEST_TIMEOUT_MS = 20000;

function extractOperationName(query) {
  const match = query.match(/\b(?:query|mutation)\s+([A-Za-z0-9_]+)/);
  return match ? match[1] : 'AnonymousSifiQuery';
}

function isPersistedQueryNotFound(json) {
  return Boolean(
    json?.errors?.some(
      (e) =>
        e?.message === 'PersistedQueryNotFound' ||
        e?.extensions?.code === 'PERSISTED_QUERY_NOT_FOUND'
    )
  );
}

/**
 * Combines an optional caller AbortSignal with a hard timeout AbortController
 * so no GraphQL HTTP request can ever hang indefinitely.
 */
function createTimedSignal(externalSignal, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timerId =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timerId !== null) clearTimeout(timerId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

async function computeSha256Hex(text) {
  if (sha256Memo.has(text)) return sha256Memo.get(text);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    sha256Memo.set(text, hex);
    return hex;
  }

  return null;
}

async function executePost(query, variables, operationName, signal, extensions) {
  const bodyObj = { query, variables, operationName };
  if (extensions) bodyObj.extensions = extensions;

  const res = await fetch(API_CONFIG.GRAPHQL_URL, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-apollo-operation-name': operationName,
      'apollo-require-preflight': 'true',
    },
    body: JSON.stringify(bodyObj),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok && !json?.errors?.length) {
    throw new Error(`HTTP Error ${res.status}: ${res.statusText}`);
  }
  return json || {};
}

/**
 * Execute GraphQL with Automatic Persisted Queries (APQ) + HTTP GET for CDN/Browser/SW Caching
 * - Sends compact SHA-256 hash via GET first (< 250B URL).
 * - Automatically registers full query on `PersistedQueryNotFound` with clean POST fallback.
 * - Falls back cleanly to POST if gateway has GET/APQ disabled or query is dynamic/large (`executeCustomSparql`).
 * - Honors `AbortController` `signal` and enforces a hard timeout so UI never hangs indefinitely.
 */
export async function executeApqGraphQL(
  query,
  variables = {},
  { signal, preferGet = true, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS } = {}
) {
  const trimmedQuery = query.trim();
  const operationName = extractOperationName(trimmedQuery);
  const isRawSparql = operationName === 'ExecuteSPARQL';
  const timed = createTimedSignal(signal, timeoutMs);

  const apqGetHeaders = {
    'x-apollo-operation-name': operationName,
    'apollo-require-preflight': 'true',
  };

  try {
    if (!preferGet || isRawSparql || !gatewaySupportsGetApq) {
      const json = await executePost(
        trimmedQuery,
        variables,
        operationName,
        timed.signal
      );
      if (json.errors?.length) {
        const err = new Error(json.errors[0].message);
        err.graphqlErrors = json.errors;
        throw err;
      }
      return json.data;
    }

    const sha256Hash = await computeSha256Hex(trimmedQuery);
    if (!sha256Hash) {
      const json = await executePost(
        trimmedQuery,
        variables,
        operationName,
        timed.signal
      );
      if (json.errors?.length) {
        const err = new Error(json.errors[0].message);
        err.graphqlErrors = json.errors;
        throw err;
      }
      return json.data;
    }

    const extensions = {
      persistedQuery: {
        version: 1,
        sha256Hash,
      },
    };

    const baseParams = new URLSearchParams({
      operationName,
      variables: JSON.stringify(variables || {}),
      extensions: JSON.stringify(extensions),
    });

    // Step 1: Compact APQ GET (Hash only — zero query text over the wire!)
    const hashOnlyUrl = `${API_CONFIG.GRAPHQL_URL}?${baseParams.toString()}`;
    const res = await fetch(hashOnlyUrl, {
      method: 'GET',
      signal: timed.signal,
      headers: apqGetHeaders,
    });

    let json = await res.json().catch(() => null);
    const apqMissOnStep1 = isPersistedQueryNotFound(json);

    if ((res.status === 400 || res.status === 405) && !apqMissOnStep1) {
      // Gateway without CSRF GET header whitelist -> fallback to POST cleanly
      gatewaySupportsGetApq = false;
      const postJson = await executePost(
        trimmedQuery,
        variables,
        operationName,
        timed.signal
      );
      if (postJson.errors?.length) {
        const err = new Error(postJson.errors[0].message);
        err.graphqlErrors = postJson.errors;
        throw err;
      }
      return postJson.data;
    }

    if (!res.ok && !apqMissOnStep1 && !json?.errors?.length) {
      throw new Error(`HTTP Error ${res.status}: ${res.statusText}`);
    }

    json = json || {};

    // Step 2: APQ Cache Miss -> Register query + hash via GET (or POST if URL > 1950 chars)
    if (apqMissOnStep1) {
      const fullParams = new URLSearchParams(baseParams);
      fullParams.set('query', trimmedQuery);
      const registerUrl = `${API_CONFIG.GRAPHQL_URL}?${fullParams.toString()}`;

      if (registerUrl.length <= 1950) {
        const regRes = await fetch(registerUrl, {
          method: 'GET',
          signal: timed.signal,
          headers: apqGetHeaders,
        });
        const regJson = await regRes.json().catch(() => null);
        // If GET registration still hits a cached PersistedQueryNotFound or HTTP error, fall back to POST
        if (!regRes.ok || isPersistedQueryNotFound(regJson)) {
          json = await executePost(
            trimmedQuery,
            variables,
            operationName,
            timed.signal,
            extensions
          );
        } else {
          json = regJson || {};
        }
      } else {
        json = await executePost(
          trimmedQuery,
          variables,
          operationName,
          timed.signal,
          extensions
        );
      }
    }

    if (json.errors?.length) {
      const err = new Error(json.errors[0].message);
      err.graphqlErrors = json.errors;
      throw err;
    }

    return json.data;
  } catch (err) {
    if (timed.didTimeout()) {
      const timeoutErr = new Error(
        `GraphQL request "${operationName}" timed out after ${Math.round(
          timeoutMs / 1000
        )}s`
      );
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    if (err?.name === 'AbortError') throw err;
    throw err;
  } finally {
    timed.cleanup();
  }
}
