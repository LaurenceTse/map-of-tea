import { geoContains, geoMercator, geoPath } from "d3-geo";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_COLORS, CATEGORY_FILL_LIGHT, PROVINCE_BY_ADCODE, PROVINCE_BY_ID, TEA_BY_ID, TEA_PROVINCES } from "../data/provinces";
import { PROVINCE_REGION_NODES } from "../data/provinceRegions";
import type { ChinaGeoJSON, Filters, ProvinceRegionNode, RegionNode, TeaCategory } from "../types";
import { ChinoiserieDecor } from "./ChinoiserieDecor";
import { buildContourPaths, buildFocusTerrainDecor } from "./mapTerrain";
import { layoutRegionLabels, type ProjectedRegion } from "./regionLabelLayout";
import { findSealAnchor, type SealAnchor } from "./sealLayout";

const NATIONAL_WIDTH = 1180;
const NATIONAL_HEIGHT = 844;
const VIEWPORT_WIDTH = 390;
const FOCUS_WIDTH = 390;
const FOCUS_HEIGHT = 360;
const MAX_PAN = 16;
const MIN_PAN = VIEWPORT_WIDTH - NATIONAL_WIDTH - 16;

const CATEGORY_ID: Record<TeaCategory, string> = {
  绿茶: "green",
  白茶: "white",
  黄茶: "yellow",
  乌龙茶: "oolong",
  红茶: "black",
  黑茶: "dark",
  再加工茶: "scented",
};

interface ChinaTeaMapProps {
  selectedProvinceId?: string;
  activeRegionId?: string;
  panelOpen: boolean;
  activeFilters: Filters;
  matchingTeaIds: string[];
  onProvinceSelect: (provinceId: string) => void;
  onRegionSelect: (region: ProvinceRegionNode) => void;
  onReturnProvince: () => void;
  onReturnNational: () => void;
  onBrowseProvinceChange?: (provinceId?: string) => void;
}

