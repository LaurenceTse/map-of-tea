import { motion, useReducedMotion } from "framer-motion";
import { RotateCcw, X } from "lucide-react";
import { DEFAULT_FILTERS, FAME_OPTIONS, PROVINCES, TEA_CATEGORIES } from "../data/provinces";
import { BREW_PRICE_BANDS } from "../data/brewPrice";
import type { Filters } from "../types";

interface FilterSheetProps {
  filters: Filters;
  matchCount: number;
  enterMode?: "slide" | "fade";
  onChange: (filters: Filters) => void;
  onApply: () => void;
  onDismiss: () => void;
}

export function FilterSheet({ filters, matchCount, enterMode = "slide", onChange, onApply, onDismiss }: FilterSheetProps) {
  const reduceMotion = useReducedMotion();
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value });
  const teaProvinces = PROVINCES.filter((province) => province.teaIds.length > 0);
  const fade = enterMode === "fade";

  return (
    <motion.section
      className="bottom-sheet filter-sheet"
      aria-label="筛选条件"
      initial={reduceMotion ? false : fade ? { opacity: 0, y: 14 } : { y: "100%" }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : fade ? { opacity: 0, y: 10 } : { y: "100%" }}
      transition={{ duration: reduceMotion ? 0 : fade ? 0.28 : 0.44, ease: [0.22, 1, 0.36, 1] }}
    >
      <button
        className="sheet-grabber"
        type="button"
        aria-label="收起筛选"
        onClick={(event) => {
          event.stopPropagation();
          onDismiss();
        }}
      />
      <header className="sheet-header">
        <h2>筛选全国茶款</h2>
        <div className="sheet-header-actions">
          <button className="text-button" type="button" onClick={() => onChange(DEFAULT_FILTERS)}>
            <RotateCcw size={14} />清空
          </button>
          <button
            className="icon-button sheet-close-hit"
            type="button"
            aria-label="关闭筛选"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onDismiss();
            }}
          >
            <X size={19} />
          </button>
        </div>
      </header>

      <div className="filter-content">
        <fieldset>
          <legend>茶类</legend>
          <div className="choice-row">
            {TEA_CATEGORIES.map((category) => (
              <button key={category} className={filters.category === category ? "is-selected" : ""} type="button" onClick={() => update("category", category)}>
                {category}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>省份</legend>
          <div className="choice-row region-choices">
            <button className={filters.province === "all" ? "is-selected" : ""} type="button" onClick={() => update("province", "all")}>全国</button>
            {teaProvinces.map((province) => (
              <button key={province.id} className={filters.province === province.id ? "is-selected" : ""} type="button" onClick={() => update("province", province.id)}>
                {province.name}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>知名度</legend>
          <div className="choice-row fame-choices">
            {FAME_OPTIONS.map((fame) => (
              <button key={fame} className={filters.fame === fame ? "is-selected" : ""} type="button" onClick={() => update("fame", fame)}>{fame}</button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>每泡预算</legend>
          <div className="choice-row brew-price-choices">
            {BREW_PRICE_BANDS.map((band) => (
              <button key={band.id} className={filters.brewPriceBand === band.id ? "is-selected" : ""} type="button" onClick={() => update("brewPriceBand", band.id)}>
                {band.label}
              </button>
            ))}
          </div>
          <p className="field-note">按一次投茶、可续水多次估算</p>
        </fieldset>
      </div>

      <div className="sheet-action">
        <button className="primary-button" type="button" onClick={onApply}>
          {matchCount > 0 ? `查看符合的茶 · ${matchCount}款` : "查看无结果分布 · 0款"}
        </button>
      </div>
    </motion.section>
  );
}
