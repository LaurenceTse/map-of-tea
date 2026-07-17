import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, ChevronLeft, Compass, Leaf, MapPin, Tag, X } from "lucide-react";
import { useState } from "react";
import type { Tea } from "../types";
import { formatBrewPrice, getSuggestedDose, getSuggestedVessel } from "../data/brewPrice";

interface TeaDetailSheetProps {
  tea: Tea;
  resultCount: number;
  onBack: () => void;
  onClose: () => void;
}

export function TeaDetailSheet({ tea, resultCount, onBack, onClose }: TeaDetailSheetProps) {
  const reduceMotion = useReducedMotion();
  const [showMore, setShowMore] = useState(false);
  return (
    <motion.section className="bottom-sheet detail-sheet" aria-label={`${tea.name}详情`} initial={{ y: "100%", opacity: 0.94 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "100%", opacity: 0.94 }} transition={{ duration: reduceMotion ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }}>
      <button className="sheet-grabber" type="button" aria-label="返回结果" onClick={onBack} />
      <header className="sheet-header detail-header">
        <button className="icon-text-button sheet-header-action" type="button" onClick={onBack}>
          <ChevronLeft size={17} />{tea.province} · {resultCount}款茶
        </button>
        <button className="icon-button sheet-header-action" type="button" aria-label="关闭详情" onClick={onClose}>
          <X size={20} />
        </button>
      </header>

      <div className="detail-scroll">
        <div className="detail-hero">
          <motion.h2 initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}>{tea.name}</motion.h2>
          <div className="detail-core-grid">
            <p><MapPin size={16} /><span>{tea.recognitionRegion}</span></p>
            <p><Leaf size={16} /><span>{tea.categoryOriginal}</span></p>
            <p className="detail-brew-price"><Tag size={16} /><span>{formatBrewPrice(tea)}</span></p>
            <p><span className="detail-core-spacer" aria-hidden="true" /><span>建议投茶 {getSuggestedDose(tea)}g · {getSuggestedVessel(tea)}</span></p>
          </div>
          <p className="detail-tertiary">{tea.fame} · {tea.exploration} · {tea.level}</p>
        </div>

        <section className="detail-section"><div className="section-icon"><Compass size={18} /></div><div><h3>为什么值得试</h3><p>{tea.flavorSummary}</p></div></section>
        <section className="detail-section"><div className="section-index">产</div><div><h3>认知产区提示</h3><p>{tea.boundary}</p><small>{tea.regionPath.join(" → ")}</small></div></section>

        {tea.brands.length > 0 ? <section className="brand-section"><span>代表品牌</span><p>{tea.brands.join("、")}</p><small>用于建立品类坐标，不代表购买推荐{tea.brandRole ? ` · ${tea.brandRole}` : ""}</small></section> : null}
        <section className="price-note"><span>价格口径</span><p>常见价格 ¥{tea.priceMin}–¥{tea.priceMax}/500g。每泡价格按价格区间的几何中点与建议投茶量估算；“一泡”指一次投茶，可连续冲泡多次。</p><p>{tea.priceNote}</p></section>

        <button className={`disclosure-button ${showMore ? "is-open" : ""}`} type="button" aria-expanded={showMore} onClick={() => setShowMore((open) => !open)}>
          {showMore ? "收起补充资料" : "展开完整资料"}<span>查看原始茶类与数据说明</span><ChevronDown size={17} aria-hidden="true" />
        </button>
        <AnimatePresence initial={false}>{showMore ? (
          <motion.div className="detail-more" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}>
            <p><b>数据分类</b>{tea.categoryOriginal}</p><p><b>归属口径</b>前台采用用户通常认识这款茶的地区，不强制区分鲜叶原料地与加工地。</p>
          </motion.div>
        ) : null}</AnimatePresence>
      </div>
    </motion.section>
  );
}
