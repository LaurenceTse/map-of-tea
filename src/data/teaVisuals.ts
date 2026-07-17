import type { TeaCategory } from "../types";

/** 按茶类生成可复用的茶汤/干茶视觉色板（无外部图库依赖） */
export type TeaVisual = {
  liquor: string;
  liquorDeep: string;
  leaf: string;
  leafEdge: string;
  steam: string;
  label: string;
};

export const TEA_VISUALS: Record<TeaCategory, TeaVisual> = {
  绿茶: {
    liquor: "#C8D9A8",
    liquorDeep: "#8FAD6E",
    leaf: "#5F8A4E",
    leafEdge: "#3E6234",
    steam: "rgba(255, 255, 250, 0.55)",
    label: "嫩芽汤色",
  },
  白茶: {
    liquor: "#E8E2D2",
    liquorDeep: "#D0C8B4",
    leaf: "#A8A090",
    leafEdge: "#7A7468",
    steam: "rgba(255, 252, 245, 0.6)",
    label: "月白汤色",
  },
  黄茶: {
    liquor: "#E8D090",
    liquorDeep: "#C4A35A",
    leaf: "#A88840",
    leafEdge: "#7A6228",
    steam: "rgba(255, 248, 230, 0.55)",
    label: "杏黄汤色",
  },
  乌龙茶: {
    liquor: "#D4A878",
    liquorDeep: "#A87848",
    leaf: "#7A5A3A",
    leafEdge: "#543C28",
    steam: "rgba(255, 245, 230, 0.5)",
    label: "焙香汤色",
  },
  红茶: {
    liquor: "#C87848",
    liquorDeep: "#8A4828",
    leaf: "#6A3A28",
    leafEdge: "#422018",
    steam: "rgba(255, 240, 230, 0.45)",
    label: "琥珀汤色",
  },
  黑茶: {
    liquor: "#8A6848",
    liquorDeep: "#5A3E2C",
    leaf: "#4A3828",
    leafEdge: "#2E2218",
    steam: "rgba(245, 235, 220, 0.4)",
    label: "陈茶汤色",
  },
  再加工茶: {
    liquor: "#C8A888",
    liquorDeep: "#8A7058",
    leaf: "#6A5848",
    leafEdge: "#423428",
    steam: "rgba(255, 248, 240, 0.5)",
    label: "花果汤色",
  },
};
