import { motion, useReducedMotion } from "framer-motion";
import { ChevronRight, SlidersHorizontal, X } from "lucide-react";
import type { RefObject, UIEvent } from "react";
import type { Tea } from "../types";
import { CATEGORY_COLORS } from "../data/provinces";
import { formatBrewPrice } from "../data/brewPrice";

interface ResultsSheetProps {
  teas: Tea[];
  summary: string;
  activeTeaId?: string;
  listRef: RefObject<HTMLDivElement | null>;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
  onTeaSelect: (tea: Tea) => void;
  onAdjustFilters: () => void;
  onClose: () => void;
  onClearFilters: () => void;
  onRelaxBudget?: () => void;
  detailTeaId?: string;
}

export function ResultsSheet({ teas, summary, activeTeaId, listRef, onScroll, onTeaSelect, onAdjustFilters, onClose, onClearFilters, onRelaxBudget, detailTeaId }: ResultsSheetProps) {
  const reduceMotion = useReducedMotion();
  const titleParts = summary.split(" · ");
  const titlePlace = titleParts[0] ?? summary;
  const titleCount = titleParts.length > 1 ? titleParts.slice(1).join(" · ") : "";

  return (
    <motion.section
      className={`bottom-sheet results-sheet ${detailTeaId ? "is-detail-opening" : ""}`} aria-label="茶叶结果"
      initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
      transition={{ duration: reduceMotion ? 0 : 0.48, ease: [0.22, 1, 0.36, 1] }}
    >
      <button className="sheet-grabber" type="button" aria-label="收起结果" onClick={onClose} />
      <header className="sheet-header results-header">
        <button className="icon-text-button sheet-header-action" type="button" onClick={onAdjustFilters}>调整筛选</button>
        <h2 className="results-title">
          <span className="results-title-place">{titlePlace}</span>
          {titleCount ? <i className="results-title-dot" aria-hidden="true">·</i> : <span className="results-title-dot" aria-hidden="true" />}
          <span className="results-title-count">{titleCount}</span>
        </h2>
        <button className="icon-button sheet-header-action" type="button" aria-label="关闭结果" onClick={onClose}><X size={20} /></button>
      </header>

      {teas.length > 0 ? (
        <div className="results-list" ref={listRef} onScroll={onScroll} role="feed" aria-label="茶叶结果列表" tabIndex={0}>
          {teas.map((tea, index) => {
            const isActive = tea.id === activeTeaId;
            return (
              <motion.article key={tea.id} className={`tea-row ${isActive ? "is-active" : ""} ${detailTeaId === tea.id ? "is-detail-source" : ""}`} data-tea-id={tea.id} layout="position">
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
              </motion.article>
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
    </motion.section>
  );
}
