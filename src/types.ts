export type TeaCategory = "绿茶" | "白茶" | "黄茶" | "乌龙茶" | "红茶" | "黑茶" | "再加工茶";

export type Fame = "全国高知名" | "区域强牌" | "小众探索";

export type BrewPriceBand = "all" | "under-3" | "3-5" | "5-10" | "10-20" | "over-20";

export interface Tea {
  id: string;
  name: string;
  provinceId: string;
  province: string;
  recognitionRegion: string;
  regionPath: string[];
  majorTeaArea: string;
  category: TeaCategory;
  categoryOriginal: string;
  level: string;
  fame: Fame;
  exploration: string;
  flavorSummary: string;
  boundary: string;
  brands: string[];
  brandRole?: string | null;
  priceMin: number;
  priceMax: number;
  priceNote: string;
  sourceUrls: string[];
  commercialSourceUrls: string[];
  originNote?: string | null;
}

export type RegionLevel = "country" | "province" | "region" | "micro-region";

export interface RegionNode {
  id: string;
  name: string;
  /** 官方省级简称一字，如闽、滇、鄂 */
  shortName: string;
  fullName: string;
  adcode: number | string;
  level: RegionLevel;
  parentId?: string;
  representativeCategory?: TeaCategory;
  representativeTea?: string;
  color?: string;
  teaIds: string[];
  childIds?: string[];
  center?: [number, number];
}

export interface ProvinceRegionNode {
  id: string;
  provinceId: string;
  name: string;
  sublabel: string;
  center: [number, number];
  teaIds: string[];
  behavior?: "filter" | "drilldown";
}

export interface Filters {
  category: "不限" | TeaCategory;
  province: "all" | string;
  fame: "不限" | Fame;
  brewPriceBand: BrewPriceBand;
}

export interface GeoFeatureProperties {
  adcode: number | string;
  name: string;
  center?: [number, number];
  centroid?: [number, number];
  [key: string]: unknown;
}

export interface ChinaGeoJSON {
  type: "FeatureCollection";
  features: Array<GeoJSON.Feature<GeoJSON.Geometry, GeoFeatureProperties>>;
}
