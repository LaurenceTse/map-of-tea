import teaRows from "./teas.json";
import type { Filters, RegionNode, Tea, TeaCategory } from "../types";
import { isTeaInBrewPriceBand } from "./brewPrice";

export const TEAS = teaRows as Tea[];
export const TEA_BY_ID = new Map(TEAS.map((tea) => [tea.id, tea]));

const FAME_PRIORITY: Record<Tea["fame"], number> = {
  "全国高知名": 0,
  "区域强牌": 1,
  "小众探索": 2,
};

export function sortTeasForDiscovery(teas: Tea[]) {
  return [...teas].sort((a, b) => FAME_PRIORITY[a.fame] - FAME_PRIORITY[b.fame]);
}

/** 茶类语义色：同茶类同色系深浅，服务插画产区而非统计热力 */
export const CATEGORY_COLORS: Record<TeaCategory, string> = {
  绿茶: "#7A9B6D",
  白茶: "#C8C2B4",
  黄茶: "#C4A35A",
  乌龙茶: "#8B6B4A",
  红茶: "#B8734A",
  黑茶: "#6B5344",
  再加工茶: "#8A7A6E",
};

export const CATEGORY_FILL_LIGHT: Record<TeaCategory, string> = {
  绿茶: "#A8C49A",
  白茶: "#E4DFD4",
  黄茶: "#E0C888",
  乌龙茶: "#B8926E",
  红茶: "#D49A6E",
  黑茶: "#8F7360",
  再加工茶: "#B0A090",
};

const PROVINCE_SEMANTICS: Record<string, { category: TeaCategory; tea: string; color?: string }> = {
  zhejiang: { category: "绿茶", tea: "西湖龙井", color: "#7A9B6D" },
  jiangsu: { category: "绿茶", tea: "洞庭碧螺春", color: "#6E9162" },
  hubei: { category: "绿茶", tea: "恩施玉露", color: "#66885A" },
  guizhou: { category: "绿茶", tea: "都匀毛尖", color: "#86A578" },
  sichuan: { category: "绿茶", tea: "蒙顶甘露", color: "#749468" },
  chongqing: { category: "绿茶", tea: "永川秀芽", color: "#8AAB7C" },
  henan: { category: "绿茶", tea: "信阳毛尖", color: "#628456" },
  shandong: { category: "绿茶", tea: "日照绿茶", color: "#8BA87E" },
  gansu: { category: "绿茶", tea: "陇南绿茶", color: "#97B08C" },
  anhui: { category: "红茶", tea: "祁门红茶", color: "#B8734A" },
  jiangxi: { category: "红茶", tea: "宁红工夫", color: "#A86842" },
  guangdong: { category: "红茶", tea: "英德红茶", color: "#C48258" },
  hainan: { category: "红茶", tea: "海南红茶", color: "#D09268" },
  hunan: { category: "黄茶", tea: "君山银针", color: "#C4A35A" },
  fujian: { category: "乌龙茶", tea: "武夷岩茶", color: "#8B6B4A" },
  taiwan: { category: "乌龙茶", tea: "冻顶乌龙", color: "#9A7A56" },
  yunnan: { category: "黑茶", tea: "普洱茶", color: "#6B5344" },
  guangxi: { category: "黑茶", tea: "六堡茶", color: "#7A6252" },
  shaanxi: { category: "黑茶", tea: "泾阳茯茶", color: "#5E4A3C" },
  xizang: { category: "黑茶", tea: "藏茶", color: "#7E6858" },
};

const ADMIN_REGIONS = [
  ["beijing", "北京", "京", "北京市", 110000], ["tianjin", "天津", "津", "天津市", 120000],
  ["hebei", "河北", "冀", "河北省", 130000], ["shanxi", "山西", "晋", "山西省", 140000],
  ["neimenggu", "内蒙古", "蒙", "内蒙古自治区", 150000], ["liaoning", "辽宁", "辽", "辽宁省", 210000],
  ["jilin", "吉林", "吉", "吉林省", 220000], ["heilongjiang", "黑龙江", "黑", "黑龙江省", 230000],
  ["shanghai", "上海", "沪", "上海市", 310000], ["jiangsu", "江苏", "苏", "江苏省", 320000],
  ["zhejiang", "浙江", "浙", "浙江省", 330000], ["anhui", "安徽", "皖", "安徽省", 340000],
  ["fujian", "福建", "闽", "福建省", 350000], ["jiangxi", "江西", "赣", "江西省", 360000],
  ["shandong", "山东", "鲁", "山东省", 370000], ["henan", "河南", "豫", "河南省", 410000],
  ["hubei", "湖北", "鄂", "湖北省", 420000], ["hunan", "湖南", "湘", "湖南省", 430000],
  ["guangdong", "广东", "粤", "广东省", 440000], ["guangxi", "广西", "桂", "广西壮族自治区", 450000],
  ["hainan", "海南", "琼", "海南省", 460000], ["chongqing", "重庆", "渝", "重庆市", 500000],
  ["sichuan", "四川", "川", "四川省", 510000], ["guizhou", "贵州", "黔", "贵州省", 520000],
  ["yunnan", "云南", "滇", "云南省", 530000], ["xizang", "西藏", "藏", "西藏自治区", 540000],
  ["shaanxi", "陕西", "陕", "陕西省", 610000], ["gansu", "甘肃", "甘", "甘肃省", 620000],
  ["qinghai", "青海", "青", "青海省", 630000], ["ningxia", "宁夏", "宁", "宁夏回族自治区", 640000],
  ["xinjiang", "新疆", "新", "新疆维吾尔自治区", 650000], ["taiwan", "台湾", "台", "台湾省", 710000],
  ["hongkong", "香港", "港", "香港特别行政区", 810000], ["macao", "澳门", "澳", "澳门特别行政区", 820000],
] as const;

export const PROVINCES: RegionNode[] = ADMIN_REGIONS.map(([id, name, shortName, fullName, adcode]) => {
  const teas = TEAS.filter((tea) => tea.provinceId === id);
  const semantic = PROVINCE_SEMANTICS[id];
  return {
    id,
    name,
    shortName,
    fullName,
    adcode,
    level: "province",
    parentId: "china",
    representativeCategory: semantic?.category,
    representativeTea: semantic?.tea,
    color: semantic?.color,
    teaIds: teas.map((tea) => tea.id),
  };
});

export const PROVINCE_BY_ADCODE = new Map(PROVINCES.map((province) => [String(province.adcode), province]));
export const PROVINCE_BY_ID = new Map(PROVINCES.map((province) => [province.id, province]));
export const TEA_PROVINCES = PROVINCES.filter((province) => province.teaIds.length > 0);

export const TEA_CATEGORIES: Filters["category"][] = [
  "不限", "绿茶", "白茶", "黄茶", "乌龙茶", "红茶", "黑茶", "再加工茶",
];
export const FAME_OPTIONS: Filters["fame"][] = ["不限", "全国高知名", "区域强牌", "小众探索"];
export const DEFAULT_FILTERS: Filters = {
  category: "不限",
  province: "all",
  fame: "不限",
  brewPriceBand: "all",
};

export function filterTeas(filters: Filters) {
  return TEAS.filter((tea) => {
    const categoryMatch = filters.category === "不限" || tea.category === filters.category;
    const provinceMatch = filters.province === "all" || tea.provinceId === filters.province;
    const fameMatch = filters.fame === "不限" || tea.fame === filters.fame;
    const priceMatch = isTeaInBrewPriceBand(tea, filters.brewPriceBand);
    return categoryMatch && provinceMatch && fameMatch && priceMatch;
  });
}
