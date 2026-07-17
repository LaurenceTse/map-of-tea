/**
 * 省内产区标注布局：点位与文字硬避让，保证可点与可读间距。
 * 聚焦模式必须同时满足：落在可视屏幕带内、不与任一示意点重叠、不互相重叠。
 */
import { geoContains, geoMercator } from "d3-geo";
import type { ChinaGeoJSON, ProvinceRegionNode } from "../types";

export type LabelBox = { left: number; top: number; right: number; bottom: number };

export type ProjectedRegion = {
  region: ProvinceRegionNode;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  labelWidth: number;
  labelHeight: number;
  lineEndX: number;
  lineEndY: number;
  showLine: boolean;
  labelAlign: "left" | "right";
  showSublabel: boolean;
};

export type LayoutFrame = { width: number; height: number };

/** 标注中心可活动的绝对坐标框（全国图坐标系） */
export type PlaceBounds = { minX: number; minY: number; maxX: number; maxY: number };

type LineSegment = { x1: number; y1: number; x2: number; y2: number };
type Candidate = { x: number; y: number; box: LabelBox; line: LineSegment; score: number };

const DEFAULT_FRAME: LayoutFrame = { width: 390, height: 360 };
const BOX_PADDING = 12;
/** 标注框与示意点的最小间隙（全国图坐标） */
const DOT_CLEARANCE = 28;
const MIN_LABEL_GAP = 30;
const CLUSTER_RADIUS = 56;

const LABEL_NAME_SIZE = 13;
const LABEL_SUB_SIZE = 9;
const LABEL_NAME_TRACKING = 0.04;
const LABEL_SUB_TRACKING = 0.02;
const SERIF_STACK = '"Noto Serif SC", "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function isWeChatBrowser() {
  if (typeof navigator === "undefined") return false;
  return /MicroMessenger/i.test(navigator.userAgent);
}

let measureCtx: CanvasRenderingContext2D | null = null;

function getMeasureContext() {
  if (typeof document === "undefined") return null;
  if (!measureCtx) {
    const canvas = document.createElement("canvas");
    measureCtx = canvas.getContext("2d");
  }
  return measureCtx;
}

function measureLineWidth(text: string, fontSize: number, tracking: number, weight = 700) {
  if (!text) return 0;
  const trackingPx = fontSize * tracking * Math.max(0, text.length - 1);
  const ctx = getMeasureContext();
  if (!ctx) {
    const perChar = fontSize * (isWeChatBrowser() ? 1.18 : 1.08);
    return text.length * perChar + trackingPx;
  }
  ctx.font = `${weight} ${fontSize}px ${SERIF_STACK}`;
  return ctx.measureText(text).width + trackingPx;
}

function boxesOverlap(a: LabelBox, b: LabelBox, padding = BOX_PADDING) {
  return !(a.right + padding < b.left || b.right + padding < a.left || a.bottom + padding < b.top || b.bottom + padding < a.top);
}

function makeBox(x: number, y: number, width: number, height: number): LabelBox {
  return { left: x - width / 2, top: y - height / 2, right: x + width / 2, bottom: y + height / 2 };
}

function boxHitsDot(box: LabelBox, x: number, y: number, clearance = DOT_CLEARANCE) {
  const nearestX = clamp(x, box.left, box.right);
  const nearestY = clamp(y, box.top, box.bottom);
  return Math.hypot(nearestX - x, nearestY - y) < clearance;
}

function nearestPointOnBox(x: number, y: number, box: LabelBox): [number, number] {
  const cx = clamp(x, box.left, box.right);
  const cy = clamp(y, box.top, box.bottom);
  if (cx === x && cy === y) {
    const toLeft = Math.abs(x - box.left);
    const toRight = Math.abs(box.right - x);
    const toTop = Math.abs(y - box.top);
    const toBottom = Math.abs(box.bottom - y);
    const min = Math.min(toLeft, toRight, toTop, toBottom);
    if (min === toLeft) return [box.left, y];
    if (min === toRight) return [box.right, y];
    if (min === toTop) return [x, box.top];
    return [x, box.bottom];
  }
  return [cx, cy];
}

