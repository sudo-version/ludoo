import React, { memo, useId, useMemo } from 'react';
import {
  COLOR_META,
  COLORS,
  HOME_COLUMNS,
  MAIN_TRACK,
  QUANTUM_PORTAL_INDICES,
  STAR_INDICES,
  START_INDEX,
  YARD_SLOTS,
  getTokenCoords,
  getGlobalTrackIndex,
} from '../../shared/ludoEngine.js';

const START_BY_INDEX = Object.fromEntries(
  Object.entries(START_INDEX).map(([color, idx]) => [idx, color])
);
const STAR_SET = new Set(STAR_INDICES);
const PORTAL_SET = new Set(QUANTUM_PORTAL_INDICES);

// Directional arrow glyphs pointing along each player's home entry
const ENTRY_ARROWS = [
  { r: 14, c: 7, rotate: -90, color: COLOR_META.red.hex },
  { r: 7, c: 0, rotate: 0, color: COLOR_META.green.hex },
  { r: 0, c: 7, rotate: 90, color: COLOR_META.yellow.hex },
  { r: 7, c: 14, rotate: 180, color: COLOR_META.blue.hex },
];

// Start direction triangles inside each colored start cell
const START_ARROWS = {
  red: { r: 13, c: 6, rotate: -90 },
  green: { r: 6, c: 1, rotate: 0 },
  yellow: { r: 1, c: 8, rotate: 90 },
  blue: { r: 8, c: 13, rotate: 180 },
};

function StarGlyph({ cx, cy, color = '#64748b', size = 0.36 }) {
  const pts = [];
  const outer = size;
  const inner = size * 0.43;
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? outer : inner;
    pts.push(`${(cx + Math.cos(angle) * rad).toFixed(3)},${(cy + Math.sin(angle) * rad).toFixed(3)}`);
  }
  return (
    <polygon
      points={pts.join(' ')}
      fill="none"
      stroke={color}
      strokeWidth="0.068"
      strokeLinejoin="round"
    />
  );
}

function QuantumPortalGlyph({ cx, cy }) {
  return (
    <g className="quantum-portal-glyph" transform={`translate(${cx} ${cy})`}>
      <circle cx="0" cy="0" r="0.42" fill="#0f172a" />
      <circle cx="0" cy="0" r="0.39" fill="none" stroke="#22d3ee" strokeWidth="0.055" strokeDasharray="0.14 0.08" className="portal-spin-cw" />
      <circle cx="0" cy="0" r="0.28" fill="none" stroke="#c084fc" strokeWidth="0.05" strokeDasharray="0.12 0.07" className="portal-spin-ccw" />
      <circle cx="0" cy="0" r="0.16" fill="#38bdf8" opacity="0.88" />
      <circle cx="0" cy="0" r="0.075" fill="#ffffff" />
    </g>
  );
}

const PAWN_PALETTE = {
  red: { top: '#ff8a95', bright: '#ff4d5f', main: '#e11d30', mid: '#be1222', deep: '#7a0914', rim: '#ffb3ba' },
  green: { top: '#86efac', bright: '#2de06d', main: '#16a34a', mid: '#0e7c36', deep: '#054a1f', rim: '#bbf7d0' },
  yellow: { top: '#fef08a', bright: '#ffd83b', main: '#f2ae00', mid: '#cc8900', deep: '#7d5000', rim: '#fef9c3' },
  blue: { top: '#93c5fd', bright: '#4f9dff', main: '#2563eb', mid: '#1746b8', deep: '#0c286e', rim: '#bfdbfe' },
};

