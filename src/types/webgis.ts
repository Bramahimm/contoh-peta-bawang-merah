import type {
  Feature,
  FeatureCollection,
  MultiPolygon,
  Polygon,
} from "geojson";

/** Tiga mode peta tematik sesuai skala data GIS (sinkron dengan 3 Map Themes QGIS). */
export type MapMode = "nominal" | "produksi" | "produktivitas";

export type SkalaDataGis = "Nominal" | "Rasio Absolut" | "Rasio Relatif";

export type TipeWilayah = "Kabupaten" | "Kota";

export type StatusVerifikasi = "terverifikasi" | "belum" | "dummy";

/** Tiga peta dasar bebas API key (tanpa CARTO). */
export type BasemapId = "esri-gray" | "atlas-paper" | "osm";

/** Properti persis milik lampung_kabkota.geojson (3 kolom kontrak). */
export interface KabupatenProperties {
  kode_kab: string;
  nama_kab: string;
  tipe: TipeWilayah | string;
}

export type LampungFeature = Feature<
  Polygon | MultiPolygon,
  KabupatenProperties
>;

export type LampungFeatureCollection = FeatureCollection<
  Polygon | MultiPolygon,
  KabupatenProperties
>;

/** Satu baris hasil parsing ketat produksi_bawang_merah.csv (sel kosong -> null, BUKAN 0). */
export interface ProduksiCsvRow {
  kode_kab: string;
  nama_kab: string;
  tahun: number;
  produksi_ton: number | null;
  luas_panen_ha: number | null;
  sumber: string;
  status_verifikasi: StatusVerifikasi;
}

/** Hasil client-side join GeoJSON + CSV via kode_kab untuk 1 tahun aktif. */
export interface JoinedRegionData {
  kode_kab: string;
  nama_kab: string;
  tipe: string;
  tahun: number | null;
  produksi_ton: number | null;
  luas_panen_ha: number | null;
  /**
   * Rasio relatif (produksi_ton / luas_panen_ha):
   * - null : jika produksi_ton atau luas_panen_ha bernilai null / tidak ada data
   * - 0    : jika tercatat resmi 0 ton atau 0 ha
   * - > 0  : nilai produktivitas terhitung (ton/ha)
   */
  produktivitas_ton_ha: number | null;
  sumber: string | null;
  status_verifikasi: StatusVerifikasi | null;
  isMatched: boolean;
}

/** Metadata kartografi untuk setiap mode peta. */
export interface MapModeMeta {
  id: MapMode;
  index: string;
  tabLabel: string;
  title: string;
  subtitle: string;
  skalaData: SkalaDataGis;
  metodeVisualisasi: string;
  unit: string | null;
  description: string;
  classificationNote?: string;
}

/** Satu kelas warna pada peta choropleth (Mode 3: Produktivitas). */
export interface ChoroplethClass {
  id: string;
  label: string;
  min: number;
  max: number | null;
  fillColor: string;
  strokeColor: string;
}

/** Konfigurasi simbol proporsional berbasis luas (Mode 2: Produksi Ton). */
export interface ProportionalSymbolConfig {
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeWeight: number;
  minRadiusPx: number;
  maxRadiusPx: number;
  neutralPolygonFill: string;
  neutralPolygonStroke: string;
}

/** Satu tingkatan lingkaran untuk legenda bertingkat simbol proporsional. */
export interface ProportionalLegendItem {
  value: number;
  label: string;
  radiusPx: number;
}

/** Konfigurasi peta dasar (url null berarti kanvas atlas polos tanpa tile eksternal). */
export interface BasemapConfig {
  id: BasemapId;
  name: string;
  url: string | null;
  attribution: string;
  maxZoom: number;
}

/** Ringkasan statistik dinamis untuk tahun aktif. */
export interface YearSummaryStats {
  tahun: number | null;
  totalWilayah: number;
  matchedCount: number;
  totalProduksiTon: number;
  totalLuasPanenHa: number;
  produktivitasAgregatTonHa: number | null;
  jumlahBerproduksi: number;
  jumlahNol: number;
  jumlahNull: number;
  hasDummyData: boolean;
  topProduksi: { nama_kab: string; nilai: number } | null;
  topProduktivitas: { nama_kab: string; nilai: number } | null;
}

/** Titik centroid daratan terluas untuk label wilayah & pusat simbol proporsional. */
export interface RegionCentroid {
  kode_kab: string;
  nama_kab: string;
  lat: number;
  lng: number;
}

/* ============================================================================
 * SLOT MODULAR FASE SKRIPSI (Fuzzy AHP + WLC S1/S2/S3/N & Batas Desa)
 * ============================================================================ */

export type SuitabilityClass = "S1" | "S2" | "S3" | "N";

export interface SuitabilityAreaBreakdown {
  kelas: SuitabilityClass;
  label: string;
  luasHa: number;
  persentase: number;
}

export interface ThesisLayerSlot {
  id: "kesesuaian-lahan" | "batas-desa";
  name: string;
  description: string;
  enabled: boolean;
  dataPath: string;
  geometryType: "polygon" | "boundary";
}
