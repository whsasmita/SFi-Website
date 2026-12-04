/**
 * Co-located GraphQL Fragments per Component & 3-Level Query Hierarchy
 * Eliminates over-fetching (`contentSummary`, unused URIs, triples before detail opens).
 */

// 1. Level 1 — MapSummary Fragment (id, lat, lng, type, count, label ONLY)
export const MAP_SUMMARY_ITEM_FRAGMENT = /* GraphQL */ `
  fragment MapSummaryItemFields on MapSummaryItem {
    id
    lat
    lng
    type
    count
    label
  }
`;

export const PROVINCE_SUMMARY_FRAGMENT = /* GraphQL */ `
  fragment ProvinceSummaryFields on Province {
    id
    nameEn
    nameTh
    lat
    lng
    eventCount
  }
`;

// 2. Shared Atomic Entity Fragments
export const LOCATION_CORE_FRAGMENT = /* GraphQL */ `
  fragment LocationCoreFields on Location {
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
`;

export const IMPACT_CHIP_FRAGMENT = /* GraphQL */ `
  fragment ImpactChipFields on Impact {
    id
    impactType
    rawExpression
    quantityValue
    unit
    scope
    locationId
    locationName
  }
`;

export const TIME_CHIP_FRAGMENT = /* GraphQL */ `
  fragment TimeChipFields on TimeEntity {
    id
    timeExpression
    calendarSystem
  }
`;

// 3. Level 2 — LocationPopup Fragment (< 1 KB payload on marker click/hover prefetch)
export const LOCATION_POPUP_FRAGMENT = /* GraphQL */ `
  fragment LocationPopupFields on LocationPopupSummary {
    id
    uri
    nameEn
    nameTh
    role
    adminLevel
    category
    lat
    lng
    formattedAddress
    reportCount
    latestReport {
      articleId
      titleEn
      publishDate
      times {
        id
        timeExpression
        calendarSystem
      }
      primaryImpact {
        impactType
        rawExpression
        quantityValue
        unit
      }
    }
  }
`;

// 4. Event Card Fragment (For ProvinceDetailCard & Popup Detail — NO contentSummary!)
export const EVENT_CARD_FRAGMENT = /* GraphQL */ `
  fragment EventCardFields on FloodEvent {
    articleId
    titleEn
    title
    titleTh
    publishDate
    url
    floodLocations {
      ...LocationCoreFields
    }
    evacuationLocations {
      ...LocationCoreFields
    }
    impacts {
      ...ImpactChipFields
    }
    times {
      ...TimeChipFields
    }
  }
  ${LOCATION_CORE_FRAGMENT}
  ${IMPACT_CHIP_FRAGMENT}
  ${TIME_CHIP_FRAGMENT}
`;

// 5. Level 3 — RDF Triple Row Fragment (Fetched ONLY when KGDetailPanel opens)
export const TRIPLE_ITEM_FRAGMENT = /* GraphQL */ `
  fragment TripleItemFields on RdfTriple {
    subject
    predicate
    object
    category
  }
`;

export const SEARCH_RESULT_FRAGMENT = /* GraphQL */ `
  fragment SearchResultFields on SearchResult {
    id
    uri
    nameEn
    nameTh
    type
    provinceName
    lat
    lng
    formattedAddress
  }
`;

// ============================================================================
// Operations (Named for Automatic Persisted Queries + CDN GET Caching)
// ============================================================================

export const GET_STATS_QUERY = /* GraphQL */ `
  query GetStats {
    getSpatialStatistics {
      totalProvinces
      totalEvents
      totalFloodLocations
      totalEvacuationLocations
      totalImpactRecords
    }
  }
`;

export const GET_PROVINCES_QUERY = /* GraphQL */ `
  query GetProvincesList {
    getProvinces {
      ...ProvinceSummaryFields
    }
  }
  ${PROVINCE_SUMMARY_FRAGMENT}
`;

