/**
 * 省内产区标注布局：点位与文字硬避让，保证可点与可读间距。
 * 策略：优先左右分栏 → 斜向 → 螺旋外扩 → 末轮排斥微调。
 * frame 为标注夹紧画框（全国图坐标或旧聚焦画框均可）。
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
  /** 布局阶段可能因屏宽不足而隐藏副标题 */
  showSublabel: boolean;
};

export type LayoutFrame = { width: number; height: number };

type LineSegment = { x1: number; y1: number; x2: number; y2: number };
type Candidate = { x: number; y: number; box: LabelBox; line: LineSegment; score: number };

const DEFAULT_FRAME: LayoutFrame = { width: 390, height: 360 };
/** 标注框彼此最小间隙 */
const BOX_PADDING = 14;
/** 标注框与任一产地点的最小间隙 */
const DOT_CLEARANCE = 22;
/** 点与文字边缘的理想间距 */
const MIN_LABEL_GAP = 28;
/** 产地点彼此太近时，标签优先推远 */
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

function measureLineWidth(text: string, fontSize: number, tracking: number, weight = 600) {
  if (!text) return 0;
  const trackingPx = fontSize * tracking * Math.max(0, text.length - 1);
  const ctx = getMeasureContext();
  if (!ctx) {
    // SSR / 无 canvas：按偏宽中文字号估算，避免微信端裁切
    const perChar = fontSize * (isWeChatBrowser() ? 1.12 : 1.02);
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
  return x >= box.left - clearance && x <= box.right + clearance && y >= box.top - clearance && y <= box.bottom + clearance;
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
  // 微信内置浏览器字宽/字号常偏大，预留安全边
  const safety = isWeChatBrowser() ? 1.2 : 1.1;
  let width = Math.ceil(Math.max(52, nameWidth, subWidth) * safety) + 8;
  // 可视带宽不够时丢掉副标题，优先保证产区名完整落在屏内
  if (maxLabelWidth && width > maxLabelWidth && subText) {
    subText = "";
    subWidth = 0;
    width = Math.ceil(Math.max(52, nameWidth) * safety) + 8;
  }
  if (maxLabelWidth) width = Math.min(width, maxLabelWidth);
  const height = subText ? 36 : 22;
  return { width, height, showSub: Boolean(subText) };
}

function clusterDensity(node: { x: number; y: number }, nodes: Array<{ x: number; y: number }>) {
  return nodes.filter((other) => Math.hypot(other.x - node.x, other.y - node.y) < CLUSTER_RADIUS).length;
}

function buildOffsets(width: number, height: number, density: number) {
  const horizontal = MIN_LABEL_GAP + width / 2 + (density > 2 ? 10 : 0);
  const vertical = MIN_LABEL_GAP + height / 2;
  const offsets: Array<[number, number]> = [
    [horizontal, 0], [-horizontal, 0],
    [horizontal, -vertical * 0.35], [-horizontal, -vertical * 0.35],
    [horizontal, vertical * 0.35], [-horizontal, vertical * 0.35],
    [horizontal + 28, -vertical], [-horizontal - 28, -vertical],
    [horizontal + 28, vertical], [-horizontal - 28, vertical],
    [horizontal + 56, -vertical], [-horizontal - 56, -vertical],
    [horizontal + 56, vertical], [-horizontal - 56, vertical],
    [horizontal + 72, -vertical * 0.5], [-horizontal - 72, -vertical * 0.5],
  ];
  for (let ring = 1; ring <= 8; ring += 1) {
    const radius = MIN_LABEL_GAP + width / 2 + ring * 14;
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 6) {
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
  allowCross = false,
): Candidate | undefined {
  const x = clamp(node.x + dx, width / 2 + 8, frame.width - width / 2 - 8);
  const y = clamp(node.y + dy, height / 2 + 6, frame.height - height / 2 - 6);
  const box = makeBox(x, y, width, height);

  if (placedBoxes.some((placed) => boxesOverlap(box, placed))) return undefined;
  if (nodes.some((other) => boxHitsDot(box, other.x, other.y))) return undefined;

  const [lineEndX, lineEndY] = nearestPointOnBox(node.x, node.y, box);
  const line = { x1: node.x, y1: node.y, x2: lineEndX, y2: lineEndY };
  const distance = Math.hypot(lineEndX - node.x, lineEndY - node.y);
  if (distance < MIN_LABEL_GAP - 2) return undefined;

  const crossesLine = placedLines.some((placed) => segmentsCross(line, placed));
  if (crossesLine && !allowCross) return undefined;

  const inverted = projection.invert?.([x, y]);
  const insideProvince = Boolean(inverted && geoContains(feature, inverted));
  const tooLongPenalty = distance > 86 ? (distance - 86) * 12 : 0;
  const tooClosePenalty = distance < MIN_LABEL_GAP + 6 ? (MIN_LABEL_GAP + 6 - distance) * 22 : 0;
  const centeredPenalty = Math.abs(dx) < width * 0.35 ? 160 : 0;
  const sideBias = Math.abs(dx) >= Math.abs(dy) ? 0 : 18;
  const crossPenalty = crossesLine ? 220 : 0;
  const score =
    distance * 1.8
    + tooLongPenalty
    + tooClosePenalty
    + centeredPenalty
    + sideBias
    + crossPenalty
    + (insideProvince ? 0 : 160)
    + Math.abs(dy) * 0.08;

  return { x, y, box, line, score };
}

function resolveOverlaps(items: ProjectedRegion[], nodes: Array<{ x: number; y: number }>, frame: LayoutFrame) {
  for (let pass = 0; pass < 4; pass += 1) {
    let moved = false;
    for (let i = 0; i < items.length; i += 1) {
      const a = items[i];
      const aBox = makeBox(a.labelX, a.labelY, a.labelWidth, a.labelHeight);
      for (let j = i + 1; j < items.length; j += 1) {
        const b = items[j];
        const bBox = makeBox(b.labelX, b.labelY, b.labelWidth, b.labelHeight);
        if (!boxesOverlap(aBox, bBox, BOX_PADDING - 2)) continue;
        const push = a.labelY <= b.labelY ? -1 : 1;
        const delta = 8;
        a.labelY = clamp(a.labelY + push * delta, a.labelHeight / 2 + 6, frame.height - a.labelHeight / 2 - 6);
        b.labelY = clamp(b.labelY - push * delta, b.labelHeight / 2 + 6, frame.height - b.labelHeight / 2 - 6);
        moved = true;
      }
      for (const node of nodes) {
        const box = makeBox(a.labelX, a.labelY, a.labelWidth, a.labelHeight);
        if (!boxHitsDot(box, node.x, node.y, DOT_CLEARANCE - 2)) continue;
        const awayX = a.labelX - node.x;
        const awayY = a.labelY - node.y;
        const len = Math.hypot(awayX, awayY) || 1;
        a.labelX = clamp(a.labelX + (awayX / len) * 10, a.labelWidth / 2 + 8, frame.width - a.labelWidth / 2 - 8);
        a.labelY = clamp(a.labelY + (awayY / len) * 10, a.labelHeight / 2 + 6, frame.height - a.labelHeight / 2 - 6);
        moved = true;
      }
      const [lineEndX, lineEndY] = nearestPointOnBox(a.x, a.y, makeBox(a.labelX, a.labelY, a.labelWidth, a.labelHeight));
      a.lineEndX = lineEndX;
      a.lineEndY = lineEndY;
      a.showLine = Math.hypot(lineEndX - a.x, lineEndY - a.y) > 14;
      a.labelAlign = a.labelX >= a.x ? "left" : "right";
    }
    if (!moved) break;
  }
}

/** 将标注夹进聚焦后的可视屏幕带，避免微信端左右/上下被裁切 */
export function clampLabelsToScreenBand(
  items: ProjectedRegion[],
  focus: { x: number; y: number; scale: number },
  screen: { left: number; top: number; right: number; bottom: number },
) {
  for (const item of items) {
    const halfW = item.labelWidth / 2;
    const halfH = item.labelHeight / 2;
    const minX = (screen.left - focus.x) / focus.scale + halfW;
    const maxX = (screen.right - focus.x) / focus.scale - halfW;
    const minY = (screen.top - focus.y) / focus.scale + halfH;
    const maxY = (screen.bottom - focus.y) / focus.scale - halfH;
    if (minX <= maxX) item.labelX = clamp(item.labelX, minX, maxX);
    if (minY <= maxY) item.labelY = clamp(item.labelY, minY, maxY);
    const [lineEndX, lineEndY] = nearestPointOnBox(item.x, item.y, makeBox(item.labelX, item.labelY, item.labelWidth, item.labelHeight));
    item.lineEndX = lineEndX;
    item.lineEndY = lineEndY;
    item.showLine = Math.hypot(lineEndX - item.x, lineEndY - item.y) > 14;
    item.labelAlign = item.labelX >= item.x ? "left" : "right";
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
  options?: { maxLabelWidth?: number },
) {
  const placedBoxes: LabelBox[] = [];
  const placedLines: LineSegment[] = [];
  const densitySorted = [...nodes].sort((a, b) => {
    return clusterDensity(b, nodes) - clusterDensity(a, nodes) || a.y - b.y || a.x - b.x;
  });

  const projected: ProjectedRegion[] = [];
  for (const node of densitySorted) {
    const sized = labelSize(node.region, showSublabel, options?.maxLabelWidth);
    const { width, height } = sized;
    const density = clusterDensity(node, nodes);
    const offsets = buildOffsets(width, height, density);

    const gridCandidates: Array<[number, number]> = [];
    const minX = Math.max(width / 2 + 8, provinceBounds[0][0] - 28);
    const maxX = Math.min(frame.width - width / 2 - 8, provinceBounds[1][0] + 28);
    const minY = Math.max(height / 2 + 6, provinceBounds[0][1] - 22);
    const maxY = Math.min(frame.height - height / 2 - 6, provinceBounds[1][1] + 22);
    for (let y = minY; y <= maxY; y += 16) {
      for (let x = minX; x <= maxX; x += 16) gridCandidates.push([x - node.x, y - node.y]);
    }
    gridCandidates.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));

    let best: Candidate | undefined;
    for (const [dx, dy] of [...offsets, ...gridCandidates]) {
      const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, placedLines, feature, projection, frame, false);
      if (candidate && (!best || candidate.score < best.score)) best = candidate;
    }

    if (!best) {
      for (const [dx, dy] of [...offsets, ...gridCandidates]) {
        const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, placedLines, feature, projection, frame, true);
        if (candidate && (!best || candidate.score < best.score)) best = candidate;
      }
    }

    if (!best) {
      const direction = node.x < frame.width / 2 ? 1 : -1;
      for (let step = 0; step < 18; step += 1) {
        const dx = direction * (MIN_LABEL_GAP + width / 2 + 12 + step * 10);
        const dy = (step % 2 === 0 ? -1 : 1) * (8 + step * 5);
        const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, [], feature, projection, frame, true);
        if (candidate) {
          best = candidate;
          break;
        }
      }
    }

    if (!best) {
      const direction = node.x < frame.width / 2 ? 1 : -1;
      const x = clamp(node.x + direction * (width / 2 + MIN_LABEL_GAP + 16), width / 2 + 8, frame.width - width / 2 - 8);
      const y = clamp(node.y - height - 12, height / 2 + 6, frame.height - height / 2 - 6);
      const box = makeBox(x, y, width, height);
      const [lineEndX, lineEndY] = nearestPointOnBox(node.x, node.y, box);
      best = { x, y, box, line: { x1: node.x, y1: node.y, x2: lineEndX, y2: lineEndY }, score: 9999 };
    }

    placedBoxes.push(best.box);
    if (Math.hypot(best.line.x2 - best.line.x1, best.line.y2 - best.line.y1) > 14) placedLines.push(best.line);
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
      showLine: Math.hypot(best.line.x2 - best.line.x1, best.line.y2 - best.line.y1) > 14,
      labelAlign: best.x >= node.x ? "left" : "right",
      showSublabel: sized.showSub,
    });
  }

  resolveOverlaps(projected, nodes, frame);
  return projected;
}
