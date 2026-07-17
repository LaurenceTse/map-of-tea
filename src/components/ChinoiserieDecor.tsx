/** 竖屏画框内的克制 Chinoiserie：云气 + 回纹，铺在地图纸面层 */
export function ChinoiserieDecor() {
  return (
    <svg className="chinoiserie-decor" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="chinoiserie-lattice" width="36" height="36" patternUnits="userSpaceOnUse">
          <path d="M0 18 H36 M18 0 V36" stroke="currentColor" strokeWidth="0.55" opacity="0.55" />
          <path d="M9 9 H27 V27 H9 Z" fill="none" stroke="currentColor" strokeWidth="0.4" opacity="0.28" />
          <circle cx="18" cy="18" r="1.35" fill="currentColor" opacity="0.35" />
        </pattern>
        <pattern id="chinoiserie-cloud" width="130" height="78" patternUnits="userSpaceOnUse">
          <path
            d="M10 52 C22 40 38 38 52 46 C62 30 84 30 96 44 C112 40 126 46 128 58 C104 62 66 64 34 60 C20 58 12 56 10 52Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.85"
            opacity="0.7"
          />
          <path
            d="M22 24 C32 16 46 16 54 24 M70 20 C78 14 90 15 98 22"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.65"
            opacity="0.4"
          />
        </pattern>
        <linearGradient id="chinoiserie-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="55%" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0.95" />
        </linearGradient>
        <mask id="chinoiserie-mask">
          <rect width="390" height="844" fill="url(#chinoiserie-fade)" />
        </mask>
      </defs>

      <g mask="url(#chinoiserie-mask)">
        <rect width="390" height="844" fill="url(#chinoiserie-lattice)" />
        <rect width="390" height="844" fill="url(#chinoiserie-cloud)" opacity="0.85" />
      </g>
    </svg>
  );
}