function segmentsCross(a: LineSegment, b: LineSegment) {
  const d = (a.x2 - a.x1) * (b.y2 - b.y1) - (a.y2 - a.y1) * (b.x2 - b.x1);
  if (Math.abs(d) < 1e-6) return false;
  const t = ((b.x1 - a.x1) * (b.y2 - b.y1) - (b.y1 - a.y1) * (b.x2 - b.x1)) / d;
  const u = ((b.x1 - a.x1) * (a.y2 - a.y1) - (b.y1 - a.y1) * (a.x2 - a.x1)) / d;
  return t > 0.05 && t < 0.95 && u > 0.05 && u < 0.95;
}

function labelSize(region: ProvinceRegionNode, showSublabel: boolean, maxLabelWidth?: number) {
  const nameWidth = measureLineWidth(region.name, LABEL_NAME_SIZE, LABEL_NAME_TRACKING, 700);
  let subText = showSublabel && region.sublabel ? region.sublabel : "";
  let subWidth = subText ? measureLineWidth(subText, LABEL_SUB_SIZE, LABEL_SUB_TRACKING, 600) : 0;
  // 全环境偏宽：粗体 + 微信描边 + 字号微调
  const safety = isWeChatBrowser() ? 1.28 : 1.18;
  const strokePad = isWeChatBrowser() ? 4 : 2;
  let width = Math.ceil(Math.max(48, nameWidth, subWidth) * safety) + 10 + strokePad;
  if (maxLabelWidth && width > maxLabelWidth && subText) {
    subText = "";
    subWidth = 0;
    width = Math.ceil(Math.max(48, nameWidth) * safety) + 10 + strokePad;
  }
  if (maxLabelWidth) width = Math.min(width, Math.floor(maxLabelWidth));
  const height = subText ? 34 : 20;
  return { width, height, showSub: Boolean(subText) };
}

function clusterDensity(node: { x: number; y: number }, nodes: Array<{ x: number; y: number }>) {
  return nodes.filter((other) => Math.hypot(other.x - node.x, other.y - node.y) < CLUSTER_RADIUS).length;
}

function centerLimits(width: number, height: number, placeBounds: PlaceBounds | undefined, frame: LayoutFrame) {
  const halfW = width / 2;
  const halfH = height / 2;
  if (!placeBounds) {
    return {
      minX: halfW + 8,
      maxX: frame.width - halfW - 8,
      minY: halfH + 6,
      maxY: frame.height - halfH - 6,
    };
  }
  return {
    minX: placeBounds.minX + halfW,
    maxX: placeBounds.maxX - halfW,
    minY: placeBounds.minY + halfH,
    maxY: placeBounds.maxY - halfH,
  };
}

function buildOffsets(width: number, height: number, density: number) {
  const horizontal = MIN_LABEL_GAP + width / 2 + (density > 2 ? 12 : 0);
  const vertical = MIN_LABEL_GAP + height / 2;
  const offsets: Array<[number, number]> = [
    [horizontal, 0], [-horizontal, 0],
    [horizontal, -vertical * 0.4], [-horizontal, -vertical * 0.4],
    [horizontal, vertical * 0.4], [-horizontal, vertical * 0.4],
    [0, -vertical - 4], [0, vertical + 4],
    [horizontal + 24, -vertical], [-horizontal - 24, -vertical],
    [horizontal + 24, vertical], [-horizontal - 24, vertical],
    [horizontal + 48, -vertical], [-horizontal - 48, -vertical],
    [horizontal + 48, vertical], [-horizontal - 48, vertical],
    [horizontal + 72, -vertical * 0.5], [-horizontal - 72, -vertical * 0.5],
    [horizontal + 72, vertical * 0.5], [-horizontal - 72, vertical * 0.5],
  ];
  for (let ring = 1; ring <= 10; ring += 1) {
    const radius = MIN_LABEL_GAP + width / 2 + ring * 12;
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
      offsets.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
    }
  }
  return offsets;
}

