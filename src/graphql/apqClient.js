import { API_CONFIG } from '../config/api.js';

const sha256Memo = new Map();
let gatewaySupportsGetApq = true;

function extractOperationName(query) {
  const match = query.match(/\b(?:query|mutation)\s+([A-Za-z0-9_]+)/);
  return match ? match[1] : 'AnonymousSifiQuery';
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
 * - Automatically registers full query on `PersistedQueryNotFound`.
 * - Falls back cleanly to POST if gateway has GET/APQ disabled or query is dynamic/large (`executeCustomSparql`).
 * - Honors `AbortController` `signal` to cancel stale viewport requests immediately.
 */
export async function executeApqGraphQL(
  query,
  variables = {},
  { signal, preferGet = true } = {}
) {
  const trimmedQuery = query.trim();
  const operationName = extractOperationName(trimmedQuery);
  const isRawSparql = operationName === 'ExecuteSPARQL';

  if (!preferGet || isRawSparql || !gatewaySupportsGetApq) {
    const json = await executePost(trimmedQuery, variables, operationName, signal);
    if (json.errors?.length) {
      const err = new Error(json.errors[0].message);
      err.graphqlErrors = json.errors;
      throw err;
    }
    return json.data;
  }

  const sha256Hash = await computeSha256Hex(trimmedQuery);
  if (!sha256Hash) {
    const json = await executePost(trimmedQuery, variables, operationName, signal);
    if (json.errors?.length) throw new Error(json.errors[0].message);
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

  try {
    // Step 1: Compact APQ GET (Hash only — zero query text over the wire!)
    const hashOnlyUrl = `${API_CONFIG.GRAPHQL_URL}?${baseParams.toString()}`;
    const res = await fetch(hashOnlyUrl, {
      method: 'GET',
      signal,
      headers: {
        'x-apollo-operation-name': operationName,
      },
    });

    if (res.status === 400 || res.status === 405) {
      // Pre-Stage-2 gateway without CSRF GET header whitelist -> fallback to POST cleanly
      gatewaySupportsGetApq = false;
      const postJson = await executePost(
        trimmedQuery,
        variables,
        operationName,
        signal
      );
      if (postJson.errors?.length) {
        const err = new Error(postJson.errors[0].message);
        err.graphqlErrors = postJson.errors;
        throw err;
      }
      return postJson.data;
    }

    if (!res.ok) {
      throw new Error(`HTTP Error ${res.status}: ${res.statusText}`);
    }

    let json = await res.json();

    // Step 2: APQ Cache Miss -> Register query + hash via GET (or POST if URL > 1900 chars)
    const isApqMiss = json.errors?.some(
      (e) =>
        e.message === 'PersistedQueryNotFound' ||
        e.extensions?.code === 'PERSISTED_QUERY_NOT_FOUND'
    );

    if (isApqMiss) {
      const fullParams = new URLSearchParams(baseParams);
      fullParams.set('query', trimmedQuery);
      const registerUrl = `${API_CONFIG.GRAPHQL_URL}?${fullParams.toString()}`;

      if (registerUrl.length <= 1950) {
        const regRes = await fetch(registerUrl, {
          method: 'GET',
          signal,
          headers: { 'x-apollo-operation-name': operationName },
        });
        const regJson = await regRes.json().catch(() => null);
        if (!regRes.ok && !regJson?.errors?.length) {
          throw new Error(`HTTP Error ${regRes.status}: ${regRes.statusText}`);
        }
        json = regJson || {};
      } else {
        json = await executePost(
          trimmedQuery,
          variables,
          operationName,
          signal,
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
    if (err?.name === 'AbortError') throw err;
    throw err;
  }
}
