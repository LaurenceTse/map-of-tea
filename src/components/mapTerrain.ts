/**
 * 意象地形装饰：以产区点为峰，生成“高度色带”面积块（非线状等高线）。
 * 须配合省界 clipPath；控制峰数与层数，避免满屏画圈干扰阅读。
 */

function hashSeed(input: string) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ContourMode = "national" | "focus";

export type TerrainPeak = { x: number; y: number; weight?: number };

/** 高度色带：level 0 低缓 → 更高更浓缩 */
export type ElevationBand = {
  d: string;
  level: 0 | 1 | 2;
};

function organicRing(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  steps: number,
  rand: () => number,
  phase: number,
): string {
  const pts: Array<[number, number]> = [];
  for (let s = 0; s < steps; s += 1) {
    const a = (s / steps) * Math.PI * 2;
    // 轻度有机变形，避免正圆“画圈”感
    const wobble = 0.9 + rand() * 0.12 + Math.sin(a * 2.4 + phase) * 0.05;
    const pinch = 1 + Math.cos(a * 1.6 + phase * 0.8) * 0.08;
    pts.push([
      cx + Math.cos(a) * rx * wobble * pinch,
      cy + Math.sin(a) * ry * wobble * (0.9 + Math.sin(a * 1.8 + phase) * 0.1),
    ]);
  }
  return `M${pts.map(([x, y], idx) => `${idx ? "L" : ""}${x.toFixed(1)},${y.toFixed(1)}`).join("")}Z`;
}

/** 峰间距过近则合并，避免重复同心圈 */
function thinPeaks(peaks: TerrainPeak[], minDist: number, maxCount: number): TerrainPeak[] {
  const ranked = [...peaks].sort((a, b) => (b.weight ?? 1) - (a.weight ?? 1));
  const kept: TerrainPeak[] = [];
  for (const peak of ranked) {
    if (kept.length >= maxCount) break;
    const tooClose = kept.some((other) => Math.hypot(other.x - peak.x, other.y - peak.y) < minDist);
    if (!tooClose) kept.push(peak);
  }
  return kept;
}

/** 全国尺度：极淡面积暗示（可选单层） */
export function buildContourPaths(
  bounds: [[number, number], [number, number]],
  center: [number, number],
  seedKey: string,
  mode: ContourMode,
): string[] {
  if (mode === "focus") return [];
  const [[x0, y0], [x1, y1]] = bounds;
  const width = Math.max(12, x1 - x0);
  const height = Math.max(12, y1 - y0);
  const rand = mulberry32(hashSeed(seedKey));
  if (rand() > 0.55) return [];
  const rx = width * (0.22 + rand() * 0.12);
  const ry = height * (0.2 + rand() * 0.1);
  return [organicRing(center[0], center[1], rx, ry, 14, rand, 0.4)];
}

export type FocusTerrainDecor = {
  bands: ElevationBand[];
};

/**
 * 聚焦省：稀疏峰 + 2～3 层高度色带（面积块）。
 * 规则：最多 3 峰；峰间距 ≥ 省短边 22%；每峰最多 3 层；无描边等高线、无脊线。
 */
export function buildFocusTerrainDecor(
  bounds: [[number, number], [number, number]],
  center: [number, number],
  seedKey: string,
  peaks: TerrainPeak[],
): FocusTerrainDecor {
  const [[x0, y0], [x1, y1]] = bounds;
  const width = Math.max(24, x1 - x0);
  const height = Math.max(24, y1 - y0);
  const span = Math.min(width, height);
  const rand = mulberry32(hashSeed(`focus-bands-${seedKey}`));

  const fallback: TerrainPeak[] = [
    { x: center[0] - width * 0.12, y: center[1] + height * 0.06, weight: 1 },
    { x: center[0] + width * 0.14, y: center[1] - height * 0.1, weight: 0.85 },
  ];
  const anchors = thinPeaks(peaks.length > 0 ? peaks : fallback, span * 0.22, 3);
  const bands: ElevationBand[] = [];

  for (let p = 0; p < anchors.length; p += 1) {
    const peak = anchors[p];
    const weight = Math.min(1.15, Math.max(0.65, peak.weight ?? 1));
    // 峰越多层越少，避免画面碎
    const levels = anchors.length >= 3 ? 2 : 3;
    for (let level = 0; level < levels; level += 1) {
      // 从外到内：低 → 高；外层更大、更淡
      const t = (level + 1) / levels;
      const scale = (1.15 - t * 0.55) * weight;
      const rx = span * (0.16 + (1 - t) * 0.14) * scale * (0.92 + rand() * 0.1);
      const ry = span * (0.14 + (1 - t) * 0.12) * scale * (0.9 + rand() * 0.12);
      const ox = (rand() - 0.5) * span * 0.02;
      const oy = (rand() - 0.5) * span * 0.02;
      const elevation = Math.min(2, levels - 1 - level) as 0 | 1 | 2;
      bands.push({
        d: organicRing(peak.x + ox, peak.y + oy, rx, ry, 18, rand, p * 1.7 + level * 0.6),
        level: elevation,
      });
    }
  }

  return { bands };
}
