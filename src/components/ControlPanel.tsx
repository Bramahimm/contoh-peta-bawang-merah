"use client";

import { useMemo, useState } from "react";
import {
  CARTOGRAPHIC_SOURCES,
  MAP_MODES,
  MAP_MODE_ORDER,
  NOMINAL_COLOR_BY_KODE,
  NOMINAL_POLYGON_STYLE,
  THESIS_LAYER_SLOTS,
} from "@/config/layers";
import {
  buildProductivityClasses,
  formatFixedId,
  formatNumberId,
  getMaxProduksiTon,
  getProductivityClass,
} from "@/lib/data";
import type {
  JoinedRegionData,
  MapMode,
  StatusVerifikasi,
  YearSummaryStats,
} from "@/types/webgis";

export interface ControlPanelProps {
  activeMode: MapMode;
  onModeChange: (mode: MapMode) => void;
  availableYears: number[];
  selectedYear: number | null;
  onYearChange: (year: number) => void;
  joinedMap: Map<string, JoinedRegionData>;
  stats: YearSummaryStats;
  kabupatenCount: number;
  kotaCount: number;
  selectedKode: string | null;
  onSelectRegion: (kode: string | null) => void;
  onCloseMobile?: () => void;
}

const MODE_THEME: Record<
  MapMode,
  {
    accentText: string;
    barBg: string;
    activeRowBorder: string;
    activeTabBg: string;
  }
> = {
  nominal: {
    accentText: "text-[#1A1A18]",
    barBg: "bg-[#4A4945]",
    activeRowBorder: "border-l-[#1A1A18]",
    activeTabBg: "bg-[#1A1A18] text-white",
  },
  produksi: {
    accentText: "text-[#9E2A2B]",
    barBg: "bg-[#9E2A2B]",
    activeRowBorder: "border-l-[#9E2A2B]",
    activeTabBg: "bg-[#1A1A18] text-white",
  },
  produktivitas: {
    accentText: "text-[#1F5C3F]",
    barBg: "bg-[#1F5C3F]",
    activeRowBorder: "border-l-[#1F5C3F]",
    activeTabBg: "bg-[#1A1A18] text-white",
  },
};

function renderStatusInline(status: StatusVerifikasi | null) {
  if (status === "terverifikasi") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#2E5C45]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#2E7D57]" />
        Terverifikasi
      </span>
    );
  }
  if (status === "dummy") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#92400E]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
        Data Dummy
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6B6963]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#9E9B93]" />
      Belum Terverifikasi
    </span>
  );
}