function evaluateCandidate(
  node: { x: number; y: number },
  nodes: Array<{ x: number; y: number }>,
  dx: number,
  dy: number,
  width: number,
  height: number,
  placedBoxes: LabelBox[],
  placedLines: LineSegment[],
  feature: ChinaGeoJSON["features"][number],
  projection: ReturnType<typeof geoMercator>,
  frame: LayoutFrame,
  placeBounds: PlaceBounds | undefined,
  allowCross = false,
  allowDotHit = false,
): Candidate | undefined {
  const limits = centerLimits(width, height, placeBounds, frame);
  if (limits.minX > limits.maxX || limits.minY > limits.maxY) return undefined;

  const x = clamp(node.x + dx, limits.minX, limits.maxX);
  const y = clamp(node.y + dy, limits.minY, limits.maxY);
  const box = makeBox(x, y, width, height);

  if (placedBoxes.some((placed) => boxesOverlap(box, placed))) return undefined;
  if (!allowDotHit && nodes.some((other) => boxHitsDot(box, other.x, other.y))) return undefined;

  const [lineEndX, lineEndY] = nearestPointOnBox(node.x, node.y, box);
  const line = { x1: node.x, y1: node.y, x2: lineEndX, y2: lineEndY };
  const distance = Math.hypot(lineEndX - node.x, lineEndY - node.y);
  if (distance < MIN_LABEL_GAP - 4) return undefined;

  const crossesLine = placedLines.some((placed) => segmentsCross(line, placed));
  if (crossesLine && !allowCross) return undefined;

  const inverted = projection.invert?.([x, y]);
  const insideProvince = Boolean(inverted && geoContains(feature, inverted));
  const tooLongPenalty = distance > 96 ? (distance - 96) * 10 : 0;
  const tooClosePenalty = distance < MIN_LABEL_GAP + 4 ? (MIN_LABEL_GAP + 4 - distance) * 26 : 0;
  const centeredPenalty = Math.abs(dx) < width * 0.3 ? 180 : 0;
  const sideBias = Math.abs(dx) >= Math.abs(dy) ? 0 : 12;
  const crossPenalty = crossesLine ? 240 : 0;
  const dotPenalty = allowDotHit && nodes.some((other) => boxHitsDot(box, other.x, other.y, DOT_CLEARANCE + 6))
    ? 400
    : 0;
  const score =
    distance * 1.6
    + tooLongPenalty
    + tooClosePenalty
    + centeredPenalty
    + sideBias
    + crossPenalty
    + dotPenalty
    + (insideProvince ? 0 : 120)
    + Math.abs(dy) * 0.06;

  return { x, y, box, line, score };
}

function refreshLeader(item: ProjectedRegion) {
  const [lineEndX, lineEndY] = nearestPointOnBox(item.x, item.y, makeBox(item.labelX, item.labelY, item.labelWidth, item.labelHeight));
  item.lineEndX = lineEndX;
  item.lineEndY = lineEndY;
  item.showLine = Math.hypot(lineEndX - item.x, lineEndY - item.y) > 12;
  item.labelAlign = item.labelX >= item.x ? "left" : "right";
}

function resolveOverlaps(
  items: ProjectedRegion[],
  nodes: Array<{ x: number; y: number }>,
  frame: LayoutFrame,
  placeBounds?: PlaceBounds,
) {
  for (let pass = 0; pass < 8; pass += 1) {
    let moved = false;
    for (let i = 0; i < items.length; i += 1) {
      const a = items[i];
      const limits = centerLimits(a.labelWidth, a.labelHeight, placeBounds, frame);
      if (limits.minX > limits.maxX || limits.minY > limits.maxY) continue;

      for (let j = i + 1; j < items.length; j += 1) {
        const b = items[j];
        const aBox = makeBox(a.labelX, a.labelY, a.labelWidth, a.labelHeight);
        const bBox = makeBox(b.labelX, b.labelY, b.labelWidth, b.labelHeight);
        if (!boxesOverlap(aBox, bBox, BOX_PADDING - 2)) continue;
        const push = a.labelY <= b.labelY ? -1 : 1;
        const bLimits = centerLimits(b.labelWidth, b.labelHeight, placeBounds, frame);
        a.labelY = clamp(a.labelY + push * 10, limits.minY, limits.maxY);
        b.labelY = clamp(b.labelY - push * 10, bLimits.minY, bLimits.maxY);
        moved = true;
      }

      for (const node of nodes) {
        const box = makeBox(a.labelX, a.labelY, a.labelWidth, a.labelHeight);
        if (!boxHitsDot(box, node.x, node.y, DOT_CLEARANCE)) continue;
        const awayX = a.labelX - node.x;
        const awayY = a.labelY - node.y;
        const len = Math.hypot(awayX, awayY) || 1;
        a.labelX = clamp(a.labelX + (awayX / len) * 14, limits.minX, limits.maxX);
        a.labelY = clamp(a.labelY + (awayY / len) * 14, limits.minY, limits.maxY);
        moved = true;
      }

      a.labelX = clamp(a.labelX, limits.minX, limits.maxX);
      a.labelY = clamp(a.labelY, limits.minY, limits.maxY);
      refreshLeader(a);
    }
    if (!moved) break;
  }
}

