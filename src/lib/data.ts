import Papa from "papaparse";
import {
  DATA_PATHS,
  PRODUCTIVITY_CHOROPLETH_RAMP,
  PROPORTIONAL_SYMBOL_CONFIG,
} from "@/config/layers";
import type {
  ChoroplethClass,
  JoinedRegionData,
  LampungFeatureCollection,
  ProduksiCsvRow,
  ProportionalLegendItem,
  ProportionalSymbolConfig,
  StatusVerifikasi,
  YearSummaryStats,
} from "@/types/webgis";

const VALID_STATUS: ReadonlySet<StatusVerifikasi> = new Set([
  "terverifikasi",
  "belum",
  "dummy",
]);

/** Format angka ke gaya Indonesia (pemisah ribuan titik, desimal koma). */
export function formatNumberId(value: number, maxFractionDigits = 2): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

/** Format angka dengan jumlah desimal tetap (misal untuk kelas produktivitas). */
export function formatFixedId(value: number, fractionDigits = 2): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

/**
 * Parser angka ketat:
 * - String kosong / whitespace / undefined -> null (TIDAK BOLEH menjadi 0)
 * - "0" -> 0 (resmi tidak berproduksi)
 */
function parseStrictNumber(raw: string | undefined): number | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeStatus(raw: string | undefined): StatusVerifikasi {
  const normalized = (raw ?? "").trim().toLowerCase() as StatusVerifikasi;
  return VALID_STATUS.has(normalized) ? normalized : "belum";
}

/** Parse teks CSV produksi bawang merah sesuai kontrak 7 kolom. */
export function parseProduksiCsv(csvText: string): ProduksiCsvRow[] {
  const result = Papa.parse<Record<string, string | undefined>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
  });

  const rows: ProduksiCsvRow[] = [];

  for (const raw of result.data) {
    const kodeKab = (raw.kode_kab ?? "").trim();
    const tahunNum = parseStrictNumber(raw.tahun);

    if (!kodeKab || tahunNum === null) {
      continue;
    }

    rows.push({
      kode_kab: kodeKab,
      nama_kab: (raw.nama_kab ?? "").trim(),
      tahun: Math.trunc(tahunNum),
      produksi_ton: parseStrictNumber(raw.produksi_ton),
      luas_panen_ha: parseStrictNumber(raw.luas_panen_ha),
      sumber: (raw.sumber ?? "").trim(),
      status_verifikasi: normalizeStatus(raw.status_verifikasi),
    });
  }

  return rows;
}

/** Memuat GeoJSON batas wilayah dan CSV produksi secara paralel dari public/data/. */
export async function loadWebGisData(): Promise<{
  geojson: LampungFeatureCollection;
  rows: ProduksiCsvRow[];
}> {
  const [geoResponse, csvResponse] = await Promise.all([
    fetch(DATA_PATHS.geojson, { cache: "no-cache" }),
    fetch(DATA_PATHS.csv, { cache: "no-cache" }),
  ]);

  if (!geoResponse.ok) {
    throw new Error(
      `Gagal memuat GeoJSON (${geoResponse.status} ${geoResponse.statusText}).`,
    );
  }
  if (!csvResponse.ok) {
    throw new Error(
      `Gagal memuat CSV produksi (${csvResponse.status} ${csvResponse.statusText}).`,
    );
  }

  const [geojson, csvText] = await Promise.all([
    geoResponse.json() as Promise<LampungFeatureCollection>,
    csvResponse.text(),
  ]);

  const rows = parseProduksiCsv(csvText);
  return { geojson, rows };
}

/** Daftar tahun unik dari CSV, diurutkan dari tahun terbaru ke terlama. */
export function getAvailableYears(rows: ProduksiCsvRow[]): number[] {
  const uniqueYears = new Set<number>();
  for (const row of rows) {
    uniqueYears.add(row.tahun);
  }
  return Array.from(uniqueYears).sort((a, b) => b - a);
}

/**
 * Menghitung rasio produktivitas (ton/ha) secara aman:
 * - Jika produksi atau luas panen null -> null (tidak ada data)
 * - Jika produksi 0 atau luas panen 0 -> 0 (tidak berproduksi, mencegah pembagian 0)
 * - Selain itu -> produksi_ton / luas_panen_ha
 */
