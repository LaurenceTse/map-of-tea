import type { ProvinceRegionNode } from "../types";
import { TEAS } from "./provinces";

type LocationDefinition = {
  id: string;
  provinceId: string;
  name: string;
  center: [number, number];
  matches: string[];
  behavior?: "filter" | "drilldown";
};

// 经纬度为城市、县或用户认知产区的代表位置，只用于表达省内大致空间关系，
// 不代表具体茶园坐标。所有点在地图渲染时还会经过所属省份的 point-in-polygon 校验。
const LOCATION_DEFINITIONS: LocationDefinition[] = [
  { id: "zhejiang-xihu", provinceId: "zhejiang", name: "西湖", center: [120.14, 30.25], matches: ["杭州西湖"] },
  { id: "zhejiang-xinchang", provinceId: "zhejiang", name: "新昌", center: [120.84, 29.50], matches: ["绍兴—新昌"] },
  { id: "zhejiang-anji", provinceId: "zhejiang", name: "安吉", center: [119.68, 30.64], matches: ["湖州安吉"] },
  { id: "zhejiang-yuhang", provinceId: "zhejiang", name: "余杭", center: [119.97, 30.28], matches: ["杭州余杭"] },
  { id: "zhejiang-kaihua", provinceId: "zhejiang", name: "开化", center: [118.41, 29.14], matches: ["衢州开化"] },
  { id: "zhejiang-jingning", provinceId: "zhejiang", name: "景宁", center: [119.64, 27.97], matches: ["丽水景宁"] },
  { id: "zhejiang-songyang", provinceId: "zhejiang", name: "松阳", center: [119.48, 28.45], matches: ["丽水松阳"] },
  { id: "zhejiang-pingshui", provinceId: "zhejiang", name: "平水", center: [120.63, 29.90], matches: ["绍兴平水"] },
  { id: "zhejiang-jingshan", provinceId: "zhejiang", name: "径山", center: [119.80, 30.39], matches: ["杭州西部"] },

  { id: "anhui-huangshan", provinceId: "anhui", name: "黄山", center: [118.13, 30.08], matches: ["安徽 · 黄山"], behavior: "drilldown" },
  { id: "anhui-liuan", provinceId: "anhui", name: "六安", center: [116.51, 31.35], matches: ["安徽 · 六安"], behavior: "drilldown" },
  { id: "anhui-anqing", provinceId: "anhui", name: "安庆", center: [116.55, 30.72], matches: ["安徽 · 安庆"], behavior: "drilldown" },
  { id: "anhui-xuancheng", provinceId: "anhui", name: "宣城", center: [118.39, 30.59], matches: ["安徽 · 宣城"], behavior: "drilldown" },

  { id: "jiangsu-dongtingshan", provinceId: "jiangsu", name: "洞庭山", center: [120.35, 31.15], matches: ["苏州太湖洞庭山"] },
  { id: "jiangsu-nanjing", provinceId: "jiangsu", name: "南京", center: [118.78, 32.04], matches: ["南京丘陵"] },
  { id: "jiangsu-jintan", provinceId: "jiangsu", name: "金坛", center: [119.58, 31.72], matches: ["常州金坛"] },
  { id: "jiangsu-yixing", provinceId: "jiangsu", name: "宜兴", center: [119.82, 31.35], matches: ["无锡宜兴"] },
  { id: "jiangsu-liyang", provinceId: "jiangsu", name: "溧阳", center: [119.48, 31.42], matches: ["常州溧阳"] },
  { id: "jiangsu-zhenjiang", provinceId: "jiangsu", name: "镇江", center: [119.21, 31.95], matches: ["镇江丘陵"] },

  { id: "jiangxi-fuliang", provinceId: "jiangxi", name: "浮梁", center: [117.29, 29.55], matches: ["景德镇浮梁"] },
  { id: "jiangxi-suichuan", provinceId: "jiangxi", name: "遂川", center: [114.41, 26.35], matches: ["吉安遂川"] },
  { id: "jiangxi-xiushui", provinceId: "jiangxi", name: "修水", center: [114.39, 29.00], matches: ["九江修水"] },
  { id: "jiangxi-wuyuan", provinceId: "jiangxi", name: "婺源", center: [117.75, 29.32], matches: ["上饶婺源"] },
  { id: "jiangxi-lushan", provinceId: "jiangxi", name: "庐山", center: [116.04, 29.45], matches: ["九江庐山"] },
  { id: "jiangxi-shangrao", provinceId: "jiangxi", name: "上饶", center: [117.41, 28.74], matches: ["江西 · 上饶"] },
  { id: "jiangxi-yanshan", provinceId: "jiangxi", name: "铅山", center: [117.72, 28.11], matches: ["上饶铅山"] },

  { id: "hubei-enshi", provinceId: "hubei", name: "恩施", center: [109.49, 30.30], matches: ["湖北 · 恩施"] },
  { id: "hubei-lichuan", provinceId: "hubei", name: "利川", center: [108.82, 30.24], matches: ["恩施利川"] },
  { id: "hubei-west", provinceId: "hubei", name: "鄂西", center: [110.20, 30.35], matches: ["宜昌—恩施"] },
  { id: "hubei-wufeng", provinceId: "hubei", name: "五峰", center: [110.67, 30.20], matches: ["宜昌五峰"] },
  { id: "hubei-yingshan", provinceId: "hubei", name: "英山", center: [115.72, 30.85], matches: ["黄冈英山"] },
  { id: "hubei-xuanen", provinceId: "hubei", name: "宣恩", center: [109.49, 29.99], matches: ["恩施宣恩"] },
  { id: "hubei-chibi", provinceId: "hubei", name: "赤壁", center: [113.96, 29.72], matches: ["咸宁赤壁"] },
  { id: "hubei-xiangyang", provinceId: "hubei", name: "襄阳", center: [111.94, 31.93], matches: ["襄阳秦巴余脉"] },

  { id: "hunan-junshan", provinceId: "hunan", name: "君山", center: [113.00, 29.46], matches: ["岳阳君山"] },
  { id: "hunan-anhu", provinceId: "hunan", name: "安化", center: [111.40, 28.30], matches: ["益阳安化"] },
  { id: "hunan-baojing", provinceId: "hunan", name: "保靖", center: [109.66, 28.70], matches: ["湘西保靖"] },
  { id: "hunan-guzhang", provinceId: "hunan", name: "古丈", center: [109.95, 28.62], matches: ["湘西古丈"] },
  { id: "hunan-yuanling", provinceId: "hunan", name: "沅陵", center: [110.39, 28.46], matches: ["怀化沅陵"] },
  { id: "hunan-shimen", provinceId: "hunan", name: "石门", center: [111.12, 29.80], matches: ["常德石门"] },
  { id: "hunan-nanyue", provinceId: "hunan", name: "南岳", center: [112.71, 27.27], matches: ["衡阳南岳"] },
  { id: "hunan-rucheng", provinceId: "hunan", name: "汝城", center: [113.67, 25.55], matches: ["郴州汝城"] },
  { id: "hunan-yueyang", provinceId: "hunan", name: "岳阳", center: [113.35, 29.06], matches: ["湖南 · 岳阳"] },

  { id: "fujian-wuyishan", provinceId: "fujian", name: "武夷山", center: [118.02, 27.75], matches: ["武夷山"], behavior: "drilldown" },
  { id: "fujian-anxi", provinceId: "fujian", name: "安溪", center: [117.91, 25.14], matches: ["泉州安溪"], behavior: "drilldown" },
  { id: "fujian-yongchun", provinceId: "fujian", name: "永春", center: [118.14, 25.36], matches: ["泉州永春"], behavior: "drilldown" },
  { id: "fujian-zhangping", provinceId: "fujian", name: "漳平", center: [117.42, 25.29], matches: ["龙岩漳平"], behavior: "drilldown" },
  { id: "fujian-pinghe", provinceId: "fujian", name: "平和", center: [117.19, 24.34], matches: ["漳州平和"], behavior: "drilldown" },
  { id: "fujian-fuding", provinceId: "fujian", name: "福鼎", center: [120.21, 27.22], matches: ["宁德福鼎"], behavior: "drilldown" },
  { id: "fujian-zhenghe", provinceId: "fujian", name: "政和", center: [118.86, 27.37], matches: ["南平政和"], behavior: "drilldown" },
  { id: "fujian-fuan", provinceId: "fujian", name: "福安", center: [119.65, 27.09], matches: ["宁德福安"], behavior: "drilldown" },
  { id: "fujian-fuzhou", provinceId: "fujian", name: "福州", center: [119.30, 26.08], matches: ["福建 · 福州"], behavior: "drilldown" },

  { id: "guangdong-fenghuang", provinceId: "guangdong", name: "凤凰山", center: [116.64, 23.96], matches: ["潮州凤凰山"] },
  { id: "guangdong-yingde", provinceId: "guangdong", name: "英德", center: [113.40, 24.21], matches: ["清远英德"] },
  { id: "guangdong-renhua", provinceId: "guangdong", name: "仁化", center: [113.80, 25.15], matches: ["韶关仁化"] },
  { id: "guangdong-lechang", provinceId: "guangdong", name: "乐昌", center: [113.26, 25.25], matches: ["韶关乐昌"] },
  { id: "guangdong-zijin", provinceId: "guangdong", name: "紫金", center: [115.04, 23.55], matches: ["河源紫金"] },
  { id: "guangdong-dapu", provinceId: "guangdong", name: "大埔", center: [116.69, 24.35], matches: ["梅州大埔"] },
  { id: "guangdong-boluo", provinceId: "guangdong", name: "博罗", center: [114.32, 23.34], matches: ["惠州博罗"] },
  { id: "guangdong-chaoan", provinceId: "guangdong", name: "潮安", center: [116.67, 23.47], matches: ["潮州潮安"] },

  { id: "guangxi-wuzhou", provinceId: "guangxi", name: "梧州", center: [111.01, 23.57], matches: ["广西 · 梧州"] },
  { id: "guangxi-hengzhou", provinceId: "guangxi", name: "横州", center: [109.17, 22.77], matches: ["南宁横州"] },
  { id: "guangxi-lingyun", provinceId: "guangxi", name: "凌云", center: [106.56, 24.35], matches: ["百色凌云"] },
  { id: "guangxi-guiping", provinceId: "guangxi", name: "桂平", center: [110.10, 23.28], matches: ["贵港桂平"] },
  { id: "guangxi-zhaoping", provinceId: "guangxi", name: "昭平", center: [110.96, 24.12], matches: ["贺州昭平"] },
  { id: "guangxi-sanjiang", provinceId: "guangxi", name: "三江", center: [109.61, 25.78], matches: ["柳州三江"] },
  { id: "guangxi-qintang", provinceId: "guangxi", name: "覃塘", center: [109.45, 23.13], matches: ["贵港覃塘"] },

  { id: "hainan-wuzhishan", provinceId: "hainan", name: "五指山", center: [109.52, 18.78], matches: ["五指山中南部"] },
  { id: "hainan-yinggeling", provinceId: "hainan", name: "鹦哥岭", center: [109.54, 19.04], matches: ["白沙鹦哥岭"] },
  { id: "hainan-shuiman", provinceId: "hainan", name: "水满", center: [109.66, 18.89], matches: ["五指山水满"] },

  { id: "yunnan-puerbelt", provinceId: "yunnan", name: "普洱茶区", center: [100.55, 23.30], matches: ["西双版纳—普洱—临沧"], behavior: "drilldown" },
  { id: "yunnan-fengqing", provinceId: "yunnan", name: "凤庆", center: [99.91, 24.60], matches: ["临沧凤庆"], behavior: "drilldown" },
  { id: "yunnan-menghai", provinceId: "yunnan", name: "勐海", center: [100.45, 21.96], matches: ["西双版纳勐海"], behavior: "drilldown" },
  { id: "yunnan-lancang", provinceId: "yunnan", name: "澜沧", center: [99.97, 22.67], matches: ["普洱澜沧"], behavior: "drilldown" },
  { id: "yunnan-jinggu", provinceId: "yunnan", name: "景谷", center: [100.71, 23.50], matches: ["普洱景谷"], behavior: "drilldown" },
  { id: "yunnan-yiliang", provinceId: "yunnan", name: "宜良", center: [103.20, 24.98], matches: ["昆明宜良"], behavior: "drilldown" },
  { id: "yunnan-changning", provinceId: "yunnan", name: "昌宁", center: [99.61, 24.83], matches: ["保山昌宁"], behavior: "drilldown" },
  { id: "yunnan-xiaguan", provinceId: "yunnan", name: "下关", center: [100.23, 25.59], matches: ["大理下关"], behavior: "drilldown" },

  { id: "guizhou-duyun", provinceId: "guizhou", name: "都匀", center: [107.45, 26.19], matches: ["黔南都匀"] },
  { id: "guizhou-meitan", provinceId: "guizhou", name: "湄潭", center: [107.51, 27.74], matches: ["遵义湄潭"] },
  { id: "guizhou-zunyi", provinceId: "guizhou", name: "遵义", center: [106.91, 27.69], matches: ["贵州 · 遵义"] },
  { id: "guizhou-fenggang", provinceId: "guizhou", name: "凤冈", center: [107.78, 27.93], matches: ["遵义凤冈"] },
  { id: "guizhou-shiqian", provinceId: "guizhou", name: "石阡", center: [108.23, 27.52], matches: ["铜仁石阡"] },
  { id: "guizhou-zhengan", provinceId: "guizhou", name: "正安", center: [107.45, 28.56], matches: ["遵义正安"] },
  { id: "guizhou-puan", provinceId: "guizhou", name: "普安", center: [104.99, 25.76], matches: ["黔西南普安"] },
  { id: "guizhou-leishan", provinceId: "guizhou", name: "雷山", center: [108.08, 26.38], matches: ["黔东南雷山"] },

  { id: "sichuan-mengding", provinceId: "sichuan", name: "蒙顶山", center: [103.09, 30.07], matches: ["雅安蒙顶山", "四川 · 雅安蒙顶山"] },
  { id: "sichuan-yaan", provinceId: "sichuan", name: "雅安", center: [102.74, 29.89], matches: ["四川 · 雅安"] },
  { id: "sichuan-emei", provinceId: "sichuan", name: "峨眉山", center: [103.34, 29.52], matches: ["乐山峨眉山", "四川 · 乐山峨眉山"] },
  { id: "sichuan-yibin", provinceId: "sichuan", name: "宜宾", center: [104.72, 28.59], matches: ["四川 · 宜宾"] },
  { id: "sichuan-pujiang", provinceId: "sichuan", name: "蒲江", center: [103.52, 30.20], matches: ["成都蒲江", "四川 · 成都蒲江"] },
  { id: "sichuan-mabian", provinceId: "sichuan", name: "马边", center: [103.51, 28.80], matches: ["乐山马边", "四川 · 乐山马边"] },
  { id: "sichuan-naxi", provinceId: "sichuan", name: "纳溪", center: [105.41, 28.80], matches: ["泸州纳溪", "四川 · 泸州纳溪"] },
  { id: "sichuan-beichuan", provinceId: "sichuan", name: "北川", center: [104.29, 31.97], matches: ["绵阳北川", "四川 · 绵阳北川"] },

  { id: "chongqing-yongchuan", provinceId: "chongqing", name: "永川", center: [105.87, 29.29], matches: ["重庆 · 永川"] },
  { id: "chongqing-jinfo", provinceId: "chongqing", name: "金佛山", center: [107.19, 29.03], matches: ["南川金佛山"] },
  { id: "chongqing-xiushan", provinceId: "chongqing", name: "秀山", center: [109.01, 28.45], matches: ["武陵山秀山"] },
  { id: "chongqing-chengkou", provinceId: "chongqing", name: "城口", center: [108.66, 31.95], matches: ["城口大巴山"] },

  { id: "henan-xinyang", provinceId: "henan", name: "信阳", center: [114.85, 32.08], matches: ["信阳大别山", "河南 · 信阳", "河南 · 信阳大别山"] },
  { id: "henan-tongbai", provinceId: "henan", name: "桐柏", center: [113.43, 32.38], matches: ["南阳桐柏山", "河南 · 南阳桐柏山"] },
  { id: "henan-gushi", provinceId: "henan", name: "固始", center: [115.65, 32.17], matches: ["信阳固始", "河南 · 信阳固始"] },

  { id: "shaanxi-hanzhong", provinceId: "shaanxi", name: "汉中", center: [107.02, 33.07], matches: ["汉中秦巴山区"] },
  { id: "shaanxi-ziyang", provinceId: "shaanxi", name: "紫阳", center: [108.44, 32.45], matches: ["安康紫阳"] },
  { id: "shaanxi-pingli", provinceId: "shaanxi", name: "平利", center: [109.31, 32.31], matches: ["安康平利"] },
  { id: "shaanxi-shangnan", provinceId: "shaanxi", name: "商南", center: [110.88, 33.53], matches: ["商洛商南"] },
  { id: "shaanxi-jingyang", provinceId: "shaanxi", name: "泾阳", center: [108.84, 34.53], matches: ["咸阳泾阳"] },

  { id: "shandong-rizhao", provinceId: "shandong", name: "日照", center: [119.52, 35.42], matches: ["山东 · 日照"] },
  { id: "shandong-laoshan", provinceId: "shandong", name: "崂山", center: [120.46, 36.11], matches: ["青岛崂山"] },
  { id: "shandong-taishan", provinceId: "shandong", name: "泰山", center: [117.13, 36.19], matches: ["泰安泰山"] },
  { id: "shandong-changqing", provinceId: "shandong", name: "长清", center: [116.75, 36.55], matches: ["济南长清"] },

  { id: "gansu-longnan", provinceId: "gansu", name: "陇南", center: [105.35, 33.54], matches: ["甘肃 · 陇南"] },
  { id: "gansu-wenxian", provinceId: "gansu", name: "文县", center: [104.78, 32.93], matches: ["陇南文县", "甘肃 · 陇南文县"] },
  { id: "gansu-kangxian", provinceId: "gansu", name: "康县", center: [105.63, 33.24], matches: ["陇南康县", "甘肃 · 陇南康县"] },

  { id: "xizang-linzhi", provinceId: "xizang", name: "林芝", center: [94.36, 29.65], matches: ["林芝河谷"] },
  { id: "xizang-bomi", provinceId: "xizang", name: "波密", center: [95.77, 29.86], matches: ["林芝波密"] },

  { id: "taiwan-wenshan", provinceId: "taiwan", name: "文山", center: [121.58, 24.98], matches: ["北部文山"] },
  { id: "taiwan-lugu", provinceId: "taiwan", name: "鹿谷", center: [120.75, 23.75], matches: ["南投鹿谷"] },
  { id: "taiwan-alishan", provinceId: "taiwan", name: "阿里山", center: [120.75, 23.49], matches: ["嘉义大阿里山"] },
  { id: "taiwan-heping", provinceId: "taiwan", name: "台中和平", center: [120.88, 24.17], matches: ["台中和平"] },
  { id: "taiwan-zhushan", provinceId: "taiwan", name: "竹山", center: [120.68, 23.76], matches: ["南投竹山"] },
  { id: "taiwan-taozhumiao", provinceId: "taiwan", name: "桃竹苗", center: [121.02, 24.68], matches: ["桃竹苗丘陵"] },
  { id: "taiwan-yuchi", provinceId: "taiwan", name: "鱼池", center: [120.94, 23.90], matches: ["南投鱼池"] },
  { id: "taiwan-muzha", provinceId: "taiwan", name: "木栅", center: [121.57, 25.00], matches: ["台北木栅"] },
  { id: "taiwan-luye", provinceId: "taiwan", name: "鹿野", center: [121.14, 22.91], matches: ["台东鹿野"] },
];

