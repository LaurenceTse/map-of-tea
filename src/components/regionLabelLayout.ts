/**
 * 省内产区标注布局：点位与文字硬避让，保证可点与可读间距。
 * 策略：优先左右分栏 → 斜向 → 螺旋外扩 → 末轮排斥微调。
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
};

type LineSegment = { x1: number; y1: number; x2: number; y2: number };
type Candidate = { x: number; y: number; box: LabelBox; line: LineSegment; score: number };

const FOCUS_WIDTH = 390;
const FOCUS_HEIGHT = 360;
/** 标注框彼此最小间隙 */
const BOX_PADDING = 14;
/** 标注框与任一产地点的最小间隙 */
const DOT_CLEARANCE = 22;
/** 点与文字边缘的理想间距 */
const MIN_LABEL_GAP = 28;
/** 产地点彼此太近时，标签优先推远 */
const CLUSTER_RADIUS = 56;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function boxesOverlap(a: LabelBox, b: LabelBox, padding = BOX_PADDING) {
  return !(a.right + padding <= b.left || b.right + padding <= a.left || a.bottom + padding <= b.top || b.bottom + padding <= a.top);
}

function orientation(ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
  return (by - ay) * (cx - bx) - (bx - ax) * (cy - by);
}

function segmentsCross(a: LineSegment, b: LineSegment) {
  const o1 = orientation(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
  const o2 = orientation(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  const o3 = orientation(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
  const o4 = orientation(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

function nearestPointOnBox(x: number, y: number, box: LabelBox) {
  return [clamp(x, box.left, box.right), clamp(y, box.top, box.bottom)] as const;
}

function boxHitsDot(box: LabelBox, x: number, y: number, clearance = DOT_CLEARANCE) {
  const nearestX = clamp(x, box.left, box.right);
  const nearestY = clamp(y, box.top, box.bottom);
  return Math.hypot(nearestX - x, nearestY - y) < clearance;
}

function makeBox(cx: number, cy: number, width: number, height: number): LabelBox {
  return { left: cx - width / 2, right: cx + width / 2, top: cy - height / 2, bottom: cy + height / 2 };
}

/** 默认展示产区名 + 代表茶；选中态卡片承担详情 */
export function labelSize(region: ProvinceRegionNode, showSublabel: boolean) {
  const titleWidth = region.name.length * 14 + 8;
  if (!showSublabel) {
    return { width: clamp(titleWidth, 40, 96), height: 22 };
  }
  const teaWidth = Math.min(region.sublabel.length * 7.5 + 8, 120);
  return { width: clamp(Math.max(titleWidth, teaWidth), 48, 120), height: 36 };
}

function clusterDensity(
  node: { x: number; y: number },
  nodes: Array<{ x: number; y: number }>,
) {
  return nodes.filter((other) => other !== node && Math.hypot(other.x - node.x, other.y - node.y) < CLUSTER_RADIUS).length;
}

function buildOffsets(width: number, height: number, density: number): Array<[number, number]> {
  const gapBoost = density > 1 ? 10 + density * 4 : 0;
  const horizontal = width / 2 + MIN_LABEL_GAP + gapBoost;
  const vertical = height / 2 + 16 + gapBoost * 0.35;
  const offsets: Array<[number, number]> = [
    [horizontal, 0], [-horizontal, 0],
    [horizontal * 0.92, -vertical * 0.72], [-horizontal * 0.92, -vertical * 0.72],
    [horizontal * 0.92, vertical * 0.72], [-horizontal * 0.92, vertical * 0.72],
    [horizontal + 22, -vertical * 0.4], [-horizontal - 22, -vertical * 0.4],
    [horizontal + 22, vertical * 0.4], [-horizontal - 22, vertical * 0.4],
    [horizontal + 40, 0], [-horizontal - 40, 0],
    [0, -vertical - 10], [0, vertical + 10],
    [0, -vertical - 30], [0, vertical + 30],
    [horizontal + 56, -vertical], [-horizontal - 56, -vertical],
    [horizontal + 56, vertical], [-horizontal - 56, vertical],
    [horizontal + 72, -vertical * 0.5], [-horizontal - 72, -vertical * 0.5],
  ];

  // 螺旋外扩：密集产区强制拉开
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
  allowCross = false,
): Candidate | undefined {
  const x = clamp(node.x + dx, width / 2 + 8, FOCUS_WIDTH - width / 2 - 8);
  const y = clamp(node.y + dy, height / 2 + 6, FOCUS_HEIGHT - height / 2 - 6);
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

function resolveOverlaps(items: ProjectedRegion[], nodes: Array<{ x: number; y: number }>) {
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
        a.labelY = clamp(a.labelY + push * delta, a.labelHeight / 2 + 6, FOCUS_HEIGHT - a.labelHeight / 2 - 6);
        b.labelY = clamp(b.labelY - push * delta, b.labelHeight / 2 + 6, FOCUS_HEIGHT - b.labelHeight / 2 - 6);
        moved = true;
      }
      // 再保证标签不压到任何点
      for (const node of nodes) {
        const box = makeBox(a.labelX, a.labelY, a.labelWidth, a.labelHeight);
        if (!boxHitsDot(box, node.x, node.y, DOT_CLEARANCE - 2)) continue;
        const awayX = a.labelX - node.x;
        const awayY = a.labelY - node.y;
        const len = Math.hypot(awayX, awayY) || 1;
        a.labelX = clamp(a.labelX + (awayX / len) * 10, a.labelWidth / 2 + 8, FOCUS_WIDTH - a.labelWidth / 2 - 8);
        a.labelY = clamp(a.labelY + (awayY / len) * 10, a.labelHeight / 2 + 6, FOCUS_HEIGHT - a.labelHeight / 2 - 6);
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

export function layoutRegionLabels(
  nodes: Array<{ region: ProvinceRegionNode; x: number; y: number }>,
  feature: ChinaGeoJSON["features"][number],
  projection: ReturnType<typeof geoMercator>,
  provinceBounds: [[number, number], [number, number]],
  showSublabel = false,
) {
  const placedBoxes: LabelBox[] = [];
  const placedLines: LineSegment[] = [];
  const densitySorted = [...nodes].sort((a, b) => {
    return clusterDensity(b, nodes) - clusterDensity(a, nodes) || a.y - b.y || a.x - b.x;
  });

  const projected: ProjectedRegion[] = [];
  for (const node of densitySorted) {
    const { width, height } = labelSize(node.region, showSublabel);
    const density = clusterDensity(node, nodes);
    const offsets = buildOffsets(width, height, density);

    const gridCandidates: Array<[number, number]> = [];
    const minX = Math.max(width / 2 + 8, provinceBounds[0][0] - 28);
    const maxX = Math.min(FOCUS_WIDTH - width / 2 - 8, provinceBounds[1][0] + 28);
    const minY = Math.max(height / 2 + 6, provinceBounds[0][1] - 22);
    const maxY = Math.min(FOCUS_HEIGHT - height / 2 - 6, provinceBounds[1][1] + 22);
    for (let y = minY; y <= maxY; y += 16) {
      for (let x = minX; x <= maxX; x += 16) gridCandidates.push([x - node.x, y - node.y]);
    }
    gridCandidates.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));

    let best: Candidate | undefined;
    for (const [dx, dy] of [...offsets, ...gridCandidates]) {
      const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, placedLines, feature, projection, false);
      if (candidate && (!best || candidate.score < best.score)) best = candidate;
    }

    // 仍找不到时，允许引线交叉，但绝不允许点/框重叠
    if (!best) {
      for (const [dx, dy] of [...offsets, ...gridCandidates]) {
        const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, placedLines, feature, projection, true);
        if (candidate && (!best || candidate.score < best.score)) best = candidate;
      }
    }

    // 最终兜底：沿主方向持续外推直到清场
    if (!best) {
      const direction = node.x < FOCUS_WIDTH / 2 ? 1 : -1;
      for (let step = 0; step < 18; step += 1) {
        const dx = direction * (MIN_LABEL_GAP + width / 2 + 12 + step * 10);
        const dy = (step % 2 === 0 ? -1 : 1) * (8 + step * 5);
        const candidate = evaluateCandidate(node, nodes, dx, dy, width, height, placedBoxes, [], feature, projection, true);
        if (candidate) {
          best = candidate;
          break;
        }
      }
    }

    if (!best) {
      const direction = node.x < FOCUS_WIDTH / 2 ? 1 : -1;
      const x = clamp(node.x + direction * (width / 2 + MIN_LABEL_GAP + 16), width / 2 + 8, FOCUS_WIDTH - width / 2 - 8);
      const y = clamp(node.y - height - 12, height / 2 + 6, FOCUS_HEIGHT - height / 2 - 6);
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
    });
  }

  resolveOverlaps(projected, nodes);
  return projected;
}