type ProjectedProvince = {
  feature: ChinaGeoJSON["features"][number];
  province?: RegionNode;
  path: string;
  center?: [number, number];
  bounds: [[number, number], [number, number]];
  seal?: SealAnchor;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function MapPaintDefs({ categories, scope }: { categories: TeaCategory[]; scope: string }) {
  return (
    <defs>
      <pattern id={`${scope}-brush-hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <line x1="0" y1="0" x2="0" y2="7" stroke="rgba(72,52,36,0.055)" strokeWidth="1.1" />
      </pattern>
      {categories.map((category) => {
        const deep = CATEGORY_COLORS[category];
        const light = CATEGORY_FILL_LIGHT[category];
        const id = CATEGORY_ID[category];
        return (
          <linearGradient key={category} id={`${scope}-atlas-${id}`} x1="12%" y1="0%" x2="78%" y2="100%">
            <stop offset="0%" stopColor={light} />
            <stop offset="45%" stopColor={deep} stopOpacity="0.88" />
            <stop offset="100%" stopColor={deep} />
          </linearGradient>
        );
      })}
      <radialGradient id={`${scope}-ink-wash`} cx="48%" cy="42%" r="58%">
        <stop offset="0%" stopColor="rgba(248, 244, 234, 0)" />
        <stop offset="55%" stopColor="rgba(232, 222, 200, 0.06)" />
        <stop offset="100%" stopColor="rgba(180, 150, 110, 0.12)" />
      </radialGradient>
    </defs>
  );
}

export function ChinaTeaMap({
  selectedProvinceId,
  activeRegionId,
  panelOpen,
  activeFilters,
  matchingTeaIds,
  onProvinceSelect,
  onRegionSelect,
  onReturnProvince,
  onReturnNational,
  onBrowseProvinceChange,
}: ChinaTeaMapProps) {
  const reduceMotion = useReducedMotion();
  const [geoData, setGeoData] = useState<ChinaGeoJSON>();
  const [panX, setPanX] = useState(-252);
  const [isDragging, setIsDragging] = useState(false);
  const [introOffset, setIntroOffset] = useState(0);
  const [introDrifting, setIntroDrifting] = useState(false);
  const [mapRevealed, setMapRevealed] = useState(false);
  const [introFillActive, setIntroFillActive] = useState(true);
  const introFillPlayed = useRef(false);
  const introDriftPlayed = useRef(false);
  const pointerState = useRef<{ pointerId: number; startX: number; startPan: number } | null>(null);
  const didDrag = useRef(false);
  const didSetInitialPan = useRef(false);
  const introStartTimer = useRef<number | null>(null);
  const introEndTimer = useRef<number | null>(null);
  const focusStageRef = useRef<HTMLDivElement>(null);
  /** 视觉聚焦 id：退出时先让全国图显形再松开，避免 opacity 0 造成卡顿 */
  const [visualFocusId, setVisualFocusId] = useState<string | undefined>();
  const [nationalMapOpacity, setNationalMapOpacity] = useState(1);
  const focusHandOffTimer = useRef<number | null>(null);

  const cancelIntroDrift = useCallback(() => {
    if (introStartTimer.current !== null) window.clearTimeout(introStartTimer.current);
    if (introEndTimer.current !== null) window.clearTimeout(introEndTimer.current);
    introStartTimer.current = null;
    introEndTimer.current = null;
    setIntroDrifting(false);
    setIntroOffset(0);
  }, []);

  useEffect(() => () => {
    if (introStartTimer.current !== null) window.clearTimeout(introStartTimer.current);
    if (introEndTimer.current !== null) window.clearTimeout(introEndTimer.current);
    if (focusHandOffTimer.current !== null) window.clearTimeout(focusHandOffTimer.current);
  }, []);

  /** 进入：全国图先 zoom 再交棒；退出：先显形全国图再 zoom-out，消除空帧卡顿 */
  useEffect(() => {
    if (focusHandOffTimer.current !== null) {
      window.clearTimeout(focusHandOffTimer.current);
      focusHandOffTimer.current = null;
    }

    if (selectedProvinceId) {
      setVisualFocusId(selectedProvinceId);
      setNationalMapOpacity(1);
      if (reduceMotion) {
        setNationalMapOpacity(0);
        return;
      }
      focusHandOffTimer.current = window.setTimeout(() => {
        setNationalMapOpacity(0);
        focusHandOffTimer.current = null;
      }, 360);
      return () => {
        if (focusHandOffTimer.current !== null) {
          window.clearTimeout(focusHandOffTimer.current);
          focusHandOffTimer.current = null;
        }
      };
    }

    setNationalMapOpacity(1);
    if (reduceMotion) {
      setVisualFocusId(undefined);
      return;
    }
    focusHandOffTimer.current = window.setTimeout(() => {
      setVisualFocusId(undefined);
      focusHandOffTimer.current = null;
    }, 32);
    return () => {
      if (focusHandOffTimer.current !== null) {
        window.clearTimeout(focusHandOffTimer.current);
        focusHandOffTimer.current = null;
      }
    };
  }, [selectedProvinceId, reduceMotion]);

  useEffect(() => {
    let cancelled = false;
    fetch("/data/china-provinces.json")
      .then((response) => response.json())
      .then((data: ChinaGeoJSON) => { if (!cancelled) setGeoData(data); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!geoData || reduceMotion) {
      setMapRevealed(true);
      setIntroFillActive(false);
      introFillPlayed.current = true;
      return;
    }
    const timer = window.setTimeout(() => setMapRevealed(true), 40);
    return () => window.clearTimeout(timer);
  }, [geoData, reduceMotion]);

  useEffect(() => {
    if (!mapRevealed || introFillPlayed.current || reduceMotion) return;
    introFillPlayed.current = true;
    const timer = window.setTimeout(() => setIntroFillActive(false), 1100);
    return () => window.clearTimeout(timer);
  }, [mapRevealed, reduceMotion]);

  const provinceFeatures = useMemo(() => geoData?.features.filter((feature) => PROVINCE_BY_ADCODE.has(String(feature.properties.adcode))) ?? [], [geoData]);
  const nationalProjection = useMemo(() => {
    if (!geoData) return undefined;
    const teaBelt: ChinaGeoJSON = {
      type: "FeatureCollection",
      features: provinceFeatures.filter((feature) => PROVINCE_BY_ADCODE.get(String(feature.properties.adcode))?.teaIds.length),
    };
    const projection = geoMercator().fitExtent([[18, 112], [802, 710]], teaBelt);
    projection.scale(projection.scale() * 1.44);
    const teaBounds = geoPath(projection).bounds(teaBelt);
    const [translateX, translateY] = projection.translate();
    projection.translate([translateX + 18 - teaBounds[0][0], translateY + 112 - teaBounds[0][1]]);
    return projection;
  }, [geoData, provinceFeatures]);

  const projected = useMemo<ProjectedProvince[]>(() => {
    if (!nationalProjection) return [];
    const pathMaker = geoPath(nationalProjection);
    return provinceFeatures.map((feature) => {
      const province = PROVINCE_BY_ADCODE.get(String(feature.properties.adcode));
      const center = pathMaker.centroid(feature);
      const centerPoint = Number.isFinite(center[0]) && Number.isFinite(center[1]) ? center as [number, number] : undefined;
      const seal = province?.teaIds.length
        ? findSealAnchor(feature, nationalProjection, pathMaker, centerPoint)
        : undefined;
      return {
        feature,
        province,
        path: pathMaker(feature) ?? "",
        center: centerPoint,
        bounds: pathMaker.bounds(feature) as [[number, number], [number, number]],
        seal,
      };
    });
  }, [nationalProjection, provinceFeatures]);

  const matchingTeaIdSet = useMemo(() => new Set(matchingTeaIds), [matchingTeaIds]);
  const matchingTeas = useMemo(() => matchingTeaIds.map((id) => TEA_BY_ID.get(id)).filter(Boolean), [matchingTeaIds]);
  const matchCountByProvince = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tea of matchingTeas) counts.set(tea!.provinceId, (counts.get(tea!.provinceId) ?? 0) + 1);
    return counts;
  }, [matchingTeas]);
  const nonProvinceFilterActive = activeFilters.category !== "不限" || activeFilters.fame !== "不限" || activeFilters.brewPriceBand !== "all";
  const nationalFiltered = !selectedProvinceId && nonProvinceFilterActive;
  const categoryKey = activeFilters.category === "不限" ? "all" : activeFilters.category;

  useEffect(() => {
    if (!projected.length || didSetInitialPan.current) return;
    const hubei = projected.find((item) => item.province?.id === "hubei");
    const nextPan = clamp(VIEWPORT_WIDTH / 2 - (hubei?.center?.[0] ?? 442), MIN_PAN, MAX_PAN);
    didSetInitialPan.current = true;
    setPanX(nextPan);
    if (reduceMotion || introDriftPlayed.current) {
      setIntroOffset(0);
      return;
    }
    introDriftPlayed.current = true;
    setIntroOffset(22);
    introStartTimer.current = window.setTimeout(() => {
      setIntroDrifting(true);
      setIntroOffset(0);
      introEndTimer.current = window.setTimeout(() => setIntroDrifting(false), 2200);
    }, 420);
  }, [projected, reduceMotion]);

  const atLeftEdge = panX >= MAX_PAN - 0.5;
  const atRightEdge = panX <= MIN_PAN + 0.5;

  const selectedProjected = projected.find((item) => item.province?.id === visualFocusId);
  const focusProjection = useMemo(() => selectedProjected ? geoMercator().fitExtent([[30, 24], [360, 330]], selectedProjected.feature) : undefined, [selectedProjected]);
  const focusPath = useMemo(() => focusProjection ? geoPath(focusProjection) : undefined, [focusProjection]);
  const focusedProvincePaths = useMemo(() => {
    if (!focusPath) return [];
    return provinceFeatures.map((feature) => ({
      feature,
      province: PROVINCE_BY_ADCODE.get(String(feature.properties.adcode)),
      path: focusPath(feature) ?? "",
      bounds: focusPath.bounds(feature) as [[number, number], [number, number]],
      center: (() => {
        const c = focusPath.centroid(feature);
        return Number.isFinite(c[0]) && Number.isFinite(c[1]) ? c as [number, number] : undefined;
      })(),
    }));
  }, [focusPath, provinceFeatures]);

  /** 全国图缩放平移到选中省（由 visualFocusId 驱动，保证退出时可从缩放位 zoom-out） */
  const nationalFocusTransform = useMemo(() => {
    if (!selectedProjected?.center) return null;
    const [[x0, y0], [x1, y1]] = selectedProjected.bounds;
    const pw = Math.max(48, x1 - x0);
    const ph = Math.max(48, y1 - y0);
    const scale = clamp(Math.min((FOCUS_WIDTH * 0.78) / pw, (FOCUS_HEIGHT * 0.78) / ph), 1.85, 3.6);
    const [cx, cy] = selectedProjected.center;
    const targetX = VIEWPORT_WIDTH / 2;
    const targetY = 82 + FOCUS_HEIGHT / 2;
    return {
      x: targetX - cx * scale,
      y: targetY - cy * scale,
      scale,
    };
  }, [selectedProjected]);

  const regionNodes = visualFocusId ? PROVINCE_REGION_NODES[visualFocusId] ?? [] : [];
  const projectedRegionNodes = useMemo(() => {
    if (!focusProjection || !focusPath || !selectedProjected) return [];
    const raw = regionNodes.flatMap((region) => {
      if (!geoContains(selectedProjected.feature, region.center)) return [];
      const point = focusProjection(region.center);
      return point ? [{ region, x: point[0], y: point[1] }] : [];
    });
    return layoutRegionLabels(
      raw,
      selectedProjected.feature,
      focusProjection,
      focusPath.bounds(selectedProjected.feature) as [[number, number], [number, number]],
      true,
    );
  }, [focusPath, focusProjection, regionNodes, selectedProjected]);

  const selectedProvince = visualFocusId ? PROVINCE_BY_ID.get(visualFocusId) : undefined;
  const mapLocked = Boolean(selectedProvinceId || visualFocusId);
  const atlasCategories = useMemo(() => Object.keys(CATEGORY_COLORS) as TeaCategory[], []);

  const focusTerrain = useMemo(() => {
    if (!selectedProjected || !focusPath || !focusProjection || !selectedProvince) {
      return {
        bands: [] as ReturnType<typeof buildFocusTerrainDecor>["bands"],
        clipPath: "",
        seal: undefined as SealAnchor | undefined,
      };
    }
    const bounds = focusPath.bounds(selectedProjected.feature) as [[number, number], [number, number]];
    const center = focusPath.centroid(selectedProjected.feature) as [number, number];
    const centerPoint = Number.isFinite(center[0]) ? center : undefined;
    const mid: [number, number] = centerPoint ?? [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2];
    const peaks = projectedRegionNodes.map((node) => ({
      x: node.x,
      y: node.y,
      weight: Math.min(1.2, 0.6 + node.region.teaIds.length * 0.06),
    }));
    const decor = buildFocusTerrainDecor(bounds, mid, selectedProvince.id, peaks);
    return {
      bands: decor.bands,
      clipPath: focusPath(selectedProjected.feature) ?? "",
      seal: findSealAnchor(selectedProjected.feature, focusProjection, focusPath, centerPoint),
    };
  }, [focusPath, focusProjection, projectedRegionNodes, selectedProjected, selectedProvince]);

  const handleFocusedMapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest(".region-label-button")) return;
    if (activeRegionId) {
      onReturnProvince();
      return;
    }
    const stage = focusStageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * FOCUS_WIDTH;
    const y = (event.clientY - rect.top) / rect.height * FOCUS_HEIGHT;

    let nearestDot: { item: ProjectedRegion; distance: number } | undefined;
    let nearestLabel: { item: ProjectedRegion; distance: number } | undefined;
    for (const item of projectedRegionNodes) {
      if (!item.region.teaIds.some((id) => matchingTeaIdSet.has(id))) continue;
      const pointDist = Math.hypot(item.x - x, item.y - y);
      if (!nearestDot || pointDist < nearestDot.distance) nearestDot = { item, distance: pointDist };

      const halfW = item.labelWidth / 2 + 4;
      const halfH = item.labelHeight / 2 + 4;
      const inLabel =
        x >= item.labelX - halfW && x <= item.labelX + halfW
        && y >= item.labelY - halfH && y <= item.labelY + halfH;
      if (inLabel) {
        const labelDist = Math.hypot(item.labelX - x, item.labelY - y);
        if (!nearestLabel || labelDist < nearestLabel.distance) nearestLabel = { item, distance: labelDist };
      }
    }
    if (nearestDot && nearestDot.distance <= 16) onRegionSelect(nearestDot.item.region);
    else if (nearestLabel) onRegionSelect(nearestLabel.item.region);
    else onReturnNational();
  };

  const provinceFill = (province: RegionNode | undefined, matches: number, scope: string) => {
    if (!province?.teaIds.length) return undefined;
    if (nationalFiltered && matches > 0 && activeFilters.category !== "不限") {
      return `url(#${scope}-atlas-${CATEGORY_ID[activeFilters.category]})`;
    }
    const category = province.representativeCategory;
    if (category) return `url(#${scope}-atlas-${CATEGORY_ID[category]})`;
    return province.color ?? "#D8CFBE";
  };

  return (
    <div
      className={`china-map-viewport ${visualFocusId ? "is-focused" : "is-roaming"} ${nationalFiltered ? "is-filtered" : ""} ${mapRevealed ? "is-revealed" : ""} ${introFillActive ? "is-intro-fill" : ""} ${panelOpen ? "is-panel-open" : ""}`}
      data-category={categoryKey}
      onPointerDown={(event) => {
        if (mapLocked || event.button !== 0) return;
        cancelIntroDrift();
        pointerState.current = { pointerId: event.pointerId, startX: event.clientX, startPan: panX };
        didDrag.current = false;
        setIsDragging(false);
      }}
      onPointerMove={(event) => {
        const pointer = pointerState.current;
        if (!pointer || pointer.pointerId !== event.pointerId || mapLocked) return;
        const delta = event.clientX - pointer.startX;
        const nextPan = clamp(pointer.startPan + delta, MIN_PAN, MAX_PAN);
        if (Math.abs(delta) > 8) {
          didDrag.current = true;
          setIsDragging(true);
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
        }
        setPanX(nextPan);
        // 仅平移，不再做屏幕中心省份高亮
      }}
      onPointerUp={(event) => {
        if (pointerState.current?.pointerId !== event.pointerId) return;
        pointerState.current = null;
        setIsDragging(false);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        window.requestAnimationFrame(() => { didDrag.current = false; });
      }}
      onPointerCancel={() => {
        pointerState.current = null;
        setIsDragging(false);
        didDrag.current = false;
      }}
    >
      <div className="map-paper-surface" aria-hidden="true" />
      <ChinoiserieDecor />
      {!visualFocusId ? (
        <>
          <div className={`map-edge-fade map-edge-fade-left ${atLeftEdge ? "is-visible" : ""}`} aria-hidden="true" />
          <div className={`map-edge-fade map-edge-fade-right ${atRightEdge ? "is-visible" : ""}`} aria-hidden="true" />
        </>
      ) : null}

      <motion.div
        key="national-map"
        className={`national-map-world ${visualFocusId ? "is-zooming-focus" : ""}`}
        initial={reduceMotion ? false : { opacity: 0, x: panX + introOffset, y: 0, scale: 1 }}
        animate={
          nationalFocusTransform
            ? {
                x: nationalFocusTransform.x,
                y: nationalFocusTransform.y,
                scale: nationalFocusTransform.scale,
                opacity: nationalMapOpacity,
              }
            : {
                x: panX + introOffset,
                y: panelOpen ? -116 : 0,
                scale: 1,
                opacity: nationalMapOpacity,
              }
        }
        transition={{
          x: {
            duration: isDragging || reduceMotion ? 0 : nationalFocusTransform ? 0.48 : introDrifting ? 2.1 : 0.42,
            ease: introDrifting && !nationalFocusTransform ? "linear" : [0.22, 1, 0.36, 1],
          },
          y: {
            duration: reduceMotion ? 0 : nationalFocusTransform ? 0.48 : 0.42,
            ease: [0.22, 1, 0.36, 1],
          },
          scale: {
            duration: reduceMotion ? 0 : nationalFocusTransform ? 0.48 : 0.42,
            ease: [0.22, 1, 0.36, 1],
          },
          opacity: {
            duration: reduceMotion ? 0 : 0.18,
            delay: 0,
            ease: [0.22, 1, 0.36, 1],
          },
        }}
        style={{ transformOrigin: "0 0", pointerEvents: mapLocked ? "none" : "auto" }}
      >
        <svg className="national-map-svg" viewBox={`0 0 ${NATIONAL_WIDTH} ${NATIONAL_HEIGHT}`} role="img" aria-label="中国茶叶省份地图">
          <MapPaintDefs categories={atlasCategories} scope="national" />
          <rect width={NATIONAL_WIDTH} height={NATIONAL_HEIGHT} fill="url(#national-ink-wash)" opacity="0.7" />

          <defs>
            <clipPath id="national-land-clip">
              {projected.map((item) => (
                <path key={`land-${String(item.feature.properties.adcode)}`} d={item.path} />
              ))}
            </clipPath>
            {projected.map((item) => item.province?.teaIds.length ? (
              <clipPath key={`clip-${item.province.id}`} id={`national-clip-${item.province.id}`}>
                <path d={item.path} />
              </clipPath>
            ) : null)}
          </defs>

              <g className="province-shapes" clipPath="url(#national-land-clip)">
                {projected.map((item, index) => {
                  const province = item.province;
                  const hasTea = Boolean(province?.teaIds.length);
                  const matches = province ? matchCountByProvince.get(province.id) ?? 0 : 0;
                  const isMatch = !nationalFiltered || matches > 0;
                  const isFocusTarget = Boolean(visualFocusId && province?.id === visualFocusId);
                  const fill = provinceFill(province, matches, "national");
                  const contours = hasTea && item.center
                    ? buildContourPaths(item.bounds, item.center, province!.id, "national")
                    : [];
                  return (
                    <g
                      key={String(item.feature.properties.adcode)}
                      className={`province-shape-group ${visualFocusId ? (isFocusTarget ? "is-focus-target" : "is-focus-dimmed") : ""}`}
                    >
                      <path
                        d={item.path}
                        className={`province-shape ${hasTea ? "has-tea" : "has-no-tea"} ${nationalFiltered && isMatch ? "has-filter-match" : ""} ${nationalFiltered && !isMatch ? "has-no-filter-match" : ""}`}
                        style={{
                          fill: hasTea ? fill : "#F3EEE4",
                          "--awaken-delay": `${Math.min(720, index * 22)}ms`,
                        } as React.CSSProperties}
                        aria-hidden="true"
                      />
                      {hasTea && isMatch ? (
                        <path d={item.path} className="province-brush-overlay" fill="url(#national-brush-hatch)" aria-hidden="true" />
                      ) : null}
                      {hasTea && isMatch && contours.length ? (
                        <g className="province-contours is-national" clipPath={`url(#national-clip-${province!.id})`} aria-hidden="true">
                          {contours.map((d, i) => (
                            <path key={i} d={d} className="contour-line" />
                          ))}
                        </g>
                      ) : null}
                    </g>
                  );
                })}
              </g>

          {!visualFocusId ? (
            <g className="province-hit-shapes">
              {projected.map((item) => {
                const province = item.province;
                const matches = province ? matchCountByProvince.get(province.id) ?? 0 : 0;
                const clickable = Boolean(province?.teaIds.length) && (!nationalFiltered || matches > 0);
                if (!clickable) return null;
                return (
                  <path
                    key={`hit-${String(item.feature.properties.adcode)}`}
                    d={item.path}
                    className="province-hit-shape"
                    tabIndex={0}
                    role="button"
                    aria-label={`${province?.name}，${nationalFiltered ? `筛选后${matches}` : `收录${province?.teaIds.length}`}款茶`}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (!didDrag.current && province) onProvinceSelect(province.id);
                    }}
                    onKeyDown={(event) => {
                      if ((event.key === "Enter" || event.key === " ") && province) onProvinceSelect(province.id);
                    }}
                  />
                );
              })}
            </g>
          ) : null}

              <g className="province-seals" clipPath="url(#national-land-clip)" aria-hidden="true">
                {projected.map((item) => {
                  const province = item.province;
                  if (!province?.teaIds.length || !item.seal) return null;
                  const matches = matchCountByProvince.get(province.id) ?? 0;
                  if (nationalFiltered && matches === 0) return null;
              const isFocusTarget = province.id === visualFocusId;
              return (
                <g
                  key={`seal-${province.id}`}
                  clipPath={`url(#national-clip-${province.id})`}
                  style={{ opacity: visualFocusId && !isFocusTarget ? 0.12 : 1 }}
                >
                      <text
                        x={item.seal.x}
                        y={item.seal.y}
                        className="province-seal"
                        style={{ fontSize: item.seal.fontSize }}
                      >
                        {province.shortName}
                      </text>
                    </g>
                  );
                })}
              </g>
        </svg>
      </motion.div>

      <AnimatePresence initial={false}>
        {selectedProvince && focusProjection ? (
          <motion.div
            key={`focus-${selectedProvince.id}`}
            ref={focusStageRef}
            className="focused-map-stage"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.99 }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: { duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] },
            }}
            exit={
              reduceMotion
                ? undefined
                : {
                    opacity: 0,
                    scale: 1.01,
                    transition: { duration: 0.2, delay: 0, ease: [0.4, 0, 0.2, 1] },
                  }
            }
            onClick={handleFocusedMapClick}
          >
            <svg className="focused-map-svg" viewBox={`0 0 ${FOCUS_WIDTH} ${FOCUS_HEIGHT}`} role="img" aria-label={`${selectedProvince.name}茶区地图`}>
              <MapPaintDefs categories={atlasCategories} scope="focus" />
              <defs>
                <clipPath id={`focus-clip-${selectedProvince.id}`}>
                  <path d={focusTerrain.clipPath} />
                </clipPath>
                <clipPath id="focus-land-clip">
                  {focusedProvincePaths.map((item) => (
                    <path key={`fland-${String(item.feature.properties.adcode)}`} d={item.path} />
                  ))}
                </clipPath>
              </defs>
              {/* 邻省统一灰米色：有茶/无茶同色，只突出选中省 */}
              <g className="focused-context-shapes" clipPath="url(#focus-land-clip)">
                {focusedProvincePaths.map((item) => {
                  const isSelected = item.province?.id === visualFocusId;
                  if (isSelected) return null;
                  return (
                    <path
                      key={String(item.feature.properties.adcode)}
                      d={item.path}
                      className="is-context"
                    />
                  );
                })}
                {focusedProvincePaths.map((item) => {
                  const isSelected = item.province?.id === visualFocusId;
                  if (!isSelected) return null;
                  const category = selectedProvince.representativeCategory;
                  const fill = category ? `url(#focus-atlas-${CATEGORY_ID[category]})` : undefined;
                  return (
                    <path
                      key={`sel-${String(item.feature.properties.adcode)}`}
                      d={item.path}
                      className="is-selected"
                      style={{ fill } as React.CSSProperties}
                    />
                  );
                })}
              </g>
              <g className="focus-terrain-decor" clipPath={`url(#focus-clip-${selectedProvince.id})`} aria-hidden="true">
                {focusTerrain.bands.map((band, i) => (
                  <path key={`band-${i}`} d={band.d} className={`terrain-band is-level-${band.level}`} />
                ))}
              </g>
              {focusTerrain.seal ? (
                <g clipPath={`url(#focus-clip-${selectedProvince.id})`}>
                  <text
                    className="focus-province-watermark"
                    x={focusTerrain.seal.x}
                    y={focusTerrain.seal.y}
                    style={{ fontSize: Math.max(48, focusTerrain.seal.fontSize * 1.2) }}
                    aria-hidden="true"
                  >
                    {selectedProvince.shortName}
                  </text>
                </g>
              ) : null}
              <g className={`region-leader-layer ${activeRegionId ? "has-selection" : ""}`} aria-hidden="true">
                {projectedRegionNodes.map((item) => item.showLine ? (
                  <line
                    key={`leader-${item.region.id}`}
                    className={item.region.id === activeRegionId ? "is-active" : ""}
                    x1={item.x}
                    y1={item.y}
                    x2={item.lineEndX}
                    y2={item.lineEndY}
                  />
                ) : null)}
              </g>
            </svg>

            <div className={`province-region-layer ${activeRegionId ? "has-selection" : ""}`} aria-label={`${selectedProvince.name}省内茶产区`}>
              {projectedRegionNodes.map((item) => {
                const nodeMatches = item.region.teaIds.filter((id) => matchingTeaIdSet.has(id)).length;
                const active = item.region.id === activeRegionId;
                const muted = Boolean(activeRegionId && !active) || (nonProvinceFilterActive && nodeMatches === 0);
                return (
                  <div key={item.region.id} className={`region-node ${active ? "is-active" : ""} ${muted ? "is-muted" : ""}`}>
                    <span
                      className="region-geo-dot"
                      aria-hidden="true"
                      style={{ left: `${item.x / FOCUS_WIDTH * 100}%`, top: `${item.y / FOCUS_HEIGHT * 100}%` }}
                    />
                    <button
                      className="region-label-button"
                      type="button"
                      style={{
                        left: `${item.labelX / FOCUS_WIDTH * 100}%`,
                        top: `${item.labelY / FOCUS_HEIGHT * 100}%`,
                        width: item.labelWidth,
                        minHeight: item.labelHeight,
                        alignItems: item.labelAlign === "left" ? "flex-start" : "flex-end",
                        textAlign: item.labelAlign,
                      }}
                      aria-label={`查看${item.region.name}产区，${nodeMatches}款符合条件的茶`}
                      aria-pressed={active}
                      disabled={!activeRegionId && nonProvinceFilterActive && nodeMatches === 0}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (activeRegionId) onReturnProvince();
                        else onRegionSelect(item.region);
                      }}
                    >
                      <strong>{item.region.name}</strong>
                      {item.region.sublabel ? <small>{item.region.sublabel}</small> : null}
                    </button>
                  </div>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export const TEA_PROVINCE_COUNT = TEA_PROVINCES.length;
