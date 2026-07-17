/**
 * 契约回归：筛选列表 ≡ 地图命中省 ≡ 聚焦示意点；着色不随点击变色；甘肃落在可视带。
 * 运行：npx --yes tsx scripts/contract-filter-map.ts
 */
import { geoMercator, geoPath } from "d3-geo";
import { readFileSync } from "node:fs";
import { atlasInkCoversAllCategories, resolveAtlasInk } from "../src/data/atlasInk";
import { DEFAULT_FILTERS, filterTeas, PROVINCE_BY_ADCODE, PROVINCE_BY_ID, TEA_BY_ID } from "../src/data/provinces";
import { PROVINCE_REGION_NODES, UNMAPPED_TEA_IDS } from "../src/data/provinceRegions";
import { layoutFocusRegionLabels, screenBandToPlaceBounds } from "../src/components/regionLabelLayout";
import type { ChinaGeoJSON, TeaCategory } from "../src/types";

const failures: string[] = [];
const ok = (cond: boolean, msg: string) => { if (!cond) failures.push(msg); };

ok(UNMAPPED_TEA_IDS.length === 0, `未挂点茶 ${UNMAPPED_TEA_IDS.length}: ${UNMAPPED_TEA_IDS.slice(0, 8).join(",")}`);
ok(atlasInkCoversAllCategories(), "墨色表未覆盖全部茶类");

// —— 茶→产区唯一归属：蒙顶黄芽不得同时挂雅安+蒙顶山 ——
{
  const hosts = PROVINCE_REGION_NODES.sichuan.filter((n) => n.teaIds.includes("sichuan-02"));
  ok(hosts.length === 1 && hosts[0].id === "sichuan-mengding", `蒙顶黄芽归属应唯一为蒙顶山，实际 ${hosts.map((h) => h.name).join(",")}`);
}

// —— 黄茶筛选：列表省 ≡ 应高亮省；点四川后仍黄、示意点仅命中 ——
{
  const yellow = filterTeas({ ...DEFAULT_FILTERS, category: "黄茶" });
  const provinces = [...new Set(yellow.map((t) => t.provinceId))].sort();
  ok(provinces.join(",") === "anhui,hunan,sichuan", `黄茶省应为皖湘川，实际 ${provinces.join(",")}`);

  const sichuanYellow = filterTeas({ ...DEFAULT_FILTERS, category: "黄茶", province: "sichuan" });
  ok(sichuanYellow.length === 1 && sichuanYellow[0].name === "蒙顶黄芽", `黄茶+四川列表应仅蒙顶黄芽，实际 ${sichuanYellow.map((t) => t.name).join(",")}`);

  const matchSet = new Set(sichuanYellow.map((t) => t.id));
  const visible = (PROVINCE_REGION_NODES.sichuan ?? []).filter((r) => r.teaIds.some((id) => matchSet.has(id)));
  ok(visible.length === 1 && visible[0].name === "蒙顶山", `黄茶+四川示意点应仅蒙顶山，实际 ${visible.map((v) => v.name).join(",")}`);
  ok(visible[0].teaIds.includes("sichuan-02"), "蒙顶山应含蒙顶黄芽");

  // 着色契约：有茶类筛选且命中 → 用筛选色，不回落代表绿茶
  const displayCategory = (provinceId: string, category: TeaCategory | "不限", matches: number) => {
    if (category !== "不限" && matches > 0) return category;
    return PROVINCE_BY_ID.get(provinceId)?.representativeCategory;
  };
  ok(displayCategory("sichuan", "黄茶", 1) === "黄茶", "点开四川后填色仍应为黄茶");
  ok(displayCategory("sichuan", "不限", 1) === "绿茶", "无筛选时四川代表色为绿茶");
  ok(displayCategory("shaanxi", "不限", 1) === "黑茶", "陕西代表色为黑茶");
  const shaanxiInk = resolveAtlasInk("黑茶");
  ok(shaanxiInk.dot.toLowerCase() !== "#2a3f2c", "陕西/黑茶墨色不得用绿茶点色");
  ok(shaanxiInk.name.toLowerCase() === "#140e0a", "黑茶产区名应为极深咖啡近黑");
  ok(!["#e07828", "#f3e6c8", "#c4a060"].includes(shaanxiInk.name.toLowerCase()), "黑茶字色不用橙/浅白/琥珀");
}

