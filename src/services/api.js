import { API_CONFIG } from '../config/constants.js';

/**
 * Helper to execute GraphQL queries against SFi-graphql-service
 */
export async function executeGraphQL(query, variables = {}) {
  const response = await fetch(API_CONFIG.GRAPHQL_URI, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    throw new Error(`HTTP Error ${response.status}: ${response.statusText}`);
  }

  const json = await response.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(json.errors[0].message);
  }
  return json.data;
}

/**
 * Fetch overall knowledge graph spatial statistics
 */
export async function fetchSpatialStatistics() {
  const query = `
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
  const data = await executeGraphQL(query);
  return data.getSpatialStatistics;
}

/**
 * Fetch all 77 provinces with coordinates & aggregated disaster event counts
 */
export async function fetchProvinces() {
  const query = `
    query GetProvincesList {
      getProvinces {
        id
        nameEn
        nameTh
        lat
        lng
        eventCount
      }
    }
  `;
  const data = await executeGraphQL(query);
  return data.getProvinces;
}

/**
 * Fetch sub-locations (flood hazard points, evacuation shelters, and quantified impacts) for a specific province
 */
export async function fetchProvinceDrilldown(provinceName) {
  const query = `
    query GetProvinceDrilldown($province: String!) {
      getFloodEvents(province: $province, limit: 100) {
        articleId
        titleEn
        title
        titleTh
        publishDate
        url
        contentSummary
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
          impactType
          rawExpression
          quantityValue
          unit
          scope
          locationId
          locationName
        }
        times {
          id
          timeExpression
          calendarSystem
        }
      }
      getEvacuationLocations(province: $province) {
        id
        nameEn
        nameTh
        adminLevel
        category
        lat
        lng
        formattedAddress
      }
    }
  `;
  const data = await executeGraphQL(query, { province: provinceName });
  return {
    events: data.getFloodEvents || [],
    evacuations: data.getEvacuationLocations || [],
  };
}

/**
 * Fetch visual network graph structure (Nodes & Edges) for an event or province
 */
export async function fetchVisualGraph({ eventId, province, limit = 100 }) {
  const query = `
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
  const data = await executeGraphQL(query, { eventId, province, limit });
  return data.getVisualGraph || { nodes: [], edges: [] };
}

/**
 * Fetch single disaster event details by Article ID
 */
export async function fetchFloodEventById(id) {
  const query = `
    query GetEventById($id: Int!) {
      getFloodEventById(id: $id) {
        articleId
        title
        titleEn
        titleTh
        publishDate
        url
        contentSummary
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
          impactType
          rawExpression
          quantityValue
          unit
          scope
          locationId
          locationName
        }
        times {
          id
          timeExpression
          calendarSystem
        }
      }
    }
  `;
  const data = await executeGraphQL(query, { id: parseInt(id, 10) });
  return data.getFloodEventById;
}

/**
 * Semantic Keyword Search across Knowledge Graph (Provinces, Flood Sites, Evac Hubs)
 */
export async function searchKnowledgeGraph(keyword, limit = 15) {
  const query = `
    query SearchKG($keyword: String!, $limit: Int) {
      searchKnowledgeGraph(keyword: $keyword, limit: $limit) {
        id
        uri
        nameEn
        nameTh
        type
        provinceName
        lat
        lng
        formattedAddress
        sparqlQuery
      }
    }
  `;
  const data = await executeGraphQL(query, { keyword, limit });
  return data.searchKnowledgeGraph || [];
}

/**
 * Fetch total flood events count with optional filters
 */
export async function fetchFloodEventsCount({ province, startDate, endDate, impactType } = {}) {
  const query = `
    query GetEventsCount($province: String, $startDate: String, $endDate: String, $impactType: String) {
      getFloodEventsCount(
        province: $province
        startDate: $startDate
        endDate: $endDate
        impactType: $impactType
      )
    }
  `;
  const data = await executeGraphQL(query, {
    province: province && province !== 'ALL' ? province : undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    impactType: impactType && impactType !== 'ALL' ? impactType : undefined,
  });
  return data.getFloodEventsCount || 0;
}

/**
 * Fetch flood events dataset for export & preview with full entity relations
 */
export async function fetchExportFloodEvents({
  province,
  startDate,
  endDate,
  impactType,
  limit = 100,
  offset = 0,
} = {}) {
  const query = `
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
        contentSummary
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
  const data = await executeGraphQL(query, {
    province: province && province !== 'ALL' ? province : undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    impactType: impactType && impactType !== 'ALL' ? impactType : undefined,
    limit,
    offset,
  });
  return data.getFloodEvents || [];
}

/**
 * Execute raw SPARQL query against GraphDB
 */
export async function executeCustomSparql(sparql) {
  const query = `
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
  const data = await executeGraphQL(query, { sparql });
  return data.executeCustomSparql;
}

