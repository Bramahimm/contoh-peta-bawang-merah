import type {
  BasemapConfig,
  BasemapId,
  MapMode,
  MapModeMeta,
  ProportionalSymbolConfig,
  SuitabilityClass,
  ThesisLayerSlot,
} from "@/types/webgis";

/** Path relatif agar aman di Vercel maupun GitHub Pages (static export). */
export const DATA_PATHS = {
  geojson: "./data/lampung_kabkota.geojson",
  csv: "./data/produksi_bawang_merah.csv",
} as const;

/** Pengaturan awal kamera peta Provinsi Lampung. */
export const MAP_DEFAULTS = {
  center: [-4.85, 105.05] as [number, number],
  zoom: 8,
  minZoom: 7,
  maxZoom: 13,
} as const;

export const DEFAULT_BASEMAP_ID: BasemapId = "esri-gray";

/** Urutan tampilan tab mode peta di panel kiri. */
export const MAP_MODE_ORDER: readonly MapMode[] = [
  "nominal",
  "produksi",
  "produktivitas",
] as const;

/** Metadata kartografi 3 mode peta (sinkron dengan 3 Map Themes QGIS). */
export const MAP_MODES: Record<MapMode, MapModeMeta> = {
  nominal: {
    id: "nominal",
    index: "01",
    tabLabel: "Nominal",
    title: "Administrasi Wilayah",
    subtitle: "Identitas 15 kabupaten/kota tanpa tingkatan numerik",
    skalaData: "Nominal",
    metodeVisualisasi: "Kategorikal (15 Warna)",
    unit: null,
    description:
      "Data nominal bersifat kualitatif dan hanya membedakan identitas tiap wilayah dengan 15 rona setara tanpa gradasi.",
  },
  produksi: {
    id: "produksi",
    index: "02",
    tabLabel: "Produksi",
    title: "Produksi Bawang Merah",
    subtitle: "Total produksi tahunan per kabupaten/kota (ton)",
    skalaData: "Rasio Absolut",
    metodeVisualisasi: "Simbol Proporsional (Luas)",
    unit: "ton",
    description:
      "Total produksi (ton) adalah data rasio absolut, sehingga divisualisasikan dengan lingkaran proporsional berbasis luas (r ∝ √nilai) di atas poligon netral.",
  },
  produktivitas: {
    id: "produktivitas",
    index: "03",
    tabLabel: "Produktivitas",
    title: "Produktivitas Bawang Merah",
    subtitle: "Rasio produksi terhadap luas panen (ton/ha)",
    skalaData: "Rasio Relatif",
    metodeVisualisasi: "Choropleth Sekuensial (YlGn)",
    unit: "ton/ha",
    description:
      "Produktivitas (produksi ÷ luas panen) merupakan data rasio relatif ternormalisasi per hektare, sah dipetakan memakai choropleth gradasi.",
    classificationNote:
      "4 kelas Natural Breaks (Jenks) pada wilayah berproduksi",
  },
};

