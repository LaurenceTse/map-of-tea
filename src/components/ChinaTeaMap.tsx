import { geoMercator, geoPath } from "d3-geo";
import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_COLORS, CATEGORY_FILL_LIGHT, PROVINCE_BY_ADCODE, PROVINCE_BY_ID, TEA_BY_ID, TEA_PROVINCES } from "../data/provinces";
import { resolveAtlasInk } from "../data/atlasInk";
import { PROVINCE_REGION_NODES } from "../data/provinceRegions";
import type { ChinaGeoJSON, Filters, ProvinceRegionNode, RegionNode, TeaCategory } from "../types";
import { ChinoiserieDecor } from "./ChinoiserieDecor";
import { buildContourPaths, buildFocusTerrainDecor } from "./mapTerrain";
import { layoutFocusRegionLabels, screenBandToPlaceBounds, type ProjectedRegion } from "./regionLabelLayout";
import { findSealAnchor, type SealAnchor } from "./sealLayout";

const NATIONAL_WIDTH = 1180;
const NATIONAL_HEIGHT = 844;
const VIEWPORT_WIDTH = 390;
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
  const introDriftPlayed = useRef(false);
  const pointerState = useRef<{ pointerId: number; startX: number; startPan: number } | null>(null);
  const didDrag = useRef(false);
  const didSetInitialPan = useRef(false);
  const introStartTimer = useRef<number | null>(null);
  const introEndTimer = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const mapWorldRef = useRef<HTMLDivElement>(null);
  const panXRef = useRef(-252);
  const [regionLabelsReady, setRegionLabelsReady] = useState(false);
  const [serifFontReady, setSerifFontReady] = useState(false);

  const cancelIntroDrift = useCallback(() => {
    if (introStartTimer.current !== null) window.clearTimeout(introStartTimer.current);
    if (introEndTimer.current !== null) window.clearTimeout(introEndTimer.current);
    introStartTimer.current = null;
    introEndTimer.current = null;
    setIntroDrifting(false);
    setIntroOffset(0);
  }, []);

  /** 纯 CSS transform，拖动时直写 DOM，避免每帧 setState 重绘整图 */
  const writeMapTransform = useCallback((x: number, y: number, scale: number, animate: boolean) => {
    const el = mapWorldRef.current;
    if (!el) return;
    const motionOk = animate && !reduceMotion;
    el.style.transition = motionOk ? "transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
  }, [reduceMotion]);

  useEffect(() => () => {
    if (introStartTimer.current !== null) window.clearTimeout(introStartTimer.current);
    if (introEndTimer.current !== null) window.clearTimeout(introEndTimer.current);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const markReady = () => { if (!cancelled) setSerifFontReady(true); };
    if (typeof document === "undefined" || !document.fonts) {
      markReady();
      return () => { cancelled = true; };
    }
    Promise.all([
      document.fonts.load('700 13px "Noto Serif SC"'),
      document.fonts.load('600 13px "Noto Serif SC"'),
    ]).then(markReady).catch(markReady);
    document.fonts.ready.then(markReady).catch(markReady);
    const fallback = window.setTimeout(markReady, 1800);
    return () => {
      cancelled = true;
      window.clearTimeout(fallback);
    };
  }, []);

  useEffect(() => {
    if (!selectedProvinceId) {
      setRegionLabelsReady(false);
      return;
    }
    if (reduceMotion) {
      setRegionLabelsReady(true);
      return;
    }
    setRegionLabelsReady(false);
    const timer = window.setTimeout(() => setRegionLabelsReady(true), 320);
    return () => window.clearTimeout(timer);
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
      return;
    }
    const timer = window.setTimeout(() => setMapRevealed(true), 40);
    return () => window.clearTimeout(timer);
  }, [geoData, reduceMotion]);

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
  const categoryFilterActive = activeFilters.category !== "不限";
  const nonProvinceFilterActive = categoryFilterActive || activeFilters.fame !== "不限" || activeFilters.brewPriceBand !== "all";
  /** 仅全国漫游时用于暗淡非匹配省；着色与示意点过滤不依赖「是否已点省」 */
  const nationalFiltered = !selectedProvinceId && nonProvinceFilterActive;
  const categoryKey = activeFilters.category === "不限" ? "all" : activeFilters.category;

  /** 当前生效填色茶类：有茶类筛选且该省有命中 → 用筛选色；否则用代表茶类 */
  const displayCategory = useCallback((province: RegionNode | undefined, matches: number): TeaCategory | undefined => {
    if (!province?.teaIds.length) return undefined;
    if (categoryFilterActive && matches > 0) return activeFilters.category as TeaCategory;
    return province.representativeCategory;
  }, [activeFilters.category, categoryFilterActive]);

  useEffect(() => {
    if (!projected.length || didSetInitialPan.current) return;
    const hubei = projected.find((item) => item.province?.id === "hubei");
    const nextPan = clamp(VIEWPORT_WIDTH / 2 - (hubei?.center?.[0] ?? 442), MIN_PAN, MAX_PAN);
    didSetInitialPan.current = true;
    panXRef.current = nextPan;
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

  const selectedProjected = projected.find((item) => item.province?.id === selectedProvinceId);
  const allRegionNodes = selectedProvinceId ? PROVINCE_REGION_NODES[selectedProvinceId] ?? [] : [];
  /** 契约：筛选结果列表 ≡ 地图示意点。有非省筛选时只保留命中茶所属产区 */
  const visibleRegionNodes = useMemo(() => {
    if (!nonProvinceFilterActive) return allRegionNodes;
    return allRegionNodes.filter((region) => region.teaIds.some((id) => matchingTeaIdSet.has(id)));
  }, [allRegionNodes, matchingTeaIdSet, nonProvinceFilterActive]);

  /** 产区示意点锚：聚焦产区簇，而非省几何中心（甘肃等偏侧产区） */
  const focusAnchorPoints = useMemo(() => {
    if (!nationalProjection || !selectedProvinceId) return [] as Array<{ x: number; y: number }>;
    return visibleRegionNodes.flatMap((region) => {
      const point = nationalProjection(region.center);
      return point ? [{ x: point[0], y: point[1] }] : [];
    });
  }, [nationalProjection, selectedProvinceId, visibleRegionNodes]);

  /** 缩放到可见产区簇；为双行标注预留屏幕边距，保证落在浮层未遮盖带 */
  const nationalFocusTransform = useMemo(() => {
    if (!selectedProjected) return null;
    const [[px0, py0], [px1, py1]] = selectedProjected.bounds;
    let cx: number;
    let cy: number;
    let bw: number;
    let bh: number;

    const bandTop = 88;
    const bandBottom = panelOpen ? 392 : 520;
    const bandHeight = bandBottom - bandTop;
    const labelBudgetScreen = 48;

    if (focusAnchorPoints.length > 0) {
      const xs = focusAnchorPoints.map((point) => point.x);
      const ys = focusAnchorPoints.map((point) => point.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const spanX = Math.max(22, maxX - minX);
      const spanY = Math.max(22, maxY - minY);
      const padX = Math.max(36, spanX * 0.55);
      const padY = Math.max(40, spanY * 0.55);
      bw = spanX + padX * 2;
      bh = spanY + padY * 2;
      cx = (minX + maxX) / 2;
      cy = (minY + maxY) / 2;
    } else {
      bw = Math.max(48, px1 - px0);
      bh = Math.max(48, py1 - py0);
      const mid = selectedProjected.center;
      cx = mid?.[0] ?? (px0 + px1) / 2;
      cy = mid?.[1] ?? (py0 + py1) / 2;
    }

    const viewH = Math.max(200, bandHeight - labelBudgetScreen);
    const scale = clamp(Math.min((VIEWPORT_WIDTH * 0.84) / bw, viewH / bh), 1.85, 4.2);
    const targetY = bandTop + bandHeight * 0.46;
    return {
      x: VIEWPORT_WIDTH / 2 - cx * scale,
      y: targetY - cy * scale,
      scale,
    };
  }, [selectedProjected, focusAnchorPoints, panelOpen]);

  const focusScale = nationalFocusTransform?.scale ?? 1;

  // 非拖动时同步 transform；拖动中由 pointer 直写 DOM，避免整树重绘闪烁
  useEffect(() => {
    if (isDragging) return;
    const x = nationalFocusTransform?.x ?? panX + introOffset;
    const y = nationalFocusTransform?.y ?? (panelOpen ? -116 : 0);
    const scale = nationalFocusTransform?.scale ?? 1;
    const animate = Boolean(nationalFocusTransform) || introDrifting || panelOpen;
    if (introDrifting && !nationalFocusTransform) {
      const el = mapWorldRef.current;
      if (el) {
        el.style.transition = reduceMotion ? "none" : "transform 2.1s linear";
        el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
      }
      return;
    }
    writeMapTransform(x, y, scale, animate);
  }, [
    introDrifting,
    introOffset,
    isDragging,
    nationalFocusTransform,
    panX,
    panelOpen,
    reduceMotion,
    writeMapTransform,
  ]);

  const selectedMatchCount = selectedProvinceId ? matchCountByProvince.get(selectedProvinceId) ?? 0 : 0;
  const focusInk = useMemo(() => {
    const category = displayCategory(selectedProjected?.province, selectedMatchCount);
    return resolveAtlasInk(category);
  }, [displayCategory, selectedMatchCount, selectedProjected?.province]);

  const projectedRegionNodes = useMemo(() => {
    if (!nationalProjection || !selectedProjected || !nationalFocusTransform) return [];
    void serifFontReady;
    const raw = visibleRegionNodes.flatMap((region) => {
      const point = nationalProjection(region.center);
      if (!point) return [];
      const matchedTeaId = region.teaIds.find((id) => matchingTeaIdSet.has(id));
      const teaName = (matchedTeaId ? TEA_BY_ID.get(matchedTeaId)?.name : undefined)
        || region.sublabel
        || (region.teaIds[0] ? TEA_BY_ID.get(region.teaIds[0])?.name : "")
        || "";
      return [{
        region: teaName && teaName !== region.sublabel ? { ...region, sublabel: teaName } : region,
        x: point[0],
        y: point[1],
      }];
    });
    if (!raw.length) return [];

    const screenBand = {
      left: 16,
      right: VIEWPORT_WIDTH - 16,
      top: 88,
      bottom: panelOpen ? 392 : 520,
    };
    const placeBounds = screenBandToPlaceBounds(nationalFocusTransform, screenBand);

    return layoutFocusRegionLabels(
      raw,
      { width: NATIONAL_WIDTH, height: NATIONAL_HEIGHT },
      {
        placeBounds,
        maxLabelWidthScreen: 118,
        focusScale: nationalFocusTransform.scale,
        showSublabel: true,
      },
    );
  }, [
    matchingTeaIdSet,
    nationalFocusTransform,
    nationalProjection,
    panelOpen,
    selectedProjected,
    serifFontReady,
    visibleRegionNodes,
  ]);

  const selectedProvince = selectedProvinceId ? PROVINCE_BY_ID.get(selectedProvinceId) : undefined;
  const mapLocked = Boolean(selectedProvinceId);
  const atlasCategories = useMemo(() => Object.keys(CATEGORY_COLORS) as TeaCategory[], []);

  const focusTerrainBands = useMemo(() => {
    if (!selectedProjected || !selectedProvince) return [] as ReturnType<typeof buildFocusTerrainDecor>["bands"];
    const mid = selectedProjected.center
      ?? [
        (selectedProjected.bounds[0][0] + selectedProjected.bounds[1][0]) / 2,
        (selectedProjected.bounds[0][1] + selectedProjected.bounds[1][1]) / 2,
      ] as [number, number];
    const peaks = projectedRegionNodes.map((node) => ({
      x: node.x,
      y: node.y,
      weight: Math.min(1.2, 0.6 + node.region.teaIds.length * 0.06),
    }));
    return buildFocusTerrainDecor(selectedProjected.bounds, mid, selectedProvince.id, peaks).bands;
  }, [projectedRegionNodes, selectedProjected, selectedProvince]);

  const handleFocusedMapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest(".region-label-button")) return;
    if (!selectedProvinceId || !nationalFocusTransform) return;
    if (activeRegionId) {
      onReturnProvince();
      return;
    }
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    const x = (screenX - nationalFocusTransform.x) / nationalFocusTransform.scale;
    const y = (screenY - nationalFocusTransform.y) / nationalFocusTransform.scale;
    const hitR = 18 / nationalFocusTransform.scale;

    let nearestDot: { item: ProjectedRegion; distance: number } | undefined;
    let nearestLabel: { item: ProjectedRegion; distance: number } | undefined;
    for (const item of projectedRegionNodes) {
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
    if (nearestDot && nearestDot.distance <= hitR) onRegionSelect(nearestDot.item.region);
    else if (nearestLabel) onRegionSelect(nearestLabel.item.region);
    else onReturnNational();
  };

  const provinceFill = (province: RegionNode | undefined, matches: number, scope: string) => {
    if (!province?.teaIds.length) return undefined;
    const category = displayCategory(province, matches);
    if (category) return `url(#${scope}-atlas-${CATEGORY_ID[category]})`;
    return province.color ?? "#D8CFBE";
  };

  return (
    <div
      ref={viewportRef}
      className={`china-map-viewport ${selectedProvinceId ? "is-focused" : "is-roaming"} ${nationalFiltered ? "is-filtered" : ""} ${mapRevealed ? "is-revealed" : ""} ${isDragging ? "is-panning" : ""} ${panelOpen ? "is-panel-open" : ""}`}
      data-category={categoryKey}
      onClick={selectedProvinceId ? handleFocusedMapClick : undefined}
      onPointerDown={(event) => {
        if (mapLocked || event.button !== 0) return;
        cancelIntroDrift();
        pointerState.current = { pointerId: event.pointerId, startX: event.clientX, startPan: panXRef.current };
        didDrag.current = false;
        setIsDragging(false);
      }}
      onPointerMove={(event) => {
        const pointer = pointerState.current;
        if (!pointer || pointer.pointerId !== event.pointerId || mapLocked) return;
        const delta = event.clientX - pointer.startX;
        const nextPan = clamp(pointer.startPan + delta, MIN_PAN, MAX_PAN);
        if (Math.abs(delta) <= 8) return;
        didDrag.current = true;
        if (!isDragging) setIsDragging(true);
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        panXRef.current = nextPan;
        // 拖动只改 transform，不 setState，避免 SVG 每帧重绘闪白/漏色
        const el = mapWorldRef.current;
        if (el) {
          el.style.transition = "none";
          el.style.transform = `translate3d(${nextPan}px, ${panelOpen ? -116 : 0}px, 0) scale(1)`;
        }
      }}
      onPointerUp={(event) => {
        if (pointerState.current?.pointerId !== event.pointerId) return;
        pointerState.current = null;
        if (didDrag.current) setPanX(panXRef.current);
        setIsDragging(false);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        window.requestAnimationFrame(() => { didDrag.current = false; });
      }}
      onPointerCancel={() => {
        pointerState.current = null;
        setPanX(panXRef.current);
        setIsDragging(false);
        didDrag.current = false;
      }}
    >
      <div className="map-paper-surface" aria-hidden="true" />
      <ChinoiserieDecor />
      {!selectedProvinceId ? (
        <>
          <div className={`map-edge-fade map-edge-fade-left ${atLeftEdge ? "is-visible" : ""}`} aria-hidden="true" />
          <div className={`map-edge-fade map-edge-fade-right ${atRightEdge ? "is-visible" : ""}`} aria-hidden="true" />
        </>
      ) : null}

      <div
        ref={mapWorldRef}
        className={`national-map-world ${selectedProvinceId ? "is-zooming-focus" : ""}`}
        style={{
          transformOrigin: "0 0",
          pointerEvents: selectedProvinceId ? "none" : "auto",
          transform: `translate3d(${nationalFocusTransform?.x ?? panX + introOffset}px, ${nationalFocusTransform?.y ?? (panelOpen ? -116 : 0)}px, 0) scale(${nationalFocusTransform?.scale ?? 1})`,
        }}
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
                {projected.map((item) => {
                  const province = item.province;
                  const hasTea = Boolean(province?.teaIds.length);
                  const matches = province ? matchCountByProvince.get(province.id) ?? 0 : 0;
                  const isMatch = !nationalFiltered || matches > 0;
                  const isFocusTarget = Boolean(selectedProvinceId && province?.id === selectedProvinceId);
                  const fill = provinceFill(province, matches, "national");
                  const contours = hasTea && item.center && !selectedProvinceId
                    ? buildContourPaths(item.bounds, item.center, province!.id, "national")
                    : [];
                  return (
                    <g
                      key={String(item.feature.properties.adcode)}
                      className={`province-shape-group ${selectedProvinceId ? (isFocusTarget ? "is-focus-target" : "is-focus-dimmed") : ""}`}
                    >
                      <path
                        d={item.path}
                        className={`province-shape ${hasTea ? "has-tea" : "has-no-tea"} ${nationalFiltered && isMatch ? "has-filter-match" : ""} ${nationalFiltered && !isMatch ? "has-no-filter-match" : ""}`}
                        style={{ fill: hasTea ? fill : "#F3EEE4" }}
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

          {!selectedProvinceId ? (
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

              {selectedProvinceId && focusTerrainBands.length ? (
                <g className="focus-terrain-decor" clipPath={`url(#national-clip-${selectedProvinceId})`} aria-hidden="true">
                  {focusTerrainBands.map((band, i) => (
                    <path key={`band-${i}`} d={band.d} className={`terrain-band is-level-${band.level}`} />
                  ))}
                </g>
              ) : null}

              <g className="province-seals" clipPath="url(#national-land-clip)" aria-hidden="true">
                {projected.map((item) => {
                  const province = item.province;
                  if (!province?.teaIds.length || !item.seal) return null;
                  const matches = matchCountByProvince.get(province.id) ?? 0;
                  if (nationalFiltered && matches === 0) return null;
                  if (selectedProvinceId && province.id !== selectedProvinceId) return null;
                  return (
                    <g key={`seal-${province.id}`} clipPath={`url(#national-clip-${province.id})`}>
                      <text
                        x={item.seal.x}
                        y={item.seal.y}
                        className={`province-seal ${selectedProvinceId ? "is-focus-seal" : ""}`}
                        style={{ fontSize: selectedProvinceId ? Math.max(item.seal.fontSize, 28) : item.seal.fontSize }}
                      >
                        {province.shortName}
                      </text>
                    </g>
                  );
                })}
              </g>

              {selectedProvinceId ? (
                <g className={`region-leader-layer ${activeRegionId ? "has-selection" : ""}`} aria-hidden="true">
                  {projectedRegionNodes.map((item) => item.showLine ? (
                    <line
                      key={`leader-${item.region.id}`}
                      className={item.region.id === activeRegionId ? "is-active" : ""}
                      x1={item.x}
                      y1={item.y}
                      x2={item.lineEndX}
                      y2={item.lineEndY}
                      stroke={focusInk.line}
                    />
                  ) : null)}
                </g>
              ) : null}
            </svg>

            {selectedProvince && regionLabelsReady && serifFontReady ? (
              <div
                className={`province-region-layer is-on-national ${activeRegionId ? "has-selection" : ""}`}
                aria-label={`${selectedProvince.name}省内茶产区`}
                style={{
                  width: NATIONAL_WIDTH,
                  height: NATIONAL_HEIGHT,
                  ["--map-focus-scale" as string]: String(focusScale),
                  ["--ink-dot" as string]: focusInk.dot,
                  ["--ink-name" as string]: focusInk.name,
                  ["--ink-sub" as string]: focusInk.sub,
                }}
              >
                {projectedRegionNodes.map((item) => {
                  const nodeMatches = item.region.teaIds.filter((id) => matchingTeaIdSet.has(id)).length;
                  const active = item.region.id === activeRegionId;
                  // 仅「已选中另一产区」时淡化；筛选未命中的点根本不进入 projectedRegionNodes
                  const muted = Boolean(activeRegionId && !active);
                  return (
                    <div key={item.region.id} className={`region-node ${active ? "is-active" : ""} ${muted ? "is-muted" : ""}`}>
                      <span
                        className="region-geo-dot"
                        aria-hidden="true"
                        style={{ left: item.x, top: item.y }}
                      />
                      <button
                        className="region-label-button"
                        type="button"
                        style={{
                          left: item.labelX,
                          top: item.labelY,
                          width: item.labelWidth,
                          minHeight: item.labelHeight,
                          alignItems: item.labelAlign === "left" ? "flex-start" : "flex-end",
                          textAlign: item.labelAlign,
                        }}
                        aria-label={`查看${item.region.name}产区，${nodeMatches || item.region.teaIds.length}款符合条件的茶`}
                        aria-pressed={active}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (activeRegionId) onReturnProvince();
                          else onRegionSelect(item.region);
                        }}
                      >
                        <strong>{item.region.name}</strong>
                        {item.showSublabel && item.region.sublabel ? <small>{item.region.sublabel}</small> : null}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : null}
      </div>
    </div>
  );
}

export const TEA_PROVINCE_COUNT = TEA_PROVINCES.length;