const TokenPawn = memo(function TokenPawn({ color, highlighted }) {
  const pal = PAWN_PALETTE[color] || PAWN_PALETTE.red;
  const reactId = useId();
  const uid = `pin-${color}-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      className="pawn-svg-3d"
      viewBox="-1.5 1.5 47 47"
      width="100%"
      height="100%"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(0,0,0,0.48)" />
          <stop offset="65%" stopColor="rgba(0,0,0,0.22)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
        <radialGradient id={`${uid}-body`} cx="35%" cy="22%" r="78%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.82" />
          <stop offset="16%" stopColor={pal.top} />
          <stop offset="34%" stopColor={pal.bright} />
          <stop offset="68%" stopColor={pal.main} />
          <stop offset="90%" stopColor={pal.mid} />
          <stop offset="100%" stopColor={pal.deep} />
        </radialGradient>
        <radialGradient id={`${uid}-core`} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor={pal.top} />
          <stop offset="30%" stopColor={pal.bright} />
          <stop offset="72%" stopColor={pal.main} />
          <stop offset="100%" stopColor={pal.deep} />
        </radialGradient>
        <linearGradient id={`${uid}-collar`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="60%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#cbd5e1" />
        </linearGradient>
      </defs>

      {/* Soft grounded contact shadow centered symmetrically under tip */}
      <ellipse cx="22" cy="45.8" rx="12" ry="2.6" fill={`url(#${uid}-shadow)`} />

      {/* Crisp porcelain-white grounded socket ring */}
      <ellipse
        cx="22"
        cy="44.2"
        rx="8.2"
        ry="2.6"
        fill={`url(#${uid}-collar)`}
        stroke={pal.deep}
        strokeWidth="1.2"
      />

      {/* Refined outer contour for razor-sharp pop on both white and colored squares */}
      <path
        d="M22 3.0 C11.4 3.0 5.6 10.6 5.6 18.9 C5.6 29.2 16 38.7 19.7 44.1 C20.7 45.6 23.3 45.6 24.3 44.1 C28 38.7 38.4 29.2 38.4 18.9 C38.4 10.6 32.6 3.0 22 3.0 Z"
        fill={highlighted ? '#fef08a' : pal.deep}
        opacity={highlighted ? '0.96' : '0.88'}
      />

      {/* Glossy inverted-teardrop Ludo King pin body with crisp white porcelain rim */}
      <path
        d="M22 4.3 C12.2 4.3 6.9 11.2 6.9 18.9 C6.9 28.5 16.9 37.9 20.5 43.5 C21.2 44.6 22.8 44.6 23.5 43.5 C27.1 37.9 37.1 28.5 37.1 18.9 C37.1 11.2 31.8 4.3 22 4.3 Z"
        fill={`url(#${uid}-body)`}
        stroke={highlighted ? '#fff8b3' : '#ffffff'}
        strokeWidth={highlighted ? '2.65' : '2.35'}
        strokeLinejoin="round"
      />

      {/* Delicate lower-right bounce rim light */}
      <path
        d="M28.6 29.0 C32.3 24.8 34.2 20.8 34.0 16.9"
        fill="none"
        stroke={pal.rim}
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.62"
      />

      {/* Subtle left-side 3D bevel curve */}
      <path
        d="M11.8 25.1 C9.9 22.0 9.3 18.8 9.8 15.7"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity="0.34"
      />

      {/* Classic glossy top-left acrylic specular crescent */}
      <ellipse
        cx="14.6"
        cy="11.2"
        rx="3.9"
        ry="1.85"
        fill="#ffffff"
        opacity="0.82"
        transform="rotate(-32 14.6 11.2)"
      />

      {/* Recessed white circular bezel ring */}
      <circle
        cx="22"
        cy="18.5"
        r="7.7"
        fill={`url(#${uid}-collar)`}
        stroke={pal.deep}
        strokeWidth="0.95"
      />
      {/* Faceted jewel center dome */}
      <circle
        cx="22"
        cy="18.5"
        r="4.55"
        fill={`url(#${uid}-core)`}
        stroke={pal.deep}
        strokeWidth="0.55"
      />
      {/* Crisp pinpoint glass glint inside jewel */}
      <ellipse
        cx="20.4"
        cy="16.9"
        rx="1.5"
        ry="1.05"
        fill="#ffffff"
        opacity="0.78"
        transform="rotate(-25 20.4 16.9)"
      />
    </svg>
  );
});

/**
 * Static SVG board artwork. Memoized so per-hop token animations never
 * re-diff the 52 track cells, yards, stars and portals.
 */
