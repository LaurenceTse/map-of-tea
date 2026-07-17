import type { BrewPriceBand, Tea, TeaCategory } from "../types";

const DEFAULT_DOSE_BY_CATEGORY: Record<TeaCategory, number> = {
  绿茶: 3,
  黄茶: 3,
  红茶: 4,
  白茶: 5,
  乌龙茶: 7,
  黑茶: 7,
  再加工茶: 3,
};

const DOSE_OVERRIDES: Record<string, number> = {
  "fujian-01": 8.3,
  "fujian-02": 8.3,
  "yunnan-01": 8,
};

export const BREW_PRICE_BANDS: Array<{ id: BrewPriceBand; label: string; min: number; max: number }> = [
  { id: "all", label: "不限", min: 0, max: Number.POSITIVE_INFINITY },
  { id: "under-3", label: "3元内", min: 0, max: 3 },
  { id: "3-5", label: "3–5元", min: 3, max: 5 },
  { id: "5-10", label: "5–10元", min: 5, max: 10 },
  { id: "10-20", label: "10–20元", min: 10, max: 20 },
  { id: "over-20", label: "20元以上", min: 20, max: Number.POSITIVE_INFINITY },
];

export function getSuggestedDose(tea: Tea) {
  return DOSE_OVERRIDES[tea.id] ?? DEFAULT_DOSE_BY_CATEGORY[tea.category];
}

export function getSuggestedVessel(tea: Tea) {
  return tea.category === "绿茶" || tea.category === "黄茶" ? "约150ml玻璃杯" : "约110ml盖碗";
}

export function getRawBrewPrice(tea: Tea) {
  const representativePrice = Math.sqrt(tea.priceMin * tea.priceMax);
  return representativePrice * getSuggestedDose(tea) / 500;
}

export function getRoundedBrewPrice(tea: Tea) {
  const price = getRawBrewPrice(tea);
  if (price < 1) return Math.round(price * 10) / 10;
  if (price < 10) return Math.max(1, Math.round(price));
  if (price <= 50) return Math.round(price / 5) * 5;
  return Math.round(price / 10) * 10;
}

export function formatBrewPrice(tea: Tea) {
  return `约 ¥${getRoundedBrewPrice(tea)}/泡`;
}

export function isTeaInBrewPriceBand(tea: Tea, bandId: BrewPriceBand) {
  if (bandId === "all") return true;
  const band = BREW_PRICE_BANDS.find((item) => item.id === bandId);
  if (!band) return true;
  const price = getRawBrewPrice(tea);
  const isLast = band.id === "over-20";
  return price >= band.min && (isLast ? price <= band.max : price < band.max);
}
