"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import ControlPanel from "@/components/ControlPanel";
import { DEFAULT_BASEMAP_ID } from "@/config/layers";
import {
  computeAdaptiveChoroplethClasses,
  computeStatistikProvinsi,
  extractAvailableYears,
  fetchKabKotaGeoJson,
  fetchProduksiCsv,
  joinKabKotaWithProduksi,
} from "@/lib/data";
import type {
  BasemapId,
  JoinedKabKotaProperties,
  KabKotaFeatureCollection,
  ProduksiRow,
} from "@/types/webgis";

const LampungMap = dynamic(() => import("@/components/LampungMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#EAE7E1] font-mono text-xs text-[#57534E]">
      Menyiapkan kanvas peta...
    </div>
  ),
});

export default function WebGisShell() {
  const [geoJson, setGeoJson] = useState<KabKotaFeatureCollection | null>(null);
  const [produksiRows, setProduksiRows] = useState<ProduksiRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [basemapId, setBasemapId] = useState<BasemapId>(DEFAULT_BASEMAP_ID);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [selectedKodeKab, setSelectedKodeKab] = useState<string | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [geoData, csvRows] = await Promise.all([
        fetchKabKotaGeoJson(),
        fetchProduksiCsv(),
      ]);

      setGeoJson(geoData);
      setProduksiRows(csvRows);

      const years = extractAvailableYears(csvRows);
      setSelectedYear((prev) =>
        prev !== null && years.includes(prev) ? prev : (years[0] ?? null),
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memuat data spasial atau CSV.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const availableYears = useMemo(
    () => extractAvailableYears(produksiRows),
    [produksiRows],
  );

  const joinedData = useMemo(() => {
    if (!geoJson) return null;
    return joinKabKotaWithProduksi(geoJson, produksiRows, selectedYear);
  }, [geoJson, produksiRows, selectedYear]);

  const choroplethClasses = useMemo(() => {
    if (!joinedData) return [];
    return computeAdaptiveChoroplethClasses(joinedData);
  }, [joinedData]);

  const statistik = useMemo(() => {
    if (!joinedData) return null;
    return computeStatistikProvinsi(joinedData, selectedYear, produksiRows);
  }, [joinedData, selectedYear, produksiRows]);

  const wilayahList = useMemo(() => {
    if (!joinedData) return [];
    return joinedData.features.map((feature) => feature.properties);
  }, [joinedData]);

  const selectedWilayah = useMemo(() => {
    if (!selectedKodeKab) return null;
    return (
      wilayahList.find((item) => item.kode_kab === selectedKodeKab) ?? null
    );
  }, [wilayahList, selectedKodeKab]);

  const handleSelectWilayah = useCallback(
    (props: JoinedKabKotaProperties | null) => {
      setSelectedKodeKab(props ? props.kode_kab : null);
    },
    [],
  );

  const handleToggleLabels = useCallback(() => {
    setShowLabels((prev) => !prev);
  }, []);

  if (loading) {
    return (
      <main className="flex h-dvh w-screen flex-col items-center justify-center bg-[#F7F5F0] px-4 text-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#D6D0C4] border-t-[#8F2D2D]" />
        <h1 className="mt-4 font-serif text-lg font-semibold text-[#1C1917]">
          Memuat Atlas Produksi Bawang Merah
        </h1>
        <p className="mt-1 font-mono text-[11px] text-[#78716C]">
          Membaca 15 batas kabupaten/kota Lampung &amp; tabel produksi CSV...
        </p>
      </main>
    );
  }

  if (error || !joinedData || !statistik) {
    return (
      <main className="flex h-dvh w-screen items-center justify-center bg-[#F7F5F0] px-4">
        <div className="w-full max-w-md rounded-[3px] border border-[#CFC8BC] border-t-[3px] border-t-[#9B2C2C] bg-[#FFFFFF] p-6 shadow-[0_2px_10px_rgba(28,25,23,0.06)]">
          <div className="font-mono text-[10.5px] font-semibold tracking-[0.12em] text-[#9B2C2C] uppercase">
            Gagal Memuat Data
          </div>
          <h1 className="mt-1.5 font-serif text-xl font-semibold text-[#1C1917]">
            Data spasial atau CSV belum tersedia
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
            {error ??
              "Pastikan file lampung_kabkota.geojson dan produksi_bawang_merah.csv sudah tersalin ke web2/public/data/."}
          </p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-4 rounded-[3px] border border-[#1C1917] bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] transition hover:bg-[#292524]">
            Muat Ulang Data
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[#F7F5F0]">
      {/* Banner peringatan global jika terdapat baris berstatus dummy */}
      {statistik.adaDataDummy && (
        <div
          role="alert"
          className="z-[520] flex shrink-0 items-center justify-center gap-2 border-b border-[#8F2D2D] bg-[#7F1D1D] px-3 py-1.5 text-center text-[11.5px] font-medium text-[#FAF9F6]">
          <span>
            Perhatian: Terdapat{" "}
            <span className="font-mono font-semibold">
              {statistik.jumlahBarisDummy}
            </span>{" "}
            baris berstatus <span className="font-mono">dummy</span> pada data
            tahun {selectedYear ?? "terpilih"}.
          </span>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar Desktop */}
        <div className="hidden h-full w-[348px] shrink-0 border-r border-[#D6D0C4] bg-[#F7F5F0] md:block lg:w-[372px]">
          <ControlPanel
            availableYears={availableYears}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            basemapId={basemapId}
            onBasemapChange={setBasemapId}
            showLabels={showLabels}
            onToggleLabels={handleToggleLabels}
            statistik={statistik}
            wilayahList={wilayahList}
            selectedWilayah={selectedWilayah}
            onSelectWilayah={handleSelectWilayah}
          />
        </div>

        {/* Drawer Panel Mobile */}
        {mobilePanelOpen && (
          <div className="fixed inset-0 z-[600] flex md:hidden">
            <div
              className="fixed inset-0 bg-[#1C1917]/40 backdrop-blur-[1px]"
              onClick={() => setMobilePanelOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 h-full w-[86vw] max-w-[356px] border-r border-[#CFC8BC] bg-[#F7F5F0] shadow-2xl">
              <ControlPanel
                availableYears={availableYears}
                selectedYear={selectedYear}
                onYearChange={setSelectedYear}
                basemapId={basemapId}
                onBasemapChange={setBasemapId}
                showLabels={showLabels}
                onToggleLabels={handleToggleLabels}
                statistik={statistik}
                wilayahList={wilayahList}
                selectedWilayah={selectedWilayah}
                onSelectWilayah={handleSelectWilayah}
                onCloseMobile={() => setMobilePanelOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Area Peta Utama */}
        <main className="relative h-full min-w-0 flex-1">
          {/* Tombol buka panel kontrol khusus layar HP */}
          <div className="absolute top-3 left-3 z-[470] flex items-center md:hidden">
            <button
              type="button"
              onClick={() => setMobilePanelOpen(true)}
              className="flex items-center gap-2 rounded-[3px] border border-[#CFC8BC] bg-[#FAF9F6]/95 px-3 py-1.5 text-xs font-medium text-[#1C1917] shadow-[0_1px_3px_rgba(28,25,23,0.12)] backdrop-blur-[2px] transition hover:bg-[#EFEAE0]"
              aria-label="Buka panel data dan filter">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5">
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
              <span>Data &amp; Filter</span>
              {selectedYear !== null && (
                <span className="border-l border-[#D6D0C4] pl-2 font-mono text-[11px] font-semibold text-[#57534E]">
                  {selectedYear}
                </span>
              )}
            </button>
          </div>

          <LampungMap
            joinedData={joinedData}
            classes={choroplethClasses}
            selectedYear={selectedYear}
            basemapId={basemapId}
            onBasemapChange={setBasemapId}
            showLabels={showLabels}
            onToggleLabels={handleToggleLabels}
            selectedKodeKab={selectedKodeKab}
            onSelectWilayah={handleSelectWilayah}
          />
        </main>
      </div>
    </div>
  );
}