const BoardSurface = memo(function BoardSurface({ isQuantum, activeColor }) {
  return (
    <>
      <defs>
        <linearGradient id="lk-center-shine" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
          <stop offset="50%" stopColor="rgba(255,255,255,0)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.16)" />
        </linearGradient>
        <radialGradient id="lk-board-base" cx="50%" cy="42%" r="78%">
          <stop offset="0%" stopColor={isQuantum ? '#f8fbff' : '#ffffff'} />
          <stop offset="72%" stopColor={isQuantum ? '#eef6ff' : '#fbfcff'} />
          <stop offset="100%" stopColor={isQuantum ? '#dbeafe' : '#eef2f8'} />
        </radialGradient>
        <linearGradient id="lk-track-cell" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f1f5fa" />
        </linearGradient>
        <linearGradient id="lk-yard-card" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e9eff7" />
        </linearGradient>
        <linearGradient id="lk-yard-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="lk-socket" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="68%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#e2e8f0" />
        </radialGradient>
        <linearGradient id="lk-gold-ring" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff7cc" />
          <stop offset="45%" stopColor="#e8c56b" />
          <stop offset="100%" stopColor="#9a6b16" />
        </linearGradient>
        <linearGradient id="lk-quantum-ring" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="55%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
        <filter id="lk-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0.075" stdDeviation="0.065" floodColor="#0f172a" floodOpacity="0.28" />
        </filter>
        <filter id="lk-turn-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="0.1" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {COLORS.flatMap((color) => {
          const m = COLOR_META[color];
          return [
            <linearGradient key={`lk-yard-grad-${color}`} id={`lk-yard-${color}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={m.hex} />
              <stop offset="52%" stopColor={m.hex} />
              <stop offset="100%" stopColor={m.dark} />
            </linearGradient>,
            <linearGradient key={`lk-home-grad-${color}`} id={`lk-home-${color}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={m.hex} />
              <stop offset="100%" stopColor={m.dark} />
            </linearGradient>,
          ];
        })}
      </defs>

      {/* Porcelain base with a soft studio vignette */}
      <rect x="0" y="0" width="15" height="15" fill="url(#lk-board-base)" />

      {/* 4 Home Yards — glossy Ludo King style with embossed white cards & metallic sockets */}
      {COLORS.map((color) => {
        const meta = COLOR_META[color];
        const { r, c } = meta.yard;
        const slots = YARD_SLOTS[color];
        const isTurn = activeColor === color;
        return (
          <g key={color}>
            <rect x={c} y={r} width="6" height="6" fill={`url(#lk-yard-${color})`} />
            <rect x={c} y={r} width="6" height="2.2" fill="url(#lk-yard-sheen)" opacity="0.28" />
            <rect
              x={c + 0.035}
              y={r + 0.035}
              width="5.93"
              height="5.93"
              fill="none"
              stroke="rgba(0,0,0,0.22)"
              strokeWidth="0.05"
            />
            <rect
              x={c + 0.13}
              y={r + 0.13}
              width="5.74"
              height="5.74"
              fill="none"
              stroke="rgba(255,255,255,0.32)"
              strokeWidth="0.045"
            />
            {isTurn && (
              <rect
                x={c + 0.07}
                y={r + 0.07}
                width="5.86"
                height="5.86"
                fill="none"
                stroke="#fef08a"
                strokeWidth="0.14"
                filter="url(#lk-turn-glow)"
              />
            )}
            {/* Raised white inner card */}
            <g filter="url(#lk-soft-shadow)">
              <rect
                x={c + 0.93}
                y={r + 0.93}
                width="4.14"
                height="4.14"
                rx="0.55"
                fill="url(#lk-yard-card)"
                stroke={isTurn ? '#e8c56b' : meta.dark}
                strokeWidth="0.085"
              />
            </g>
            <rect
              x={c + 1.03}
              y={r + 1.03}
              width="3.94"
              height="3.94"
              rx="0.46"
              fill="none"
              stroke="rgba(255,255,255,0.95)"
              strokeWidth="0.04"
            />
            {/* Embossed watermark star in the middle of each yard */}
            <g opacity="0.17">
              <StarGlyph cx={c + 3} cy={r + 3} color={meta.hex} size={0.44} />
            </g>
            {slots.map(([sr, sc], sIdx) => (
              <g key={sIdx}>
                <circle cx={sc} cy={sr} r="0.75" fill="none" stroke="rgba(0,0,0,0.2)" strokeWidth="0.09" opacity="0.5" />
                <circle cx={sc} cy={sr} r="0.71" fill={meta.soft} stroke={meta.hex} strokeWidth="0.1" />
                <circle cx={sc} cy={sr} r="0.56" fill="url(#lk-socket)" stroke={meta.light} strokeWidth="0.05" />
                <circle cx={sc} cy={sr} r="0.42" fill={meta.light} opacity="0.5" />
                <ellipse cx={sc - 0.14} cy={sr - 0.16} rx="0.16" ry="0.1" fill="#ffffff" opacity="0.72" />
              </g>
            ))}
          </g>
        );
      })}

      {/* 52-cell Outer Main Track with crisp beveled tiles */}
      {MAIN_TRACK.map(([r, c], idx) => {
        const startColor = START_BY_INDEX[idx];
        const isStar = STAR_SET.has(idx);
        const isPortal = isQuantum && PORTAL_SET.has(idx);
        const fill = startColor
          ? `url(#lk-yard-${startColor})`
          : isQuantum
            ? '#f6faff'
            : 'url(#lk-track-cell)';
        return (
          <g key={idx}>
            <rect
              x={c}
              y={r}
              width="1"
              height="1"
              fill={fill}
              stroke={startColor ? 'rgba(255,255,255,0.85)' : isQuantum ? 'rgba(100,116,139,0.55)' : '#9fb0c6'}
              strokeWidth="0.052"
            />
            {!startColor && !isStar && !isPortal && (
              <rect
                x={c + 0.07}
                y={r + 0.07}
                width="0.86"
                height="0.86"
                rx="0.08"
                fill="none"
                stroke="rgba(255,255,255,0.9)"
                strokeWidth="0.035"
              />
            )}
            {startColor && (
              <g>
                <rect x={c + 0.07} y={r + 0.07} width="0.86" height="0.86" rx="0.12" fill="rgba(255,255,255,0.16)" />
                <circle cx={c + 0.5} cy={r + 0.5} r="0.35" fill="rgba(255,255,255,0.24)" />
                <g
                  transform={`translate(${c + 0.5} ${r + 0.5}) rotate(${START_ARROWS[startColor].rotate})`}
                >
                  <polygon
                    points="-0.17,-0.18 0.23,0 -0.17,0.18"
                    fill="#ffffff"
                    opacity="0.97"
                  />
                </g>
              </g>
            )}
            {isStar && (
              <g>
                <rect
                  x={c + 0.06}
                  y={r + 0.06}
                  width="0.88"
                  height="0.88"
                  rx="0.12"
                  fill={isQuantum ? '#e0f2fe' : '#eaf1f8'}
                  stroke={isQuantum ? '#7dd3fc' : '#cbd5e1'}
                  strokeWidth="0.032"
                />
                <StarGlyph cx={c + 0.5} cy={r + 0.5} color={isQuantum ? '#0284c7' : '#5b6b82'} size={0.35} />
              </g>
            )}
            {isPortal && <QuantumPortalGlyph cx={c + 0.5} cy={r + 0.5} />}
          </g>
        );
      })}

      {/* Glossy colored Home Columns */}
      {COLORS.map((color) => {
        const meta = COLOR_META[color];
        return HOME_COLUMNS[color].map(([r, c], i) => (
          <g key={`${color}-h-${i}`}>
            <rect
              x={c}
              y={r}
              width="1"
              height="1"
              fill={`url(#lk-home-${color})`}
              stroke="rgba(255,255,255,0.82)"
              strokeWidth="0.05"
            />
            <rect
              x={c + 0.08}
              y={r + 0.08}
              width="0.84"
              height="0.84"
              rx="0.09"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="0.03"
            />
            <rect x={c + 0.14} y={r + 0.14} width="0.72" height="0.17" rx="0.08" fill="rgba(255,255,255,0.14)" />
          </g>
        ));
      })}

      {/* Home Entry Arrows */}
      {ENTRY_ARROWS.map((arrow, i) => (
        <g
          key={i}
          transform={`translate(${arrow.c + 0.5} ${arrow.r + 0.5}) rotate(${arrow.rotate})`}
        >
          <polygon
            points="-0.24,-0.2 0.26,0 -0.24,0.2"
            fill={arrow.color}
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="0.035"
            strokeLinejoin="round"
          />
        </g>
      ))}

      {/* Center 3x3 Home — faceted triangles, specular shine & embossed star medallion */}
      <g>
        <rect x="6" y="6" width="3" height="3" fill="#ffffff" />
        <polygon points="6,9 9,9 7.5,7.5" fill={COLOR_META.red.hex} stroke="#ffffff" strokeWidth="0.065" strokeLinejoin="round" />
        <polygon points="6,6 6,9 7.5,7.5" fill={COLOR_META.green.hex} stroke="#ffffff" strokeWidth="0.065" strokeLinejoin="round" />
        <polygon points="6,6 9,6 7.5,7.5" fill={COLOR_META.yellow.hex} stroke="#ffffff" strokeWidth="0.065" strokeLinejoin="round" />
        <polygon points="9,6 9,9 7.5,7.5" fill={COLOR_META.blue.hex} stroke="#ffffff" strokeWidth="0.065" strokeLinejoin="round" />
        {/* facet highlights for a folded-glass feel */}
        <polygon points="6.32,8.35 7.18,7.5 7.5,7.5 7.5,8.68" fill="#ffffff" opacity="0.16" />
        <polygon points="6.32,6.65 7.18,7.5 7.5,7.5 7.5,6.32" fill="#ffffff" opacity="0.13" />
        <polygon points="7.82,6.32 7.5,7.5 7.5,6.32 8.68,6.32" fill="#ffffff" opacity="0.16" />
        <polygon points="8.68,6.32 7.82,7.5 7.5,7.5 8.68,7.5" fill="#000000" opacity="0.08" />
        <polygon points="8.68,8.32 7.82,7.5 7.5,7.5 8.68,7.5" fill="#ffffff" opacity="0.1" />
        <rect x="6" y="6" width="3" height="3" fill="url(#lk-center-shine)" pointerEvents="none" />
        <rect
          x="6"
          y="6"
          width="3"
          height="3"
          fill="none"
          stroke={isQuantum ? '#22d3ee' : '#cbd5e1'}
          strokeWidth="0.06"
        />

        {isQuantum ? (
          <g>
            <circle cx="7.5" cy="7.5" r="0.62" fill="#0f172a" opacity="0.55" />
            <circle cx="7.5" cy="7.5" r="0.58" fill="#0b1226" stroke="url(#lk-quantum-ring)" strokeWidth="0.09" />
            <circle
              cx="7.5"
              cy="7.5"
              r="0.45"
              fill="none"
              stroke="#22d3ee"
              strokeWidth="0.05"
              strokeDasharray="0.16 0.09"
              className="portal-spin-cw"
            />
            <circle
              cx="7.5"
              cy="7.5"
              r="0.31"
              fill="none"
              stroke="#c084fc"
              strokeWidth="0.045"
              strokeDasharray="0.12 0.08"
              className="portal-spin-ccw"
            />
            <circle cx="7.5" cy="7.5" r="0.17" fill="#38bdf8" />
            <circle cx="7.43" cy="7.41" r="0.075" fill="#ffffff" opacity="0.92" />
          </g>
        ) : (
          <g>
            <circle cx="7.5" cy="7.5" r="0.64" fill="rgba(0,0,0,0.18)" />
            <circle cx="7.5" cy="7.5" r="0.6" fill="#0b2e2b" />
            <circle cx="7.5" cy="7.5" r="0.55" fill="url(#lk-gold-ring)" />
            <circle cx="7.5" cy="7.5" r="0.43" fill="#0b2e2b" stroke="#b89135" strokeWidth="0.045" />
            <StarGlyph cx={7.5} cy={7.5} color="#f5db8c" size={0.3} />
            <circle cx="7.5" cy="7.5" r="0.065" fill="#fde68a" />
            <ellipse cx="7.34" cy="7.33" rx="0.1" ry="0.06" fill="#ffffff" opacity="0.55" transform="rotate(-30 7.34 7.33)" />
          </g>
        )}
      </g>

      {/* Crisp double outer rim */}
      <rect
        x="0.03"
        y="0.03"
        width="14.94"
        height="14.94"
        fill="none"
        stroke={isQuantum ? '#0ea5e9' : '#243244'}
        strokeWidth="0.075"
      />
      <rect
        x="0.13"
        y="0.13"
        width="14.74"
        height="14.74"
        rx="0.16"
        fill="none"
        stroke={isQuantum ? 'rgba(103,232,249,0.55)' : 'rgba(232,197,107,0.5)'}
        strokeWidth="0.035"
      />
    </>
  );
});

