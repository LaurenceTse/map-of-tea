# Map of Tea｜项目交接文档（唯一）

> 交接日期：2026-07-17（晚间续更）  
> 当前版本：2.0 全国茶地图  
> 产品规范唯一详细基准：[`docs/PRD-适口为珍-全国茶地图-v2.0.md`](docs/PRD-适口为珍-全国茶地图-v2.0.md)  
> **本仓库只保留这一份交接文档**；细节规则以 PRD 为准，工程与发布以本文为准。

---

## 1. 产品一句话

移动端优先的中国茶叶地理百科：默认进入**无筛选的全国漫游地图**，再进入省份 → 产区 → 茶款列表/详情。冷启动不带任何预置筛选项。

## 2. 当前状态总览

| 项 | 状态 |
| --- | --- |
| 功能与视觉（2.0 + 本日契约/性能修订） | 已落地，见 §3 |
| 本地预览 | `npm run dev` → `http://127.0.0.1:5173/`（占用则顺延） |
| 生产构建 | `npm run build` → `dist/` |
| GitHub | https://github.com/LaurenceTse/map-of-tea （`main` @ `b99095d`） |
| Netlify 公开站 | https://map-of-tea.netlify.app/ |
| 手动上传包 | 仓库根目录 `map-of-tea-netlify-dist.zip`（由 `dist/` 打成，**不入 git**；每次发版先 `npm run build` 再重打 zip） |
| 冷启动 | 全国默认态；`DEFAULT_FILTERS` 全「不限 / all」 |
| 地图合规 | **硬阻塞**：`public/data/china-provinces.json` 仅研发预览，公开正式版须合法底图 + 审图号 |

## 3. 已落地能力（含 2026-07-17 晚间）

### 3.1 核心契约：筛选 ≡ 地图 ≡ 示意点

- `filterTeas(activeFilters)` 结果列表、全国匹配省填色、聚焦态产区示意点必须同一交集。
- **茶类筛选后点开省**：匹配省填色保持该茶类色（例：黄茶 → 四川仍黄，不回落代表绿茶色）。
- **聚焦态示意点**：有非省筛选时只渲染命中茶所属产区；禁止半透明「未命中点」仍占图。
- **茶→产区唯一归属**：`provinceRegions` 按最长/最具体匹配独占挂点（避免「四川·雅安」吞掉「雅安蒙顶山」）。
- 副标题茶名优先取**当前筛选命中**茶，而非产区默认主推茶。

### 3.2 地图与聚焦

- 全国横向漫游；有茶省语义色，无茶省近白。
- **全国→省**：全国图层 `translate3d` + `scale` 聚焦（非硬切页）；锚点为**可见产区簇**中心，而非省几何中心（甘肃等偏侧产区）。
- 聚焦标注落在浮层未遮盖可视带（有列表时约顶 88～底 392）。
- 邻省聚焦态统一灰米色；当前省保留有效填色。
- 省内：产区名 + 示意茶名；引导线严格规则——孤立近距可藏线，点簇/字簇含糊则强制显线。
- 福建/云南/安徽保留专题下钻能力。

### 3.3 墨色与底色

- `src/data/atlasInk.ts`：点 / 线 / 产区名 / 茶名按生效茶类与省填色同源匹配。
- 筛选指定茶类时，墨色跟筛选茶类；否则跟省代表茶类。
- **黑茶**：省填色不变；产区名/茶名为极深咖啡近黑 `#140E0A`（无描边、不抢眼）。

### 3.4 性能与微信环境

- 拖动：直写 DOM transform，**拖动中不 `setState` 重绘整张 SVG**（消除闪白、漏色、简称偶发消失）。
- 去掉分省 blur awaken、入场整图 blur、拖动中 fill transition / brush。
- 自托管宋体 `public/fonts/`；`text-size-adjust`；`safe-area`；可选微信分享（`src/wechatShare.ts` + Netlify function，需配置 AppId/Secret）。
- 全面屏底栏色跟当前页脚：`--page-footer`（仅地图纸感 / 开浮层奶油色）。

### 3.5 浮层与数据

