"use client";

import { useMemo } from "react";
import {
  BASEMAP_LIST,
  KESESUAIAN_CLASSES,
  THESIS_FEATURE_FLAGS,
  THESIS_LAYER_SLOTS,
} from "@/config/layers";
import {
  formatLuasPanenHa,
  formatNumberId,
  formatProduksiTon,
  formatProduktivitas,
} from "@/lib/data";
import type {
  BasemapId,
  JoinedKabKotaProperties,
  StatistikProvinsi,
  StatusVerifikasi,
} from "@/types/webgis";

export interface ControlPanelProps {
  availableYears: number[];
  selectedYear: number | null;
  onYearChange: (year: number) => void;
  basemapId: BasemapId;
  onBasemapChange: (basemapId: BasemapId) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  statistik: StatistikProvinsi;
  wilayahList: JoinedKabKotaProperties[];
  selectedWilayah: JoinedKabKotaProperties | null;
  onSelectWilayah: (props: JoinedKabKotaProperties | null) => void;
  onCloseMobile?: () => void;
}

function getStatusIndicator(status: StatusVerifikasi | null): {
  label: string;
  dotColor: string;
  textColor: string;
} {
  switch (status) {
    case "terverifikasi":
      return {
        label: "Terverifikasi",
        dotColor: "bg-[#2D6A4F]",
        textColor: "text-[#22543D]",
      };
    case "belum":
      return {
        label: "Belum Diverifikasi",
        dotColor: "bg-[#B7791F]",
        textColor: "text-[#975A16]",
      };
    case "dummy":
      return {
        label: "Data Dummy",
        dotColor: "bg-[#B83227]",
        textColor: "text-[#9B2C2C]",
      };
    default:
      return {
        label: "Tidak Tersedia",
        dotColor: "bg-[#78716C]",
        textColor: "text-[#57534E]",
      };
  }
}

