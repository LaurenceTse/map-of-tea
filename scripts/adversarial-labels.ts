/**
 * 对抗性标注回归：全量省聚焦布局约束。
 * 运行：npx --yes tsx scripts/adversarial-labels.ts
 */
import { geoMercator } from "d3-geo";
import { readFileSync } from "node:fs";
import { PROVINCE_REGION_NODES } from "../src/data/provinceRegions";
import { PROVINCE_BY_ID } from "../src/data/provinces";
import { layoutFocusRegionLabels, screenBandToPlaceBounds } from "../src/components/regionLabelLayout";
import type { ChinaGeoJSON } from "../src/types";

const NATIONAL_WIDTH = 1180;
const NATIONAL_HEIGHT = 844;
const VIEWPORT_WIDTH = 390;
const FOCUS_TARGET_Y = 228;

const geo = JSON.parse(readFileSync("public/data/china-provinces.json", "utf8")) as ChinaGeoJSON;
const projection = geoMercator().fitSize([NATIONAL_WIDTH, NATIONAL_HEIGHT], geo);

type Failure = { province: string; issue: string };

const failures: Failure[] = [];
const summary = { provinces: 0, labels: 0, lines: 0, hiddenNear: 0, forcedCluster: 0 };

for (const [provinceId, nodes] of Object.entries(PROVINCE_REGION_NODES)) {
  const province = PROVINCE_BY_ID.get(provinceId);
  if (!province || !nodes.length) continue;
  summary.provinces += 1;

  const raw = nodes.flatMap((region) => {
    const point = projection(region.center);
    return point ? [{ region, x: point[0], y: point[1] }] : [];
  });
  if (!raw.length) {
    failures.push({ province: province.name, issue: "无投影点" });
    continue;
  }

  const xs = raw.map((n) => n.x);
  const ys = raw.map((n) => n.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(28, maxX - minX);
  const spanY = Math.max(28, maxY - minY);
  const padX = Math.max(40, spanX * 0.6);
  const padY = Math.max(44, spanY * 0.6);
  const bw = spanX + padX * 2;
  const bh = spanY + padY * 2;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scale = Math.max(1.7, Math.min(3.6, Math.min((VIEWPORT_WIDTH * 0.8) / bw, 268 / bh)));
  const focus = {
    x: VIEWPORT_WIDTH / 2 - cx * scale,
    y: FOCUS_TARGET_Y - cy * scale,
    scale,
  };

  const screenBand = { left: 16, right: VIEWPORT_WIDTH - 16, top: 88, bottom: 392 };
  const placeBounds = screenBandToPlaceBounds(focus, screenBand);
  const laid = layoutFocusRegionLabels(raw, { width: NATIONAL_WIDTH, height: NATIONAL_HEIGHT }, {
    placeBounds,
    maxLabelWidthScreen: 118,
    focusScale: scale,
    showSublabel: true,
  });

  summary.labels += laid.length;
  summary.lines += laid.filter((item) => item.showLine).length;

  for (const item of laid) {
    if (!item.region.sublabel && !item.showSublabel) {
      failures.push({ province: province.name, issue: `${item.region.name} 缺茶名` });
    }
    const halfW = item.labelWidth / 2;
    const halfH = item.labelHeight / 2;
    if (
      item.labelX - halfW < placeBounds.minX - 1
      || item.labelX + halfW > placeBounds.maxX + 1
      || item.labelY - halfH < placeBounds.minY - 1
      || item.labelY + halfH > placeBounds.maxY + 1
    ) {
      failures.push({ province: province.name, issue: `${item.region.name} 文字出可视带` });
    }

    const edge = Math.hypot(item.lineEndX - item.x, item.lineEndY - item.y);
    const edgeScreen = edge * scale;
    const nearDots = laid.some((other) => other.region.id !== item.region.id
      && Math.hypot(other.x - item.x, other.y - item.y) * scale < 42);
    const nearLabels = laid.some((other) => other.region.id !== item.region.id
      && Math.hypot(other.labelX - item.labelX, other.labelY - item.labelY) * scale < 46);
    const ambiguous = nearDots || nearLabels;
    if (edgeScreen < 20 && !ambiguous && item.showLine) {
      failures.push({ province: province.name, issue: `${item.region.name} 孤立近距仍画线(${edgeScreen.toFixed(1)}px)` });
    }
    if (edgeScreen < 20 && !ambiguous && !item.showLine) summary.hiddenNear += 1;
    if (ambiguous && edgeScreen >= 8 && !item.showLine) {
      failures.push({ province: province.name, issue: `${item.region.name} 点/字簇未强制引导线` });
    }
    if (ambiguous && item.showLine) summary.forcedCluster += 1;
  }

  // 标签互叠
  for (let i = 0; i < laid.length; i += 1) {
    for (let j = i + 1; j < laid.length; j += 1) {
      const a = laid[i];
      const b = laid[j];
      const overlap = !(
        a.labelX + a.labelWidth / 2 + 4 < b.labelX - b.labelWidth / 2
        || b.labelX + b.labelWidth / 2 + 4 < a.labelX - a.labelWidth / 2
        || a.labelY + a.labelHeight / 2 + 4 < b.labelY - b.labelHeight / 2
        || b.labelY + b.labelHeight / 2 + 4 < a.labelY - a.labelHeight / 2
      );
      if (overlap) failures.push({ province: province.name, issue: `${a.region.name}↔${b.region.name} 标签重叠` });
    }
  }
}

console.log(JSON.stringify(summary, null, 2));
if (failures.length) {
  console.log(`FAILURES ${failures.length}`);
  for (const fail of failures.slice(0, 40)) console.log(`- [${fail.province}] ${fail.issue}`);
  if (failures.length > 40) console.log(`... +${failures.length - 40} more`);
  process.exitCode = 1;
} else {
  console.log("PASS all provinces");
}