export default function ControlPanel({
  activeMode,
  onModeChange,
  availableYears,
  selectedYear,
  onYearChange,
  joinedMap,
  stats,
  kabupatenCount,
  kotaCount,
  selectedKode,
  onSelectRegion,
  onCloseMobile,
}: ControlPanelProps) {
  const [thesisSlotsOpen, setThesisSlotsOpen] = useState(false);

  const modeMeta = MAP_MODES[activeMode];
  const theme = MODE_THEME[activeMode];
  const isQuantitativeMode = activeMode !== "nominal";

  const selectedRegion = useMemo(
    () => (selectedKode ? (joinedMap.get(selectedKode) ?? null) : null),
    [joinedMap, selectedKode],
  );

  const productivityClasses = useMemo(
    () => buildProductivityClasses(joinedMap),
    [joinedMap],
  );

  const maxProduksi = useMemo(() => getMaxProduksiTon(joinedMap), [joinedMap]);

  const maxProduktivitas = useMemo(() => {
    let maxVal = 0;
    for (const region of joinedMap.values()) {
      if (
        region.produktivitas_ton_ha !== null &&
        region.produktivitas_ton_ha > maxVal
      ) {
        maxVal = region.produktivitas_ton_ha;
      }
    }
    return maxVal;
  }, [joinedMap]);

  const sortedRegions = useMemo(() => {
    const items = Array.from(joinedMap.values());

    if (activeMode === "nominal") {
      return items.sort((a, b) =>
        a.nama_kab.localeCompare(b.nama_kab, "id-ID"),
      );
    }

    if (activeMode === "produksi") {
      return items.sort((a, b) => {
        const valA = a.produksi_ton ?? -1;
        const valB = b.produksi_ton ?? -1;
        if (valB !== valA) {
          return valB - valA;
        }
        return a.nama_kab.localeCompare(b.nama_kab, "id-ID");
      });
    }

    return items.sort((a, b) => {
      const valA = a.produktivitas_ton_ha ?? -1;
      const valB = b.produktivitas_ton_ha ?? -1;
      if (valB !== valA) {
        return valB - valA;
      }
      return a.nama_kab.localeCompare(b.nama_kab, "id-ID");
    });
  }, [joinedMap, activeMode]);

  const selectedProductivityClass = useMemo(() => {
    if (!selectedRegion) {
      return null;
    }
    return getProductivityClass(
      selectedRegion.produktivitas_ton_ha,
      productivityClasses,
    );
  }, [selectedRegion, productivityClasses]);

  return (
    <aside className="flex h-full flex-col bg-white text-[#1A1A18]">
      {/* Area Utama yang Dapat Digulir */}
      <div className="flex-1 overflow-y-auto">
        {/* 1. Header Judul Serif + Switcher 3 Mode + Baris Tahun & Join */}
        <div className="border-b border-[#E6E4DF] px-4 pb-3.5 pt-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-[9.5px] font-medium uppercase tracking-[0.11em] text-[#7A7872]">
                Bawang Merah &middot; Provinsi Lampung
              </div>
              <h1 className="mt-1 font-serif text-[21px] font-semibold leading-tight tracking-[-0.01em] text-[#1A1A18]">
                {modeMeta.title}
              </h1>
            </div>

            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="shrink-0 rounded-[2px] border border-[#D4D1CA] px-2 py-0.5 text-[11px] font-medium text-[#5A5852] transition hover:bg-[#F5F4F0] lg:hidden"
                aria-label="Tutup panel">
                Tutup
              </button>
            )}
          </div>

          {/* Switcher 3 Mode Peta Tipis (Tanpa Pill Mencolok) */}
          <div
            role="tablist"
            aria-label="Pilih mode peta tematik"
            className="mt-3 grid grid-cols-3 divide-x divide-[#D8D5CE] border border-[#D8D5CE] bg-[#FAF9F7]">
            {MAP_MODE_ORDER.map((modeId) => {
              const meta = MAP_MODES[modeId];
              const isActive = activeMode === modeId;
              return (
                <button
                  key={modeId}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onModeChange(modeId)}
                  className={`px-1.5 py-1.5 text-center text-[11px] font-medium transition ${
                    isActive
                      ? theme.activeTabBg
                      : "text-[#5A5852] hover:bg-[#F0EEE9] hover:text-[#1A1A18]"
                  }`}>
                  {meta.tabLabel}
                </button>
              );
            })}
          </div>

          {/* Baris Keterangan Skala Data Singkat */}
          <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[#7A7872]">
            <span>Skala: {modeMeta.skalaData}</span>
            <span className="truncate pl-2">{modeMeta.metodeVisualisasi}</span>
          </div>

          {/* Baris Tahun & Indikator Join 15/15 */}
          <div className="mt-3 flex items-center justify-between border-t border-[#EFECE6] pt-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="year-selector"
                className="text-[11.5px] text-[#6B6963]">
                Tahun
              </label>
              <select
                id="year-selector"
                value={selectedYear ?? ""}
                disabled={!isQuantitativeMode || availableYears.length === 0}
                onChange={(event) => onYearChange(Number(event.target.value))}
                className="rounded-[2px] border border-[#D4D1CA] bg-white px-2 py-1 font-mono text-xs font-medium text-[#1A1A18] focus:border-[#1A1A18] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F5F4F0] disabled:text-[#9E9B93]">
                {availableYears.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#5A5852]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2E7D57]" />
              <span>
                {activeMode === "nominal"
                  ? `${stats.totalWilayah} Wilayah`
                  : `Join ${stats.matchedCount}/${stats.totalWilayah}`}
              </span>
            </div>
          </div>
        </div>

        {/* Banner Peringatan Otomatis Jika Ada Baris Dummy */}
        {isQuantitativeMode && stats.hasDummyData && (
          <div
            role="alert"
            className="border-b border-[#E6E4DF] border-l-[3px] border-l-[#D97706] bg-[#FFFBEB] px-4 py-2.5 text-[11.5px] text-[#78350F]">
            <strong className="font-semibold">Data Dummy Terdeteksi:</strong>{" "}
            sebagian nilai tahun {selectedYear ?? "-"} belum diverifikasi BPS.
          </div>
        )}

        {/* 2. Ringkasan Statistik Provinsi */}
        <section className="border-b border-[#E6E4DF]">
          {activeMode === "nominal" && (
            <>
              <div className="grid grid-cols-3 divide-x divide-[#E6E4DF]">
                <div className="px-3.5 py-3">
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#7A7872]">
                    Total
                  </div>
                  <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[#1A1A18]">
                    {stats.totalWilayah}
                  </div>
                </div>
                <div className="px-3.5 py-3">
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#7A7872]">
                    Kabupaten
                  </div>
                  <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[#1A1A18]">
                    {kabupatenCount}
                  </div>
                </div>
                <div className="px-3.5 py-3">
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#7A7872]">
                    Kota
                  </div>
                  <div className="mt-1 font-mono text-[18px] font-semibold tabular-nums text-[#1A1A18]">
                    {kotaCount}
                  </div>
                </div>
              </div>
              <div className="border-t border-[#EFECE6] bg-[#FAF9F7] px-4 py-2 text-[11px] leading-relaxed text-[#6B6963]">
                {modeMeta.description}
              </div>
            </>
          )}

          {activeMode === "produksi" && (
            <>
              <div className="grid grid-cols-2 divide-x divide-[#E6E4DF]">
                <div className="px-4 py-3.5">
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#7A7872]">
                    Total Produksi
                  </div>
                  <div className="mt-1 font-mono text-[18px] font-semibold leading-none tabular-nums text-[#1A1A18]">
                    {formatNumberId(stats.totalProduksiTon, 1)}
                    <span className="ml-1 font-sans text-[11px] font-normal text-[#7A7872]">
                      ton
                    </span>
                  </div>
                </div>
                <div className="px-4 py-3.5">
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#7A7872]">
                    Total Luas Panen
                  </div>
                  <div className="mt-1 font-mono text-[18px] font-semibold leading-none tabular-nums text-[#1A1A18]">
                    {formatNumberId(stats.totalLuasPanenHa, 1)}
                    <span className="ml-1 font-sans text-[11px] font-normal text-[#7A7872]">
                      ha
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-[#EFECE6] border-t border-[#EFECE6] bg-[#FAF9F7] text-center">
                <div className="py-2">
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#9E2A2B]">
                    {stats.jumlahBerproduksi}
                  </div>
                  <div className="text-[10px] text-[#7A7872]">Berproduksi</div>
                </div>
                <div className="py-2">
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#1A1A18]">
                    {stats.jumlahNol}
                  </div>
                  <div className="text-[10px] text-[#7A7872]">Nol (0 ton)</div>
                </div>
                <div className="py-2">
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#7A7872]">
                    {stats.jumlahNull}
                  </div>
                  <div className="text-[10px] text-[#7A7872]">NULL</div>
                </div>
              </div>
            </>
          )}

          {activeMode === "produktivitas" && (
            <>
              <div className="grid grid-cols-2 divide-x divide-[#E6E4DF]">
                <div className="px-4 py-3.5">
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#7A7872]">
                    Rata-rata Provinsi
                  </div>
                  <div className="mt-1 font-mono text-[18px] font-semibold leading-none tabular-nums text-[#1F5C3F]">
                    {stats.produktivitasAgregatTonHa !== null
                      ? formatFixedId(stats.produktivitasAgregatTonHa, 2)
                      : "-"}
                    <span className="ml-1 font-sans text-[11px] font-normal text-[#7A7872]">
                      t/ha
                    </span>
                  </div>
                </div>
                <div className="px-4 py-3.5">
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#7A7872]">
                    Total Luas Panen
                  </div>
                  <div className="mt-1 font-mono text-[18px] font-semibold leading-none tabular-nums text-[#1A1A18]">
                    {formatNumberId(stats.totalLuasPanenHa, 1)}
                    <span className="ml-1 font-sans text-[11px] font-normal text-[#7A7872]">
                      ha
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-[#EFECE6] border-t border-[#EFECE6] bg-[#FAF9F7] text-center">
                <div className="py-2">
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#1F5C3F]">
                    {stats.jumlahBerproduksi}
                  </div>
                  <div className="text-[10px] text-[#7A7872]">Berproduksi</div>
                </div>
                <div className="py-2">
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#1A1A18]">
                    {stats.jumlahNol}
                  </div>
                  <div className="text-[10px] text-[#7A7872]">Nol (0 t/ha)</div>
                </div>
                <div className="py-2">
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#7A7872]">
                    {stats.jumlahNull}
                  </div>
                  <div className="text-[10px] text-[#7A7872]">NULL</div>
                </div>
              </div>
            </>
          )}
        </section>

        {/* 3. Inspektor Wilayah Terpilih (Sinkron dengan Klik di Peta & Daftar) */}
        {selectedRegion && (
          <section className="border-b border-[#E6E4DF] bg-white px-4 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10.5px] font-medium uppercase tracking-wider text-[#6B6963]">
                  BPS {selectedRegion.kode_kab}
                </span>
                {isQuantitativeMode &&
                  renderStatusInline(selectedRegion.status_verifikasi)}
              </div>
              <button
                type="button"
                onClick={() => onSelectRegion(null)}
                className="text-[11px] text-[#7A7872] transition hover:text-[#1A1A18]">
                Tutup
              </button>
            </div>

            <div className="mt-1.5 flex items-center gap-2">
              {activeMode === "nominal" && (
                <span
                  className="h-3 w-3 shrink-0 border border-[#4A4945]"
                  style={{
                    backgroundColor:
                      NOMINAL_COLOR_BY_KODE[selectedRegion.kode_kab] ??
                      NOMINAL_POLYGON_STYLE.fallbackFill,
                  }}
                />
              )}
              <h2 className="font-serif text-[17px] font-semibold leading-snug text-[#1A1A18]">
                {selectedRegion.nama_kab}
              </h2>
            </div>
            <div className="text-[11px] text-[#7A7872]">
              {selectedRegion.tipe}
            </div>

            {/* Tabel Atribut Bersih Bergaris Tipis Sesuai Mode */}
            <dl className="mt-3 divide-y divide-[#EFECE6] border-t border-[#EFECE6] text-[12px]">
              {activeMode === "nominal" ? (
                <>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#6B6963]">Kode BPS</dt>
                    <dd className="font-mono font-semibold text-[#1A1A18]">
                      {selectedRegion.kode_kab}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#6B6963]">Tipe Administrasi</dt>
                    <dd className="font-medium text-[#1A1A18]">
                      {selectedRegion.tipe}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#6B6963]">Skala Data</dt>
                    <dd className="font-mono text-[11px] font-medium text-[#1A1A18]">
                      Nominal (Kategorikal)
                    </dd>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#6B6963]">Tahun</dt>
                    <dd className="font-mono font-medium text-[#1A1A18]">
                      {selectedRegion.tahun ?? selectedYear ?? "-"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#6B6963]">Produksi</dt>
                    <dd
                      className={`font-mono font-semibold tabular-nums ${
                        activeMode === "produksi"
                          ? "text-[#9E2A2B]"
                          : "text-[#1A1A18]"
                      }`}>
                      {selectedRegion.produksi_ton === null
                        ? "NULL"
                        : `${formatNumberId(selectedRegion.produksi_ton, 2)} ton`}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#6B6963]">Luas Panen</dt>
                    <dd className="font-mono font-medium tabular-nums text-[#1A1A18]">
                      {selectedRegion.luas_panen_ha === null
                        ? "NULL"
                        : `${formatNumberId(selectedRegion.luas_panen_ha, 2)} ha`}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#6B6963]">Produktivitas</dt>
                    <dd
                      className={`font-mono font-semibold tabular-nums ${
                        activeMode === "produktivitas"
                          ? "text-[#1F5C3F]"
                          : "text-[#1A1A18]"
                      }`}>
                      {selectedRegion.produktivitas_ton_ha === null
                        ? "NULL"
                        : `${formatFixedId(selectedRegion.produktivitas_ton_ha, 2)} ton/ha`}
                    </dd>
                  </div>
                  {activeMode === "produktivitas" && (
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-[#6B6963]">Kelas</dt>
                      <dd className="text-right text-[11px] font-medium text-[#1F5C3F]">
                        {selectedProductivityClass
                          ? selectedProductivityClass.label
                          : selectedRegion.produktivitas_ton_ha === 0
                            ? "Tidak berproduksi"
                            : "Tidak ada data"}
                      </dd>
                    </div>
                  )}
                </>
              )}
            </dl>

            {isQuantitativeMode && selectedRegion.sumber && (
              <p className="mt-2.5 border-t border-[#EFECE6] pt-2 text-[10.5px] leading-relaxed text-[#7A7872]">
                Sumber: {selectedRegion.sumber}
              </p>
            )}
          </section>
        )}

        {/* 4. Daftar 15 Wilayah (Adaptif: Alfabet Kategorikal vs Peringkat Ber-Bar) */}
        <section className="px-4 py-3.5">
          <div className="mb-2.5 flex items-baseline justify-between">
            <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.09em] text-[#7A7872]">
              {activeMode === "nominal"
                ? `Daftar Wilayah (${sortedRegions.length})`
                : `Peringkat Wilayah (${sortedRegions.length})`}
            </h2>
            <span className="font-mono text-[10px] text-[#8E8B82]">
              {activeMode === "nominal"
                ? "A–Z · Nominal"
                : activeMode === "produksi"
                  ? "Produksi (ton)"
                  : "Produktivitas (t/ha)"}
            </span>
          </div>

          <div className="-mx-4 divide-y divide-[#F0EEE9] border-t border-[#F0EEE9]">
            {sortedRegions.map((region, idx) => {
              const isSelected = selectedKode === region.kode_kab;

              // Mode 1: Daftar Nominal A–Z tanpa nomor peringkat & tanpa bar numerik
              if (activeMode === "nominal") {
                const swatch =
                  NOMINAL_COLOR_BY_KODE[region.kode_kab] ??
                  NOMINAL_POLYGON_STYLE.fallbackFill;
                return (
                  <button
                    key={region.kode_kab}
                    type="button"
                    onClick={() =>
                      onSelectRegion(isSelected ? null : region.kode_kab)
                    }
                    className={`flex w-full items-center justify-between border-l-[3px] px-4 py-2.5 text-left transition ${
                      isSelected
                        ? `${theme.activeRowBorder} bg-[#F5F2EB]`
                        : "border-l-transparent hover:bg-[#FAF9F7]"
                    }`}>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0 border border-[#4A4945]/80"
                        style={{ backgroundColor: swatch }}
                      />
                      <span className="truncate text-[12.5px] font-medium text-[#1A1A18]">
                        {region.nama_kab}
                      </span>
                    </div>
                    <span className="ml-2 shrink-0 font-mono text-[10.5px] text-[#7A7872]">
                      {region.kode_kab}
                    </span>
                  </button>
                );
              }

              // Mode 2 & 3: Peringkat Ber-Bar Horizontal
              const isProduksi = activeMode === "produksi";
              const rawVal = isProduksi
                ? region.produksi_ton
                : region.produktivitas_ton_ha;
              const maxVal = isProduksi ? maxProduksi : maxProduktivitas;
              const barPct =
                rawVal !== null && rawVal > 0 && maxVal > 0
                  ? Math.max(2, (rawVal / maxVal) * 100)
                  : 0;

              const primaryValueText =
                rawVal === null
                  ? "NULL"
                  : isProduksi
                    ? formatNumberId(rawVal, 1)
                    : formatFixedId(rawVal, 2);

              const secondaryText = isProduksi
                ? region.luas_panen_ha === null
                  ? "NULL"
                  : `${formatNumberId(region.luas_panen_ha, 1)} ha`
                : region.produksi_ton === null || region.luas_panen_ha === null
                  ? "NULL"
                  : region.produksi_ton === 0
                    ? "0 ton · 0 ha"
                    : `${formatNumberId(region.produksi_ton, 1)} t · ${formatNumberId(region.luas_panen_ha, 1)} ha`;

              return (
                <button
                  key={region.kode_kab}
                  type="button"
                  onClick={() =>
                    onSelectRegion(isSelected ? null : region.kode_kab)
                  }
                  className={`block w-full border-l-[3px] px-4 py-2.5 text-left transition ${
                    isSelected
                      ? `${theme.activeRowBorder} bg-[#F5F2EB]`
                      : "border-l-transparent hover:bg-[#FAF9F7]"
                  }`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex min-w-0 items-baseline gap-2.5">
                      <span className="w-4 shrink-0 font-mono text-[10.5px] text-[#9E9B93]">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="truncate text-[12.5px] font-medium text-[#1A1A18]">
                        {region.nama_kab}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-[12.5px] font-semibold tabular-nums ${
                        rawVal !== null && rawVal > 0
                          ? "text-[#1A1A18]"
                          : "text-[#9E9B93]"
                      }`}>
                      {primaryValueText}
                    </span>
                  </div>

                  {/* Bar Horizontal Tipis + Keterangan Sekunder Rata Kanan */}
                  <div className="mt-1.5 flex items-center gap-3 pl-[26px]">
                    <div className="h-[2.5px] flex-1 overflow-hidden bg-[#ECEAE4]">
                      {barPct > 0 && (
                        <div
                          className={`h-full transition-all duration-300 ${theme.barBg}`}
                          style={{ width: `${barPct}%` }}
                        />
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-[#8E8B82]">
                      {secondaryText}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Slot Modular Fase Skripsi (Ringkas & Lipat) */}
        <section className="border-t border-[#E6E4DF] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setThesisSlotsOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
            aria-expanded={thesisSlotsOpen}>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#8E8B82]">
              Slot Layer Skripsi ({THESIS_LAYER_SLOTS.length})
            </span>
            <span className="font-mono text-[10px] text-[#8E8B82]">
              {thesisSlotsOpen ? "−" : "+"}
            </span>
          </button>

          {thesisSlotsOpen && (
            <div className="mt-2 space-y-1.5">
              {THESIS_LAYER_SLOTS.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-start justify-between gap-2 border border-dashed border-[#D8D5CE] bg-[#FAF9F7] px-2.5 py-1.5 opacity-80">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#3F3D37]">
                      {slot.name}
                    </div>
                    <div className="text-[10px] leading-snug text-[#7A7872]">
                      {slot.description}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={slot.enabled}
                    disabled
                    aria-label={slot.name}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-not-allowed"
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Footer Tetap di Dasar Sidebar */}
      <footer className="shrink-0 border-t border-[#E6E4DF] bg-[#FAF9F7] px-4 py-2 font-mono text-[10px] text-[#7A7872]">
        Statistik: {CARTOGRAPHIC_SOURCES.statistics}
      </footer>
    </aside>
  );
}
