"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Position } from "geojson";
import {
  BASEMAPS,
  BASEMAP_REFERENCE_URLS,
  CARTOGRAPHIC_SOURCES,
  MAP_DEFAULTS,
  MAP_MODES,
  NOMINAL_COLOR_BY_KODE,
  NOMINAL_POLYGON_STYLE,
  PROPORTIONAL_SYMBOL_CONFIG,
  SPECIAL_VALUE_STYLES,
} from "@/config/layers";
import {
  buildProductivityClasses,
  buildProportionalLegendItems,
  calculateProportionalRadius,
  formatFixedId,
  formatNumberId,
  getMaxProduksiTon,
  getProductivityClass,
  sortRegionsForProportionalDraw,
} from "@/lib/data";
import type {
  BasemapId,
  ChoroplethClass,
  JoinedRegionData,
  LampungFeature,
  LampungFeatureCollection,
  MapMode,
  RegionCentroid,
  StatusVerifikasi,
} from "@/types/webgis";

export interface LampungMapProps {
  geojson: LampungFeatureCollection;
  joinedMap: Map<string, JoinedRegionData>;
  activeMode: MapMode;
  basemapId: BasemapId;
  onBasemapChange: (basemapId: BasemapId) => void;
  showLabels: boolean;
  onToggleLabels: (show: boolean) => void;
  selectedYear: number | null;
  selectedKode: string | null;
  onSelectRegion: (kode: string | null) => void;
}

const BASEMAP_ORDER: readonly BasemapId[] = [
  "esri-gray",
  "osm",
  "atlas-paper",
] as const;

/* ============================================================================
 * UTILITAS GEOMETRI INTERNAL (Centroid Daratan Terluas + Jaminan Di Dalam Poligon)
 * ============================================================================ */

function computeRingAreaAndCentroid(ring: Position[]): {
  area: number;
  cx: number;
  cy: number;
} {
  let signedArea = 0;
  let cx = 0;
  let cy = 0;
  const n = ring.length;

  for (let i = 0; i < n - 1; i += 1) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    const cross = x0 * y1 - x1 * y0;
    signedArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  signedArea *= 0.5;
  if (Math.abs(signedArea) < 1e-12) {
    let sumX = 0;
    let sumY = 0;
    for (const [x, y] of ring) {
      sumX += x;
      sumY += y;
    }
    return {
      area: 0,
      cx: n > 0 ? sumX / n : 105.05,
      cy: n > 0 ? sumY / n : -4.85,
    };
  }

  return {
    area: Math.abs(signedArea),
    cx: cx / (6 * signedArea),
    cy: cy / (6 * signedArea),
  };
}

function isPointInRing(x: number, y: number, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

function findInteriorPointOnScanlines(ring: Position[]): {
  lng: number;
  lat: number;
} {
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [, y] of ring) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  let bestSpan = -1;
  let bestPoint = { lng: ring[0]?.[0] ?? 105.05, lat: ring[0]?.[1] ?? -4.85 };

  const fractions = [0.5, 0.35, 0.65, 0.25, 0.75];
  for (const f of fractions) {
    const scanY = minY + (maxY - minY) * f;
    const xs: number[] = [];

    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > scanY !== yj > scanY) {
        const intersectX = xi + ((scanY - yi) * (xj - xi)) / (yj - yi);
        xs.push(intersectX);
      }
    }

    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const span = xs[i + 1] - xs[i];
      if (span > bestSpan) {
        bestSpan = span;
        bestPoint = { lng: (xs[i] + xs[i + 1]) / 2, lat: scanY };
      }
    }
  }

  return bestPoint;
}

function computeFeatureCentroid(feature: LampungFeature): RegionCentroid {
  const geom = feature.geometry;
  const outerRings: Position[][] =
    geom.type === "Polygon"
      ? [geom.coordinates[0]]
      : geom.coordinates.map((polygon) => polygon[0]);

  let largestRing = outerRings[0] ?? [];
  let largestStats = computeRingAreaAndCentroid(largestRing);

  for (let i = 1; i < outerRings.length; i += 1) {
    const stats = computeRingAreaAndCentroid(outerRings[i]);
    if (stats.area > largestStats.area) {
      largestStats = stats;
      largestRing = outerRings[i];
    }
  }

  let lat = largestStats.cy;
  let lng = largestStats.cx;

  if (largestRing.length > 2 && !isPointInRing(lng, lat, largestRing)) {
    const fallback = findInteriorPointOnScanlines(largestRing);
    lat = fallback.lat;
    lng = fallback.lng;
  }

  return {
    kode_kab: String(feature.properties.kode_kab).trim(),
    nama_kab: feature.properties.nama_kab,
    lat,
    lng,
  };
}

function getFitBoundsOptions(
  container: HTMLDivElement | null,
): L.FitBoundsOptions {
  const width = container?.clientWidth ?? 0;
  if (width >= 820) {
    return {
      paddingTopLeft: [48, 66],
      paddingBottomRight: [248, 44],
    };
  }
  return {
    paddingTopLeft: [24, 60],
    paddingBottomRight: [24, 34],
  };
}