/** 屏幕像素带 → 全国图坐标可放置范围 */
export function screenBandToPlaceBounds(
  focus: { x: number; y: number; scale: number },
  screen: { left: number; top: number; right: number; bottom: number },
): PlaceBounds {
  return {
    minX: (screen.left - focus.x) / focus.scale,
    maxX: (screen.right - focus.x) / focus.scale,
    minY: (screen.top - focus.y) / focus.scale,
    maxY: (screen.bottom - focus.y) / focus.scale,
  };
}

/** 聚焦后最终钳制：保屏内 + 再推离示意点 */
export function finalizeFocusLabels(
  items: ProjectedRegion[],
  nodes: Array<{ x: number; y: number }>,
  focus: { x: number; y: number; scale: number },
  screen: { left: number; top: number; right: number; bottom: number },
  frame: LayoutFrame,
) {
  const placeBounds = screenBandToPlaceBounds(focus, screen);
  for (const item of items) {
    const limits = centerLimits(item.labelWidth, item.labelHeight, placeBounds, frame);
    if (limits.minX <= limits.maxX) item.labelX = clamp(item.labelX, limits.minX, limits.maxX);
    if (limits.minY <= limits.maxY) item.labelY = clamp(item.labelY, limits.minY, limits.maxY);
    refreshLeader(item);
  }
  resolveOverlaps(items, nodes, frame, placeBounds);

  // 仍压点则沿远离方向再推一轮（允许略牺牲理想间距，绝不压点）
  for (const item of items) {
    const limits = centerLimits(item.labelWidth, item.labelHeight, placeBounds, frame);
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const box = makeBox(item.labelX, item.labelY, item.labelWidth, item.labelHeight);
      const hitter = nodes.find((node) => boxHitsDot(box, node.x, node.y, DOT_CLEARANCE));
      if (!hitter) break;
      const awayX = item.labelX - hitter.x;
      const awayY = item.labelY - hitter.y;
      const len = Math.hypot(awayX, awayY) || 1;
      const nextX = item.labelX + (awayX / len) * 16;
      const nextY = item.labelY + (awayY / len) * 16;
      item.labelX = clamp(nextX, limits.minX, limits.maxX);
      item.labelY = clamp(nextY, limits.minY, limits.maxY);
      // 若夹在边界仍压点：缩短标签宽度（去掉副标题已在上游处理），再偏一侧
      if (attempt > 6) {
        item.labelX = clamp(item.labelX + (item.labelX >= hitter.x ? 8 : -8), limits.minX, limits.maxX);
      }
      refreshLeader(item);
    }
  }
  return items;
}