export function computeProduktivitas(
  produksiTon: number | null,
  luasPanenHa: number | null,
): number | null {
  if (produksiTon === null || luasPanenHa === null) {
    return null;
  }
  if (produksiTon === 0 || luasPanenHa === 0) {
    return 0;
  }
  return produksiTon / luasPanenHa;
}

/** Client-side join GeoJSON + CSV menggunakan kunci kode_kab (String) untuk 1 tahun aktif. */
export function joinRegionsForYear(
  geojson: LampungFeatureCollection,
  rows: ProduksiCsvRow[],
  tahun: number | null,
): Map<string, JoinedRegionData> {
  const csvByKode = new Map<string, ProduksiCsvRow>();

  if (tahun !== null) {
    for (const row of rows) {
      if (row.tahun === tahun) {
        csvByKode.set(row.kode_kab, row);
      }
    }
  }

  const joined = new Map<string, JoinedRegionData>();

  for (const feature of geojson.features) {
    const props = feature.properties;
    const kodeKab = String(props.kode_kab).trim();
    const matchedRow = csvByKode.get(kodeKab);

    if (!matchedRow) {
      joined.set(kodeKab, {
        kode_kab: kodeKab,
        nama_kab: props.nama_kab,
        tipe: props.tipe,
        tahun,
        produksi_ton: null,
        luas_panen_ha: null,
        produktivitas_ton_ha: null,
        sumber: null,
        status_verifikasi: null,
        isMatched: false,
      });
      continue;
    }

    joined.set(kodeKab, {
      kode_kab: kodeKab,
      nama_kab: props.nama_kab,
      tipe: props.tipe,
      tahun: matchedRow.tahun,
      produksi_ton: matchedRow.produksi_ton,
      luas_panen_ha: matchedRow.luas_panen_ha,
      produktivitas_ton_ha: computeProduktivitas(
        matchedRow.produksi_ton,
        matchedRow.luas_panen_ha,
      ),
      sumber: matchedRow.sumber,
      status_verifikasi: matchedRow.status_verifikasi,
      isMatched: true,
    });
  }

  return joined;
}

/**
 * Algoritma optimal 1D Fisher-Jenks Natural Breaks (Dynamic Programming)
 * untuk memecah nilai positif menjadi k kelas dengan variansi dalam kelas minimum.
 */
function computeJenksUpperBounds(
  sortedValues: number[],
  numClasses: number,
): number[] {
  const n = sortedValues.length;
  if (n === 0) {
    return [];
  }

  const k = Math.min(numClasses, n);
  if (k <= 1) {
    return [sortedValues[n - 1]];
  }

  // cost[i][j] = Sum of Squared Deviations untuk subarray sortedValues[i..j]
  const cost: number[][] = Array.from({ length: n }, () =>
    new Array<number>(n).fill(0),
  );
  for (let i = 0; i < n; i += 1) {
    let sum = 0;
    let sumSq = 0;
    for (let j = i; j < n; j += 1) {
      const val = sortedValues[j];
      sum += val;
      sumSq += val * val;
      const count = j - i + 1;
      const mean = sum / count;
      cost[i][j] = Math.max(0, sumSq - count * mean * mean);
    }
  }

  const dp: number[][] = Array.from({ length: k + 1 }, () =>
    new Array<number>(n).fill(Number.POSITIVE_INFINITY),
  );
  const split: number[][] = Array.from({ length: k + 1 }, () =>
    new Array<number>(n).fill(-1),
  );

  for (let j = 0; j < n; j += 1) {
    dp[1][j] = cost[0][j];
    split[1][j] = 0;
  }

  for (let c = 2; c <= k; c += 1) {
    for (let j = c - 1; j < n; j += 1) {
      for (let i = c - 1; i <= j; i += 1) {
        const candidate = dp[c - 1][i - 1] + cost[i][j];
        if (candidate < dp[c][j]) {
          dp[c][j] = candidate;
          split[c][j] = i;
        }
      }
    }
  }

  const bounds: number[] = [];
  let endIdx = n - 1;
  for (let c = k; c >= 1; c -= 1) {
    const startIdx = split[c][endIdx];
    bounds.push(sortedValues[endIdx]);
    endIdx = startIdx - 1;
  }
  bounds.reverse();

  // Pastikan batas atas selalu naik ketat (menghindari rentang kosong jika ada nilai kembar)
  const uniqueBounds: number[] = [];
  for (const bound of bounds) {
    if (
      uniqueBounds.length === 0 ||
      bound > uniqueBounds[uniqueBounds.length - 1]
    ) {
      uniqueBounds.push(bound);
    }
  }
  return uniqueBounds;
}