export const MAP_VIEWPORT_QUERY = /* GraphQL */ `
  query MapSummary(
    $bbox: BBoxInput
    $zoom: Int
    $province: String
    $layers: [String]
    $limit: Int
    $updatedSince: String
  ) {
    mapViewport(
      bbox: $bbox
      zoom: $zoom
      province: $province
      layers: $layers
      limit: $limit
      updatedSince: $updatedSince
    ) {
      notModified
      serverTimestamp
      totalInViewport
      items {
        ...MapSummaryItemFields
      }
    }
  }
  ${MAP_SUMMARY_ITEM_FRAGMENT}
`;

export const LOCATION_POPUP_QUERY = /* GraphQL */ `
  query LocationPopup($id: ID!, $role: String) {
    locationPopup(id: $id, role: $role) {
      ...LocationPopupFields
    }
  }
  ${LOCATION_POPUP_FRAGMENT}
`;

export const PROVINCE_EVENTS_CONNECTION_QUERY = /* GraphQL */ `
  query ProvinceEventsPage(
    $province: String
    $first: Int
    $after: String
    $updatedSince: String
  ) {
    eventsConnection(
      province: $province
      first: $first
      after: $after
      updatedSince: $updatedSince
    ) {
      pageInfo {
        endCursor
        hasNextPage
        totalCount
      }
      edges {
        cursor
        node {
          ...EventCardFields
        }
      }
    }
  }
  ${EVENT_CARD_FRAGMENT}
`;

export const PROVINCE_EVACUATIONS_QUERY = /* GraphQL */ `
  query ProvinceEvacuations($province: String) {
    getEvacuationLocations(province: $province) {
      ...LocationCoreFields
    }
  }
  ${LOCATION_CORE_FRAGMENT}
`;

// Fallback slim drilldown if connecting to a pre-Stage-2 gateway instance (still drops contentSummary & bounds limit)
export const LEGACY_SLIM_DRILLDOWN_QUERY = /* GraphQL */ `
  query GetProvinceDrilldownSlim($province: String!, $limit: Int, $offset: Int) {
    getFloodEvents(province: $province, limit: $limit, offset: $offset) {
      ...EventCardFields
    }
    getEvacuationLocations(province: $province) {
      ...LocationCoreFields
    }
  }
  ${EVENT_CARD_FRAGMENT}
`;

export const EVENT_DETAIL_BY_ID_QUERY = /* GraphQL */ `
  query GetEventById($id: Int!) {
    getFloodEventById(id: $id) {
      ...EventCardFields
    }
  }
  ${EVENT_CARD_FRAGMENT}
`;

export const EVENT_TRIPLES_CONNECTION_QUERY = /* GraphQL */ `
  query EventTriples(
    $articleId: Int!
    $first: Int
    $after: String
    $includeTurtle: Boolean
  ) {
    eventTriplesConnection(
      articleId: $articleId
      first: $first
      after: $after
      includeTurtle: $includeTurtle
    ) {
      pageInfo {
        endCursor
        hasNextPage
        totalCount
      }
      edges {
        cursor
        node {
          ...TripleItemFields
        }
      }
      turtle
    }
  }
  ${TRIPLE_ITEM_FRAGMENT}
`;

export const SEARCH_CONNECTION_QUERY = /* GraphQL */ `
  query SearchConnection($keyword: String!, $first: Int, $after: String) {
    searchConnection(keyword: $keyword, first: $first, after: $after) {
      pageInfo {
        endCursor
        hasNextPage
        totalCount
      }
      edges {
        cursor
        node {
          ...SearchResultFields
        }
      }
    }
  }
  ${SEARCH_RESULT_FRAGMENT}
`;

export const LEGACY_SEARCH_QUERY = /* GraphQL */ `
  query SearchKG($keyword: String!, $limit: Int) {
    searchKnowledgeGraph(keyword: $keyword, limit: $limit) {
      ...SearchResultFields
    }
  }
  ${SEARCH_RESULT_FRAGMENT}
`;
