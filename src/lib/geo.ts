import type * as GeoJSON from "geojson";
import type {
  KabKotaGeometry,
  KabKotaProperties,
  RegionLabelPoint,
} from "@/types/webgis";

interface RingMetrics {
  area: number;
  centroidLng: number;
  centroidLat: number;
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

function computeRingMetrics(ring: GeoJSON.Position[]): RingMetrics {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const coord of ring) {
    const lng = coord[0];
    const lat = coord[1];
    if (typeof lng !== "number" || typeof lat !== "number") continue;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  if (!Number.isFinite(minLng) || ring.length < 3) {
    return {
      area: 0,
      centroidLng: 0,
      centroidLat: 0,
      minLng: 0,
      maxLng: 0,
      minLat: 0,
      maxLat: 0,
    };
  }

  let twiceArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < ring.length; i += 1) {
    const current = ring[i];
    const next = ring[(i + 1) % ring.length];
    const x0 = current[0];
    const y0 = current[1];
    const x1 = next[0];
    const y1 = next[1];

    const cross = x0 * y1 - x1 * y0;
    twiceArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  const area = Math.abs(twiceArea) / 2;

  if (Math.abs(twiceArea) > 1e-12) {
    return {
      area,
      centroidLng: cx / (3 * twiceArea),
      centroidLat: cy / (3 * twiceArea),
      minLng,
      maxLng,
      minLat,
      maxLat,
    };
  }

  return {
    area,
    centroidLng: (minLng + maxLng) / 2,
    centroidLat: (minLat + maxLat) / 2,
    minLng,
    maxLng,
    minLat,
    maxLat,
  };
}

function isPointInRing(
  lng: number,
  lat: number,
  ring: GeoJSON.Position[],
): boolean {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersects =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}

function isPointInPolygonRings(
  lng: number,
  lat: number,
  rings: GeoJSON.Position[][],
): boolean {
  if (rings.length === 0) return false;
  if (!isPointInRing(lng, lat, rings[0])) return false;

  for (let i = 1; i < rings.length; i += 1) {
    if (isPointInRing(lng, lat, rings[i])) {
      return false;
    }
  }

  return true;
}

/**
 * Mencari titik jaminan di dalam poligon (untuk poligon cekung atau berlubang)
 * menggunakan irisan scanline horizontal pada bagian terlebar daratan.
 */
function findInteriorPointByScanline(
  rings: GeoJSON.Position[][],
  outerMetrics: RingMetrics,
): { lat: number; lng: number } {
  const slices = 11;
  const latSpan = outerMetrics.maxLat - outerMetrics.minLat;

  let bestSpan = -1;
  let bestLng = outerMetrics.centroidLng;
  let bestLat = outerMetrics.centroidLat;

  for (let s = 1; s < slices; s += 1) {
    const testLat = outerMetrics.minLat + (latSpan * s) / slices;
    const intersections: number[] = [];

    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const xi = ring[i][0];
        const yi = ring[i][1];
        const xj = ring[j][0];
        const yj = ring[j][1];

        if (yi > testLat !== yj > testLat) {
          const xIntersect = xi + ((testLat - yi) * (xj - xi)) / (yj - yi);
          intersections.push(xIntersect);
        }
      }
    }

    intersections.sort((a, b) => a - b);

    for (let k = 0; k + 1 < intersections.length; k += 2) {
      const startLng = intersections[k];
      const endLng = intersections[k + 1];
      const midLng = (startLng + endLng) / 2;
      const span = endLng - startLng;

      if (span > bestSpan && isPointInPolygonRings(midLng, testLat, rings)) {
        bestSpan = span;
        bestLng = midLng;
        bestLat = testLat;
      }
    }
  }

  return { lat: bestLat, lng: bestLng };
}

function computePolygonNetArea(rings: GeoJSON.Position[][]): {
  netArea: number;
  outerMetrics: RingMetrics;
} {
  if (rings.length === 0) {
    return {
      netArea: 0,
      outerMetrics: computeRingMetrics([]),
    };
  }

  const outerMetrics = computeRingMetrics(rings[0]);
  let holeArea = 0;

  for (let i = 1; i < rings.length; i += 1) {
    holeArea += computeRingMetrics(rings[i]).area;
  }

  return {
    netArea: Math.max(0, outerMetrics.area - holeArea),
    outerMetrics,
  };
}

/**
 * Mengembalikan koordinat label (lat, lng) pada daratan terluas suatu fitur.
 */
export function getLargestLandmassLabelPoint(
  geometry: KabKotaGeometry,
): { lat: number; lng: number } | null {
  const polygons: GeoJSON.Position[][][] =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;

  if (polygons.length === 0) {
    return null;
  }

  let largestRings: GeoJSON.Position[][] | null = null;
  let largestOuterMetrics: RingMetrics | null = null;
  let maxArea = -1;

  for (const rings of polygons) {
    const { netArea, outerMetrics } = computePolygonNetArea(rings);
    const effectiveArea = netArea > 0 ? netArea : outerMetrics.area;

    if (effectiveArea > maxArea) {
      maxArea = effectiveArea;
      largestRings = rings;
      largestOuterMetrics = outerMetrics;
    }
  }

  if (!largestRings || !largestOuterMetrics) {
    return null;
  }

  if (
    isPointInPolygonRings(
      largestOuterMetrics.centroidLng,
      largestOuterMetrics.centroidLat,
      largestRings,
    )
  ) {
    return {
      lat: largestOuterMetrics.centroidLat,
      lng: largestOuterMetrics.centroidLng,
    };
  }

  return findInteriorPointByScanline(largestRings, largestOuterMetrics);
}

/**
 * Menghasilkan daftar titik label untuk seluruh fitur kabupaten/kota.
 */
export function buildRegionLabelPoints<T extends KabKotaProperties>(
  collection: GeoJSON.FeatureCollection<KabKotaGeometry, T>,
): RegionLabelPoint[] {
  const points: RegionLabelPoint[] = [];

  for (const feature of collection.features) {
    if (!feature.geometry || !feature.properties) continue;

    const point = getLargestLandmassLabelPoint(feature.geometry);
    if (!point) continue;

    points.push({
      kode_kab: String(feature.properties.kode_kab).trim(),
      nama_kab: String(feature.properties.nama_kab).trim(),
      tipe: feature.properties.tipe,
      lat: point.lat,
      lng: point.lng,
    });
  }

  return points;
}

/**
 * Menyingkat label peta agar tetap ringkas dan mengurangi tumpang tindih
 * tanpa mengubah nama lengkap di popup/panel detail.
 */
export function formatMapLabelText(namaKab: string): string {
  return namaKab
    .trim()
    .replace(/^Kabupaten\s+/i, "")
    .replace(/^Kota\s+/i, "Kota ");
}
