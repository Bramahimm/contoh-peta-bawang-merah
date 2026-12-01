import Papa from "papaparse";
import {
  CHOROPLETH_POSITIVE_PALETTE,
  CHOROPLETH_SPECIAL_STYLES,
  DATA_URLS,
} from "@/config/layers";
import type {
  ChoroplethClass,
  JoinedKabKotaCollection,
  JoinedKabKotaFeature,
  JoinedKabKotaProperties,
  KabKotaFeatureCollection,
  KesesuaianWilayahSummary,
  ProduksiRow,
  ProduksiValueCategory,
  StatistikProvinsi,
  StatusVerifikasi,
  WilayahTertinggi,
} from "@/types/webgis";

interface RawProduksiCsvRow {
  kode_kab?: string;
  nama_kab?: string;
  tahun?: string;
  produksi_ton?: string;
  luas_panen_ha?: string;
  sumber?: string;
  status_verifikasi?: string;
}

const NULL_TOKENS = new Set(["", "null", "na", "n/a", "nan", "none"]);

/**
 * Parser angka ketat:
 * - "0"   -> 0
 * - ""    -> null (TIDAK PERNAH diubah menjadi 0)
 * - invalid -> null
 */
export function parseStrictNullableNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (NULL_TOKENS.has(trimmed.toLowerCase())) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseStatusVerifikasi(raw: unknown): StatusVerifikasi {
  const normalized = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (normalized === "terverifikasi") return "terverifikasi";
  if (normalized === "belum") return "belum";
  if (normalized === "dummy") return "dummy";
  return "tidak_diketahui";
}

function roundDecimal(value: number, precision = 3): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

export function formatNumberId(
  value: number | null,
  maxFractionDigits = 2,
): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatProduksiTon(value: number | null): string {
  if (value === null) return "Data tidak tersedia (NULL)";
  return `${formatNumberId(value, 2)} ton`;
}

export function formatLuasPanenHa(value: number | null): string {
  if (value === null) return "Data tidak tersedia (NULL)";
  return `${formatNumberId(value, 2)} ha`;
}

export function formatProduktivitas(
  produksiTon: number | null,
  luasPanenHa: number | null,
): string {
  if (produksiTon === null || luasPanenHa === null || luasPanenHa <= 0) {
    return "—";
  }
  const tonPerHa = produksiTon / luasPanenHa;
  return `${formatNumberId(tonPerHa, 2)} ton/ha`;
}

export function parseProduksiCsvText(csvText: string): ProduksiRow[] {
  const cleanedText = csvText.replace(/^\uFEFF/, "");

  const result = Papa.parse<RawProduksiCsvRow>(cleanedText, {
    header: true,
    skipEmptyLines: "greedy",
    dynamicTyping: false,
    transformHeader: (header) => header.trim(),
  });

  const rows: ProduksiRow[] = [];

  for (const raw of result.data) {
    const kodeKab = String(raw.kode_kab ?? "").trim();
    const tahunNum = parseStrictNullableNumber(raw.tahun);

    if (!kodeKab || tahunNum === null) {
      continue;
    }

    const sumberRaw = String(raw.sumber ?? "").trim();

    rows.push({
      kode_kab: kodeKab,
      nama_kab: String(raw.nama_kab ?? "").trim(),
      tahun: Math.trunc(tahunNum),
      produksi_ton: parseStrictNullableNumber(raw.produksi_ton),
      luas_panen_ha: parseStrictNullableNumber(raw.luas_panen_ha),
      sumber: sumberRaw.length > 0 ? sumberRaw : null,
      status_verifikasi: parseStatusVerifikasi(raw.status_verifikasi),
    });
  }

  return rows;
}

export async function fetchKabKotaGeoJson(): Promise<KabKotaFeatureCollection> {
  const response = await fetch(DATA_URLS.kabKotaGeoJson, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Gagal memuat batas administrasi (${response.status} ${response.statusText}).`,
    );
  }

  const data = (await response.json()) as KabKotaFeatureCollection;

  if (
    !data ||
    data.type !== "FeatureCollection" ||
    !Array.isArray(data.features)
  ) {
    throw new Error("Format GeoJSON batas kabupaten/kota tidak valid.");
  }

  return data;
}

export async function fetchProduksiCsv(): Promise<ProduksiRow[]> {
  const response = await fetch(DATA_URLS.produksiCsv, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Gagal memuat data produksi CSV (${response.status} ${response.statusText}).`,
    );
  }

  const text = await response.text();
  return parseProduksiCsvText(text);
}

