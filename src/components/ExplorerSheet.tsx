import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, ChevronLeft, ChevronRight, Compass, Leaf, MapPin, SlidersHorizontal, Tag, X } from "lucide-react";
import { useEffect, useState, type RefObject, type UIEvent } from "react";
import type { Tea } from "../types";
import { CATEGORY_COLORS } from "../data/provinces";
import { formatBrewPrice, getSuggestedDose, getSuggestedVessel } from "../data/brewPrice";

interface ExplorerSheetProps {
  mode: "list" | "detail";
  teas: Tea[];
  summary: string;
  activeTeaId?: string;
  selectedTea?: Tea;
  enterMode?: "slide" | "fade";
  listRef: RefObject<HTMLDivElement | null>;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
  onTeaSelect: (tea: Tea) => void;
  onAdjustFilters: () => void;
  onClose: () => void;
  onBackToList: () => void;
  onClearFilters: () => void;
  onRelaxBudget?: () => void;
}

export function ExplorerSheet({
  mode,
  teas,
  summary,
  activeTeaId,
  selectedTea,
  enterMode = "slide",
  listRef,
  onScroll,
  onTeaSelect,
  onAdjustFilters,
  onClose,
  onBackToList,
  onClearFilters,
  onRelaxBudget,
}: ExplorerSheetProps) {
  const reduceMotion = useReducedMotion();
  const [showMore, setShowMore] = useState(false);
  const titleParts = summary.split(" · ");
  const titlePlace = titleParts[0] ?? summary;
  const titleCount = titleParts.length > 1 ? titleParts.slice(1).join(" · ") : "";
  const isDetail = mode === "detail" && Boolean(selectedTea);
  const fade = enterMode === "fade";
  const detailTea = selectedTea;

  useEffect(() => {
    if (!isDetail) setShowMore(false);
  }, [isDetail, detailTea?.id]);

  return (
    <motion.section
      className={`bottom-sheet explorer-sheet ${isDetail ? "is-detail" : "is-list"}`}
      aria-label={isDetail && detailTea ? `${detailTea.name}详情` : "茶叶结果"}
      initial={reduceMotion ? false : fade ? { opacity: 0, y: 14 } : { y: "100%" }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : fade ? { opacity: 0, y: 10 } : { y: "100%" }}
      transition={{ duration: reduceMotion ? 0 : fade ? 0.28 : 0.42, ease: [0.22, 1, 0.36, 1] }}
    >
      <button
        className="sheet-grabber"
        type="button"
        aria-label={isDetail ? "返回结果" : "收起结果"}
        onClick={(event) => {
          event.stopPropagation();
          if (isDetail) onBackToList();
          else onClose();
        }}
      />

      <header className="sheet-header explorer-header">
        {isDetail ? (
          <button
            className="icon-text-button sheet-close-hit explorer-back"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onBackToList();
            }}
          >
            <ChevronLeft size={17} />
            <span>{summary}</span>
          </button>
        ) : (
          <button
            className="icon-text-button sheet-close-hit"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onAdjustFilters();
            }}
          >
            调整筛选
          </button>
        )}

        {!isDetail ? (
          <h2 className="results-title">
            <span className="results-title-place">{titlePlace}</span>
            {titleCount ? <i className="results-title-dot" aria-hidden="true">·</i> : <span className="results-title-dot" aria-hidden="true" />}
            <span className="results-title-count">{titleCount}</span>
          </h2>
        ) : <span className="explorer-header-spacer" aria-hidden="true" />}

        <button
          className="icon-button sheet-close-hit"
          type="button"
          aria-label={isDetail ? "关闭详情" : "关闭结果"}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }}
        >
          <X size={20} />
        </button>
      </header>

      <div className="explorer-body">
        {/* 列表常驻，详情叠在上面渐隐 —— 避免 wait 模式造成空帧 */}
        <motion.div
          className="explorer-list-wrap"
          animate={{
            opacity: isDetail ? 0 : 1,
            y: isDetail ? 6 : 0,
          }}
          transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
          style={{ pointerEvents: isDetail ? "none" : "auto" }}
          aria-hidden={isDetail}
        >
          {teas.length > 0 ? (
            <div className="results-list" ref={listRef} onScroll={onScroll} role="feed" aria-label="茶叶结果列表" tabIndex={0}>
              {teas.map((tea, index) => {
                const isActive = tea.id === activeTeaId;
                return (
                  <article key={tea.id} className={`tea-row ${isActive ? "is-active" : ""}`} data-tea-id={tea.id}>
                    <button type="button" onClick={() => onTeaSelect(tea)}>
                      <span className="tea-index" style={{ background: CATEGORY_COLORS[tea.category] }}>{String(index + 1).padStart(2, "0")}</span>
                      <span className="tea-row-copy">
                        <h3><span>{tea.name}</span>{tea.fame === "全国高知名" ? <em className="fame-badge">全国高知名</em> : null}</h3>
                        <p className="tea-core-line"><span>{tea.category}</span><i aria-hidden="true" />{tea.recognitionRegion}</p>
                        <p className="tea-meta-line">{tea.flavorSummary}</p>
                      </span>
                      <span className="tea-row-aside">
                        <b className="tea-brew-price">{formatBrewPrice(tea)}</b>
                        <ChevronRight size={16} className="row-chevron" aria-hidden="true" />
                      </span>
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              <SlidersHorizontal size={28} strokeWidth={1.4} />
              <h3>没有重合的结果</h3>
              <p>放宽每泡预算或清空条件，再继续浏览全国茶区。</p>
              <div className="empty-state-actions">
                {onRelaxBudget ? <button type="button" onClick={onRelaxBudget}>放宽预算</button> : null}
                <button type="button" onClick={onClearFilters}>清空筛选</button>
              </div>
            </div>
          )}
        </motion.div>

        <AnimatePresence initial={false}>
          {isDetail && detailTea ? (
            <motion.div
              key={`detail-${detailTea.id}`}
              className="explorer-detail"
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: 10 }}
              transition={{ duration: reduceMotion ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="detail-scroll">
                <div className="detail-hero">
                  <h2>{detailTea.name}</h2>
                  <div className="detail-core-grid">
                    <p><MapPin size={16} /><span>{detailTea.recognitionRegion}</span></p>
                    <p><Leaf size={16} /><span>{detailTea.categoryOriginal}</span></p>
                    <p className="detail-brew-price"><Tag size={16} /><span>{formatBrewPrice(detailTea)}</span></p>
                    <p><span className="detail-core-spacer" aria-hidden="true" /><span>建议投茶 {getSuggestedDose(detailTea)}g · {getSuggestedVessel(detailTea)}</span></p>
                  </div>
                  <p className="detail-tertiary">{detailTea.fame} · {detailTea.exploration} · {detailTea.level}</p>
                </div>

                <section className="detail-section"><div className="section-icon"><Compass size={18} /></div><div><h3>为什么值得试</h3><p>{detailTea.flavorSummary}</p></div></section>
                <section className="detail-section"><div className="section-index">产</div><div><h3>认知产区提示</h3><p>{detailTea.boundary}</p><small>{detailTea.regionPath.join(" → ")}</small></div></section>

                {detailTea.brands.length > 0 ? (
                  <section className="brand-section">
                    <span>代表品牌</span>
                    <p>{detailTea.brands.join("、")}</p>
                    <small>用于建立品类坐标，不代表购买推荐{detailTea.brandRole ? ` · ${detailTea.brandRole}` : ""}</small>
                  </section>
                ) : null}
                <section className="price-note">
                  <span>价格口径</span>
                  <p>常见价格 ¥{detailTea.priceMin}–¥{detailTea.priceMax}/500g。每泡价格按价格区间的几何中点与建议投茶量估算；“一泡”指一次投茶，可连续冲泡多次。</p>
                  <p>{detailTea.priceNote}</p>
                </section>

                <button className={`disclosure-button ${showMore ? "is-open" : ""}`} type="button" aria-expanded={showMore} onClick={() => setShowMore((open) => !open)}>
                  {showMore ? "收起补充资料" : "展开完整资料"}
                  <span>查看原始茶类与数据说明</span>
                  <ChevronDown size={17} aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {showMore ? (
                    <motion.div className="detail-more" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.24 }}>
                      <p><b>数据分类</b>{detailTea.categoryOriginal}</p>
                      <p><b>归属口径</b>前台采用用户通常认识这款茶的地区，不强制区分鲜叶原料地与加工地。</p>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
