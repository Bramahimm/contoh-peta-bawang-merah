"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  BASEMAP_LIST,
  BASEMAPS,
  CHOROPLETH_HOVER_STYLE,
  CHOROPLETH_POSITIVE_STROKE,
  CHOROPLETH_SELECTED_STYLE,
  CHOROPLETH_SPECIAL_STYLES,
  KESESUAIAN_CLASSES,
  LAMPUNG_MAP_VIEW,
  THESIS_FEATURE_FLAGS,
} from "@/config/layers";
import {
  formatLuasPanenHa,
  formatNumberId,
  formatProduksiTon,
  formatProduktivitas,
  getChoroplethFillColor,
} from "@/lib/data";
import { buildRegionLabelPoints, formatMapLabelText } from "@/lib/geo";
import type {
  BasemapId,
  ChoroplethClass,
  JoinedKabKotaCollection,
  JoinedKabKotaFeature,
  JoinedKabKotaProperties,
  KabKotaGeometry,
  StatusVerifikasi,
} from "@/types/webgis";

export interface LampungMapProps {
  joinedData: JoinedKabKotaCollection;
  classes: ChoroplethClass[];
  selectedYear: number | null;
  basemapId: BasemapId;
  onBasemapChange: (basemapId: BasemapId) => void;
  showLabels: boolean;
  onToggleLabels?: () => void;
  selectedKodeKab: string | null;
  onSelectWilayah: (props: JoinedKabKotaProperties | null) => void;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getStatusIndicatorMeta(status: StatusVerifikasi | null): {
  label: string;
  dotColor: string;
  textColor: string;
} {
  switch (status) {
    case "terverifikasi":
      return {
        label: "Terverifikasi",
        dotColor: "#2D6A4F",
        textColor: "#22543D",
      };
    case "belum":
      return {
        label: "Belum Diverifikasi",
        dotColor: "#B7791F",
        textColor: "#975A16",
      };
    case "dummy":
      return {
        label: "Data Dummy",
        dotColor: "#B83227",
        textColor: "#9B2C2C",
      };
    default:
      return {
        label: "Tidak Tersedia",
        dotColor: "#78716C",
        textColor: "#57534E",
      };
  }
}

function buildFeatureBaseStyle(
  props: JoinedKabKotaProperties,
  classes: ChoroplethClass[],
): L.PathOptions {
  if (props.value_category === "null" || props.produksi_ton === null) {
    return {
      fillColor: CHOROPLETH_SPECIAL_STYLES.null.fillColor,
      color: CHOROPLETH_SPECIAL_STYLES.null.strokeColor,
      weight: CHOROPLETH_SPECIAL_STYLES.null.weight,
      dashArray: CHOROPLETH_SPECIAL_STYLES.null.dashArray,
      fillOpacity: CHOROPLETH_SPECIAL_STYLES.null.fillOpacity,
    };
  }

  if (props.value_category === "zero" || props.produksi_ton === 0) {
    return {
      fillColor: CHOROPLETH_SPECIAL_STYLES.zero.fillColor,
      color: CHOROPLETH_SPECIAL_STYLES.zero.strokeColor,
      weight: CHOROPLETH_SPECIAL_STYLES.zero.weight,
      dashArray: undefined,
      fillOpacity: CHOROPLETH_SPECIAL_STYLES.zero.fillOpacity,
    };
  }

  return {
    fillColor: getChoroplethFillColor(props, classes),
    color: CHOROPLETH_POSITIVE_STROKE.color,
    weight: CHOROPLETH_POSITIVE_STROKE.weight,
    dashArray: undefined,
    fillOpacity: CHOROPLETH_POSITIVE_STROKE.fillOpacity,
  };
}

function buildSuitabilityPopupSection(props: JoinedKabKotaProperties): string {
  if (!THESIS_FEATURE_FLAGS.enableSuitabilityPopupTable || !props.kesesuaian) {
    return "";
  }

  const summary = props.kesesuaian;
  const rows = [
    {
      kelas: "S1",
      luas: summary.luas_s1_ha,
      color: KESESUAIAN_CLASSES[0].color,
    },
    {
      kelas: "S2",
      luas: summary.luas_s2_ha,
      color: KESESUAIAN_CLASSES[1].color,
    },
    {
      kelas: "S3",
      luas: summary.luas_s3_ha,
      color: KESESUAIAN_CLASSES[2].color,
    },
    { kelas: "N", luas: summary.luas_n_ha, color: KESESUAIAN_CLASSES[3].color },
  ];

  const rowsHtml = rows
    .map(
      (item) => `
        <tr>
          <td style="padding:3px 0;font-weight:600;color:#1C1917;">
            <span style="display:inline-block;width:8px;height:8px;background:${item.color};margin-right:6px;"></span>
            ${item.kelas}
          </td>
          <td style="padding:3px 0;text-align:right;font-family:var(--font-mono),ui-monospace,monospace;font-variant-numeric:tabular-nums;color:#1C1917;">
            ${item.luas === null ? "—" : `${formatNumberId(item.luas, 2)} ha`}
          </td>
        </tr>
      `,
    )
    .join("");

  return `
    <div style="margin-top:10px;padding-top:8px;border-top:1px solid #E8E3D9;">
      <div style="font-size:10px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#78716C;margin-bottom:4px;">
        Kesesuaian Lahan (Fuzzy AHP-WLC)
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function buildPopupHtml(props: JoinedKabKotaProperties): string {
  const statusMeta = getStatusIndicatorMeta(props.status_verifikasi);
  const produksiDisplay =
    props.value_category === "zero"
      ? "0 ton (Nol)"
      : formatProduksiTon(props.produksi_ton);
  const luasDisplay =
    props.luas_panen_ha === 0 ? "0 ha" : formatLuasPanenHa(props.luas_panen_ha);
  const produktivitasDisplay = formatProduktivitas(
    props.produksi_ton,
    props.luas_panen_ha,
  );
  const sumberDisplay = props.sumber ?? "Tidak tersedia pada tabel CSV";
  const tahunDisplay = props.tahun !== null ? String(props.tahun) : "—";

  const statusNoteHtml =
    props.value_category === "null"
      ? `<div style="margin-top:8px;padding:6px 8px;background:#F7F5F0;border:1px dashed #64748B;font-size:11px;color:#475569;line-height:1.35;">
          Data bernilai <strong>NULL</strong> (sel kosong atau wilayah tidak ditemukan pada tabel CSV).
        </div>`
      : "";

  const monoStyle =
    "font-family:var(--font-mono),ui-monospace,monospace;font-variant-numeric:tabular-nums;";

  return `
    <div style="min-width:240px;max-width:292px;font-family:var(--font-sans),ui-sans-serif,system-ui,sans-serif;color:#1C1917;">
      <div style="display:flex;align-items:center;gap:6px;font-size:10.5px;margin-bottom:4px;padding-right:16px;">
        <span style="${monoStyle}color:#78716C;font-weight:500;">BPS ${escapeHtml(props.kode_kab)}</span>
        <span style="color:#D6D0C4;">&bull;</span>
        <span style="display:inline-flex;align-items:center;gap:5px;color:${statusMeta.textColor};font-weight:500;">
          <span style="width:6px;height:6px;border-radius:9999px;background:${statusMeta.dotColor};display:inline-block;"></span>
          ${escapeHtml(statusMeta.label)}
        </span>
      </div>

      <div style="font-family:var(--font-serif),Georgia,serif;font-size:16px;font-weight:600;line-height:1.22;color:#1C1917;">
        ${escapeHtml(props.nama_kab)}
      </div>
      <div style="font-size:11px;color:#78716C;margin-top:1px;">
        ${escapeHtml(props.tipe)}
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:10px;border-top:1px solid #E8E3D9;font-size:11.5px;">
        <tbody>
          <tr style="border-bottom:1px solid #EFECE5;">
            <td style="padding:5px 0;color:#57534E;">Tahun</td>
            <td style="padding:5px 0;text-align:right;font-weight:500;color:#1C1917;${monoStyle}">${escapeHtml(tahunDisplay)}</td>
          </tr>
          <tr style="border-bottom:1px solid #EFECE5;">
            <td style="padding:5px 0;color:#57534E;">Produksi</td>
            <td style="padding:5px 0;text-align:right;font-weight:600;color:#1C1917;${monoStyle}">${escapeHtml(produksiDisplay)}</td>
          </tr>
          <tr style="border-bottom:1px solid #EFECE5;">
            <td style="padding:5px 0;color:#57534E;">Luas Panen</td>
            <td style="padding:5px 0;text-align:right;font-weight:500;color:#1C1917;${monoStyle}">${escapeHtml(luasDisplay)}</td>
          </tr>
          <tr>
            <td style="padding:5px 0;color:#57534E;">Produktivitas</td>
            <td style="padding:5px 0;text-align:right;font-weight:500;color:#1C1917;${monoStyle}">${escapeHtml(produktivitasDisplay)}</td>
          </tr>
        </tbody>
      </table>

      <div style="margin-top:8px;padding-top:6px;border-top:1px solid #E8E3D9;font-size:10.5px;color:#78716C;line-height:1.4;">
        Sumber: ${escapeHtml(sumberDisplay)}
      </div>

      ${statusNoteHtml}
      ${buildSuitabilityPopupSection(props)}
    </div>
  `;
}

export default function LampungMap({
  joinedData,
  classes,
  selectedYear,
  basemapId,
  onBasemapChange,
  showLabels,
  onToggleLabels,
  selectedKodeKab,
  onSelectWilayah,
}: LampungMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const geoJsonLayerRef = useRef<L.GeoJSON<
    JoinedKabKotaProperties,
    KabKotaGeometry
  > | null>(null);
  const labelsLayerRef = useRef<L.LayerGroup | null>(null);
  const layerByKodeRef = useRef<Map<string, L.Layer> | null>(null);
  const propsByKodeRef = useRef<Map<string, JoinedKabKotaProperties> | null>(
    null,
  );
  const hasFittedInitialBoundsRef = useRef<boolean>(false);

  const selectedKodeRef = useRef<string | null>(selectedKodeKab);
  const classesRef = useRef<ChoroplethClass[]>(classes);
  const onSelectWilayahRef = useRef(onSelectWilayah);

  const getLayerByKodeMap = useCallback((): Map<string, L.Layer> => {
    if (!layerByKodeRef.current) {
      layerByKodeRef.current = new Map<string, L.Layer>();
    }
    return layerByKodeRef.current;
  }, []);

  const getPropsByKodeMap = useCallback((): Map<
    string,
    JoinedKabKotaProperties
  > => {
    if (!propsByKodeRef.current) {
      propsByKodeRef.current = new Map<string, JoinedKabKotaProperties>();
    }
    return propsByKodeRef.current;
  }, []);

  useEffect(() => {
    selectedKodeRef.current = selectedKodeKab;
  }, [selectedKodeKab]);

  useEffect(() => {
    classesRef.current = classes;
  }, [classes]);

  useEffect(() => {
    onSelectWilayahRef.current = onSelectWilayah;
  }, [onSelectWilayah]);

  const [hoveredProps, setHoveredProps] =
    useState<JoinedKabKotaProperties | null>(null);
  const [legendOpen, setLegendOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true,
  );
  const [currentZoom, setCurrentZoom] = useState<number>(LAMPUNG_MAP_VIEW.zoom);

  const labelPoints = useMemo(
    () => buildRegionLabelPoints(joinedData),
    [joinedData],
  );

  const resetView = useCallback(() => {
    const map = mapRef.current;
    const geoLayer = geoJsonLayerRef.current;
    if (!map) return;

    if (geoLayer) {
      const bounds = geoLayer.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, {
          padding: LAMPUNG_MAP_VIEW.fitBoundsPadding,
        });
        return;
      }
    }

    map.setView(LAMPUNG_MAP_VIEW.center, LAMPUNG_MAP_VIEW.zoom);
  }, []);

  // 1. Inisialisasi instance Leaflet Map sekali saat mount
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: LAMPUNG_MAP_VIEW.center,
      zoom: LAMPUNG_MAP_VIEW.zoom,
      minZoom: LAMPUNG_MAP_VIEW.minZoom,
      maxZoom: LAMPUNG_MAP_VIEW.maxZoom,
      zoomControl: false,
    });

    L.control.zoom({ position: "topright" }).addTo(map);
    L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);

    const labelPane = map.createPane("regionLabelsPane");
    labelPane.style.zIndex = "450";
    labelPane.style.pointerEvents = "none";

    const handleZoomEnd = () => {
      setCurrentZoom(map.getZoom());
    };

    const handleMapClick = () => {
      onSelectWilayahRef.current(null);
    };

    map.on("zoomend", handleZoomEnd);
    map.on("click", handleMapClick);

    mapRef.current = map;
    hasFittedInitialBoundsRef.current = false;

    return () => {
      map.off("zoomend", handleZoomEnd);
      map.off("click", handleMapClick);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      geoJsonLayerRef.current = null;
      labelsLayerRef.current = null;
      layerByKodeRef.current?.clear();
      propsByKodeRef.current?.clear();
      hasFittedInitialBoundsRef.current = false;
    };
  }, []);

  // 2. Sinkronisasi basemap (Esri Light / OpenStreetMap)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    const config = BASEMAPS[basemapId];
    const tileOptions: L.TileLayerOptions = {
      attribution: config.attribution,
      maxZoom: config.maxZoom,
      ...(config.subdomains ? { subdomains: config.subdomains } : {}),
    };

    const tileLayer = L.tileLayer(config.url, tileOptions).addTo(map);
    tileLayer.bringToBack();
    tileLayerRef.current = tileLayer;
  }, [basemapId]);

  // 3. Render poligon kabupaten/kota & interaksi choropleth
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (geoJsonLayerRef.current) {
      geoJsonLayerRef.current.remove();
      geoJsonLayerRef.current = null;
    }

    const layerMap = getLayerByKodeMap();
    const propsMap = getPropsByKodeMap();
    layerMap.clear();
    propsMap.clear();

    const geoLayer = L.geoJSON<JoinedKabKotaProperties, KabKotaGeometry>(
      joinedData,
      {
        style: (feature) => {
          if (!feature?.properties) {
            return {
              fillColor: CHOROPLETH_SPECIAL_STYLES.null.fillColor,
              color: CHOROPLETH_SPECIAL_STYLES.null.strokeColor,
              weight: 1.2,
              fillOpacity: 0.68,
            };
          }

          const baseStyle = buildFeatureBaseStyle(feature.properties, classes);
          if (selectedKodeRef.current === feature.properties.kode_kab) {
            return {
              ...baseStyle,
              weight: CHOROPLETH_SELECTED_STYLE.weight,
              color: CHOROPLETH_SELECTED_STYLE.color,
              fillOpacity: CHOROPLETH_SELECTED_STYLE.fillOpacity,
            };
          }

          return baseStyle;
        },
        onEachFeature: (feature: JoinedKabKotaFeature, layer: L.Layer) => {
          const props = feature.properties;
          layerMap.set(props.kode_kab, layer);
          propsMap.set(props.kode_kab, props);

          layer.bindPopup(buildPopupHtml(props), {
            maxWidth: 310,
            className: "lampung-detail-popup",
          });

          layer.on({
            mouseover: () => {
              setHoveredProps(props);
              if (layer instanceof L.Path) {
                layer.setStyle({
                  weight: CHOROPLETH_HOVER_STYLE.weight,
                  color: CHOROPLETH_HOVER_STYLE.color,
                  fillOpacity: CHOROPLETH_HOVER_STYLE.fillOpacity,
                });
                layer.bringToFront();
              }
            },
            mouseout: () => {
              setHoveredProps((current) =>
                current?.kode_kab === props.kode_kab ? null : current,
              );
              if (layer instanceof L.Path) {
                const baseStyle = buildFeatureBaseStyle(
                  props,
                  classesRef.current,
                );
                if (selectedKodeRef.current === props.kode_kab) {
                  layer.setStyle({
                    ...baseStyle,
                    weight: CHOROPLETH_SELECTED_STYLE.weight,
                    color: CHOROPLETH_SELECTED_STYLE.color,
                    fillOpacity: CHOROPLETH_SELECTED_STYLE.fillOpacity,
                  });
                } else {
                  layer.setStyle(baseStyle);
                }
              }
            },
            click: (event: L.LeafletMouseEvent) => {
              L.DomEvent.stopPropagation(event);
              onSelectWilayahRef.current(props);
            },
          });
        },
      },
    ).addTo(map);

    geoJsonLayerRef.current = geoLayer;

    if (!hasFittedInitialBoundsRef.current) {
      const bounds = geoLayer.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, {
          padding: LAMPUNG_MAP_VIEW.fitBoundsPadding,
        });
        hasFittedInitialBoundsRef.current = true;
      }
    }
  }, [joinedData, classes, getLayerByKodeMap, getPropsByKodeMap]);

  // 4. Sinkronisasi highlight & popup saat wilayah dipilih dari panel atau peta
  useEffect(() => {
    const layerMap = getLayerByKodeMap();
    const propsMap = getPropsByKodeMap();

    layerMap.forEach((layer, kodeKab) => {
      const props = propsMap.get(kodeKab);
      if (!props || !(layer instanceof L.Path)) return;

      const baseStyle = buildFeatureBaseStyle(props, classes);
      if (selectedKodeKab === kodeKab) {
        layer.setStyle({
          ...baseStyle,
          weight: CHOROPLETH_SELECTED_STYLE.weight,
          color: CHOROPLETH_SELECTED_STYLE.color,
          fillOpacity: CHOROPLETH_SELECTED_STYLE.fillOpacity,
        });
        layer.bringToFront();
      } else {
        layer.setStyle(baseStyle);
      }
    });

    if (selectedKodeKab) {
      const targetLayer = layerMap.get(selectedKodeKab);
      if (targetLayer && !targetLayer.isPopupOpen()) {
        const point = labelPoints.find((p) => p.kode_kab === selectedKodeKab);
        if (point) {
          targetLayer.openPopup([point.lat, point.lng]);
        } else {
          targetLayer.openPopup();
        }
      }
    }
  }, [
    selectedKodeKab,
    classes,
    labelPoints,
    getLayerByKodeMap,
    getPropsByKodeMap,
  ]);

  // 5. Render label wilayah pada centroid daratan terluas (toggle on/off)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (labelsLayerRef.current) {
      labelsLayerRef.current.remove();
      labelsLayerRef.current = null;
    }

    if (!showLabels) return;

    const group = L.layerGroup();

    for (const point of labelPoints) {
      const isCity = point.tipe.toLowerCase() === "kota";
      // Saat zoom sangat jauh (<= 7), sembunyikan label kota kecil agar tidak menumpuk
      if (currentZoom <= 7 && isCity) {
        continue;
      }

      const shortLabel = formatMapLabelText(point.nama_kab);
      const compactClass =
        currentZoom <= 8
          ? "map-region-label--compact"
          : "map-region-label--normal";

      const icon = L.divIcon({
        className: "map-region-label-wrapper",
        html: `<div class="map-region-label ${compactClass}">${escapeHtml(shortLabel)}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      L.marker([point.lat, point.lng], {
        icon,
        interactive: false,
        keyboard: false,
        pane: "regionLabelsPane",
      }).addTo(group);
    }