/** Tiga peta dasar bebas API key (tanpa watermark CARTO). */
export const BASEMAPS: Record<BasemapId, BasemapConfig> = {
  "esri-gray": {
    id: "esri-gray",
    name: "Esri Light",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
    maxZoom: 16,
  },
  osm: {
    id: "osm",
    name: "OpenStreetMap",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  "atlas-paper": {
    id: "atlas-paper",
    name: "Polos",
    url: null,
    attribution: "Kanvas Kartografi Polos",
    maxZoom: 18,
  },
};

/**
 * Layer label referensi tambahan untuk Esri Light (bebas API key),
 * menampilkan nama provinsi tetangga (Sumatera Selatan, Bengkulu, Banten) secara halus.
 */
export const BASEMAP_REFERENCE_URLS: Partial<Record<BasemapId, string>> = {
  "esri-gray":
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
};

/**
 * Mode 1 (Nominal): 15 rona kualitatif setara per kode_kab.
 * Dirancang agar setiap wilayah yang saling berbatasan memiliki kontras warna yang jelas.
 */
export const NOMINAL_COLOR_BY_KODE: Record<string, string> = {
  "1801": "#A992CF", // Lampung Barat
  "1802": "#DF94B0", // Tanggamus
  "1803": "#E08688", // Lampung Selatan
  "1804": "#7A99C7", // Lampung Timur
  "1805": "#DCD47E", // Lampung Tengah
  "1806": "#8FA8DE", // Lampung Utara
  "1807": "#D9BD7E", // Way Kanan
  "1808": "#7AC3A7", // Tulang Bawang
  "1809": "#A6CB8A", // Pesawaran
  "1810": "#6BC4C9", // Pringsewu
  "1811": "#8EB8D9", // Mesuji
  "1812": "#E39A6F", // Tulang Bawang Barat
  "1813": "#8AC48E", // Pesisir Barat
  "1871": "#C992C2", // Kota Bandar Lampung
  "1872": "#B9D47C", // Kota Metro
};

export const NOMINAL_POLYGON_STYLE = {
  fillOpacity: 0.78,
  strokeColor: "#4A4945",
  strokeWeight: 1.1,
  fallbackFill: "#D8D6D0",
} as const;

/**
 * Aturan warna khusus yang memisahkan tegas 0 (tidak berproduksi) dan NULL (tidak ada data),
 * konsisten dengan aturan Rule-based QGIS.
 */
export const SPECIAL_VALUE_STYLES = {
  zero: {
    fillColor: "#EEEDE9",
    strokeColor: "#B5B2AA",
    strokeWeight: 1,
    fillOpacity: 0.92,
    dashArray: undefined as string | undefined,
    labelProduksi: "Tidak berproduksi (0 ton)",
    labelProduktivitas: "Tidak berproduksi (0 ton/ha)",
  },
  nullData: {
    fillColor: "#D8D6D0",
    strokeColor: "#6B6963",
    strokeWeight: 1.1,
    fillOpacity: 0.88,
    dashArray: "5 4",
    label: "Tidak ada data (NULL)",
  },
} as const;

/**
 * Mode 2 (Rasio Absolut - Produksi Ton):
 * Poligon netral + simbol lingkaran merah marun proporsional berbasis luas.
 */
export const PROPORTIONAL_SYMBOL_CONFIG: ProportionalSymbolConfig = {
  fillColor: "#9E2A2B",
  fillOpacity: 0.72,
  strokeColor: "#5C1617",
  strokeWeight: 1.35,
  minRadiusPx: 5,
  maxRadiusPx: 30,
  neutralPolygonFill: "#FAF9F7",
  neutralPolygonStroke: "#B5B2AA",
};

/**
 * Mode 3 (Rasio Relatif - Produktivitas Ton/Ha):
 * Palet sekuensial 4 kelas ColorBrewer YlGn (identik dengan QGIS R4).
 */
export const PRODUCTIVITY_CHOROPLETH_RAMP = [
  {
    id: "rendah",
    tierName: "Rendah",
    fillColor: "#F7FCB9",
    strokeColor: "#1B4332",
  },
  {
    id: "sedang",
    tierName: "Sedang",
    fillColor: "#ADDD8E",
    strokeColor: "#1B4332",
  },
  {
    id: "tinggi",
    tierName: "Tinggi",
    fillColor: "#41AB5D",
    strokeColor: "#1B4332",
  },
  {
    id: "sangat-tinggi",
    tierName: "Sangat Tinggi",
    fillColor: "#006837",
    strokeColor: "#0B291C",
  },
] as const;

/** Sumber data statis untuk footer sidebar & legenda peta. */
export const CARTOGRAPHIC_SOURCES = {
  adminBoundary: "HDX Indonesia COD-AB (EPSG:4326)",
  statistics: "BPS Prov. Lampung",
} as const;

/* ============================================================================
 * SLOT MODULAR FASE SKRIPSI (Default nonaktif sampai layer hasil WLC siap)
 * ============================================================================ */

export const SUITABILITY_CLASS_META: Record<
  SuitabilityClass,
  { label: string; color: string; indexRange: string }
> = {
  S1: { label: "Sangat Sesuai (S1)", color: "#15803d", indexRange: "≥ 3,25" },
  S2: {
    label: "Cukup Sesuai (S2)",
    color: "#84cc16",
    indexRange: "2,50 – < 3,25",
  },
  S3: {
    label: "Sesuai Marginal (S3)",
    color: "#facc15",
    indexRange: "1,75 – < 2,50",
  },
  N: { label: "Tidak Sesuai (N)", color: "#9e2a2b", indexRange: "< 1,75" },
};

export const THESIS_LAYER_SLOTS: readonly ThesisLayerSlot[] = [
  {
    id: "kesesuaian-lahan",
    name: "Kesesuaian Lahan (Fuzzy AHP + WLC)",
    description:
      "Overlay poligon kelas S1, S2, S3, dan N hasil evaluasi kriteria biofisik.",
    enabled: false,
    dataPath: "./data/kesesuaian_lahan_lampung.geojson",
    geometryType: "polygon",
  },
  {
    id: "batas-desa",
    name: "Batas Administrasi Desa (Level 4)",
    description:
      "Layer batas desa untuk analisis kesesuaian lahan skala detail.",
    enabled: false,
    dataPath: "./data/lampung_batas_desa.geojson",
    geometryType: "boundary",
  },
] as const;