/**
 * Membangun kelas choropleth adaptif (Natural Breaks) untuk Mode 3 (Produktivitas ton/ha).
 * Khusus wilayah dengan produktivitas > 0 (0 dan NULL ditangani aturan warna terpisah).
 */
export function buildProductivityClasses(
  joinedMap: Map<string, JoinedRegionData>,
): ChoroplethClass[] {
  const positiveValues = Array.from(joinedMap.values())
    .map((item) => item.produktivitas_ton_ha)
    .filter((val): val is number => val !== null && val > 0)
    .sort((a, b) => a - b);

  if (positiveValues.length === 0) {
    return [];
  }

  const distinctCount = new Set(positiveValues).size;
  const targetClasses = Math.min(
    PRODUCTIVITY_CHOROPLETH_RAMP.length,
    distinctCount,
  );
  const upperBounds = computeJenksUpperBounds(positiveValues, targetClasses);

  return upperBounds.map((upper, index) => {
    const ramp =
      PRODUCTIVITY_CHOROPLETH_RAMP[index] ??
      PRODUCTIVITY_CHOROPLETH_RAMP[PRODUCTIVITY_CHOROPLETH_RAMP.length - 1];
    const isLast = index === upperBounds.length - 1;
    const lower = index === 0 ? 0 : upperBounds[index - 1];

    const rangeLabel =
      upperBounds.length === 1
        ? `> 0 ton/ha (${formatFixedId(upper, 2)})`
        : isLast
          ? `> ${formatFixedId(lower, 2)} ton/ha`
          : `> ${index === 0 ? "0" : formatFixedId(lower, 2)} – ${formatFixedId(upper, 2)} ton/ha`;

    return {
      id: ramp.id,
      label: `${ramp.tierName} (${rangeLabel})`,
      min: lower,
      max: isLast ? null : upper,
      fillColor: ramp.fillColor,
      strokeColor: ramp.strokeColor,
    };
  });
}

/** Mencocokkan nilai produktivitas (> 0) ke kelas choropleth yang sesuai. */
export function getProductivityClass(
  produktivitas: number | null,
  classes: ChoroplethClass[],
): ChoroplethClass | null {
  if (produktivitas === null || produktivitas <= 0 || classes.length === 0) {
    return null;
  }

  for (const cls of classes) {
    if (cls.max === null) {
      if (produktivitas > cls.min) {
        return cls;
      }
    } else if (produktivitas > cls.min && produktivitas <= cls.max) {
      return cls;
    }
  }

  return classes[classes.length - 1];
}

/** Nilai produksi maksimum (> 0) pada tahun aktif sebagai acuan skala simbol proporsional. */
export function getMaxProduksiTon(
  joinedMap: Map<string, JoinedRegionData>,
): number {
  let maxVal = 0;
  for (const region of joinedMap.values()) {
    if (region.produksi_ton !== null && region.produksi_ton > maxVal) {
      maxVal = region.produksi_ton;
    }
  }
  return maxVal;
}

/**
 * Menghitung jari-jari lingkaran proporsional berbasis LUAS (r ∝ √nilai),
 * sinkron dengan metode Surface di QGIS Size Assistant.
 */
export function calculateProportionalRadius(
  produksiTon: number | null,
  maxProduksiTon: number,
  config: ProportionalSymbolConfig = PROPORTIONAL_SYMBOL_CONFIG,
): number {
  if (produksiTon === null || produksiTon <= 0 || maxProduksiTon <= 0) {
    return 0;
  }
  const ratio = Math.min(1, Math.max(0, produksiTon / maxProduksiTon));
  return (
    config.minRadiusPx +
    (config.maxRadiusPx - config.minRadiusPx) * Math.sqrt(ratio)
  );
}