/**
 * Mengembalikan daftar tahun unik secara otomatis dari CSV (urut terbaru ke lama).
 */
export function extractAvailableYears(rows: ProduksiRow[]): number[] {
  const yearSet = new Set<number>();
  for (const row of rows) {
    if (Number.isFinite(row.tahun)) {
      yearSet.add(row.tahun);
    }
  }
  return Array.from(yearSet).sort((a, b) => b - a);
}

function classifyProduksiValue(
  produksiTon: number | null,
): ProduksiValueCategory {
  if (produksiTon === null) return "null";
  if (produksiTon === 0) return "zero";
  if (produksiTon > 0) return "positive";
  return "null";
}

/**
 * Client-side join GeoJSON + CSV menggunakan kunci wajib kode_kab (String).
 * Menyediakan parameter opsional kesesuaianMap untuk integrasi fase skripsi.
 */
export function joinKabKotaWithProduksi(
  geojson: KabKotaFeatureCollection,
  rows: ProduksiRow[],
  selectedYear: number | null,
  kesesuaianMap?: Map<string, KesesuaianWilayahSummary>,
): JoinedKabKotaCollection {
  const rowByKode = new Map<string, ProduksiRow>();

  if (selectedYear !== null) {
    for (const row of rows) {
      if (row.tahun === selectedYear) {
        rowByKode.set(row.kode_kab.trim(), row);
      }
    }
  }

  const features: JoinedKabKotaFeature[] = geojson.features.map((feature) => {
    const kodeKab = String(feature.properties.kode_kab).trim();
    const namaKab = String(feature.properties.nama_kab).trim();
    const matchedRow = rowByKode.get(kodeKab) ?? null;

    const produksiTon = matchedRow ? matchedRow.produksi_ton : null;
    const luasPanenHa = matchedRow ? matchedRow.luas_panen_ha : null;

    const properties: JoinedKabKotaProperties = {
      kode_kab: kodeKab,
      nama_kab: namaKab,
      tipe: feature.properties.tipe,
      nama_kab_csv: matchedRow ? matchedRow.nama_kab : null,
      tahun: matchedRow ? matchedRow.tahun : selectedYear,
      produksi_ton: produksiTon,
      luas_panen_ha: luasPanenHa,
      sumber: matchedRow ? matchedRow.sumber : null,
      status_verifikasi: matchedRow ? matchedRow.status_verifikasi : null,
      join_matched: matchedRow !== null,
      value_category: classifyProduksiValue(produksiTon),
      kesesuaian: kesesuaianMap?.get(kodeKab) ?? null,
    };

    return {
      type: "Feature",
      id: kodeKab,
      geometry: feature.geometry,
      properties,
    };
  });

  return {
    type: "FeatureCollection",
    features,
  };
}

function selectPaletteColors(count: number): string[] {
  const palette = CHOROPLETH_POSITIVE_PALETTE;
  if (count <= 0) return [];
  if (count >= palette.length) return palette.slice(0, count);
  if (count === 1) return [palette[Math.floor(palette.length / 2)]];

  const selected: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const idx = Math.round((i * (palette.length - 1)) / (count - 1));
    selected.push(palette[idx]);
  }
  return selected;
}

/**
 * Menghitung kelas choropleth adaptif (kuantil) khusus untuk nilai > 0 ton.
 * Jika data tahun baru ditambahkan, rentang dan label otomatis menyesuaikan.
 */
