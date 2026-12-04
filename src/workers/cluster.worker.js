import Supercluster from 'supercluster';

let clusterIndex = null;
let currentRadius = 56;

function buildClusterOutput(bbox, zoom, limit = 500) {
  if (!clusterIndex || !bbox) {
    return { items: [], totalVisible: 0 };
  }

  const z = Math.max(0, Math.min(18, Math.floor(Number(zoom) || 6)));
  const raw = clusterIndex.getClusters(
    [
      Number(bbox.west ?? -180),
      Number(bbox.south ?? -85),
      Number(bbox.east ?? 180),
      Number(bbox.north ?? 85),
    ],
    z
  );

  const mapped = raw.map((feat) => {
    const [lng, lat] = feat.geometry.coordinates;
    const props = feat.properties || {};

    if (props.cluster) {
      return {
        isCluster: true,
        clusterId: props.cluster_id,
        count: props.point_count,
        countAbbrev: String(props.point_count_abbreviated ?? props.point_count),
        lat,
        lng,
        kind: props.dominantKind || 'flood',
      };
    }

    return {
      isCluster: false,
      ...props,
      lat,
      lng,
    };
  });

  // Cap total drawn markers on screen (e.g. <= 500 mobile, <= 250 lite mode)
  const safeLimit = Math.max(25, Number(limit) || 500);
  const items = mapped.length > safeLimit ? mapped.slice(0, safeLimit) : mapped;

  return {
    items,
    totalVisible: mapped.length,
  };
}

self.onmessage = (event) => {
  const msg = event.data;
  if (!msg || !msg.type) return;

  if (msg.type === 'LOAD_POINTS') {
    const points = Array.isArray(msg.points) ? msg.points : [];
    const radius = Number(msg.radius) || currentRadius || 56;
    currentRadius = radius;

    clusterIndex = new Supercluster({
      radius,
      maxZoom: Number(msg.maxZoom) || 15,
      minPoints: 2,
      extent: 512,
      nodeSize: 64,
      map: (props) => ({
        dominantKind: props.kind || 'flood',
      }),
      reduce: (accumulated, props) => {
        if (props.dominantKind === 'flood') {
          accumulated.dominantKind = 'flood';
        }
      },
    });

    const geoFeatures = points
      .filter((p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)))
      .map((p) => ({
        type: 'Feature',
        properties: p,
        geometry: {
          type: 'Point',
          coordinates: [Number(p.lng), Number(p.lat)],
        },
      }));

    clusterIndex.load(geoFeatures);

    if (msg.bbox) {
      const result = buildClusterOutput(msg.bbox, msg.zoom, msg.limit);
      self.postMessage({
        type: 'CLUSTERS_READY',
        requestId: msg.requestId ?? 0,
        ...result,
      });
    }
    return;
  }

  if (msg.type === 'GET_CLUSTERS') {
    const result = buildClusterOutput(msg.bbox, msg.zoom, msg.limit);
    self.postMessage({
      type: 'CLUSTERS_READY',
      requestId: msg.requestId ?? 0,
      ...result,
    });
    return;
  }

  if (msg.type === 'GET_EXPANSION_ZOOM') {
    let expansionZoom = 12;
    try {
      if (clusterIndex && msg.clusterId != null) {
        expansionZoom = Math.min(
          clusterIndex.getClusterExpansionZoom(Number(msg.clusterId)),
          16
        );
      }
    } catch {
      expansionZoom = 12;
    }
    self.postMessage({
      type: 'EXPANSION_ZOOM',
      clusterId: msg.clusterId,
      lat: msg.lat,
      lng: msg.lng,
      expansionZoom,
    });
    return;
  }

  // Off-main-thread GeoJSON fetch & JSON.parse (eliminates main-thread parse Long Task)
  if (msg.type === 'FETCH_GEOJSON' && msg.url) {
    fetch(msg.url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((geoJson) => {
        self.postMessage({
          type: 'GEOJSON_READY',
          requestId: msg.requestId ?? 0,
          url: msg.url,
          geoJson,
        });
      })
      .catch((err) => {
        self.postMessage({
          type: 'GEOJSON_ERROR',
          requestId: msg.requestId ?? 0,
          url: msg.url,
          error: err.message,
        });
      });
  }
};
