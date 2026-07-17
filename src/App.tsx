import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChinaTeaMap } from "./components/ChinaTeaMap";
import { ExplorerSheet } from "./components/ExplorerSheet";
import { FilterSheet } from "./components/FilterSheet";
import { DEFAULT_FILTERS, PROVINCE_BY_ID, TEAS, filterTeas, sortTeasForDiscovery } from "./data/provinces";
import { REGION_NODE_BY_ID } from "./data/provinceRegions";
import type { Filters, ProvinceRegionNode, Tea } from "./types";

type PanelState = "closed" | "filters" | "results" | "detail";
type MapHistoryState = { teaMapDepth: 0 | 1 | 2 | 3; provinceId?: string; regionId?: string; teaId?: string; showResults?: boolean };

function getFilterCount(filters: Filters) {
  return Number(filters.category !== "不限") + Number(filters.province !== "all") + Number(filters.fame !== "不限") + Number(filters.brewPriceBand !== "all");
}

function getSummary(filters: Filters, count: number) {
  const place = filters.province === "all" ? "全国" : (PROVINCE_BY_ID.get(filters.province)?.name ?? "全国");
  return `${place} · ${count}款茶`;
}

export default function App() {
  const reduceMotion = useReducedMotion();
  const [panel, setPanel] = useState<PanelState>("closed");
  const [selectedProvinceId, setSelectedProvinceId] = useState<string>();
  const [selectedRegionId, setSelectedRegionId] = useState<string>();
  const [activeFilters, setActiveFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [draftFilters, setDraftFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [activeTeaId, setActiveTeaId] = useState<string>();
  const [selectedTea, setSelectedTea] = useState<Tea>();
  const listRef = useRef<HTMLDivElement>(null);
  const scrollFrame = useRef<number | null>(null);
  const panelBeforeFilters = useRef<PanelState>("closed");
  const [sheetEnterMode, setSheetEnterMode] = useState<"slide" | "fade">("slide");

  const swapSheet = useCallback((mode: "slide" | "fade", apply: () => void) => {
    if (mode === "fade" && (panel === "filters" || panel === "results" || panel === "detail")) {
      setSheetEnterMode("fade");
      window.requestAnimationFrame(() => apply());
      return;
    }
    setSheetEnterMode(mode);
    apply();
  }, [panel]);

  const baseFilteredTeas = useMemo(() => sortTeasForDiscovery(filterTeas(activeFilters)), [activeFilters]);
  const resultTeas = useMemo(() => {
    const region = selectedRegionId ? REGION_NODE_BY_ID.get(selectedRegionId) : undefined;
    if (!region) return baseFilteredTeas;
    const regionTeaIds = new Set(region.teaIds);
    return baseFilteredTeas.filter((tea) => regionTeaIds.has(tea.id));
  }, [baseFilteredTeas, selectedRegionId]);
  const draftMatchCount = useMemo(() => filterTeas(draftFilters).length, [draftFilters]);
  const filterCount = getFilterCount(activeFilters);
  const selectedRegion = selectedRegionId ? REGION_NODE_BY_ID.get(selectedRegionId) : undefined;
  const summary = selectedRegion
    ? `${selectedRegion.name} · ${resultTeas.length}款茶`
    : getSummary(activeFilters, resultTeas.length);

  const syncHistory = useCallback((state: MapHistoryState, mode: "push" | "replace" = "replace") => {
    if (mode === "push") window.history.pushState(state, "");
    else window.history.replaceState(state, "");
  }, []);

  const openFilters = () => {
    panelBeforeFilters.current = panel === "detail" ? "results" : panel;
    const fromClosed = panel === "closed";
    swapSheet(fromClosed ? "slide" : "fade", () => {
      if (selectedRegionId) {
        setSelectedRegionId(undefined);
        syncHistory({ teaMapDepth: 1, provinceId: selectedProvinceId, showResults: true });
      }
      setDraftFilters(activeFilters);
      setPanel("filters");
    });
  };

  const openResults = (filters: Filters) => {
    const nextResults = sortTeasForDiscovery(filterTeas(filters));
    const mode = panel === "filters" || panel === "results" || panel === "detail" ? "fade" : "slide";
    swapSheet(mode, () => {
      setActiveFilters(filters);
      setDraftFilters(filters);
      setSelectedTea(undefined);
      setSelectedRegionId(undefined);
      setActiveTeaId(nextResults[0]?.id);
      setSelectedProvinceId(filters.province === "all" ? undefined : filters.province);
      if (filters.province === "all") {
        syncHistory({ teaMapDepth: 0, showResults: true });
      } else {
        syncHistory({ teaMapDepth: 1, provinceId: filters.province, showResults: true }, "push");
      }
      setPanel("results");
    });
  };

  const relaxBrewPrice = () => openResults({ ...activeFilters, brewPriceBand: "all" });

  const handleProvinceSelect = (provinceId: string) => {
    const filters = { ...activeFilters, province: provinceId };
    const teas = sortTeasForDiscovery(filterTeas(filters));
    setSheetEnterMode(panel === "closed" ? "slide" : "fade");
    setActiveFilters(filters);
    setDraftFilters(filters);
    setSelectedProvinceId(provinceId);
    setSelectedRegionId(undefined);
    setSelectedTea(undefined);
    setActiveTeaId(teas[0]?.id);
    setPanel("results");
    syncHistory({ teaMapDepth: 1, provinceId, showResults: true }, "push");
  };

  const handleRegionSelect = (region: ProvinceRegionNode) => {
    const teas = filterTeas({ ...activeFilters, province: region.provinceId }).filter((tea) => region.teaIds.includes(tea.id));
    setActiveFilters((filters) => ({ ...filters, province: region.provinceId }));
    setDraftFilters((filters) => ({ ...filters, province: region.provinceId }));
    setSelectedProvinceId(region.provinceId);
    setSelectedRegionId(region.id);
    setActiveTeaId(teas[0]?.id);
    setPanel("results");
    syncHistory({ teaMapDepth: 2, provinceId: region.provinceId, regionId: region.id, showResults: true }, "push");
  };

  const handleResultsScroll = () => {
    if (scrollFrame.current !== null) return;
    scrollFrame.current = window.requestAnimationFrame(() => {
      scrollFrame.current = null;
      const container = listRef.current;
      if (!container) return;
      const focusY = container.getBoundingClientRect().top + 54;
      const rows = Array.from(container.querySelectorAll<HTMLElement>("[data-tea-id]"));
      let nearest: { id: string; distance: number } | undefined;
      for (const row of rows) {
        const distance = Math.abs(row.getBoundingClientRect().top - focusY);
        if (!nearest || distance < nearest.distance) nearest = { id: row.dataset.teaId ?? "", distance };
      }
      if (nearest?.id) setActiveTeaId(nearest.id);
    });
  };

  const handleTeaSelect = (tea: Tea) => {
    setActiveTeaId(tea.id);
    setSelectedTea(tea);
    setPanel("detail");
    // 历史栈保留筛选语境的省份，不用茶款产地覆盖「全国」等上级条件
    const contextProvinceId = selectedProvinceId ?? (activeFilters.province === "all" ? undefined : activeFilters.province);
    syncHistory({
      teaMapDepth: 3,
      provinceId: contextProvinceId,
      regionId: selectedRegionId,
      teaId: tea.id,
      showResults: true,
    }, "push");
  };

  const applyNationalState = useCallback((showResults = false) => {
    setPanel(showResults ? "results" : "closed");
    setSelectedProvinceId(undefined);
    setSelectedRegionId(undefined);
    setSelectedTea(undefined);
    setActiveFilters((filters) => ({ ...filters, province: "all" }));
    setDraftFilters((filters) => ({ ...filters, province: "all" }));
  }, []);

  const applyProvinceState = useCallback(() => {
    setPanel("results");
    setSelectedRegionId(undefined);
    setSelectedTea(undefined);
    setActiveTeaId(undefined);
  }, []);

  /** 关闭直接改状态，不依赖 history.go（避免点叉无响应） */
  const returnToNational = useCallback(() => {
    setSheetEnterMode("slide");
    applyNationalState(false);
    syncHistory({ teaMapDepth: 0, showResults: false });
  }, [applyNationalState, syncHistory]);

  const returnToProvince = useCallback(() => {
    applyProvinceState();
    if (selectedProvinceId) {
      syncHistory({ teaMapDepth: 1, provinceId: selectedProvinceId, showResults: true });
    }
  }, [applyProvinceState, selectedProvinceId, syncHistory]);

  const returnToResults = useCallback(() => {
    setPanel("results");
    setSelectedTea(undefined);
    const contextProvinceId = selectedProvinceId ?? (activeFilters.province === "all" ? undefined : activeFilters.province);
    syncHistory({
      teaMapDepth: selectedRegionId ? 2 : contextProvinceId ? 1 : 0,
      provinceId: contextProvinceId,
      regionId: selectedRegionId,
      showResults: true,
    });
  }, [activeFilters.province, selectedProvinceId, selectedRegionId, syncHistory]);

  const closeExplorer = useCallback(() => {
    if (selectedRegionId) {
      returnToProvince();
      return;
    }
    if (selectedProvinceId) {
      returnToNational();
      return;
    }
    setSheetEnterMode("slide");
    setPanel("closed");
    setSelectedTea(undefined);
    syncHistory({ teaMapDepth: 0, showResults: false });
  }, [returnToNational, returnToProvince, selectedProvinceId, selectedRegionId, syncHistory]);

  const cancelFilters = () => {
    const previous = panelBeforeFilters.current === "filters" ? "closed" : panelBeforeFilters.current;
    swapSheet(previous === "closed" ? "slide" : "fade", () => setPanel(previous));
  };

  useEffect(() => {
    window.history.replaceState({ teaMapDepth: 0, showResults: false } satisfies MapHistoryState, "");
    const onPopState = (event: PopStateEvent) => {
      const state = event.state as MapHistoryState | null;
      if (!state || state.teaMapDepth === 0) {
        // 全国结果页：保留非省份筛选，仅回到全国视野
        if (state?.showResults) {
          setPanel("results");
          setSelectedProvinceId(undefined);
          setSelectedRegionId(undefined);
          setSelectedTea(undefined);
          setActiveFilters((filters) => ({ ...filters, province: "all" }));
          setDraftFilters((filters) => ({ ...filters, province: "all" }));
          return;
        }
        applyNationalState(false);
        return;
      }
      if (state.provinceId) {
        setSelectedProvinceId(state.provinceId);
        setActiveFilters((filters) => ({ ...filters, province: state.provinceId ?? filters.province }));
        setDraftFilters((filters) => ({ ...filters, province: state.provinceId ?? filters.province }));
      } else {
        setSelectedProvinceId(undefined);
        setActiveFilters((filters) => ({ ...filters, province: "all" }));
        setDraftFilters((filters) => ({ ...filters, province: "all" }));
      }
      setSelectedRegionId(state.teaMapDepth >= 2 ? state.regionId : undefined);
      setSelectedTea(state.teaMapDepth === 3 && state.teaId ? TEAS.find((tea) => tea.id === state.teaId) : undefined);
      setPanel(state.teaMapDepth === 3 ? "detail" : "results");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [applyNationalState]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (panel === "detail") returnToResults();
      else if (panel === "filters") cancelFilters();
      else if (panel !== "closed") closeExplorer();
      else if (selectedRegionId) returnToProvince();
      else if (selectedProvinceId) returnToNational();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeExplorer, panel, returnToNational, returnToProvince, returnToResults, selectedProvinceId, selectedRegionId]);

  useEffect(() => () => {
    if (scrollFrame.current !== null) window.cancelAnimationFrame(scrollFrame.current);
  }, []);

  const explorerOpen = panel === "results" || panel === "detail";

  return (
    <MotionConfig reducedMotion="user">
      <main className={`experience-shell ${explorerOpen || panel === "filters" ? "is-sheet-open" : "is-map-only"}`}>
        <section className={`app-frame ${explorerOpen || panel === "filters" ? "has-sheet" : ""}`} aria-label="茶叶地图，茶无上品 适口为珍">
          <ChinaTeaMap
            selectedProvinceId={selectedProvinceId}
            activeRegionId={selectedRegionId}
            panelOpen={explorerOpen}
            activeFilters={activeFilters}
            matchingTeaIds={baseFilteredTeas.map((tea) => tea.id)}
            onProvinceSelect={handleProvinceSelect}
            onRegionSelect={handleRegionSelect}
            onReturnProvince={returnToProvince}
            onReturnNational={returnToNational}
          />

          <motion.div
            className="map-dimmer"
            animate={{ opacity: panel === "filters" ? 0.28 : panel === "detail" ? 0.1 : 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.28 }}
            aria-hidden="true"
          />

          <header className="app-header">
            <div className="brand-lockup">
              <h1>茶叶地图</h1>
              <p>茶无上品 适口为珍</p>
            </div>
            <button className="filter-trigger" type="button" onClick={openFilters} aria-label="更多筛选条件">
              <SlidersHorizontal size={16} strokeWidth={1.7} />
              {filterCount > 0 ? <b>{filterCount}</b> : null}
            </button>
          </header>

          <AnimatePresence mode="wait">
            {panel === "filters" ? (
              <FilterSheet
                key="filters"
                filters={draftFilters}
                matchCount={draftMatchCount}
                enterMode={sheetEnterMode}
                onChange={setDraftFilters}
                onApply={() => openResults(draftFilters)}
                onDismiss={cancelFilters}
              />
            ) : null}
            {explorerOpen ? (
              <ExplorerSheet
                key="explorer"
                mode={panel === "detail" ? "detail" : "list"}
                teas={resultTeas}
                summary={summary}
                activeTeaId={activeTeaId}
                selectedTea={selectedTea}
                enterMode={sheetEnterMode}
                listRef={listRef}
                onScroll={handleResultsScroll}
                onTeaSelect={handleTeaSelect}
                onAdjustFilters={openFilters}
                onClose={closeExplorer}
                onBackToList={returnToResults}
                onClearFilters={() => openResults(DEFAULT_FILTERS)}
                onRelaxBudget={activeFilters.brewPriceBand !== "all" ? relaxBrewPrice : undefined}
              />
            ) : null}
          </AnimatePresence>

          <div className="sr-live" aria-live="polite">{selectedProvinceId ? `地图已聚焦${PROVINCE_BY_ID.get(selectedProvinceId)?.name}` : ""}</div>
        </section>
      </main>
    </MotionConfig>
  );
}