export function layoutRegionLabels(
  nodes: Array<{ region: ProvinceRegionNode; x: number; y: number }>,
  feature: ChinaGeoJSON["features"][number],
  projection: ReturnType<typeof geoMercator>,
  provinceBounds: [[number, number], [number, number]],
  showSublabel = false,
  frame: LayoutFrame = DEFAULT_FRAME,
  options?: { maxLabelWidth?: number; placeBounds?: PlaceBounds },
) {
  const placeBounds = options?.placeBounds;
  const placedBoxes: LabelBox[] = [];
  const placedLines: LineSegment[] = [];
  const densitySorted = [...nodes].sort((a, b) => {
    return clusterDensity(b, nodes) - clusterDensity(a, nodes) || a.y - b.y || a.x - b.x;
  });

  const projected: ProjectedRegion[] = [];
  for (const node of densitySorted) {
    const sized = labelSize(node.region, showSublabel, options?.maxLabelWidth);
    let { width, height } = sized;
    if (placeBounds) {
      const bandW = placeBounds.maxX - placeBounds.minX - 4;
      const bandH = placeBounds.maxY - placeBounds.minY - 4;
      if (bandW > 0) width = Math.min(width, Math.floor(bandW));
      if (bandH > 0) height = Math.min(height, Math.floor(bandH));
    }
    const density = clusterDensity(node, nodes);
    const offsets = buildOffsets(width, height, density);
    const limits = centerLimits(width, height, placeBounds, frame);

    const gridCandidates: Array<[number, number]> = [];
    const searchMinX = placeBounds ? placeBounds.minX : Math.max(8, provinceBounds[0][0] - 28);
    const searchMaxX = placeBounds ? placeBounds.maxX : Math.min(frame.width - 8, provinceBounds[1][0] + 28);
    const searchMinY = placeBounds ? placeBounds.minY : Math.max(6, provinceBounds[0][1] - 22);
    const searchMaxY = placeBounds ? placeBounds.maxY : Math.min(frame.height - 6, provinceBounds[1][1] + 22);
    const step = placeBounds ? 12 : 16;
    for (let y = searchMinY; y <= searchMaxY; y += step) {
      for (let x = searchMinX; x <= searchMaxX; x += step) gridCandidates.push([x - node.x, y - node.y]);
    }
    gridCandidates.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));

    let best: Candidate | undefined;
    for (const [dx, dy] of [...offsets, ...gridCandidates]) {
      const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, placedLines, feature, projection, frame, placeBounds, false, false);
      if (candidate && (!best || candidate.score < best.score)) best = candidate;
    }

    if (!best) {
      for (const [dx, dy] of [...offsets, ...gridCandidates]) {
        const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, placedLines, feature, projection, frame, placeBounds, true, false);
        if (candidate && (!best || candidate.score < best.score)) best = candidate;
      }
    }

    if (!best) {
      const direction = node.x < (limits.minX + limits.maxX) / 2 ? 1 : -1;
      for (let stepIndex = 0; stepIndex < 24; stepIndex += 1) {
        const dx = direction * (MIN_LABEL_GAP + width / 2 + 10 + stepIndex * 10);
        const dy = (stepIndex % 2 === 0 ? -1 : 1) * (6 + stepIndex * 6);
        const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, [], feature, projection, frame, placeBounds, true, false);
        if (candidate) {
          best = candidate;
          break;
        }
      }
    }

    if (!best) {
      // 最后兜底：仍尽量避开点；实在不行也钳在可视框内
      const direction = node.x < (limits.minX + limits.maxX) / 2 ? 1 : -1;
      let x = clamp(node.x + direction * (width / 2 + MIN_LABEL_GAP + 20), limits.minX, limits.maxX);
      let y = clamp(node.y - height - 16, limits.minY, limits.maxY);
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const box = makeBox(x, y, width, height);
        if (!nodes.some((other) => boxHitsDot(box, other.x, other.y))) break;
        y = clamp(y + ((attempt % 2 === 0 ? -1 : 1) * 12), limits.minY, limits.maxY);
        x = clamp(x + direction * 8, limits.minX, limits.maxX);
      }
      const box = makeBox(x, y, width, height);
      const [lineEndX, lineEndY] = nearestPointOnBox(node.x, node.y, box);
      best = { x, y, box, line: { x1: node.x, y1: node.y, x2: lineEndX, y2: lineEndY }, score: 9999 };
    }

    placedBoxes.push(best.box);
    if (Math.hypot(best.line.x2 - best.line.x1, best.line.y2 - best.line.y1) > 12) placedLines.push(best.line);
    projected.push({
      region: node.region,
      x: node.x,
      y: node.y,
      labelX: best.x,
      labelY: best.y,
      labelWidth: width,
      labelHeight: height,
      lineEndX: best.line.x2,
      lineEndY: best.line.y2,
      showLine: Math.hypot(best.line.x2 - best.line.x1, best.line.y2 - best.line.y1) > 12,
      labelAlign: best.x >= node.x ? "left" : "right",
      showSublabel: sized.showSub,
    });
  }

  resolveOverlaps(projected, nodes, frame, placeBounds);
  return projected;
}