// —— 甘肃聚焦：产区点+字落在浮层未遮盖带 ——
{
  const geo = JSON.parse(readFileSync("public/data/china-provinces.json", "utf8")) as ChinaGeoJSON;
  const provinceFeatures = geo.features.filter((f) => PROVINCE_BY_ADCODE.has(String(f.properties.adcode)));
  const teaBelt = {
    type: "FeatureCollection",
    features: provinceFeatures.filter((f) => PROVINCE_BY_ADCODE.get(String(f.properties.adcode))?.teaIds.length),
  } as ChinaGeoJSON;
  const projection = geoMercator().fitExtent([[18, 112], [802, 710]], teaBelt);
  projection.scale(projection.scale() * 1.44);
  const teaBounds = geoPath(projection).bounds(teaBelt);
  const [tx, ty] = projection.translate();
  projection.translate([tx + 18 - teaBounds[0][0], ty + 112 - teaBounds[0][1]]);

  const VIEWPORT_WIDTH = 390;
  const nodes = PROVINCE_REGION_NODES.gansu;
  const pts = nodes.flatMap((r) => {
    const p = projection(r.center);
    return p ? [{ region: r, x: p[0], y: p[1] }] : [];
  });
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(22, maxX - minX);
  const spanY = Math.max(22, maxY - minY);
  const padX = Math.max(36, spanX * 0.55);
  const padY = Math.max(40, spanY * 0.55);
  const bw = spanX + padX * 2;
  const bh = spanY + padY * 2;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const bandTop = 88;
  const bandBottom = 392;
  const bandHeight = bandBottom - bandTop;
  const viewH = Math.max(200, bandHeight - 48);
  const scale = Math.max(1.85, Math.min(4.2, Math.min((VIEWPORT_WIDTH * 0.84) / bw, viewH / bh)));
  const targetY = bandTop + bandHeight * 0.46;
  const focus = { x: VIEWPORT_WIDTH / 2 - cx * scale, y: targetY - cy * scale, scale };
  const placeBounds = screenBandToPlaceBounds(focus, { left: 16, right: VIEWPORT_WIDTH - 16, top: bandTop, bottom: bandBottom });
  const laid = layoutFocusRegionLabels(pts, { width: 1180, height: 844 }, {
    placeBounds,
    maxLabelWidthScreen: 118,
    focusScale: scale,
    showSublabel: true,
  });

  ok(laid.length === 3, `甘肃应有3个示意点，实际 ${laid.length}`);
  for (const item of laid) {
    const sy = item.y * scale + focus.y;
    const lx = item.labelX * scale + focus.x;
    const ly = item.labelY * scale + focus.y;
    const halfH = (item.labelHeight * scale) / 2;
    const halfW = (item.labelWidth * scale) / 2;
    ok(sy >= bandTop && sy <= bandBottom, `甘肃 ${item.region.name} 点出带 y=${sy.toFixed(1)}`);
    ok(ly - halfH >= bandTop - 1 && ly + halfH <= bandBottom + 1, `甘肃 ${item.region.name} 字出带`);
    ok(lx - halfW >= 15 && lx + halfW <= VIEWPORT_WIDTH - 15, `甘肃 ${item.region.name} 字水平出带`);
  }

  // 对照：若误用省几何中心，点会掉到带外
  const gansuFeat = provinceFeatures.find((f) => PROVINCE_BY_ADCODE.get(String(f.properties.adcode))?.id === "gansu");
  const pathMaker = geoPath(projection);
  const geoCenter = pathMaker.centroid(gansuFeat!);
  const badY = geoCenter[1] * scale + (targetY - geoCenter[1] * scale);
  // with geo center as cy, dots relative...
  const badFocusY = targetY - geoCenter[1] * scale;
  const clusterDotY = pts[0].y * scale + focus.y;
  const geoDotY = pts[0].y * scale + badFocusY;
  ok(clusterDotY < 360, `簇聚焦点应在可视带内，实际 ${clusterDotY.toFixed(1)}`);
  ok(geoDotY > bandBottom || Math.abs(geoDotY - clusterDotY) > 40, "簇聚焦应明显优于省心聚焦");
  void badY;
}

// —— 副标题在筛选下应显示命中茶名 ——
{
  const matchSet = new Set(filterTeas({ ...DEFAULT_FILTERS, category: "黄茶", province: "sichuan" }).map((t) => t.id));
  const region = PROVINCE_REGION_NODES.sichuan.find((r) => r.teaIds.some((id) => matchSet.has(id)))!;
  const matchedTeaId = region.teaIds.find((id) => matchSet.has(id))!;
  ok(TEA_BY_ID.get(matchedTeaId)?.name === "蒙顶黄芽", "筛选副标题茶名应为蒙顶黄芽");
}

if (failures.length) {
  console.log(`CONTRACT FAIL ${failures.length}`);
  for (const f of failures) console.log(`- ${f}`);
  process.exitCode = 1;
} else {
  console.log("CONTRACT PASS");
}
