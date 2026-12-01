import type * as GeoJSON from "geojson";

export type WilayahTipe = "Kabupaten" | "Kota" | (string & {});

export type StatusVerifikasi =
  | "terverifikasi"
  | "belum"
  | "dummy"
  | "tidak_diketahui";

export interface KabKotaProperties {
  kode_kab: string;
  nama_kab: string;
  tipe: WilayahTipe;
}

export type KabKotaGeometry = GeoJSON.Polygon | GeoJSON.MultiPolygon;

export type KabKotaFeature = GeoJSON.Feature<
  KabKotaGeometry,
  KabKotaProperties
>;

export type KabKotaFeatureCollection = GeoJSON.FeatureCollection<
  KabKotaGeometry,
  KabKotaProperties
>;

export interface ProduksiRow {
  kode_kab: string;
  nama_kab: string;
  tahun: number;

  produksi_ton: number | null;

  luas_panen_ha: number | null;
  sumber: string | null;
  status_verifikasi: StatusVerifikasi;
}

export type ProduksiValueCategory = "positive" | "zero" | "null";

export interface JoinedKabKotaProperties extends KabKotaProperties {
  nama_kab_csv: string | null;
  tahun: number | null;
  produksi_ton: number | null;
  luas_panen_ha: number | null;
  sumber: string | null;
  status_verifikasi: StatusVerifikasi | null;
  join_matched: boolean;
  value_category: ProduksiValueCategory;
  /** Slot opsional fase skripsi: ringkasan luas kelas kesesuaian per wilayah */
  kesesuaian: KesesuaianWilayahSummary | null;
}

export type JoinedKabKotaFeature = GeoJSON.Feature<
  KabKotaGeometry,
  JoinedKabKotaProperties
>;

export type JoinedKabKotaCollection = GeoJSON.FeatureCollection<
  KabKotaGeometry,
  JoinedKabKotaProperties
>;

export interface ChoroplethClass {
  id: string;
  min: number;
  max: number;
  minInclusive: boolean;
  maxInclusive: boolean;
  color: string;
  label: string;
}

export interface ChoroplethSpecialStyle {
  fillColor: string;
  strokeColor: string;
  weight: number;
  dashArray?: string;
  fillOpacity: number;
  label: string;
  description: string;
}

export interface WilayahTertinggi {
  kode_kab: string;
  nama_kab: string;
  produksi_ton: number;
  luas_panen_ha: number | null;
}

export interface StatistikProvinsi {
  tahun: number | null;
  totalWilayahGeo: number;
  totalWilayahJoined: number;
  totalProduksiTon: number;
  totalLuasPanenHa: number;
  jumlahBerproduksi: number;
  jumlahNol: number;
  jumlahNull: number;
  adaDataDummy: boolean;
  jumlahBarisDummy: number;
  wilayahTertinggi: WilayahTertinggi | null;
}

export type BasemapId = "carto_light" | "osm";

export interface BasemapConfig {
  id: BasemapId;
  name: string;
  shortName: string;
  url: string;
  attribution: string;
  maxZoom: number;
  subdomains?: string;
}

export interface RegionLabelPoint {
  kode_kab: string;
  nama_kab: string;
  tipe: WilayahTipe;
  lat: number;
  lng: number;
}

/* ============================================================================
 * SLOT MODULAR FASE SKRIPSI (Kesesuaian Lahan Fuzzy AHP-WLC & Batas Desa)
 * Default dinonaktifkan di src/config/layers.ts (enabled: false)
 * ============================================================================ */

export type KesesuaianKelas = "S1" | "S2" | "S3" | "N";

export interface KesesuaianKelasConfig {
  kelas: KesesuaianKelas;
  label: string;
  rentangIndeks: string;
  minIndeks: number;
  maxIndeks: number | null;
  color: string;
}

export interface KesesuaianWilayahSummary {
  kode_wilayah: string;
  level: "kabkota" | "desa";
  luas_s1_ha: number | null;
  luas_s2_ha: number | null;
  luas_s3_ha: number | null;
  luas_n_ha: number | null;
  total_luas_ha: number | null;
  kelas_dominan: KesesuaianKelas | null;
}

export type ThesisLayerId = "kesesuaian_bawang_merah" | "batas_desa";

export interface ThesisLayerSlotConfig {
  id: ThesisLayerId;
  title: string;
  description: string;
  enabled: boolean;
  dataUrl: string;
  adminLevel: "kabkota" | "desa";
  legendItems?: KesesuaianKelasConfig[];
}

export interface ThesisFeatureFlags {
  enableSuitabilityOverlay: boolean;
  enableSuitabilityPopupTable: boolean;
  enableVillageBoundaryLayer: boolean;
}
