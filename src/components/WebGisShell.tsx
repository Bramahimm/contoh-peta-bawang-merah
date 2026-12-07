"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import ControlPanel from "@/components/ControlPanel";
import { DEFAULT_BASEMAP_ID, MAP_MODES } from "@/config/layers";
import {
  computeYearSummaryStats,
  getAvailableYears,
  joinRegionsForYear,
  loadWebGisData,
} from "@/lib/data";
import type {
  BasemapId,
  JoinedRegionData,
  LampungFeatureCollection,
  MapMode,
  ProduksiCsvRow,
  YearSummaryStats,
} from "@/types/webgis";

const LampungMap = dynamic(() => import("@/components/LampungMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#EEEDE9] font-mono text-xs text-[#6B6963]">
      Menyiapkan kanvas peta Provinsi Lampung...
    </div>
  ),
});

export default function WebGisShell() {
  const [geojson, setGeojson] = useState<LampungFeatureCollection | null>(null);
  const [rows, setRows] = useState<ProduksiCsvRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeMode, setActiveMode] = useState<MapMode>("produksi");
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [basemapId, setBasemapId] = useState<BasemapId>(DEFAULT_BASEMAP_ID);
  const [showLabels, setShowLabels] = useState(true);
  const [selectedKode, setSelectedKode] = useState<string | null>(null);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { geojson: loadedGeo, rows: loadedRows } = await loadWebGisData();
      const years = getAvailableYears(loadedRows);
      setGeojson(loadedGeo);
      setRows(loadedRows);
      setSelectedYear((prev) =>
        prev !== null && years.includes(prev) ? prev : (years[0] ?? null),
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memuat data peta.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllData();
  }, [fetchAllData]);

  const availableYears = useMemo(() => getAvailableYears(rows), [rows]);

  const joinedMap = useMemo((): Map<string, JoinedRegionData> => {
    if (!geojson) {
      return new Map();
    }
    return joinRegionsForYear(geojson, rows, selectedYear);
  }, [geojson, rows, selectedYear]);

  const stats = useMemo(
    (): YearSummaryStats => computeYearSummaryStats(joinedMap, selectedYear),
    [joinedMap, selectedYear],
  );

  const { kabupatenCount, kotaCount } = useMemo(() => {
    if (!geojson) {
      return { kabupatenCount: 0, kotaCount: 0 };
    }
    let kab = 0;
    let kota = 0;
    for (const feature of geojson.features) {
      const tipe = String(feature.properties.tipe ?? "").toLowerCase();
      if (tipe.includes("kota")) {
        kota += 1;
      } else {
        kab += 1;
      }
    }
    return { kabupatenCount: kab, kotaCount: kota };
  }, [geojson]);

  const handleSelectRegionFromPanel = useCallback((kode: string | null) => {
    setSelectedKode(kode);
    // Di layar HP, tutup drawer otomatis ketika pengguna memilih wilayah agar langsung terlihat di peta
    if (
      kode !== null &&
      typeof window !== "undefined" &&
      window.innerWidth < 1024
    ) {
      setMobilePanelOpen(false);
    }
  }, []);

  const activeMeta = MAP_MODES[activeMode];

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#F5F4F0] text-[#1A1A18] lg:flex-row">
      {/* Bar Atas Ringkas Khusus Layar HP/Tablet (Tersembunyi di Desktop) */}
      <header className="z-20 flex shrink-0 items-center justify-between border-b border-[#E6E4DF] bg-white px-3.5 py-2.5 lg:hidden">
        <div className="min-w-0">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#7A7872]">
            Lampung &bull; {activeMeta.skalaData}
          </div>
          <h1 className="truncate font-serif text-[17px] font-semibold leading-tight text-[#1A1A18]">
            {activeMeta.title}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setMobilePanelOpen(true)}
          className="ml-3 shrink-0 rounded-[2px] border border-[#D4D1CA] bg-white px-2.5 py-1 text-xs font-medium text-[#1A1A18] transition hover:bg-[#F5F4F0]"
          aria-label="Buka panel data dan peringkat wilayah">
          Data &amp; Mode
        </button>
      </header>

      {/* Panel Kiri Penuh Desktop (Gaya Minimalis Putih) */}
      <div className="hidden h-full w-[332px] shrink-0 border-r border-[#E6E4DF] bg-white lg:block">
        <ControlPanel
          activeMode={activeMode}
          onModeChange={setActiveMode}
          availableYears={availableYears}
          selectedYear={selectedYear}
          onYearChange={setSelectedYear}
          joinedMap={joinedMap}
          stats={stats}
          kabupatenCount={kabupatenCount}
          kotaCount={kotaCount}
          selectedKode={selectedKode}
          onSelectRegion={setSelectedKode}
        />
      </div>

      {/* Drawer Panel Kiri Khusus Mobile */}
      {mobilePanelOpen && (
        <div className="fixed inset-0 z-[1000] flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1A1A18]/40 backdrop-blur-[1px]"
            onClick={() => setMobilePanelOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-[88vw] max-w-[340px] border-r border-[#D4D1CA] bg-white shadow-xl">
            <ControlPanel
              activeMode={activeMode}
              onModeChange={setActiveMode}
              availableYears={availableYears}
              selectedYear={selectedYear}
              onYearChange={setSelectedYear}
              joinedMap={joinedMap}
              stats={stats}
              kabupatenCount={kabupatenCount}
              kotaCount={kotaCount}
              selectedKode={selectedKode}
              onSelectRegion={handleSelectRegionFromPanel}
              onCloseMobile={() => setMobilePanelOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Kanvas Peta Setinggi Penuh */}
      <main className="relative min-h-0 flex-1">
        {loading && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-[#EEEDE9] p-6 text-center">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#D4D1CA] border-t-[#1A1A18]" />
            <p className="font-mono text-xs text-[#6B6963]">
              Memuat data spasial &amp; produksi bawang merah...
            </p>
          </div>
        )}

        {!loading && error && (
          <div className="flex h-full w-full items-center justify-center bg-[#EEEDE9] p-6">
            <div className="max-w-sm border border-[#D4D1CA] bg-white p-5 text-center shadow-xs">
              <h2 className="font-serif text-base font-semibold text-[#9E2A2B]">
                Gagal Memuat Data Peta
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A5852]">
                {error}
              </p>
              <button
                type="button"
                onClick={() => void fetchAllData()}
                className="mt-3.5 bg-[#1A1A18] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#333330]">
                Muat Ulang
              </button>
            </div>
          </div>
        )}

        {!loading && !error && geojson && (
          <LampungMap
            geojson={geojson}
            joinedMap={joinedMap}
            activeMode={activeMode}
            basemapId={basemapId}
            onBasemapChange={setBasemapId}
            showLabels={showLabels}
            onToggleLabels={setShowLabels}
            selectedYear={selectedYear}
            selectedKode={selectedKode}
            onSelectRegion={setSelectedKode}
          />
        )}
      </main>
    </div>
  );
}
