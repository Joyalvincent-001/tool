/**
 * Local Falcon Geo-Grid Coordinate Generator
 *
 * Generates an N x N grid of (lat, lng) scan coordinates centered on a target
 * location, supporting square and circular grids in miles or kilometers.
 */

const KM_PER_MILE = 1.609344;
const KM_PER_DEG_LAT = 111.32;

export const SUPPORTED_GRID_SIZES = [3, 5, 7, 9, 11, 13];

/**
 * Convert radius to kilometers.
 * @param {number} radius
 * @param {'mi'|'km'} unit
 * @returns {number}
 */
export function toKm(radius, unit = 'mi') {
  const value = Number(radius);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Radius must be a positive number.');
  }
  return unit === 'km' ? value : value * KM_PER_MILE;
}

/**
 * Haversine distance in km between two lat/lng points.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371.0088;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Choose a Google Maps zoom level suited for the pin spacing.
 * Tighter grids use higher zoom so Google Maps localizes results accurately.
 * @param {number} stepKm
 * @returns {number}
 */
export function recommendedMapsZoom(stepKm) {
  if (stepKm <= 0.4) return 16;
  if (stepKm <= 1.2) return 15;
  if (stepKm <= 3.0) return 14;
  if (stepKm <= 7.0) return 13;
  if (stepKm <= 16.0) return 12;
  return 11;
}

/**
 * Generate a geo-grid of pins around (centerLat, centerLng).
 *
 * @param {object} config
 * @param {number} config.centerLat
 * @param {number} config.centerLng
 * @param {number} config.gridSize - Odd integer (3, 5, 7, 9, 11, 13)
 * @param {number} config.radius - Distance from center to grid edge
 * @param {'mi'|'km'} [config.unit='mi']
 * @param {'square'|'circle'} [config.shape='square']
 * @returns {{
 *   pins: Array<{
 *     id: string,
 *     index: number,
 *     row: number,
 *     col: number,
 *     lat: number,
 *     lng: number,
 *     distanceKm: number,
 *     enabled: boolean,
 *     status: 'pending'|'scanning'|'done'|'error'|'disabled',
 *     rank: number|null,
 *     results: Array<object>,
 *     error: string|null
 *   }>,
 *   meta: {
 *     centerLat: number,
 *     centerLng: number,
 *     gridSize: number,
 *     radius: number,
 *     radiusKm: number,
 *     unit: 'mi'|'km',
 *     shape: 'square'|'circle',
 *     stepKm: number,
 *     mapsZoom: number,
 *     bounds: { north: number, south: number, east: number, west: number }
 *   }
 * }}
 */
export function generateGeoGrid({
  centerLat,
  centerLng,
  gridSize = 5,
  radius = 3,
  unit = 'mi',
  shape = 'square',
}) {
  const lat = Number(centerLat);
  const lng = Number(centerLng);
  const n = Number(gridSize);

  if (!Number.isFinite(lat) || lat < -85 || lat > 85) {
    throw new Error('Center latitude must be between -85 and 85.');
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new Error('Center longitude must be between -180 and 180.');
  }
  if (!Number.isInteger(n) || n < 3 || n > 15 || n % 2 === 0) {
    throw new Error('Grid size must be an odd integer between 3 and 15.');
  }

  const radiusKm = toKm(radius, unit);
  const half = (n - 1) / 2;
  const stepKm = (2 * radiusKm) / (n - 1);

  const kmPerDegLng = Math.max(
    0.0001,
    KM_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180)
  );

  const degLatStep = stepKm / KM_PER_DEG_LAT;
  const degLngStep = stepKm / kmPerDegLng;

  const pins = [];
  let index = 0;

  let north = -90;
  let south = 90;
  let east = -180;
  let west = 180;

  // Row 0 is Northernmost, Row n-1 is Southernmost
  for (let row = 0; row < n; row++) {
    const northOffsetSteps = half - row;
    for (let col = 0; col < n; col++) {
      const eastOffsetSteps = col - half;
      const pinLat = Number((lat + northOffsetSteps * degLatStep).toFixed(6));
      let pinLng = lng + eastOffsetSteps * degLngStep;
      // Wrap longitude into [-180, 180]
      if (pinLng > 180) pinLng -= 360;
      if (pinLng < -180) pinLng += 360;
      pinLng = Number(pinLng.toFixed(6));

      const distKm = Number(haversineKm(lat, lng, pinLat, pinLng).toFixed(3));
      const inCircle =
        shape !== 'circle' || distKm <= radiusKm * 1.01; // 1% tolerance for projection

      north = Math.max(north, pinLat);
      south = Math.min(south, pinLat);
      east = Math.max(east, pinLng);
      west = Math.min(west, pinLng);

      pins.push({
        id: `r${row}c${col}`,
        index: index++,
        row,
        col,
        lat: pinLat,
        lng: pinLng,
        distanceKm: distKm,
        enabled: inCircle,
        status: inCircle ? 'pending' : 'disabled',
        rank: null,
        results: [],
        error: null,
      });
    }
  }

  return {
    pins,
    meta: {
      centerLat: Number(lat.toFixed(6)),
      centerLng: Number(lng.toFixed(6)),
      gridSize: n,
      radius: Number(radius),
      radiusKm: Number(radiusKm.toFixed(3)),
      unit,
      shape,
      stepKm: Number(stepKm.toFixed(3)),
      mapsZoom: recommendedMapsZoom(stepKm),
      bounds: { north, south, east, west },
    },
  };
}

/**
 * Order enabled pins in a spiral outward from the center pin.
 * Scanning from the center outward gives immediate high-signal feedback.
 * @param {Array} pins
 * @returns {Array}
 */
export function orderPinsCenterOut(pins) {
  return [...pins]
    .filter((p) => p.enabled)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.index - b.index);
}