/* ============================================================================
 * POPUP HTML MINIMALIS PUTIH (Seragam dengan Inspektor Panel Kiri)
 * ============================================================================ */

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderStatusInlineHtml(status: StatusVerifikasi | null): string {
  if (status === "terverifikasi") {
    return '<span style="display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:500;color:#2E5C45;"><span style="width:6px;height:6px;border-radius:999px;background:#2E7D57;"></span>Terverifikasi</span>';
  }
  if (status === "dummy") {
    return '<span style="display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:500;color:#92400E;"><span style="width:6px;height:6px;border-radius:999px;background:#D97706;"></span>Data Dummy</span>';
  }
  return '<span style="display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:500;color:#6B6963;"><span style="width:6px;height:6px;border-radius:999px;background:#9E9B93;"></span>Belum Terverifikasi</span>';
}

function buildPopupHtml(
  mode: MapMode,
  region: JoinedRegionData,
  selectedYear: number | null,
  productivityClasses: ChoroplethClass[],
): string {
  const safeName = escapeHtml(region.nama_kab);
  const safeTipe = escapeHtml(region.tipe);
  const safeKode = escapeHtml(region.kode_kab);
  const yearText = region.tahun ?? selectedYear ?? "-";

  // Mode 1: Nominal — identitas administratif tanpa angka produksi
  if (mode === "nominal") {
    const swatch =
      NOMINAL_COLOR_BY_KODE[region.kode_kab] ??
      NOMINAL_POLYGON_STYLE.fallbackFill;
    return `
      <div style="min-width:224px;font-family:var(--font-sans);color:#1A1A18;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;font-family:var(--font-mono);font-size:10px;color:#6B6963;">
          <span>BPS ${safeKode}</span>
          <span>&bull;</span>
          <span>Skala Nominal</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="width:11px;height:11px;background:${swatch};border:1px solid #4A4945;flex-shrink:0;"></span>
          <strong style="font-family:var(--font-serif);font-size:16px;font-weight:600;line-height:1.2;">${safeName}</strong>
        </div>
        <div style="font-size:11px;color:#7A7872;margin-bottom:8px;">${safeTipe}</div>
        <table style="width:100%;font-size:11.5px;border-collapse:collapse;border-top:1px solid #EFECE6;">
          <tr style="border-bottom:1px solid #EFECE6;">
            <td style="padding:5px 0;color:#6B6963;">Kode Wilayah</td>
            <td style="padding:5px 0;text-align:right;font-family:var(--font-mono);font-weight:600;">${safeKode}</td>
          </tr>
          <tr>
            <td style="padding:5px 0 2px;color:#6B6963;">Visualisasi</td>
            <td style="padding:5px 0 2px;text-align:right;font-weight:500;">Kategorikal</td>
          </tr>
        </table>
      </div>
    `;
  }

  const prodVal =
    region.produksi_ton === null
      ? "NULL"
      : `${formatNumberId(region.produksi_ton, 2)} ton`;
  const luasVal =
    region.luas_panen_ha === null
      ? "NULL"
      : `${formatNumberId(region.luas_panen_ha, 2)} ha`;
  const produktivitasVal =
    region.produktivitas_ton_ha === null
      ? "NULL"
      : `${formatFixedId(region.produktivitas_ton_ha, 2)} ton/ha`;

  const matchedClass = getProductivityClass(
    region.produktivitas_ton_ha,
    productivityClasses,
  );
  const kelasRow =
    mode === "produktivitas"
      ? `
        <tr style="border-top:1px solid #EFECE6;">
          <td style="padding:5px 0;color:#6B6963;">Kelas</td>
          <td style="padding:5px 0;text-align:right;font-size:11px;font-weight:600;color:#1F5C3F;">
            ${
              matchedClass
                ? escapeHtml(matchedClass.label)
                : region.produktivitas_ton_ha === 0
                  ? "Tidak berproduksi"
                  : "Tidak ada data"
            }
          </td>
        </tr>
      `
      : "";

  const prodColor = mode === "produksi" ? "#9E2A2B" : "#1A1A18";
  const produktivitasColor = mode === "produktivitas" ? "#1F5C3F" : "#1A1A18";

  const sumberHtml = region.sumber
    ? `<div style="margin-top:8px;padding-top:6px;border-top:1px solid #EFECE6;font-size:10.5px;color:#7A7872;line-height:1.4;">Sumber: ${escapeHtml(region.sumber)}</div>`
    : "";

  return `
    <div style="min-width:248px;font-family:var(--font-sans);color:#1A1A18;">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
        <span style="font-family:var(--font-mono);font-size:10px;color:#6B6963;">BPS ${safeKode}</span>
        ${renderStatusInlineHtml(region.status_verifikasi)}
      </div>
      <div style="font-family:var(--font-serif);font-size:16px;font-weight:600;line-height:1.2;">${safeName}</div>
      <div style="font-size:11px;color:#7A7872;margin-bottom:8px;">${safeTipe}</div>
      <table style="width:100%;font-size:11.5px;border-collapse:collapse;border-top:1px solid #EFECE6;">
        <tr style="border-bottom:1px solid #EFECE6;">
          <td style="padding:5px 0;color:#6B6963;">Tahun</td>
          <td style="padding:5px 0;text-align:right;font-family:var(--font-mono);font-weight:500;">${yearText}</td>
        </tr>
        <tr style="border-bottom:1px solid #EFECE6;">
          <td style="padding:5px 0;color:#6B6963;">Produksi</td>
          <td style="padding:5px 0;text-align:right;font-family:var(--font-mono);font-weight:600;color:${prodColor};">${prodVal}</td>
        </tr>
        <tr style="border-bottom:1px solid #EFECE6;">
          <td style="padding:5px 0;color:#6B6963;">Luas Panen</td>
          <td style="padding:5px 0;text-align:right;font-family:var(--font-mono);font-weight:500;">${luasVal}</td>
        </tr>
        <tr>
          <td style="padding:5px 0;color:#6B6963;">Produktivitas</td>
          <td style="padding:5px 0;text-align:right;font-family:var(--font-mono);font-weight:600;color:${produktivitasColor};">${produktivitasVal}</td>
        </tr>
        ${kelasRow}
      </table>
      ${sumberHtml}
    </div>
  `;
}