    group.addTo(map);
    labelsLayerRef.current = group;
  }, [labelPoints, showLabels, currentZoom]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#EAE7E1]">
      <div
        ref={mapContainerRef}
        className="z-0 h-full w-full"
        aria-label="Peta interaktif produksi bawang merah Provinsi Lampung"
      />

      {/* Toolbar Peta Terpadu Desktop (kiri atas): Basemap + Toggle Label */}
      <div className="absolute top-3 left-3 z-[460] hidden items-center overflow-hidden rounded-[3px] border border-[#CFC8BC] bg-[#FAF9F6]/95 shadow-[0_1px_2px_rgba(28,25,23,0.08)] backdrop-blur-[2px] md:flex">
        {BASEMAP_LIST.map((bm, idx) => {
          const active = bm.id === basemapId;
          return (
            <button
              key={bm.id}
              type="button"
              onClick={() => onBasemapChange(bm.id)}
              className={`px-2.5 py-1.5 text-[11px] font-medium transition ${
                idx > 0 ? "border-l border-[#E2DDD3]" : ""
              } ${
                active
                  ? "bg-[#1C1917] text-[#FAF9F6]"
                  : "text-[#57534E] hover:bg-[#EFEAE0] hover:text-[#1C1917]"
              }`}>
              {bm.shortName}
            </button>
          );
        })}

        {onToggleLabels && (
          <button
            type="button"
            role="switch"
            aria-checked={showLabels}
            onClick={onToggleLabels}
            title="Tampilkan atau sembunyikan label nama kabupaten/kota"
            className="flex items-center gap-1.5 border-l border-[#CFC8BC] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1917] transition hover:bg-[#EFEAE0]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                showLabels ? "bg-[#8F2D2D]" : "bg-[#A8A29E]"
              }`}
            />
            <span>Label</span>
          </button>
        )}
      </div>

      {/* Info Readout Ringkas saat Hover (atas tengah) */}
      {hoveredProps && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-[460] hidden -translate-x-1/2 items-center gap-2.5 rounded-[3px] border border-[#CFC8BC] bg-[#FAF9F6]/95 px-3 py-1.5 text-xs shadow-[0_1px_3px_rgba(28,25,23,0.1)] backdrop-blur-[2px] lg:flex">
          <span className="font-medium text-[#1C1917]">
            {hoveredProps.nama_kab}
          </span>
          <span className="h-3 w-px bg-[#D6D0C4]" />
          <span className="font-mono text-[11.5px] font-medium tabular-nums text-[#44403C]">
            {hoveredProps.value_category === "zero"
              ? "0 ton (Nol)"
              : formatProduksiTon(hoveredProps.produksi_ton)}
          </span>
        </div>
      )}

      {/* Tombol Reset Tampilan tepat di bawah kontrol zoom Leaflet (kanan atas) */}
      <div className="absolute top-[79px] right-[10px] z-[460]">
        <button
          type="button"
          onClick={resetView}
          title="Reset tampilan ke seluruh Provinsi Lampung"
          className="flex h-[32px] w-[32px] items-center justify-center rounded-[3px] border border-[#CFC8BC] bg-[#FAF9F6] text-[#1C1917] shadow-[0_1px_2px_rgba(28,25,23,0.08)] transition hover:bg-[#EFEAE0]"
          aria-label="Reset tampilan peta Provinsi Lampung">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3.5 w-3.5">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
      </div>

      {/* Legenda Choropleth Kartografi Ramping yang Dapat Dilipat (kanan bawah) */}
      <div className="absolute right-2.5 bottom-7 z-[460] w-[228px] max-w-[calc(100vw-20px)] rounded-[3px] border border-[#CFC8BC] bg-[#FAF9F6]/95 shadow-[0_2px_8px_rgba(28,25,23,0.1)] backdrop-blur-[2px]">
        <button
          type="button"
          onClick={() => setLegendOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-[#F2EFE8]"
          aria-expanded={legendOpen}>
          <div>
            <div className="text-[10px] font-semibold tracking-[0.12em] text-[#78716C] uppercase">
              Legenda
            </div>
            <div className="text-[11.5px] font-semibold text-[#1C1917]">
              Produksi{" "}
              <span className="font-mono text-[11px] font-normal text-[#57534E]">
                {selectedYear !== null ? `(${selectedYear})` : "(ton)"}
              </span>
            </div>
          </div>
          <span className="font-mono text-[11px] font-medium text-[#57534E]">
            {legendOpen ? "−" : "+"}
          </span>
        </button>

        {legendOpen && (
          <div className="border-t border-[#E2DDD3] px-3 py-2.5 text-[11px]">
            {classes.length > 0 ? (
              <div className="space-y-1.5">
                {classes.map((cls) => (
                  <div key={cls.id} className="flex items-center gap-2">
                    <span
                      className="h-3 w-3.5 shrink-0 rounded-[1px] border border-[#1C1917]/15"
                      style={{ backgroundColor: cls.color }}
                    />
                    <span className="font-mono text-[10.5px] tabular-nums text-[#292524]">
                      {cls.label}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-[#78716C]">
                Belum ada wilayah berproduksi (&gt; 0 ton).
              </div>
            )}

            <div className="my-2 border-t border-[#E8E3D9]" />

            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3.5 shrink-0 rounded-[1px]"
                  style={{
                    backgroundColor: CHOROPLETH_SPECIAL_STYLES.zero.fillColor,
                    border: `1.2px solid ${CHOROPLETH_SPECIAL_STYLES.zero.strokeColor}`,
                  }}
                />
                <span className="text-[11px] text-[#44403C]">
                  {CHOROPLETH_SPECIAL_STYLES.zero.label}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3.5 shrink-0 rounded-[1px]"
                  style={{
                    backgroundColor: CHOROPLETH_SPECIAL_STYLES.null.fillColor,
                    border: `1.2px dashed ${CHOROPLETH_SPECIAL_STYLES.null.strokeColor}`,
                  }}
                />
                <span className="text-[11px] text-[#44403C]">
                  {CHOROPLETH_SPECIAL_STYLES.null.label}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
