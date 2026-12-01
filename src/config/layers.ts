import type {
  BasemapConfig,
  BasemapId,
  ChoroplethSpecialStyle,
  KesesuaianKelasConfig,
  ThesisFeatureFlags,
  ThesisLayerSlotConfig,
} from "@/types/webgis";

const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() ?? "";
export const APP_BASE_PATH =
  rawBasePath && !rawBasePath.startsWith("/") ? `/${rawBasePath}` : rawBasePath;

export function withBasePath(relativePath: string): string {
  const cleanPath = relativePath.startsWith("/")
    ? relativePath
    : `/${relativePath}`;
  return `${APP_BASE_PATH}${cleanPath}`;
}

export const DATA_URLS = {
  kabKotaGeoJson: withBasePath("/data/lampung_kabkota.geojson"),
  produksiCsv: withBasePath("/data/produksi_bawang_merah.csv"),
  // Slot data opsional untuk fase skripsi
  batasDesaGeoJson: withBasePath("/data/lampung_desa.geojson"),
  kesesuaianKabKotaCsv: withBasePath("/data/kesesuaian_lahan_kabkota.csv"),
  kesesuaianOverlayGeoJson: withBasePath(
    "/data/kesesuaian_lahan_bawang_merah.geojson",
  ),
} as const;

export const LAMPUNG_MAP_VIEW = {
  center: [-4.85, 105.1] as [number, number],
  zoom: 8,
  minZoom: 7,
  maxZoom: 16,
  fitBoundsPadding: [28, 28] as [number, number],
};

export const DEFAULT_BASEMAP_ID: BasemapId = "carto_light";

export const BASEMAPS: Record<BasemapId, BasemapConfig> = {
  carto_light: {
    id: "carto_light",
    name: "Esri Light Gray (Terang)",
    shortName: "Esri Light",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
    maxZoom: 16,
  },
  osm: {
    id: "osm",
    name: "OpenStreetMap Standar",
    shortName: "OpenStreetMap",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
};

export const BASEMAP_LIST: BasemapConfig[] = [
  BASEMAPS.carto_light,
  BASEMAPS.osm,
];

/**
 * Palet sekuensial kartografi 5 tingkat bernuansa kulit bawang merah
 * (terracotta lembut hingga burgundy pekat) untuk wilayah berproduksi (> 0 ton).
 */
export const CHOROPLETH_POSITIVE_PALETTE: string[] = [
  "#F5DDD1",
  "#E4A893",
  "#C96E5A",
  "#A13D3A",
  "#661C24",
];

export const CHOROPLETH_POSITIVE_STROKE = {
  color: "#FAF9F6",
  weight: 1.15,
  fillOpacity: 0.88,
};

export const CHOROPLETH_HOVER_STYLE = {
  weight: 2.2,
  color: "#1C1917",
  fillOpacity: 0.95,
};

export const CHOROPLETH_SELECTED_STYLE = {
  weight: 2.6,
  color: "#1B3B5F",
  fillOpacity: 0.95,
};

/**
 * Kontrak visual ketat 0 vs NULL:
 * - zero: abu-abu kertas hangat, border solid (resmi tercatat tidak berproduksi)
 * - null: abu-abu kebiruan, border putus-putus (sel kosong / tidak ada di CSV)
 */
export const CHOROPLETH_SPECIAL_STYLES: Record<
  "zero" | "null",
  ChoroplethSpecialStyle
> = {
  zero: {
    fillColor: "#E6E2DA",
    strokeColor: "#8C857B",
    weight: 1.15,
    fillOpacity: 0.85,
    label: "0 ton (Tidak berproduksi)",
    description: "Tercatat resmi sebesar 0 pada data sumber.",
  },
  null: {
    fillColor: "#D4D9DF",
    strokeColor: "#475569",
    weight: 1.4,
    dashArray: "4 3",
    fillOpacity: 0.68,
    label: "Data tidak tersedia (NULL)",
    description: "Sel kosong atau wilayah tidak ditemukan pada tabel CSV.",
  },
};

/* ============================================================================
 * SLOT MODULAR FASE SKRIPSI (Default: seluruhnya nonaktif)
 * Ubah enabled / flag ke true saat data hasil WLC & batas desa siap.
 * ============================================================================ */

export const KESESUAIAN_CLASSES: KesesuaianKelasConfig[] = [
  {
    kelas: "S1",
    label: "S1 — Sangat Sesuai",
    rentangIndeks: "≥ 3,25",
    minIndeks: 3.25,
    maxIndeks: 4.0,
    color: "#2D6A4F",
  },
  {
    kelas: "S2",
    label: "S2 — Cukup Sesuai",
    rentangIndeks: "2,50 – <3,25",
    minIndeks: 2.5,
    maxIndeks: 3.25,
    color: "#74A557",
  },
  {
    kelas: "S3",
    label: "S3 — Sesuai Marginal",
    rentangIndeks: "1,75 – <2,50",
    minIndeks: 1.75,
    maxIndeks: 2.5,
    color: "#D99B38",
  },
  {
    kelas: "N",
    label: "N — Tidak Sesuai",
    rentangIndeks: "< 1,75",
    minIndeks: 1.0,
    maxIndeks: 1.75,
    color: "#B84A39",
  },
];

export const THESIS_FEATURE_FLAGS: ThesisFeatureFlags = {
  enableSuitabilityOverlay: false,
  enableSuitabilityPopupTable: false,
  enableVillageBoundaryLayer: false,
};

export const THESIS_LAYER_SLOTS: ThesisLayerSlotConfig[] = [
  {
    id: "kesesuaian_bawang_merah",
    title: "Kesesuaian Lahan Bawang Merah (Fuzzy AHP-WLC)",
    description:
      "Overlay zonasi kelas kesesuaian S1, S2, S3, dan N hasil pembobotan 8 kriteria biofisik.",
    enabled: false,
    dataUrl: DATA_URLS.kesesuaianOverlayGeoJson,
    adminLevel: "kabkota",
    legendItems: KESESUAIAN_CLASSES,
  },
  {
    id: "batas_desa",
    title: "Batas Administrasi Desa (Level 4)",
    description:
      "Layer batas desa Provinsi Lampung untuk rekapitulasi kesesuaian lahan skala detail.",
    enabled: false,
    dataUrl: DATA_URLS.batasDesaGeoJson,
    adminLevel: "desa",
  },
];
