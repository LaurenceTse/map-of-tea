import type { TeaCategory } from "../types";
import { CATEGORY_COLORS } from "./provinces";

/**
 * 产区底色（茶类语义色）→ 示意点 / 引导线 / 产区名 / 茶名。
 * 与 CATEGORY_COLORS / 地图渐变同源：同色系深浅，不串成别的茶类绿。
 * 黑茶深底：字用极深咖啡近黑（无描边、不抢色）；点线同系。
 */
export type AtlasInk = {
  dot: string;
  line: string;
  name: string;
  sub: string;
};

export const ATLAS_INK_BY_CATEGORY: Record<TeaCategory, AtlasInk> = {
  绿茶: {
    // 底 #7A9B6D
    dot: "#2F4632",
    line: "rgba(47, 70, 50, 0.52)",
    name: "#243628",
    sub: "rgba(52, 78, 56, 0.8)",
  },
  白茶: {
    // 底 #C8C2B4
    dot: "#5C564A",
    line: "rgba(92, 86, 74, 0.48)",
    name: "#3F3A32",
    sub: "rgba(78, 72, 62, 0.78)",
  },
  黄茶: {
    // 底 #C4A35A
    dot: "#6B4E1E",
    line: "rgba(107, 78, 30, 0.5)",
    name: "#4E3814",
    sub: "rgba(100, 74, 28, 0.8)",
  },
  乌龙茶: {
    // 底 #8B6B4A
    dot: "#3F2A1A",
    line: "rgba(63, 42, 26, 0.52)",
    name: "#2E1E14",
    sub: "rgba(74, 52, 34, 0.8)",
  },
  红茶: {
    // 底 #B8734A
    dot: "#5C2E18",
    line: "rgba(92, 46, 24, 0.52)",
    name: "#442214",
    sub: "rgba(110, 58, 34, 0.8)",
  },
  黑茶: {
    // 底色不动。字：极深咖啡/近黑——不抢眼；深底略弱对比可接受，纸面与邻省米色上更清晰
    dot: "#1A120E",
    line: "rgba(26, 18, 14, 0.55)",
    name: "#140E0A",
    sub: "rgba(32, 22, 16, 0.88)",
  },
  再加工茶: {
    // 底 #8A7A6E
    dot: "#3E342C",
    line: "rgba(62, 52, 44, 0.5)",
    name: "#2C241E",
    sub: "rgba(78, 68, 58, 0.78)",
  },
};

/** 无茶类时的纸感默认墨色 */
export const ATLAS_INK_NEUTRAL: AtlasInk = {
  dot: "#3D4A36",
  line: "rgba(58, 78, 58, 0.42)",
  name: "#2A3828",
  sub: "rgba(74, 88, 68, 0.78)",
};

/** 按当前生效茶类取墨色（与地图底色同源） */
export function resolveAtlasInk(category: TeaCategory | undefined | null): AtlasInk {
  if (!category) return ATLAS_INK_NEUTRAL;
  return ATLAS_INK_BY_CATEGORY[category] ?? ATLAS_INK_NEUTRAL;
}

/** 调试/回归：确认墨色表覆盖全部茶类底色 */
export function atlasInkCoversAllCategories(): boolean {
  return (Object.keys(CATEGORY_COLORS) as TeaCategory[]).every((category) => Boolean(ATLAS_INK_BY_CATEGORY[category]));
}