/* ============================================================================
 * KOMPONEN UTAMA PETA LEAFLET
 * ============================================================================ */

export default function LampungMap({
  geojson,
  joinedMap,
  activeMode,
  basemapId,
  onBasemapChange,
  showLabels,
  onToggleLabels,
  selectedYear,
  selectedKode,
  onSelectRegion,
}: LampungMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const basemapLayerRef = useRef<L.TileLayer | null>(null);
  const referenceLayerRef = useRef<L.TileLayer | null>(null);
  const polygonLayerRef = useRef<L.GeoJSON | null>(null);
  const polygonByKodeRef = useRef(new Map<string, L.Path>());
  const symbolGroupRef = useRef<L.LayerGroup | null>(null);
  const symbolByKodeRef = useRef(new Map<string, L.CircleMarker>());
  const labelGroupRef = useRef<L.LayerGroup | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);
  const activePopupRef = useRef<L.Popup | null>(null);
  const isProgrammaticCloseRef = useRef(false);

  const onSelectRegionRef = useRef(onSelectRegion);
  const selectedKodeRef = useRef(selectedKode);

  useEffect(() => {
    onSelectRegionRef.current = onSelectRegion;
  }, [onSelectRegion]);

  useEffect(() => {
    selectedKodeRef.current = selectedKode;
  }, [selectedKode]);

  const [legendOpen, setLegendOpen] = useState(true);

  const centroids = useMemo<RegionCentroid[]>(() => {
    return geojson.features.map((feature) => computeFeatureCentroid(feature));
  }, [geojson]);

  const centroidByKode = useMemo(() => {
    const map = new Map<string, RegionCentroid>();
    for (const c of centroids) {
      map.set(c.kode_kab, c);
    }
    return map;
  }, [centroids]);

  const nominalLegendItems = useMemo(() => {
    return geojson.features
      .map((f) => ({
        kode_kab: String(f.properties.kode_kab).trim(),
        nama_kab: f.properties.nama_kab,
        color:
          NOMINAL_COLOR_BY_KODE[String(f.properties.kode_kab).trim()] ??
          NOMINAL_POLYGON_STYLE.fallbackFill,
      }))
      .sort((a, b) => a.nama_kab.localeCompare(b.nama_kab, "id-ID"));
  }, [geojson]);

  const maxProduksiTon = useMemo(
    () => getMaxProduksiTon(joinedMap),
    [joinedMap],
  );
  const proportionalLegendItems = useMemo(
    () => buildProportionalLegendItems(maxProduksiTon),
    [maxProduksiTon],
  );

  const productivityClasses = useMemo(
    () => buildProductivityClasses(joinedMap),
    [joinedMap],
  );

  // 1. Inisialisasi peta Leaflet sekali saja (aman untuk React Strict Mode)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return;
    }

    const map = L.map(containerRef.current, {
      center: MAP_DEFAULTS.center,
      zoom: MAP_DEFAULTS.zoom,
      minZoom: MAP_DEFAULTS.minZoom,
      maxZoom: MAP_DEFAULTS.maxZoom,
      zoomControl: false,
    });

    // Custom panes agar urutan layer selalu konsisten (Symbol Levels ala QGIS)
    const proportionalPane = map.createPane("proportionalPane");
    proportionalPane.style.zIndex = "450";

    const labelPane = map.createPane("labelPane");
    labelPane.style.zIndex = "500";
    labelPane.style.pointerEvents = "none";

    // Elemen kartografi: Scale bar metrik (km) di kiri bawah
    L.control
      .scale({
        position: "bottomleft",
        metric: true,
        imperial: false,
        maxWidth: 135,
      })
      .addTo(map);

    symbolGroupRef.current = L.layerGroup().addTo(map);
    labelGroupRef.current = L.layerGroup().addTo(map);

    const tempBounds = L.geoJSON(geojson).getBounds();
    if (tempBounds.isValid()) {
      boundsRef.current = tempBounds;
      map.fitBounds(tempBounds, getFitBoundsOptions(containerRef.current));
    }

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      basemapLayerRef.current = null;
      referenceLayerRef.current = null;
      polygonLayerRef.current = null;
      polygonByKodeRef.current.clear();
      symbolGroupRef.current = null;
      symbolByKodeRef.current.clear();
      labelGroupRef.current = null;
      activePopupRef.current = null;
    };
  }, [geojson]);

  // 2. Sinkronisasi peta dasar bebas API key + layer referensi label Esri Light
  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    if (basemapLayerRef.current) {
      map.removeLayer(basemapLayerRef.current);
      basemapLayerRef.current = null;
    }
    if (referenceLayerRef.current) {
      map.removeLayer(referenceLayerRef.current);
      referenceLayerRef.current = null;
    }

    const cfg = BASEMAPS[basemapId];
    const mapContainer = map.getContainer();

    if (!cfg.url) {
      mapContainer.classList.add("atlas-paper-mode");
      return;
    }

    mapContainer.classList.remove("atlas-paper-mode");

    const tileLayer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    basemapLayerRef.current = tileLayer;

    const referenceUrl = BASEMAP_REFERENCE_URLS[basemapId];
    if (referenceUrl) {
      const refLayer = L.tileLayer(referenceUrl, {
        maxZoom: cfg.maxZoom,
        opacity: 0.9,
      }).addTo(map);
      referenceLayerRef.current = refLayer;
    }
  }, [basemapId]);

  // 3. Render ulang poligon & simbol proporsional setiap kali mode/data/tahun berubah
  useEffect(() => {
    const map = mapRef.current;
    const symbolGroup = symbolGroupRef.current;
    if (!map || !symbolGroup) {
      return;
    }

    if (polygonLayerRef.current) {
      map.removeLayer(polygonLayerRef.current);
      polygonLayerRef.current = null;
    }
    polygonByKodeRef.current.clear();
    symbolGroup.clearLayers();
    symbolByKodeRef.current.clear();

    const getPolygonStyle = (feature?: LampungFeature): L.PathOptions => {
      const kodeKab = String(feature?.properties.kode_kab ?? "").trim();
      const region = joinedMap.get(kodeKab);

      // Mode 1: Nominal (15 warna kategorikal setara)
      if (activeMode === "nominal") {
        return {
          fillColor:
            NOMINAL_COLOR_BY_KODE[kodeKab] ??
            NOMINAL_POLYGON_STYLE.fallbackFill,
          fillOpacity: NOMINAL_POLYGON_STYLE.fillOpacity,
          color: NOMINAL_POLYGON_STYLE.strokeColor,
          weight: NOMINAL_POLYGON_STYLE.strokeWeight,
        };
      }

      // Mode 2: Produksi (poligon dasar netral, pisahkan 0 & NULL)
      if (activeMode === "produksi") {
        if (!region || region.produksi_ton === null) {
          return {
            fillColor: SPECIAL_VALUE_STYLES.nullData.fillColor,
            fillOpacity: SPECIAL_VALUE_STYLES.nullData.fillOpacity,
            color: SPECIAL_VALUE_STYLES.nullData.strokeColor,
            weight: SPECIAL_VALUE_STYLES.nullData.strokeWeight,
            dashArray: SPECIAL_VALUE_STYLES.nullData.dashArray,
          };
        }
        if (region.produksi_ton === 0) {
          return {
            fillColor: SPECIAL_VALUE_STYLES.zero.fillColor,
            fillOpacity: SPECIAL_VALUE_STYLES.zero.fillOpacity,
            color: SPECIAL_VALUE_STYLES.zero.strokeColor,
            weight: SPECIAL_VALUE_STYLES.zero.strokeWeight,
          };
        }
        return {
          fillColor: PROPORTIONAL_SYMBOL_CONFIG.neutralPolygonFill,
          fillOpacity: 0.94,
          color: PROPORTIONAL_SYMBOL_CONFIG.neutralPolygonStroke,
          weight: 1.05,
        };
      }

      // Mode 3: Produktivitas (Choropleth YlGn + pemisahan tegas 0 vs NULL)
      if (!region || region.produktivitas_ton_ha === null) {
        return {
          fillColor: SPECIAL_VALUE_STYLES.nullData.fillColor,
          fillOpacity: SPECIAL_VALUE_STYLES.nullData.fillOpacity,
          color: SPECIAL_VALUE_STYLES.nullData.strokeColor,
          weight: SPECIAL_VALUE_STYLES.nullData.strokeWeight,
          dashArray: SPECIAL_VALUE_STYLES.nullData.dashArray,
        };
      }
      if (region.produktivitas_ton_ha === 0) {
        return {
          fillColor: SPECIAL_VALUE_STYLES.zero.fillColor,
          fillOpacity: SPECIAL_VALUE_STYLES.zero.fillOpacity,
          color: SPECIAL_VALUE_STYLES.zero.strokeColor,
          weight: SPECIAL_VALUE_STYLES.zero.strokeWeight,
        };
      }

      const cls = getProductivityClass(
        region.produktivitas_ton_ha,
        productivityClasses,
      );
      return {
        fillColor: cls?.fillColor ?? SPECIAL_VALUE_STYLES.nullData.fillColor,
        fillOpacity: 0.88,
        color: cls?.strokeColor ?? "#1B4332",
        weight: 1.1,
      };
    };

    const geoJsonLayer = L.geoJSON(geojson, {
      style: (feature) => getPolygonStyle(feature as LampungFeature),
      onEachFeature: (feature, layer) => {
        const typedFeature = feature as LampungFeature;
        const kodeKab = String(typedFeature.properties.kode_kab).trim();
        const pathLayer = layer as L.Path;
        polygonByKodeRef.current.set(kodeKab, pathLayer);

        pathLayer.on({
          click: (event) => {
            L.DomEvent.stopPropagation(event);
            onSelectRegionRef.current(kodeKab);
          },
          mouseover: (event) => {
            const target = event.target as L.Path;
            target.setStyle({
              weight: 2.2,
              color: "#1A1A18",
              fillOpacity: activeMode === "nominal" ? 0.92 : 0.96,
            });
            if (activeMode !== "produksi") {
              target.bringToFront();
            }
          },
          mouseout: (event) => {
            if (selectedKodeRef.current === kodeKab) {
              return;
            }
            geoJsonLayer.resetStyle(event.target as L.Path);
          },
        });
      },
    }).addTo(map);

    polygonLayerRef.current = geoJsonLayer;

    // Simbol lingkaran proporsional berbasis luas (khusus Mode 2: Produksi)
    if (activeMode === "produksi") {
      const sortedProducers = sortRegionsForProportionalDraw(joinedMap);

      for (const region of sortedProducers) {
        const center = centroidByKode.get(region.kode_kab);
        if (
          !center ||
          region.produksi_ton === null ||
          region.produksi_ton <= 0
        ) {
          continue;
        }

        const radiusPx = calculateProportionalRadius(
          region.produksi_ton,
          maxProduksiTon,
        );
        if (radiusPx <= 0) {
          continue;
        }

        const marker = L.circleMarker([center.lat, center.lng], {
          pane: "proportionalPane",
          radius: radiusPx,
          fillColor: PROPORTIONAL_SYMBOL_CONFIG.fillColor,
          fillOpacity: PROPORTIONAL_SYMBOL_CONFIG.fillOpacity,
          color: PROPORTIONAL_SYMBOL_CONFIG.strokeColor,
          weight: PROPORTIONAL_SYMBOL_CONFIG.strokeWeight,
        });

        marker.bindTooltip(
          `<strong>${escapeHtml(region.nama_kab)}</strong> &mdash; <span style="font-family:var(--font-mono);font-weight:600;">${formatNumberId(region.produksi_ton, 1)} ton</span>`,
          { direction: "top", offset: [0, -radiusPx * 0.6], opacity: 0.96 },
        );

        marker.on({
          click: (event) => {
            L.DomEvent.stopPropagation(event);
            onSelectRegionRef.current(region.kode_kab);
          },
          mouseover: () => {
            marker.setStyle({
              weight: 2.3,
              fillOpacity: 0.88,
              color: "#3B0A0A",
            });
          },
          mouseout: () => {
            if (selectedKodeRef.current === region.kode_kab) {
              return;
            }
            marker.setStyle({
              weight: PROPORTIONAL_SYMBOL_CONFIG.strokeWeight,
              fillOpacity: PROPORTIONAL_SYMBOL_CONFIG.fillOpacity,
              color: PROPORTIONAL_SYMBOL_CONFIG.strokeColor,
            });
          },
        });

        marker.addTo(symbolGroup);
        symbolByKodeRef.current.set(region.kode_kab, marker);
      }
    }
  }, [
    geojson,
    joinedMap,
    activeMode,
    centroidByKode,
    maxProduksiTon,
    productivityClasses,
  ]);

  // 4. Sinkronisasi highlight & popup tunggal saat selectedKode / mode / tahun berubah
  useEffect(() => {
    const map = mapRef.current;
    const geoJsonLayer = polygonLayerRef.current;
    if (!map || !geoJsonLayer) {
      return;
    }

    // Reset semua gaya highlight lama
    for (const path of polygonByKodeRef.current.values()) {
      geoJsonLayer.resetStyle(path);
    }
    for (const marker of symbolByKodeRef.current.values()) {
      marker.setStyle({
        weight: PROPORTIONAL_SYMBOL_CONFIG.strokeWeight,
        fillOpacity: PROPORTIONAL_SYMBOL_CONFIG.fillOpacity,
        color: PROPORTIONAL_SYMBOL_CONFIG.strokeColor,
      });
    }

    // Tutup popup lama secara senyap sebelum membuka yang baru
    if (activePopupRef.current) {
      isProgrammaticCloseRef.current = true;
      map.closePopup(activePopupRef.current);
      activePopupRef.current = null;
      isProgrammaticCloseRef.current = false;
    }

    if (!selectedKode) {
      return;
    }

    const region = joinedMap.get(selectedKode);
    const center = centroidByKode.get(selectedKode);
    if (!region || !center) {
      return;
    }

    // Terapkan highlight tegas pada poligon / simbol terpilih
    const selectedPolygon = polygonByKodeRef.current.get(selectedKode);
    if (selectedPolygon) {
      selectedPolygon.setStyle({
        weight: 2.4,
        color: "#1A1A18",
        fillOpacity: activeMode === "nominal" ? 0.92 : 0.96,
      });
      if (activeMode !== "produksi") {
        selectedPolygon.bringToFront();
      }
    }

    const selectedCircle = symbolByKodeRef.current.get(selectedKode);
    if (selectedCircle) {
      selectedCircle.setStyle({
        weight: 2.5,
        fillOpacity: 0.9,
        color: "#1A1A18",
      });
    }

    const popup = L.popup({
      maxWidth: 300,
      autoPan: true,
      autoPanPaddingTopLeft: L.point(24, 68),
      autoPanPaddingBottomRight: L.point(260, 28),
    })
      .setLatLng([center.lat, center.lng])
      .setContent(
        buildPopupHtml(activeMode, region, selectedYear, productivityClasses),
      );

    popup.on("remove", () => {
      if (!isProgrammaticCloseRef.current) {
        activePopupRef.current = null;
        onSelectRegionRef.current(null);
      }
    });

    popup.openOn(map);
    activePopupRef.current = popup;
  }, [
    selectedKode,
    activeMode,
    joinedMap,
    selectedYear,
    centroidByKode,
    productivityClasses,
  ]);

  // 5. Render & toggle label 15 kabupaten/kota pada centroid daratan terluas
  useEffect(() => {
    const labelGroup = labelGroupRef.current;
    if (!labelGroup) {
      return;
    }

    labelGroup.clearLayers();
    if (!showLabels) {
      return;
    }

    for (const c of centroids) {
      const labelMarker = L.marker([c.lat, c.lng], {
        pane: "labelPane",
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "map-region-label-wrapper",
          html: `<span class="map-region-label">${escapeHtml(c.nama_kab)}</span>`,
          iconSize: [0, 0],
        }),
      });
      labelMarker.addTo(labelGroup);
    }
  }, [centroids, showLabels]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleResetView = () => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    if (boundsRef.current && boundsRef.current.isValid()) {
      map.fitBounds(
        boundsRef.current,
        getFitBoundsOptions(containerRef.current),
      );
    } else {
      map.setView(MAP_DEFAULTS.center, MAP_DEFAULTS.zoom);
    }
  };

  const activeMeta = MAP_MODES[activeMode];

  const labelDotColor =
    activeMode === "produktivitas"
      ? "bg-[#1F5C3F]"
      : activeMode === "produksi"
        ? "bg-[#9E2A2B]"
        : "bg-[#1A1A18]";

  // Dimensi SVG legenda lingkaran bertingkat untuk Mode 2
  const maxLegendRadius = proportionalLegendItems[0]?.radiusPx ?? 28;
  const svgWidth = Math.max(152, maxLegendRadius * 2 + 88);
  const svgHeight = maxLegendRadius * 2 + 18;
  const circleCenterX = maxLegendRadius + 8;
  const circleBottomY = svgHeight - 6;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#EEEDE9]">
      {/* Kanvas Leaflet */}
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={activeMeta.title}
      />

      {/* Floating Toolbar Kiri Atas: Basemap Switcher + Toggle Label */}
      <div className="pointer-events-auto absolute left-3 top-3 z-[400] flex flex-wrap items-center gap-1.5">
        <div
          role="group"
          aria-label="Pilih peta dasar"
          className="inline-flex overflow-hidden rounded-[2px] border border-[#D4D1CA] bg-white/95 shadow-xs backdrop-blur-[2px]">
          {BASEMAP_ORDER.map((id, idx) => {
            const bm = BASEMAPS[id];
            const isActive = basemapId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onBasemapChange(id)}
                aria-pressed={isActive}
                className={`px-2.5 py-1.5 text-[11px] font-medium transition ${
                  idx > 0 ? "border-l border-[#E6E4DF]" : ""
                } ${
                  isActive
                    ? "bg-[#1A1A18] text-white"
                    : "bg-white text-[#4A4945] hover:bg-[#F5F4F0] hover:text-[#1A1A18]"
                }`}>
                {bm.name}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onToggleLabels(!showLabels)}
          aria-pressed={showLabels}
          className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-[11px] font-medium shadow-xs backdrop-blur-[2px] transition ${
            showLabels
              ? "border-[#D4D1CA] bg-white/95 text-[#1A1A18] hover:bg-[#F5F4F0]"
              : "border-[#D4D1CA] bg-white/80 text-[#7A7872] hover:bg-white"
          }`}
          title="Tampilkan atau sembunyikan label nama 15 kabupaten/kota">
          <span
            className={`h-1.5 w-1.5 rounded-full transition ${
              showLabels ? labelDotColor : "bg-[#C4C1B8]"
            }`}
          />
          <span>Label</span>
        </button>
      </div>

      {/* Instrumen Kanan Atas: Panah Utara + Zoom + Reset */}
      <div className="pointer-events-auto absolute right-3 top-3 z-[400] flex flex-col items-stretch gap-1.5">
        <div
          className="north-arrow-badge flex flex-col items-center justify-center rounded-[2px] border border-[#D4D1CA] bg-white/95 px-2 py-1.5 shadow-xs backdrop-blur-[2px]"
          title="Arah Utara"
          aria-label="Panah Utara">
          <span className="font-mono text-[9.5px] font-semibold leading-none tracking-widest text-[#1A1A18]">
            U
          </span>
          <svg
            width="14"
            height="20"
            viewBox="0 0 20 26"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="mt-0.5">
            <path d="M10 1L16.5 23L10 18.2V1Z" fill="#1A1A18" />
            <path
              d="M10 1L3.5 23L10 18.2V1Z"
              fill="#FFFFFF"
              stroke="#1A1A18"
              strokeWidth="1.1"
            />
          </svg>
        </div>

        <div className="flex flex-col overflow-hidden rounded-[2px] border border-[#D4D1CA] bg-white/95 shadow-xs backdrop-blur-[2px]">
          <button
            type="button"
            onClick={handleZoomIn}
            className="flex h-7 w-full items-center justify-center font-mono text-sm font-medium text-[#1A1A18] transition hover:bg-[#F5F4F0]"
            aria-label="Perbesar peta"
            title="Perbesar">
            +
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="flex h-7 w-full items-center justify-center border-t border-[#E6E4DF] font-mono text-sm font-medium text-[#1A1A18] transition hover:bg-[#F5F4F0]"
            aria-label="Perkecil peta"
            title="Perkecil">
            &minus;
          </button>
        </div>

        <button
          type="button"
          onClick={handleResetView}
          className="rounded-[2px] border border-[#D4D1CA] bg-white/95 px-2 py-1 font-mono text-[9.5px] font-medium uppercase tracking-wider text-[#1A1A18] shadow-xs backdrop-blur-[2px] transition hover:bg-[#F5F4F0]"
          title="Kembalikan tampilan penuh Provinsi Lampung">
          Reset
        </button>
      </div>

      {/* Kotak Legenda Minimalis Putih (Kanan Bawah) — Adaptif Sesuai Mode Peta */}
      <div className="pointer-events-auto absolute bottom-7 right-3 z-[400] w-[244px] max-w-[calc(100vw-24px)] rounded-[2px] border border-[#D4D1CA] bg-white/95 text-[#1A1A18] shadow-sm backdrop-blur-[2px]">
        <button
          type="button"
          onClick={() => setLegendOpen((prev) => !prev)}
          className="flex w-full items-center justify-between px-3 py-2 text-left transition hover:bg-[#FAF9F7]"
          aria-expanded={legendOpen}>
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.09em] text-[#1A1A18]">
              Legenda
            </div>
            <div className="truncate text-[10.5px] text-[#7A7872]">
              {activeMeta.skalaData} &bull; {activeMeta.metodeVisualisasi}
            </div>
          </div>
          <span className="ml-2 shrink-0 border border-[#E6E4DF] bg-[#FAF9F7] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#5A5852]">
            {legendOpen ? "Lipat" : "Buka"}
          </span>
        </button>

        {legendOpen && (
          <div className="border-t border-[#E6E4DF] px-3 pb-2.5 pt-2 text-xs">
            {/* LEGENDA MODE 1: NOMINAL (15 WARNA KATEGORIKAL) */}
            {activeMode === "nominal" && (
              <div>
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#7A7872]">
                  15 Wilayah Administratif
                </div>
                <div className="grid max-h-44 grid-cols-1 gap-1 overflow-y-auto pr-1">
                  {nominalLegendItems.map((item) => (
                    <div
                      key={item.kode_kab}
                      className="flex items-center gap-2 text-[11px]">
                      <span
                        className="h-2.5 w-3.5 shrink-0 border border-[#4A4945]/80"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate text-[#2E2D29]">
                        {item.nama_kab}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* LEGENDA MODE 2: PRODUKSI (SIMBOL PROPORSIONAL BERTINGKAT) */}
            {activeMode === "produksi" && (
              <div>
                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#7A7872]">
                  Produksi (Ton) &mdash; Luas ∝ Nilai
                </div>

                {proportionalLegendItems.length > 0 ? (
                  <div className="proportional-legend-svg mb-2 flex justify-center">
                    <svg
                      width={svgWidth}
                      height={svgHeight}
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      role="img"
                      aria-label="Skala lingkaran proporsional produksi bawang merah dalam ton">
                      {proportionalLegendItems.map((item) => {
                        const cy = circleBottomY - item.radiusPx;
                        const topY = circleBottomY - item.radiusPx * 2;
                        const lineEndX = circleCenterX + maxLegendRadius + 12;
                        return (
                          <g key={item.value}>
                            <circle
                              cx={circleCenterX}
                              cy={cy}
                              r={item.radiusPx}
                              fill={PROPORTIONAL_SYMBOL_CONFIG.fillColor}
                              fillOpacity={0.22}
                              stroke={PROPORTIONAL_SYMBOL_CONFIG.strokeColor}
                              strokeWidth={1.2}
                            />
                            <line
                              x1={circleCenterX}
                              y1={topY}
                              x2={lineEndX}
                              y2={topY}
                              stroke="#8E8B82"
                              strokeWidth={0.85}
                              strokeDasharray="2 2"
                            />
                            <text
                              x={lineEndX + 4}
                              y={topY + 3.5}
                              fontSize="9.5"
                              fontWeight="600"
                              fontFamily="var(--font-mono)"
                              fill="#2E2D29">
                              {item.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <div className="mb-2 text-[11px] italic text-[#7A7872]">
                    Tidak ada wilayah berproduksi pada tahun ini.
                  </div>
                )}

                <div className="space-y-1 border-t border-[#EFECE6] pt-1.5 text-[10.5px]">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-4 shrink-0 border"
                      style={{
                        backgroundColor: SPECIAL_VALUE_STYLES.zero.fillColor,
                        borderColor: SPECIAL_VALUE_STYLES.zero.strokeColor,
                      }}
                    />
                    <span className="text-[#5A5852]">
                      {SPECIAL_VALUE_STYLES.zero.labelProduksi}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-4 shrink-0 border border-dashed"
                      style={{
                        backgroundColor:
                          SPECIAL_VALUE_STYLES.nullData.fillColor,
                        borderColor: SPECIAL_VALUE_STYLES.nullData.strokeColor,
                      }}
                    />
                    <span className="text-[#5A5852]">
                      {SPECIAL_VALUE_STYLES.nullData.label}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* LEGENDA MODE 3: PRODUKTIVITAS (CHOROPLETH YlGn + 0 vs NULL) */}
            {activeMode === "produktivitas" && (
              <div>
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#7A7872]">
                  Produktivitas (Ton / Ha)
                </div>
                <div className="space-y-1 text-[10.5px]">
                  {[...productivityClasses].reverse().map((cls) => (
                    <div key={cls.id} className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-4 shrink-0 border"
                        style={{
                          backgroundColor: cls.fillColor,
                          borderColor: cls.strokeColor,
                        }}
                      />
                      <span className="font-mono text-[10px] text-[#2E2D29]">
                        {cls.label}
                      </span>
                    </div>
                  ))}

                  <div className="mt-1.5 space-y-1 border-t border-[#EFECE6] pt-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-4 shrink-0 border"
                        style={{
                          backgroundColor: SPECIAL_VALUE_STYLES.zero.fillColor,
                          borderColor: SPECIAL_VALUE_STYLES.zero.strokeColor,
                        }}
                      />
                      <span className="text-[#5A5852]">
                        {SPECIAL_VALUE_STYLES.zero.labelProduktivitas}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-4 shrink-0 border border-dashed"
                        style={{
                          backgroundColor:
                            SPECIAL_VALUE_STYLES.nullData.fillColor,
                          borderColor:
                            SPECIAL_VALUE_STYLES.nullData.strokeColor,
                        }}
                      />
                      <span className="text-[#5A5852]">
                        {SPECIAL_VALUE_STYLES.nullData.label}
                      </span>
                    </div>
                  </div>
                </div>
                {activeMeta.classificationNote && (
                  <div className="mt-1.5 text-[9.5px] leading-snug text-[#7A7872]">
                    Metode: {activeMeta.classificationNote}
                  </div>
                )}
              </div>
            )}

            {/* Footnote Sumber Data */}
            <div className="mt-2 border-t border-[#EFECE6] pt-1.5 font-mono text-[9px] leading-relaxed text-[#7A7872]">
              <div>Batas: {CARTOGRAPHIC_SOURCES.adminBoundary}</div>
              {activeMode !== "nominal" && (
                <div>
                  Data: {CARTOGRAPHIC_SOURCES.statistics}
                  {selectedYear ? ` (${selectedYear})` : ""}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