- `ExplorerSheet` 列表↔详情同浮层；筛选与结果同层淡入。
- 品牌：主标题「茶叶地图」；副标题「茶无上品 适口为珍」。
- 约 140 款茶 / 20 有茶省 / 产地点见 `provinceRegions`；导出 `scripts/export_tea_data.py`。

## 4. 关键代码入口

| 路径 | 职责 |
| --- | --- |
| `src/App.tsx` | 面板、筛选、历史栈、壳层 `is-sheet-open` / `is-map-only` |
| `src/components/ChinaTeaMap.tsx` | 漫游、聚焦 transform、填色、示意点、墨色 |
| `src/components/regionLabelLayout.ts` | 聚焦标注避让与引导线显隐 |
| `src/data/atlasInk.ts` | 茶类 → 点/线/字色 |
| `src/data/provinceRegions.ts` | 产地点与茶独占归属 |
| `src/data/provinces.ts` | `DEFAULT_FILTERS`、茶类色、筛选 |
| `src/styles.css` | 视觉、安全区、性能相关样式 |
| `src/wechatShare.ts` | 微信内 `is-wechat` + 可选 JS-SDK |
| `scripts/contract-filter-map.ts` | 筛选≡地图≡示意 + 甘肃可视带契约 |
| `scripts/adversarial-labels.ts` | 全量省聚焦标注对抗 |
| `scripts/audit-regions.ts` | 未挂点茶 / 近距产区审计 |
| `public/data/china-provinces.json` | 研发底图（勿当生产合规图） |

## 5. 常用命令

```bash
npm install
npm run dev
npm run build
npm run preview
npx --yes tsx scripts/contract-filter-map.ts
npx --yes tsx scripts/adversarial-labels.ts
npx --yes tsx scripts/audit-regions.ts
python3 scripts/export_tea_data.py

# 手动 Netlify 包（在仓库根目录）
npm run build && rm -f map-of-tea-netlify-dist.zip && (cd dist && zip -r ../map-of-tea-netlify-dist.zip .)
```

应用仅根路由 `/`。发布目录为 `dist/` 内容（zip 内应是 `index.html` 在根，不要多套一层 `dist/`）。

## 6. 验收要点（发布前）

- [ ] 打开即为全国默认地图，无筛选角标、无结果浮层。
- [ ] **黄茶筛选** → 皖/湘/川为黄；点四川仍黄；示意点仅蒙顶山 / 蒙顶黄芽；列表 1 款。
- [ ] **不限 → 陕西**：深褐底 + 极深咖啡字；点线不串成绿茶绿。
- [ ] **甘肃**：三产区点与字落在浮层上方可视带内。
- [ ] 电脑拖动全国图：无明显闪白、漏色、省简称丢失。
- [ ] 微信内：字体、安全区、底栏色、筛选全流程。
- [ ] `npm run build` 通过；契约脚本 PASS。
- [ ] Netlify 上传后硬刷新验证（注意 CDN 缓存）。

## 7. 仓库与部署

| 项目 | 值 |
| --- | --- |
| GitHub | https://github.com/LaurenceTse/map-of-tea |
| 默认分支 | `main` |
| 公开预览 | https://map-of-tea.netlify.app/ |
| 手动包 | `map-of-tea-netlify-dist.zip`（本地生成，手动 Deploy） |
| Build | `npm run build` |
| Publish | `dist` |
| 地图审图号 | 未具备（公开正式版前必填） |

### 7.1 Netlify

1. 可连 GitHub 自动构建，或 **Deploy manually** 上传 zip。  
2. Publish directory：`dist`（手动 zip 则为解压后的站点根）。  
3. 部署后做一次手机 + 微信真机回归。

## 8. 合规与风险（不可省略）

1. 当前省界 GeoJSON **仅研发预览**，不能作为公开生产底图。  
2. 上线前须：合法地图来源 → 要素合规 → 审图 → 页内展示审图号与来源。  
3. 高度色带为装饰意象，非真实 DEM。  
4. 不做登录、电商、虚假精确坐标包装。

## 9. 下一步建议

1. 合规生产底图与审图号（硬阻塞）。  
2. 用真实访问反馈深化福建/云南/安徽首个专题。  
3. 勿在未验证需求前扩展山场寨子、账号或推荐系统。  
4. 发版流程：改代码 → 契约脚本 → `build` → 推 GitHub → 重打 zip / Netlify。