/** Membulatkan angka referensi legenda lingkaran ke angka bersih (misal 50, 250, 800). */
function roundToNiceLegendValue(value: number): number {
  if (value <= 0) {
    return 0;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;

  let niceFactor = 10;
  if (normalized < 1.5) {
    niceFactor = 1;
  } else if (normalized < 3.5) {
    niceFactor = magnitude >= 10 ? 2.5 : 2;
  } else if (normalized < 7.5) {
    niceFactor = 5;
  }

  return niceFactor * magnitude;
}

/**
 * Membangun 3 tingkatan lingkaran referensi untuk legenda bertingkat (Mode 2: Produksi Ton),
 * diurutkan dari terbesar ke terkecil agar rapi digambar bertumpuk (*nested circles*).
 */
export function buildProportionalLegendItems(
  maxProduksiTon: number,
  config: ProportionalSymbolConfig = PROPORTIONAL_SYMBOL_CONFIG,
): ProportionalLegendItem[] {
  if (maxProduksiTon <= 0) {
    return [];
  }

  const candidates = [
    maxProduksiTon,
    roundToNiceLegendValue(maxProduksiTon * 0.3),
    roundToNiceLegendValue(maxProduksiTon * 0.06),
  ];

  const uniqueValues: number[] = [];
  for (const val of candidates) {
    if (val > 0 && val <= maxProduksiTon && !uniqueValues.includes(val)) {
      uniqueValues.push(val);
    }
  }

  uniqueValues.sort((a, b) => b - a);

  return uniqueValues.map((value) => ({
    value,
    label: `${formatNumberId(value, 1)} ton`,
    radiusPx: calculateProportionalRadius(value, maxProduksiTon, config),
  }));
}

/**
 * Mengurutkan wilayah berproduksi dari terbesar ke terkecil (Descending)
 * agar lingkaran besar digambar di bawah dan lingkaran kecil tetap mudah diklik di atasnya.
 */
export function sortRegionsForProportionalDraw(
  joinedMap: Map<string, JoinedRegionData>,
): JoinedRegionData[] {
  return Array.from(joinedMap.values())
    .filter((item) => item.produksi_ton !== null && item.produksi_ton > 0)
    .sort((a, b) => (b.produksi_ton ?? 0) - (a.produksi_ton ?? 0));
}

/** Menghitung ringkasan statistik dinamis Provinsi Lampung untuk tahun aktif. */
export function computeYearSummaryStats(
  joinedMap: Map<string, JoinedRegionData>,
  tahun: number | null,
): YearSummaryStats {
  const regions = Array.from(joinedMap.values());
  let matchedCount = 0;
  let totalProduksiTon = 0;
  let totalLuasPanenHa = 0;
  let jumlahBerproduksi = 0;
  let jumlahNol = 0;
  let jumlahNull = 0;
  let hasDummyData = false;
  let topProduksi: { nama_kab: string; nilai: number } | null = null;
  let topProduktivitas: { nama_kab: string; nilai: number } | null = null;

  for (const region of regions) {
    if (region.isMatched) {
      matchedCount += 1;
    }
    if (region.status_verifikasi === "dummy") {
      hasDummyData = true;
    }

    if (region.produksi_ton === null) {
      jumlahNull += 1;
    } else if (region.produksi_ton === 0) {
      jumlahNol += 1;
    } else {
      jumlahBerproduksi += 1;
      totalProduksiTon += region.produksi_ton;
      if (!topProduksi || region.produksi_ton > topProduksi.nilai) {
        topProduksi = { nama_kab: region.nama_kab, nilai: region.produksi_ton };
      }
    }

    if (region.luas_panen_ha !== null && region.luas_panen_ha > 0) {
      totalLuasPanenHa += region.luas_panen_ha;
    }

    if (
      region.produktivitas_ton_ha !== null &&
      region.produktivitas_ton_ha > 0
    ) {
      if (
        !topProduktivitas ||
        region.produktivitas_ton_ha > topProduktivitas.nilai
      ) {
        topProduktivitas = {
          nama_kab: region.nama_kab,
          nilai: region.produktivitas_ton_ha,
        };
      }
    }
  }

  const produktivitasAgregatTonHa =
    totalLuasPanenHa > 0 ? totalProduksiTon / totalLuasPanenHa : null;

  return {
    tahun,
    totalWilayah: regions.length,
    matchedCount,
    totalProduksiTon,
    totalLuasPanenHa,
    produktivitasAgregatTonHa,
    jumlahBerproduksi,
    jumlahNol,
    jumlahNull,
    hasDummyData,
    topProduksi,
    topProduktivitas,
  };
}
