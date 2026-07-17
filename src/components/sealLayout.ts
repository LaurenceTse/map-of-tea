/**
 * 省简称盖章：取主陆块视觉中心（最大多边形内切中心），字号可溢出并由 clipPath 裁切。
 */
import { geoContains, geoMercator, geoPath } from "d3-geo";
import type { ChinaGeoJSON } from "../types";

type MercatorProjection = ReturnType<typeof geoMercator>;

function ringArea(ring: Array<[number, number]>) {
  let area = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

function ringDistance(px: number, py: number, ring: Array<[number, number]>) {
  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[(i + 1) % ring.length];
    const abx = bx - ax;
    const aby = by - ay;
    const len2 = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
    const dx = px - (ax + abx * t);
    const dy = py - (ay + aby * t);
    min = Math.min(min, Math.hypot(dx, dy));
  }
  return min;
}

function projectPolygons(feature: ChinaGeoJSON["features"][number], projection: MercatorProjection) {
  const polygons: Array<Array<[number, number]>> = [];
  const projectRing = (coords: number[][]) => {
    const ring: Array<[number, number]> = [];
    for (const coord of coords) {
      const point = projection(coord as [number, number]);
      if (point && Number.isFinite(point[0]) && Number.isFinite(point[1])) ring.push([point[0], point[1]]);
    }
    return ring.length >= 3 ? ring : null;
  };

  const geometry = feature.geometry;
  if (geometry.type === "Polygon") {
    const outer = projectRing(geometry.coordinates[0] ?? []);
    if (outer) polygons.push(outer);
  } else if (geometry.type === "MultiPolygon") {
    for (const polygon of geometry.coordinates) {
      const outer = projectRing(polygon[0] ?? []);
      if (outer) polygons.push(outer);
    }
  }
  return polygons;
}

export type SealAnchor = {
  x: number;
  y: number;
  fontSize: number;
};

export function findSealAnchor(
  feature: ChinaGeoJSON["features"][number],
  projection: MercatorProjection,
  _pathMaker: ReturnType<typeof geoPath>,
  fallback?: [number, number],
): SealAnchor | undefined {
  const polygons = projectPolygons(feature, projection);
  if (!polygons.length) {
    if (!fallback) return undefined;
    return { x: fallback[0], y: fallback[1], fontSize: 28 };
  }

  // 仅在最大陆块上取视觉中心，避免海南诸岛等把中心拉偏
  const outer = polygons.reduce((largest, ring) => (ringArea(ring) > ringArea(largest) ? ring : largest), polygons[0]);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of outer) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const width = Math.max(1, x1 - x0);
  const height = Math.max(1, y1 - y0);

  const steps = Math.max(10, Math.min(22, Math.round(Math.max(width, height) / 10)));
  let bestX = fallback?.[0] ?? (x0 + x1) / 2;
  let bestY = fallback?.[1] ?? (y0 + y1) / 2;
  let bestDist = -1;

  for (let iy = 0; iy <= steps; iy += 1) {
    for (let ix = 0; ix <= steps; ix += 1) {
      const x = x0 + (width * ix) / steps;
      const y = y0 + (height * iy) / steps;
      const inverted = projection.invert?.([x, y]);
      if (!inverted || !geoContains(feature, inverted)) continue;
      // 必须落在主陆块包围的视觉范围内
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const dist = ringDistance(x, y, outer);
      if (dist > bestDist) {
        bestDist = dist;
        bestX = x;
        bestY = y;
      }
    }
  }

  if (bestDist < 0) {
    if (!fallback) return undefined;
    bestX = fallback[0];
    bestY = fallback[1];
    bestDist = Math.min(width, height) * 0.2;
  }

  // 激进盖章：可溢出省界，由 clipPath 裁切；字号按主陆块视觉尺度放大
  const visual = Math.sqrt(width * height);
  const fontSize = Math.max(16, Math.min(90, visual * 0.72, Math.max(width, height) * 0.55));
  return { x: bestX, y: bestY, fontSize };
}