// Symmetric cell-centered offsets when multiple tokens share a square
function getStackOffset(indexInStack, stackSize) {
  if (stackSize <= 1) return { dx: 0, dy: 0, scale: 1 };
  if (stackSize === 2) {
    return {
      dx: indexInStack === 0 ? -0.2 : 0.2,
      dy: 0,
      scale: 0.68,
    };
  }
  if (stackSize === 3) {
    const offsets = [
      [-0.2, -0.15],
      [0.2, -0.15],
      [0, 0.19],
    ];
    const [dx, dy] = offsets[indexInStack] || [0, 0];
    return { dx, dy, scale: 0.58 };
  }
  const offsets = [
    [-0.2, -0.19],
    [0.2, -0.19],
    [-0.2, 0.19],
    [0.2, 0.19],
  ];
  const [dx, dy] = offsets[indexInStack % 4];
  return { dx, dy, scale: 0.52 };
}

export function LudoBoard({
  gameState,
  canHumanMove,
  onTokenClick,
  overrideCoords = {}, // { "red-0": [row, col] }
  hoppingTokenId = null,
  capturingTokenIds = [],
  banner = null,
  hintedTokenId = null,
  landedTokenId = null,
}) {
  const isQuantum = gameState?.options?.mode === 'quantum';
  const currentPlayer = gameState?.players?.[gameState.turnIndex];
  const activeColor = gameState?.phase === 'playing' ? currentPlayer?.color || null : null;
  const selectableSet = useMemo(() => {
    if (!canHumanMove || !gameState || gameState.subPhase !== 'move' || !currentPlayer) {
      return new Set();
    }
    return new Set(
      gameState.validTokenIndices.map((idx) => `${currentPlayer.color}-${idx}`)
    );
  }, [canHumanMove, gameState, currentPlayer]);

  // Build render list with exact dead-center square coordinates and bounded cell stacking
  const renderedTokens = useMemo(() => {
    if (!gameState) return [];
    const list = [];
    const groups = new Map();

    for (const player of gameState.players) {
      for (const token of player.tokens) {
        const override = overrideCoords[token.id];
        let coordKey = '';
        if (override) {
          coordKey = `anim-${token.id}`;
        } else if (token.pos === -1) {
          coordKey = `yard-${token.id}`;
        } else if (token.pos === 56) {
          coordKey = `home-${token.id}`;
        } else if (token.pos >= 51) {
          coordKey = `hcol-${token.color}-${token.pos}`;
        } else {
          coordKey = `trk-${getGlobalTrackIndex(token.color, token.pos)}`;
        }
        const arr = groups.get(coordKey) || [];
        arr.push({ token, player, override });
        groups.set(coordKey, arr);
      }
    }

    for (const [key, items] of groups.entries()) {
      const isTrackOrHomeCol = key.startsWith('trk-') || key.startsWith('hcol-');
      const colorCounts = new Map();
      if (isTrackOrHomeCol) {
        for (const item of items) {
          colorCounts.set(item.token.color, (colorCounts.get(item.token.color) || 0) + 1);
        }
      }

      // If more than 4 tokens crowd a single cell, collapse per color (max 4 pins)
      let displayItems = items;
      let collapsedByColor = false;
      if (isTrackOrHomeCol && items.length > 4) {
        collapsedByColor = true;
        const byColor = new Map();
        for (const item of items) {
          const prev = byColor.get(item.token.color);
          if (!prev) {
            byColor.set(item.token.color, item);
          } else if (!selectableSet.has(prev.token.id) && selectableSet.has(item.token.id)) {
            byColor.set(item.token.color, item);
          }
        }
        displayItems = Array.from(byColor.values());
      }

      // Put selectable tokens at the end so they render on top and receive clicks cleanly
      const sorted = [...displayItems].sort((a, b) => {
        const sa = selectableSet.has(a.token.id) ? 1 : 0;
        const sb = selectableSet.has(b.token.id) ? 1 : 0;
        return sa - sb;
      });

      sorted.forEach((item, idx) => {
        const { token, player, override } = item;
        const baseCoords = override || getTokenCoords(token.color, token.index, token.pos);
        const { dx, dy, scale } = override
          ? { dx: 0, dy: 0, scale: 1.04 }
          : getStackOffset(idx, sorted.length);
        const groupCount = colorCounts.get(token.color) || 1;
        const isLastOfColor = !collapsedByColor
          ? sorted.slice(idx + 1).every((other) => other.token.color !== token.color)
          : true;
        const showStackBadge =
          isTrackOrHomeCol &&
          groupCount >= 2 &&
          isLastOfColor &&
          (collapsedByColor || gameState.options.safeStacks);

        // Exact dead-center coords on every single square [r + 0.5, c + 0.5] and yard socket!
        const finalScale =
          token.pos === -1 && !override
            ? 1.18
            : token.pos === 56 && !override
              ? 0.62
              : scale;

        const isSelectable = selectableSet.has(token.id);
        list.push({
          id: token.id,
          color: token.color,
          index: token.index,
          pos: token.pos,
          playerName: player.name,
          row: baseCoords[0] + dy,
          col: baseCoords[1] + dx,
          scale: finalScale,
          selectable: isSelectable,
          hinted: Boolean(isSelectable && hintedTokenId === token.id),
          landed: landedTokenId === token.id && !override,
          shielded: Boolean(isQuantum && token.shielded && token.pos >= 0 && token.pos <= 50),
          stackBadge: showStackBadge ? groupCount : 0,
        });
      });
    }

    return list;
  }, [gameState, overrideCoords, selectableSet, isQuantum, hintedTokenId, landedTokenId]);

  return (
    <div className={`board-outer-frame ${isQuantum ? 'quantum-board' : ''}`}>
      <div className="board-inner-wrap">
        <svg
          className="board-svg"
          viewBox="0 0 15 15"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={isQuantum ? 'Quantum Ludoo game board' : 'Ludoo game board'}
        >
          <BoardSurface isQuantum={isQuantum} activeColor={activeColor} />
        </svg>

        {/* Interactive Tokens Layer */}
        <div className="tokens-layer">
          {renderedTokens.map((t) => {
            const isHopping = hoppingTokenId === t.id;
            const isCapturing = capturingTokenIds.includes(t.id);
            return (
              <div
                key={t.id}
                className={`ludo-token ${t.selectable ? 'selectable' : ''} ${t.hinted ? 'hinted' : ''} ${t.landed ? 'just-landed' : ''} ${isHopping ? 'hopping' : ''} ${isCapturing ? 'capturing' : ''} ${t.shielded ? 'shielded' : ''}`}
                style={{
                  '--col': t.col,
                  '--row': t.row,
                }}
                onClick={t.selectable ? () => onTokenClick(t.index) : undefined}
                role={t.selectable ? 'button' : undefined}
                tabIndex={t.selectable ? 0 : undefined}
                onKeyDown={
                  t.selectable
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onTokenClick(t.index);
                        }
                      }
                    : undefined
                }
                aria-label={`${t.playerName} ${t.color} token ${t.index + 1}${t.shielded ? ' (Phase Shielded)' : ''}${t.selectable ? ' — click to move' : ''}${t.hinted ? ' (Suggested move)' : ''}`}
              >
                <div className="token-inner" style={{ '--tok-scale': t.scale }}>
                  {t.shielded && <span className="token-shield-ring" aria-hidden="true" />}
                  {t.selectable && <span className="token-halo" />}
                  <TokenPawn color={t.color} highlighted={t.selectable} />
                  {t.hinted && (
                    <span className="token-hint-badge" aria-hidden="true">
                      ✦
                    </span>
                  )}
                  {t.stackBadge > 1 && (
                    <span className="token-count-badge" title={`${t.stackBadge} stacked tokens`}>
                      ×{t.stackBadge}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Dynamic Event Banner (Capture, Warp, Shield, Triple 6, Home, etc.) */}
        {banner && (
          <div key={banner.id} className="event-banner">
            {banner.text}
          </div>
        )}
      </div>
    </div>
  );
}
