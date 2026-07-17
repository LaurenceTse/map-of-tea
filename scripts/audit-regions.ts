/**
 * 全局产区数据审计：空茶名、过近点、匹配失败。
 * 运行：npx --yes tsx scripts/audit-regions.ts
 */
import { PROVINCE_REGION_NODES, UNMAPPED_TEA_IDS } from "../src/data/provinceRegions";
import { TEAS, PROVINCE_BY_ID } from "../src/data/provinces";

type Issue = { provinceId: string; kind: string; detail: string };

const issues: Issue[] = [];

for (const [provinceId, nodes] of Object.entries(PROVINCE_REGION_NODES)) {
  const name = PROVINCE_BY_ID.get(provinceId)?.name ?? provinceId;

  for (const node of nodes) {
    if (!node.sublabel) {
      issues.push({ provinceId, kind: "empty-sublabel", detail: `${name}/${node.name} 无茶名` });
    }
    if (!node.teaIds.length) {
      issues.push({ provinceId, kind: "empty-teas", detail: `${name}/${node.name} 无茶` });
    }
  }

  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      const dLon = a.center[0] - b.center[0];
      const dLat = a.center[1] - b.center[1];
      const deg = Math.hypot(dLon, dLat);
      if (deg < 0.35) {
        issues.push({
          provinceId,
          kind: "near-coords",
          detail: `${name}: ${a.name}↔${b.name} 距 ${deg.toFixed(3)}°`,
        });
      }
    }
  }

  const provinceTeas = TEAS.filter((tea) => tea.provinceId === provinceId);
  const covered = new Set(nodes.flatMap((node) => node.teaIds));
  for (const tea of provinceTeas) {
    if (!covered.has(tea.id)) {
      issues.push({
        provinceId,
        kind: "unmapped-tea",
        detail: `${name}: ${tea.name} (${tea.recognitionRegion}) 未挂产区点`,
      });
    }
  }
}

const byKind = issues.reduce<Record<string, number>>((acc, issue) => {
  acc[issue.kind] = (acc[issue.kind] ?? 0) + 1;
  return acc;
}, {});

console.log("UNMAPPED_TEA_IDS", UNMAPPED_TEA_IDS.length);
console.log("issues by kind", byKind);
console.log("---");
for (const issue of issues) console.log(`[${issue.kind}] ${issue.detail}`);