export default function ControlPanel({
  availableYears,
  selectedYear,
  onYearChange,
  basemapId,
  onBasemapChange,
  showLabels,
  onToggleLabels,
  statistik,
  wilayahList,
  selectedWilayah,
  onSelectWilayah,
  onCloseMobile,
}: ControlPanelProps) {
  const sortedWilayah = useMemo(() => {
    const categoryOrder: Record<
      JoinedKabKotaProperties["value_category"],
      number
    > = {
      positive: 0,
      zero: 1,
      null: 2,
    };

    return [...wilayahList].sort((a, b) => {
      const catDiff =
        categoryOrder[a.value_category] - categoryOrder[b.value_category];
      if (catDiff !== 0) return catDiff;

      if (a.value_category === "positive" && b.value_category === "positive") {
        const prodDiff = (b.produksi_ton ?? 0) - (a.produksi_ton ?? 0);
        if (prodDiff !== 0) return prodDiff;
      }

      return a.nama_kab.localeCompare(b.nama_kab, "id-ID");
    });
  }, [wilayahList]);

  const maxProduksi = useMemo(() => {
    let maxVal = 0;
    for (const item of wilayahList) {
      if (item.produksi_ton !== null && item.produksi_ton > maxVal) {
        maxVal = item.produksi_ton;
      }
    }
    return maxVal;
  }, [wilayahList]);

  const joinComplete =
    statistik.totalWilayahGeo > 0 &&
    statistik.totalWilayahJoined === statistik.totalWilayahGeo;

  const activeThesisSlots = THESIS_LAYER_SLOTS.filter((slot) => slot.enabled);

  return (
    <aside className="flex h-full w-full flex-col bg-[#F7F5F0] text-[#1C1917]">
      {/* Masthead Editorial */}
      <header className="shrink-0 border-b border-[#E2DDD3] bg-[#F7F5F0] px-5 pt-4 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.14em] text-[#78716C] uppercase">
              Bawang Merah &middot; Provinsi Lampung
            </p>
            <h1 className="mt-1 font-serif text-[22px] leading-[1.18] font-semibold tracking-[-0.015em] text-[#1C1917]">
              Produksi Bawang Merah
            </h1>
          </div>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="mt-0.5 rounded-[3px] border border-[#D6D0C4] bg-[#FFFFFF] p-1.5 text-[#57534E] transition hover:border-[#A8A29E] hover:text-[#1C1917] md:hidden"
              aria-label="Tutup panel kontrol">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Baris Pilihan Tahun & Status Join */}
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#E8E3D9] pt-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="year-select"
              className="text-[11px] font-medium text-[#57534E]">
              Tahun
            </label>
            <select
              id="year-select"
              value={selectedYear ?? ""}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed)) {
                  onYearChange(parsed);
                }
              }}
              disabled={availableYears.length === 0}
              className="rounded-[3px] border border-[#CFC8BC] bg-[#FFFFFF] px-2.5 py-1 font-mono text-xs font-medium text-[#1C1917] transition focus:border-[#8F2D2D] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#EFECE5]">
              {availableYears.length === 0 ? (
                <option value="">—</option>
              ) : (
                availableYears.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))
              )}
            </select>
          </div>

          <div
            className="flex items-center gap-1.5 font-mono text-[11px]"
            title="Status pencocokan spasial GeoJSON dengan tabel produksi melalui kode_kab">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                joinComplete ? "bg-[#2D6A4F]" : "bg-[#B7791F]"
              }`}
            />
            <span className="text-[#57534E]">
              Join {statistik.totalWilayahJoined}/{statistik.totalWilayahGeo}
            </span>
          </div>
        </div>
      </header>

      {/* Isi Panel yang Dapat Di-scroll */}
      <div className="editorial-scroll flex-1 overflow-y-auto">
        {/* Banner Peringatan Otomatis jika Ada Baris Berstatus Dummy */}
        {statistik.adaDataDummy && (
          <div
            role="alert"
            className="border-b border-[#E5B8B5] bg-[#FDF2F2] px-5 py-3 text-xs text-[#7F1D1D]">
            <div className="font-semibold">
              Peringatan: Data Dummy Terdeteksi
            </div>
            <p className="mt-0.5 leading-relaxed text-[#991B1B]">
              Terdapat{" "}
              <span className="font-mono font-semibold">
                {statistik.jumlahBarisDummy}
              </span>{" "}
              baris berstatus <span className="font-mono">dummy</span> pada
              tahun {selectedYear ?? "terpilih"}. Jangan gunakan angka ini
              sebagai hasil akhir.
            </p>
          </div>
        )}

        {/* Kontrol Peta Khusus Mobile (di desktop dipindah ke toolbar peta agar tidak ganda) */}
        <section className="border-b border-[#E2DDD3] bg-[#FBF9F5] px-5 py-3 md:hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#57534E]">
              Label Wilayah
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={showLabels}
              onClick={onToggleLabels}
              className={`rounded-[3px] border px-2.5 py-1 text-[11px] font-medium transition ${
                showLabels
                  ? "border-[#1C1917] bg-[#1C1917] text-[#FAF9F6]"
                  : "border-[#CFC8BC] bg-[#FFFFFF] text-[#57534E]"
              }`}>
              {showLabels ? "Aktif" : "Nonaktif"}
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#57534E]">
              Peta Dasar
            </span>
            <div className="inline-flex overflow-hidden rounded-[3px] border border-[#CFC8BC] bg-[#FFFFFF]">
              {BASEMAP_LIST.map((bm, idx) => {
                const isActive = bm.id === basemapId;
                return (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => onBasemapChange(bm.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium transition ${
                      idx > 0 ? "border-l border-[#CFC8BC]" : ""
                    } ${
                      isActive
                        ? "bg-[#1C1917] text-[#FAF9F6]"
                        : "text-[#57534E] hover:bg-[#F5F2EB]"
                    }`}>
                    {bm.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Ringkasan Angka Provinsi */}
        <section className="border-b border-[#E2DDD3] bg-[#FFFFFF]">
          <div className="grid grid-cols-2 divide-x divide-[#E2DDD3]">
            <div className="px-5 py-3.5">
              <div className="text-[10.5px] font-medium tracking-[0.04em] text-[#78716C] uppercase">
                Total Produksi
              </div>
              <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-[20px] font-semibold tracking-tight text-[#1C1917]">
                  {formatNumberId(statistik.totalProduksiTon, 2)}
                </span>
                <span className="text-[11px] text-[#78716C]">ton</span>
              </div>
            </div>

            <div className="px-5 py-3.5">
              <div className="text-[10.5px] font-medium tracking-[0.04em] text-[#78716C] uppercase">
                Total Luas Panen
              </div>
              <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-[20px] font-semibold tracking-tight text-[#1C1917]">
                  {formatNumberId(statistik.totalLuasPanenHa, 2)}
                </span>
                <span className="text-[11px] text-[#78716C]">ha</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[#E8E3D9] border-t border-[#E8E3D9] bg-[#FBF9F5] text-center">
            <div className="px-2 py-2">
              <div className="font-mono text-xs font-semibold tabular-nums text-[#8F2D2D]">
                {statistik.jumlahBerproduksi}
              </div>
              <div className="text-[10px] text-[#57534E]">Berproduksi</div>
            </div>
            <div className="px-2 py-2">
              <div className="font-mono text-xs font-semibold tabular-nums text-[#44403C]">
                {statistik.jumlahNol}
              </div>
              <div className="text-[10px] text-[#57534E]">Nol (0 ton)</div>
            </div>
            <div className="px-2 py-2">
              <div className="font-mono text-xs font-semibold tabular-nums text-[#78716C]">
                {statistik.jumlahNull}
              </div>
              <div className="text-[10px] text-[#57534E]">NULL</div>
            </div>
          </div>
        </section>

        {/* Inspektor Wilayah Terpilih */}
        {selectedWilayah && (
          <section className="border-b border-[#E2DDD3] border-l-[3px] border-l-[#8F2D2D] bg-[#FFFFFF] px-5 py-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10.5px] font-medium text-[#78716C]">
                    BPS {selectedWilayah.kode_kab}
                  </span>
                  <span className="text-[#D6D0C4]">&bull;</span>
                  {(() => {
                    const statusMeta = getStatusIndicator(
                      selectedWilayah.status_verifikasi,
                    );
                    return (
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10.5px] font-medium ${statusMeta.textColor}`}>
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotColor}`}
                        />
                        {statusMeta.label}
                      </span>
                    );
                  })()}
                </div>
                <h2 className="mt-1 font-serif text-[17px] leading-snug font-semibold text-[#1C1917]">
                  {selectedWilayah.nama_kab}
                </h2>
                <div className="text-[11px] text-[#78716C]">
                  {selectedWilayah.tipe}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectWilayah(null)}
                className="rounded-[2px] px-1.5 py-0.5 text-[11px] font-medium text-[#78716C] transition hover:bg-[#F5F2EB] hover:text-[#1C1917]">
                Tutup
              </button>
            </div>

            <dl className="mt-3 divide-y divide-[#EFECE5] border-t border-[#E8E3D9] text-xs">
              <div className="flex items-baseline justify-between gap-3 py-1.5">
                <dt className="text-[#57534E]">Tahun</dt>
                <dd className="font-mono font-medium tabular-nums text-[#1C1917]">
                  {selectedWilayah.tahun ?? "—"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-1.5">
                <dt className="text-[#57534E]">Produksi</dt>
                <dd className="text-right font-mono font-semibold tabular-nums text-[#1C1917]">
                  {selectedWilayah.value_category === "zero"
                    ? "0 ton (Nol)"
                    : formatProduksiTon(selectedWilayah.produksi_ton)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-1.5">
                <dt className="text-[#57534E]">Luas Panen</dt>
                <dd className="text-right font-mono font-medium tabular-nums text-[#1C1917]">
                  {selectedWilayah.luas_panen_ha === 0
                    ? "0 ha"
                    : formatLuasPanenHa(selectedWilayah.luas_panen_ha)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-1.5">
                <dt className="text-[#57534E]">Produktivitas</dt>
                <dd className="text-right font-mono font-medium tabular-nums text-[#1C1917]">
                  {formatProduktivitas(
                    selectedWilayah.produksi_ton,
                    selectedWilayah.luas_panen_ha,
                  )}
                </dd>
              </div>
            </dl>

            <p className="mt-2.5 border-t border-[#EFECE5] pt-2 text-[10.5px] leading-relaxed text-[#78716C]">
              Sumber:{" "}
              {selectedWilayah.sumber ?? "Tidak tersedia pada tabel CSV"}
            </p>

            {THESIS_FEATURE_FLAGS.enableSuitabilityPopupTable &&
              selectedWilayah.kesesuaian && (
                <div className="mt-3 border-t border-[#E8E3D9] pt-2.5">
                  <div className="text-[10.5px] font-semibold tracking-[0.06em] text-[#57534E] uppercase">
                    Kesesuaian Lahan (Fuzzy AHP-WLC)
                  </div>
                  <div className="mt-1.5 space-y-1 text-[11px]">
                    {[
                      {
                        cfg: KESESUAIAN_CLASSES[0],
                        val: selectedWilayah.kesesuaian.luas_s1_ha,
                      },
                      {
                        cfg: KESESUAIAN_CLASSES[1],
                        val: selectedWilayah.kesesuaian.luas_s2_ha,
                      },
                      {
                        cfg: KESESUAIAN_CLASSES[2],
                        val: selectedWilayah.kesesuaian.luas_s3_ha,
                      },
                      {
                        cfg: KESESUAIAN_CLASSES[3],
                        val: selectedWilayah.kesesuaian.luas_n_ha,
                      },
                    ].map(({ cfg, val }) => (
                      <div
                        key={cfg.kelas}
                        className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[#44403C]">
                          <span
                            className="inline-block h-2.5 w-2.5"
                            style={{ backgroundColor: cfg.color }}
                          />
                          {cfg.label}
                        </span>
                        <span className="font-mono font-medium tabular-nums text-[#1C1917]">
                          {val === null ? "—" : `${formatNumberId(val, 2)} ha`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </section>
        )}

        {/* Daftar Peringkat 15 Kabupaten/Kota dengan Proportional Bar */}
        <section className="px-5 py-4">
          <div className="mb-2.5 flex items-baseline justify-between">
            <h2 className="text-[10.5px] font-semibold tracking-[0.12em] text-[#78716C] uppercase">
              Peringkat Wilayah ({sortedWilayah.length})
            </h2>
            <span className="font-mono text-[10px] text-[#78716C]">
              Produksi (ton)
            </span>
          </div>

          <div className="divide-y divide-[#E8E3D9] border-t border-b border-[#E2DDD3] bg-[#FFFFFF]">
            {sortedWilayah.map((item, index) => {
              const isSelected = selectedWilayah?.kode_kab === item.kode_kab;
              const barPercent =
                item.value_category === "positive" &&
                item.produksi_ton !== null &&
                maxProduksi > 0
                  ? Math.max(2, (item.produksi_ton / maxProduksi) * 100)
                  : 0;

              return (
                <button
                  key={item.kode_kab}
                  type="button"
                  onClick={() => {
                    onSelectWilayah(item);
                    if (onCloseMobile) {
                      onCloseMobile();
                    }
                  }}
                  className={`group block w-full px-3 py-2.5 text-left transition ${
                    isSelected
                      ? "bg-[#F3EDE4] shadow-[inset_3px_0_0_#8F2D2D]"
                      : "hover:bg-[#FAF8F4]"
                  }`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="w-4 shrink-0 font-mono text-[10px] tabular-nums text-[#A8A29E]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="truncate text-[12.5px] font-medium text-[#1C1917] group-hover:text-[#0C0A09]">
                        {item.nama_kab}
                      </span>
                    </div>

                    <div className="shrink-0 text-right font-mono text-[12px] tabular-nums">
                      {item.value_category === "positive" ? (
                        <span className="font-semibold text-[#1C1917]">
                          {formatNumberId(item.produksi_ton, 1)}
                        </span>
                      ) : item.value_category === "zero" ? (
                        <span className="text-[11px] text-[#78716C]">0</span>
                      ) : (
                        <span className="border-b border-dashed border-[#64748B] text-[10.5px] text-[#64748B]">
                          NULL
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Proportional Bar & Metadata Ringkas */}
                  <div className="mt-1.5 flex items-center gap-2 pl-6">
                    <div className="h-[3px] flex-1 overflow-hidden bg-[#EFECE5]">
                      {barPercent > 0 && (
                        <div
                          className="h-full bg-[#A13D3A] transition-all"
                          style={{ width: `${barPercent}%` }}
                        />
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#A8A29E]">
                      {item.luas_panen_ha !== null && item.luas_panen_ha > 0
                        ? `${formatNumberId(item.luas_panen_ha, 0)} ha`
                        : item.kode_kab}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Slot Layer Skripsi (hanya tampil jika sudah ada yang diaktifkan) */}
          {activeThesisSlots.length > 0 && (
            <div className="mt-4 border-t border-[#E2DDD3] pt-3 text-[11px] text-[#57534E]">
              <div className="text-[10px] font-semibold tracking-[0.1em] text-[#78716C] uppercase">
                Layer Analisis Aktif
              </div>
              <ul className="mt-1.5 space-y-1">
                {activeThesisSlots.map((slot) => (
                  <li key={slot.id} className="text-[#1C1917]">
                    &bull; {slot.title}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Colophon / Sumber Data Ringkas */}
      <footer className="shrink-0 border-t border-[#E2DDD3] bg-[#F2EFE8] px-5 py-2.5 text-[10.5px] text-[#78716C]">
        &middot; Statistik: BPS Prov. Lampung
      </footer>
    </aside>
  );
}