const famePriority = { "全国高知名": 0, "区域强牌": 1, "小众探索": 2 } as const;

function normalizeRegionText(value: string) {
  return value.replace(/\s/g, "");
}

/** 匹配分：更长、更靠完整后缀的命中优先，避免短前缀吞并县名 */
function matchScore(teaRegion: string, match: string): number {
  const region = normalizeRegionText(teaRegion);
  const needle = normalizeRegionText(match);
  if (!region || !needle) return 0;
  if (region === needle) return 100000 + needle.length;
  if (region.endsWith(needle)) return 50000 + needle.length;
  if (region.includes(needle)) return 1000 + needle.length;
  if (needle.includes(region)) return 100 + region.length;
  return 0;
}

function bestLocationForTea(tea: (typeof TEAS)[number]): LocationDefinition | undefined {
  let best: { location: LocationDefinition; score: number } | undefined;
  for (const location of LOCATION_DEFINITIONS) {
    if (location.provinceId !== tea.provinceId) continue;
    let score = 0;
    for (const match of location.matches) score = Math.max(score, matchScore(tea.recognitionRegion, match));
    if (score <= 0) continue;
    if (!best || score > best.score) best = { location, score };
  }
  return best?.location;
}

/** 每款茶只归属最具体的一个示意点，保证筛选列表与地图点一一对应 */
const teasByLocationId = (() => {
  const grouped = new Map<string, typeof TEAS>();
  for (const tea of TEAS) {
    const location = bestLocationForTea(tea);
    if (!location) continue;
    const list = grouped.get(location.id) ?? [];
    list.push(tea);
    grouped.set(location.id, list);
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => famePriority[a.fame] - famePriority[b.fame]);
  }
  return grouped;
})();

const nodes = LOCATION_DEFINITIONS.map<ProvinceRegionNode>((location) => {
  const teas = teasByLocationId.get(location.id) ?? [];
  return {
    id: location.id,
    provinceId: location.provinceId,
    name: location.name,
    // 地图副标题只挂主推茶名，避免双茶名过宽导致裁切/撞线
    sublabel: teas[0]?.name ?? "",
    center: location.center,
    teaIds: teas.map((tea) => tea.id),
    behavior: location.behavior ?? "filter",
  };
}).filter((node) => node.teaIds.length > 0);

export const PROVINCE_REGION_NODES = nodes.reduce<Record<string, ProvinceRegionNode[]>>((grouped, node) => {
  (grouped[node.provinceId] ??= []).push(node);
  return grouped;
}, {});

export const CORE_PROVINCE_IDS = new Set(["fujian", "yunnan", "anhui"]);

export const REGION_NODE_BY_ID = new Map(nodes.map((region) => [region.id, region]));

export const UNMAPPED_TEA_IDS = TEAS.filter((tea) => !nodes.some((node) => node.teaIds.includes(tea.id))).map((tea) => tea.id);