export function computeAdaptiveChoroplethClasses(
  joined: JoinedKabKotaCollection,
): ChoroplethClass[] {
  const positiveValues = joined.features
    .map((f) => f.properties.produksi_ton)
    .filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0,
    )
    .sort((a, b) => a - b);

  if (positiveValues.length === 0) {
    return [];
  }

  const uniqueValues = Array.from(new Set(positiveValues));

  if (uniqueValues.length === 1) {
    const val = uniqueValues[0];
    return [
      {
        id: "class-0",
        min: val,
        max: val,
        minInclusive: true,
        maxInclusive: true,
        color: selectPaletteColors(1)[0],
        label: `${formatNumberId(val, 2)} ton`,
      },
    ];
  }

  const targetClassCount = Math.min(
    CHOROPLETH_POSITIVE_PALETTE.length,
    uniqueValues.length,
  );

  const upperBounds: number[] = [];
  const total = positiveValues.length;

  for (let i = 1; i <= targetClassCount; i += 1) {
    const rawIndex = Math.ceil((i * total) / targetClassCount) - 1;
    const clampedIndex = Math.min(total - 1, Math.max(0, rawIndex));
    const boundValue = positiveValues[clampedIndex];

    if (
      upperBounds.length === 0 ||
      boundValue > upperBounds[upperBounds.length - 1]
    ) {
      upperBounds.push(boundValue);
    }
  }

  const maxVal = positiveValues[total - 1];
  if (upperBounds[upperBounds.length - 1] < maxVal) {
    upperBounds.push(maxVal);
  }

  const colors = selectPaletteColors(upperBounds.length);
  const classes: ChoroplethClass[] = [];

  for (let i = 0; i < upperBounds.length; i += 1) {
    const prevBound = i === 0 ? 0 : upperBounds[i - 1];
    const currentBound = upperBounds[i];

    const label =
      i === 0
        ? `> 0 – ${formatNumberId(currentBound, 2)} ton`
        : `> ${formatNumberId(prevBound, 2)} – ${formatNumberId(currentBound, 2)} ton`;

    classes.push({
      id: `class-${i}`,
      min: prevBound,
      max: currentBound,
      minInclusive: false,
      maxInclusive: true,
      color: colors[i],
      label,
    });
  }

  return classes;
}

export function getChoroplethFillColor(
  properties: JoinedKabKotaProperties,
  classes: ChoroplethClass[],
): string {
  if (
    properties.value_category === "null" ||
    properties.produksi_ton === null
  ) {
    return CHOROPLETH_SPECIAL_STYLES.null.fillColor;
  }

  if (properties.value_category === "zero" || properties.produksi_ton === 0) {
    return CHOROPLETH_SPECIAL_STYLES.zero.fillColor;
  }

  const value = properties.produksi_ton;
  for (const cls of classes) {
    const passMin = cls.minInclusive ? value >= cls.min : value > cls.min;
    const passMax = cls.maxInclusive ? value <= cls.max : value < cls.max;
    if (passMin && passMax) {
      return cls.color;
    }
  }

  return classes.length > 0
    ? classes[classes.length - 1].color
    : CHOROPLETH_POSITIVE_PALETTE[0];
}

/**
 * Menghitung statistik ringkasan dinamis dari fitur yang telah di-join.
 */
export function computeStatistikProvinsi(
  joined: JoinedKabKotaCollection,
  selectedYear: number | null,
  allRows: ProduksiRow[],
): StatistikProvinsi {
  let totalWilayahJoined = 0;
  let totalProduksiTon = 0;
  let totalLuasPanenHa = 0;
  let jumlahBerproduksi = 0;
  let jumlahNol = 0;
  let jumlahNull = 0;
  let wilayahTertinggi: WilayahTertinggi | null = null;

  for (const feature of joined.features) {
    const props = feature.properties;

    if (props.join_matched) {
      totalWilayahJoined += 1;
    }

    if (props.value_category === "positive" && props.produksi_ton !== null) {
      jumlahBerproduksi += 1;
      totalProduksiTon += props.produksi_ton;

      if (
        wilayahTertinggi === null ||
        props.produksi_ton > wilayahTertinggi.produksi_ton
      ) {
        wilayahTertinggi = {
          kode_kab: props.kode_kab,
          nama_kab: props.nama_kab,
          produksi_ton: props.produksi_ton,
          luas_panen_ha: props.luas_panen_ha,
        };
      }
    } else if (props.value_category === "zero") {
      jumlahNol += 1;
    } else {
      jumlahNull += 1;
    }

    if (props.luas_panen_ha !== null && props.luas_panen_ha > 0) {
      totalLuasPanenHa += props.luas_panen_ha;
    }
  }

  const rowsForYear =
    selectedYear === null
      ? allRows
      : allRows.filter((row) => row.tahun === selectedYear);

  const jumlahBarisDummy = rowsForYear.filter(
    (row) => row.status_verifikasi === "dummy",
  ).length;

  return {
    tahun: selectedYear,
    totalWilayahGeo: joined.features.length,
    totalWilayahJoined,
    totalProduksiTon: roundDecimal(totalProduksiTon, 3),
    totalLuasPanenHa: roundDecimal(totalLuasPanenHa, 3),
    jumlahBerproduksi,
    jumlahNol,
    jumlahNull,
    adaDataDummy: jumlahBarisDummy > 0,
    jumlahBarisDummy,
    wilayahTertinggi,
  };
}
