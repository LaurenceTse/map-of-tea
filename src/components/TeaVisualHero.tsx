import type { CSSProperties } from "react";
import type { TeaCategory } from "../types";
import { TEA_VISUALS } from "../data/teaVisuals";

interface TeaVisualHeroProps {
  category: TeaCategory;
  teaName: string;
  compact?: boolean;
}

/** 茶汤 + 干叶剪影的图鉴视觉，按茶类语义着色 */
export function TeaVisualHero({ category, teaName, compact = false }: TeaVisualHeroProps) {
  const visual = TEA_VISUALS[category];
  return (
    <figure
      className={`tea-visual-hero ${compact ? "is-compact" : ""}`}
      style={{
        "--liquor": visual.liquor,
        "--liquor-deep": visual.liquorDeep,
        "--leaf": visual.leaf,
        "--leaf-edge": visual.leafEdge,
        "--steam": visual.steam,
      } as CSSProperties}
      aria-label={`${teaName}·${visual.label}`}
    >
      <svg className="tea-visual-svg" viewBox="0 0 320 180" role="img" aria-hidden="true">
        <defs>
          <radialGradient id={`bowl-${category}`} cx="50%" cy="42%" r="55%">
            <stop offset="0%" stopColor={visual.liquor} />
            <stop offset="55%" stopColor={visual.liquorDeep} />
            <stop offset="100%" stopColor={visual.leafEdge} stopOpacity="0.85" />
          </radialGradient>
          <linearGradient id={`rim-${category}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(255,252,245,0.55)" />
            <stop offset="100%" stopColor="rgba(60,40,28,0.15)" />
          </linearGradient>
        </defs>
        {/* 茶汤碗面 */}
        <ellipse cx="160" cy="118" rx="118" ry="38" fill={`url(#bowl-${category})`} opacity="0.95" />
        <ellipse cx="160" cy="112" rx="108" ry="28" fill={visual.liquor} opacity="0.55" />
        <ellipse cx="160" cy="108" rx="96" ry="18" fill={visual.steam} />
        <ellipse cx="160" cy="100" rx="118" ry="8" fill={`url(#rim-${category})`} />
        {/* 干茶叶剪影 */}
        <g fill={visual.leaf} stroke={visual.leafEdge} strokeWidth="0.8" opacity="0.92">
          <path d="M72 58c18-22 42-28 58-14-8 18-28 32-48 38-8-6-12-14-10-24z" />
          <path d="M128 42c22-16 48-12 58 8-14 14-36 22-56 20-6-8-6-18-2-28z" />
          <path d="M198 48c20-18 46-16 56 6-12 16-34 26-54 24-8-6-8-18-2-30z" />
          <path d="M248 62c14-12 32-10 38 6-10 12-26 18-40 16-4-6-2-14 2-22z" opacity="0.75" />
        </g>
        <g stroke={visual.leafEdge} strokeWidth="0.6" fill="none" opacity="0.45">
          <path d="M88 52c10 8 22 16 34 22" />
          <path d="M148 46c8 6 18 12 28 14" />
          <path d="M218 52c8 6 16 12 24 14" />
        </g>
      </svg>
      <figcaption>
        <span>{visual.label}</span>
        <em>{category}</em>
      </figcaption>
    </figure>
  );
}
