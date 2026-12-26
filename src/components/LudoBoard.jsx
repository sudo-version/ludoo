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
          <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
          <stop offset="50%" stopColor="rgba(255,255,255,0)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.14)" />
        </linearGradient>
      </defs>

      {/* Crisp bright porcelain base (subtle cool tint in Quantum mode) */}
      <rect x="0" y="0" width="15" height="15" fill={isQuantum ? '#f4f9ff' : '#ffffff'} />

      {/* 4 Home Yards (classic 6x6 proportions with bold Ludo King border) */}
      {COLORS.map((color) => {
        const meta = COLOR_META[color];
        const { r, c } = meta.yard;
        const slots = YARD_SLOTS[color];
        const isTurn = activeColor === color;
        return (
          <g key={color}>
            <rect x={c} y={r} width="6" height="6" fill={meta.hex} />
            <rect
              x={c + 0.03}
              y={r + 0.03}
              width="5.94"
              height="5.94"
              fill="none"
              stroke={isTurn ? '#fef08a' : meta.dark}
              strokeWidth={isTurn ? '0.13' : '0.06'}
            />
            <rect
              x={c + 0.14}
              y={r + 0.14}
              width="5.72"
              height="5.72"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="0.045"
            />
            <rect
              x={c + 0.94}
              y={r + 0.94}
              width="4.12"
              height="4.12"
              rx="0.5"
              fill="#ffffff"
              stroke={meta.dark}
              strokeWidth="0.075"
            />
            {slots.map(([sr, sc], sIdx) => (
              <g key={sIdx}>
                <circle cx={sc} cy={sr} r="0.69" fill={meta.soft} stroke={meta.hex} strokeWidth="0.095" />
                <circle cx={sc} cy={sr} r="0.53" fill="#ffffff" stroke={meta.light} strokeWidth="0.045" />
                <circle cx={sc} cy={sr} r="0.41" fill={meta.light} opacity="0.42" />
              </g>
            ))}
          </g>
        );
      })}

      {/* 52-cell Outer Main Track */}
      {MAIN_TRACK.map(([r, c], idx) => {
        const startColor = START_BY_INDEX[idx];
        const isStar = STAR_SET.has(idx);
        const isPortal = isQuantum && PORTAL_SET.has(idx);
        const fill = startColor ? COLOR_META[startColor].hex : isQuantum ? '#f4f9ff' : '#ffffff';
        return (
          <g key={idx}>
            <rect
              x={c}
              y={r}
              width="1"
              height="1"
              fill={fill}
              stroke={startColor ? '#e2e8f0' : isQuantum ? '#64748b' : '#94a3b8'}
              strokeWidth="0.048"
            />
            {startColor && (
              <g>
                <circle cx={c + 0.5} cy={r + 0.5} r="0.35" fill="rgba(255,255,255,0.24)" />
                <g
                  transform={`translate(${c + 0.5} ${r + 0.5}) rotate(${START_ARROWS[startColor].rotate})`}
                >
                  <polygon
                    points="-0.17,-0.18 0.23,0 -0.17,0.18"
                    fill="#ffffff"
                    opacity="0.96"
                  />
                </g>
              </g>
            )}
            {isStar && (
              <g>
                <rect
                  x={c + 0.055}
                  y={r + 0.055}
                  width="0.89"
                  height="0.89"
                  rx="0.12"
                  fill={isQuantum ? '#e0f2fe' : '#f1f5f9'}
                />
                <StarGlyph cx={c + 0.5} cy={r + 0.5} color={isQuantum ? '#0284c7' : '#64748b'} size={0.36} />
              </g>
            )}
            {isPortal && <QuantumPortalGlyph cx={c + 0.5} cy={r + 0.5} />}
          </g>
        );
      })}

      {/* Colored Home Columns */}
      {COLORS.map((color) => {
        const meta = COLOR_META[color];
        return HOME_COLUMNS[color].map(([r, c], i) => (
          <rect
            key={`${color}-h-${i}`}
            x={c}
            y={r}
            width="1"
            height="1"
            fill={meta.hex}
            stroke="#e2e8f0"
            strokeWidth="0.045"
          />
        ));
      })}

      {/* Home Entry Arrows */}
      {ENTRY_ARROWS.map((arrow, i) => (
        <g
          key={i}
          transform={`translate(${arrow.c + 0.5} ${arrow.r + 0.5}) rotate(${arrow.rotate})`}
        >
          <polygon points="-0.22,-0.19 0.24,0 -0.22,0.19" fill={arrow.color} />
        </g>
      ))}

      {/* Center 3x3 Home Triangles */}
      <g>
        <polygon points="6,9 9,9 7.5,7.5" fill={COLOR_META.red.hex} stroke="#ffffff" strokeWidth="0.06" />
        <polygon points="6,6 6,9 7.5,7.5" fill={COLOR_META.green.hex} stroke="#ffffff" strokeWidth="0.06" />
        <polygon points="6,6 9,6 7.5,7.5" fill={COLOR_META.yellow.hex} stroke="#ffffff" strokeWidth="0.06" />
        <polygon points="9,6 9,9 7.5,7.5" fill={COLOR_META.blue.hex} stroke="#ffffff" strokeWidth="0.06" />
        <rect x="6" y="6" width="3" height="3" fill="url(#lk-center-shine)" pointerEvents="none" />
        <rect x="6" y="6" width="3" height="3" fill="none" stroke={isQuantum ? '#22d3ee' : '#64748b'} strokeWidth="0.065" />
        {/* Center Medallion (glowing Quantum core in Quantum mode) */}
        <circle
          cx="7.5"
          cy="7.5"
          r="0.48"
          fill={isQuantum ? '#0f172a' : '#ffffff'}
          stroke={isQuantum ? '#22d3ee' : '#d4af37'}
          strokeWidth="0.09"
        />
        <circle cx="7.5" cy="7.5" r="0.26" fill={isQuantum ? '#c084fc' : '#eab308'} />
        <circle cx="7.41" cy="7.41" r="0.08" fill="#ffffff" opacity="0.82" />
      </g>

      {/* Subtle crisp outer board rim */}
      <rect
        x="0.025"
        y="0.025"
        width="14.95"
        height="14.95"
        fill="none"
        stroke={isQuantum ? '#06b6d4' : '#334155'}
        strokeWidth="0.055"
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
          shielded: Boolean(isQuantum && token.shielded && token.pos >= 0 && token.pos <= 50),
          stackBadge: showStackBadge ? groupCount : 0,
        });
      });
    }

    return list;
  }, [gameState, overrideCoords, selectableSet, isQuantum, hintedTokenId]);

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
                className={`ludo-token ${t.selectable ? 'selectable' : ''} ${t.hinted ? 'hinted' : ''} ${isHopping ? 'hopping' : ''} ${isCapturing ? 'capturing' : ''} ${t.shielded ? 'shielded' : ''}`}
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
