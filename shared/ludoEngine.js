export const COLORS = ['red', 'green', 'yellow', 'blue'];

export const COLOR_META = {
  red: {
    id: 'red',
    label: 'Red',
    hex: '#e53946',
    dark: '#b4232e',
    light: '#ffd6da',
    soft: '#fff1f2',
    startIndex: 0,
    yard: { r: 9, c: 0 },
  },
  green: {
    id: 'green',
    label: 'Green',
    hex: '#16a34a',
    dark: '#117436',
    light: '#c7f5d9',
    soft: '#f0fdf4',
    startIndex: 13,
    yard: { r: 0, c: 0 },
  },
  yellow: {
    id: 'yellow',
    label: 'Yellow',
    hex: '#eab308',
    dark: '#a16207',
    light: '#fef08a',
    soft: '#fefce8',
    startIndex: 26,
    yard: { r: 0, c: 9 },
  },
  blue: {
    id: 'blue',
    label: 'Blue',
    hex: '#2563eb',
    dark: '#1d4ed8',
    light: '#bfdbfe',
    soft: '#eff6ff',
    startIndex: 39,
    yard: { r: 9, c: 9 },
  },
};

export const ACTIVE_COLORS_BY_COUNT = {
  2: ['red', 'yellow'],
  3: ['red', 'green', 'yellow'],
  4: ['red', 'green', 'yellow', 'blue'],
};

export const START_INDEX = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

export const STAR_INDICES = [8, 21, 34, 47];
export const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const HOME_ENTRY_INDICES = {
  red: 50,
  green: 11,
  yellow: 24,
  blue: 37,
};

export const MAX_POS = 56; // -1 = yard, 0..50 = main track, 51..55 = home stretch, 56 = finished home

// Standard 52-cell clockwise outer track (row, col) in 0..14 grid
export const MAIN_TRACK = [
  // Red arm going UP (col 6)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left arm bottom going LEFT (row 8)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // Left edge going UP
  [7, 0], [6, 0],
  // Left arm top going RIGHT (row 6)
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Top arm left going UP (col 6)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // Top edge going RIGHT
  [0, 7], [0, 8],
  // Top arm right going DOWN (col 8)
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right arm top going RIGHT (row 6)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // Right edge going DOWN
  [7, 14], [8, 14],
  // Right arm bottom going LEFT (row 8)
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Bottom arm right going DOWN (col 8)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // Bottom edge going LEFT
  [14, 7], [14, 6],
];

// 5-cell colored home stretch leading into center triangle (pos 51..55)
export const HOME_COLUMNS = {
  red: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  green: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  yellow: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  blue: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};

// Visual center coordinates [row, col] in continuous 0..15 grid space for tokens in Yard
export const YARD_SLOTS = {
  red: [[11.05, 2.05], [11.05, 3.95], [12.95, 2.05], [12.95, 3.95]],
  green: [[2.05, 2.05], [2.05, 3.95], [3.95, 2.05], [3.95, 3.95]],
  yellow: [[2.05, 11.05], [2.05, 12.95], [3.95, 11.05], [3.95, 12.95]],
  blue: [[11.05, 11.05], [11.05, 12.95], [12.95, 11.05], [12.95, 12.95]],
};

// Visual center coordinates [row, col] inside each color's center triangle (pos 56)
export const HOME_FINISH_SLOTS = {
  red: [[8.52, 6.72], [8.52, 7.24], [8.52, 7.76], [8.52, 8.28]],
  green: [[6.72, 6.48], [7.24, 6.48], [7.76, 6.48], [8.28, 6.48]],
  yellow: [[6.48, 6.72], [6.48, 7.24], [6.48, 7.76], [6.48, 8.28]],
  blue: [[6.72, 8.52], [7.24, 8.52], [7.76, 8.52], [8.28, 8.52]],
};

export function getGlobalTrackIndex(color, pos) {
  if (pos < 0 || pos > 50) return -1;
  return (START_INDEX[color] + pos) % 52;
}

export function isSafeTrackIndex(trackIndex) {
  return SAFE_INDICES.has(trackIndex);
}

/**
 * Returns [rowCenter, colCenter] in continuous 0..15 grid space.
 */
export function getTokenCoords(color, tokenIndex, pos) {
  if (pos === -1) {
    return YARD_SLOTS[color][tokenIndex];
  }
  if (pos >= 0 && pos <= 50) {
    const [r, c] = MAIN_TRACK[getGlobalTrackIndex(color, pos)];
    return [r + 0.5, c + 0.5];
  }
  if (pos >= 51 && pos <= 55) {
    const [r, c] = HOME_COLUMNS[color][pos - 51];
    return [r + 0.5, c + 0.5];
  }
  return HOME_FINISH_SLOTS[color][tokenIndex];
}

/**
 * Returns step-by-step path coordinates from current pos to target pos (exclusive of start, inclusive of target).
 */
export function getMovePathCoords(color, tokenIndex, fromPos, toPos) {
  if (fromPos === -1 && toPos === 0) {
    return [getTokenCoords(color, tokenIndex, 0)];
  }
  const path = [];
  for (let p = fromPos + 1; p <= toPos; p += 1) {
    path.push(getTokenCoords(color, tokenIndex, p));
  }
  return path;
}

export const QUANTUM_PORTAL_INDICES = [4, 17, 30, 43];
export const QUANTUM_PORTAL_SET = new Set(QUANTUM_PORTAL_INDICES);
export const QUANTUM_WARP_JUMP = 13;
export const VALID_MODES = ['classic', 'quick', 'quantum'];

export function isQuantumPortalIndex(trackIndex) {
  return QUANTUM_PORTAL_SET.has(trackIndex);
}

export function getTokensNeededToWin(mode) {
  if (mode === 'quick') return 2;
  if (mode === 'quantum') return 3;
  return 4;
}

/**
 * Creates a fresh Ludo game state.
 * players: [{ id, name, color, isBot, difficulty }]
 * options: { mode: 'classic' | 'quick' | 'quantum', safeStacks: true, turnTimer: 20, autoMoveSingle: true }
 */
export function createGameState({ players, options = {} }) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'classic';
  const safeStacks = options.safeStacks !== false;
  const turnTimer = Number.isFinite(options.turnTimer) ? options.turnTimer : 0;
  const autoMoveSingle = options.autoMoveSingle !== false;
  const tokensToWin = getTokensNeededToWin(mode);

  const orderedPlayers = [...players].sort(
    (a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color)
  );

  const initialTokens = (color) =>
    [0, 1, 2, 3].map((i) => ({
      id: `${color}-${i}`,
      index: i,
      color,
      // In Quick Mode, token 0 starts on the start square for faster action
      pos: mode === 'quick' && i === 0 ? 0 : -1,
      shielded: false,
    }));

  const normalizedPlayers = orderedPlayers.map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    isBot: Boolean(p.isBot),
    difficulty: p.difficulty || 'medium',
    tokens: initialTokens(p.color),
    finished: false,
    rank: null,
    stats: {
      rolls: 0,
      sixes: 0,
      captures: 0,
      lost: 0,
      home: 0,
    },
  }));

  return {
    phase: 'playing', // 'playing' | 'finished'
    turnIndex: 0,
    subPhase: 'roll', // 'roll' | 'move'
    dice: null,
    lastDice: null,
    consecutiveSixes: 0,
    validTokenIndices: [],
    bonusTurnPending: false,
    rankings: [], // ordered array of colors
    turnNumber: 1,
    lastEvent: null,
    players: normalizedPlayers,
    options: {
      mode,
      tokensToWin,
      safeStacks,
      turnTimer,
      autoMoveSingle,
    },
  };
}

export function getCurrentPlayer(state) {
  return state.players[state.turnIndex];
}

export function getPlayerByColor(state, color) {
  return state.players.find((p) => p.color === color);
}

export function getFinishedTokenCount(player) {
  return player.tokens.filter((t) => t.pos === MAX_POS).length;
}

export function canTokenMove(token, dice, mode = 'classic') {
  if (!dice || dice < 1 || dice > 6) return false;
  if (token.pos === MAX_POS) return false;
  if (token.pos === -1) return mode === 'quantum' ? dice === 1 || dice === 6 : dice === 6;
  return token.pos + dice <= MAX_POS;
}

export function getValidTokenIndices(state, color, dice) {
  const player = getPlayerByColor(state, color);
  if (!player || player.finished) return [];
  const mode = state?.options?.mode || 'classic';
  return player.tokens
    .filter((t) => canTokenMove(t, dice, mode))
    .map((t) => t.index);
}

function cloneState(state) {
  return {
    ...state,
    rankings: [...state.rankings],
    validTokenIndices: [...state.validTokenIndices],
    options: { ...state.options },
    players: state.players.map((p) => ({
      ...p,
      tokens: p.tokens.map((t) => ({ ...t })),
      stats: { ...p.stats },
    })),
  };
}

/**
 * Ends the game and assigns remaining ranks by closeness to finishing
 * (most tokens home first, then fewest remaining pips).
 */
function rankRemainingPlayers(state) {
  const remaining = state.players.filter((p) => !p.finished);
  const progress = (p) => {
    const home = getFinishedTokenCount(p);
    const pips = p.tokens.reduce((sum, t) => sum + (t.pos === -1 ? 62 : MAX_POS - t.pos), 0);
    return { home, pips };
  };
  remaining.sort((a, b) => {
    const pa = progress(a);
    const pb = progress(b);
    if (pa.home !== pb.home) return pb.home - pa.home;
    if (pa.pips !== pb.pips) return pa.pips - pb.pips;
    return state.players.indexOf(a) - state.players.indexOf(b);
  });
  for (const p of remaining) {
    p.finished = true;
    p.rank = state.rankings.length + 1;
    state.rankings.push(p.color);
  }
  state.phase = 'finished';
  state.subPhase = 'done';
  state.validTokenIndices = [];
  state.bonusTurnPending = false;
}

export function advanceTurn(state) {
  const next = state;
  const activePlayers = next.players.filter((p) => !p.finished);
  if (activePlayers.length <= 1) {
    rankRemainingPlayers(next);
    return next;
  }

  let idx = next.turnIndex;
  for (let i = 0; i < next.players.length; i += 1) {
    idx = (idx + 1) % next.players.length;
    if (!next.players[idx].finished) {
      next.turnIndex = idx;
      break;
    }
  }
  next.subPhase = 'roll';
  next.dice = null;
  next.consecutiveSixes = 0;
  next.validTokenIndices = [];
  next.bonusTurnPending = false;
  next.turnNumber += 1;
  return next;
}

/**
 * Applies a dice roll (1..6) for the current player.
 * Returns { state, events, autoPass }
 */
export function applyDiceRoll(rawState, diceValue) {
  if (rawState.phase !== 'playing' || rawState.subPhase !== 'roll') {
    return { state: rawState, events: [], error: 'Not waiting for a dice roll.' };
  }
  const dice = Number(diceValue);
  if (!Number.isInteger(dice) || dice < 1 || dice > 6) {
    return { state: rawState, events: [], error: 'Invalid dice value.' };
  }

  const state = cloneState(rawState);
  const player = getCurrentPlayer(state);
  const events = [];

  player.stats.rolls += 1;
  state.dice = dice;
  state.lastDice = dice;

  if (dice === 6) {
    player.stats.sixes += 1;
    state.consecutiveSixes += 1;
  } else {
    state.consecutiveSixes = 0;
  }

  events.push({ type: 'roll', color: player.color, dice });

  // Triple-six forfeit rule (classic Ludo King)
  if (state.consecutiveSixes >= 3) {
    events.push({ type: 'triple_six', color: player.color });
    state.lastEvent = { type: 'triple_six', color: player.color, ts: Date.now() };
    advanceTurn(state);
    return { state, events, autoPass: true, reason: 'triple_six' };
  }

  const valid = getValidTokenIndices(state, player.color, dice);
  state.validTokenIndices = valid;

  if (valid.length === 0) {
    events.push({ type: 'no_moves', color: player.color, dice });
    state.lastEvent = { type: 'no_moves', color: player.color, dice, ts: Date.now() };
    // Even if rolled a 6, if zero tokens can move (e.g. all remaining are near finish needing < 6), forfeit turn
    advanceTurn(state);
    return { state, events, autoPass: true, reason: 'no_moves' };
  }

  state.subPhase = 'move';
  state.lastEvent = { type: 'rolled', color: player.color, dice, ts: Date.now() };
  return { state, events, autoPass: false };
}

/**
 * Checks if two opponent tokens on a square are protected by a safe stack.
 */
function getOccupantsByTrackIndex(state, trackIndex) {
  const result = [];
  for (const p of state.players) {
    for (const t of p.tokens) {
      if (t.pos >= 0 && t.pos <= 50 && getGlobalTrackIndex(p.color, t.pos) === trackIndex) {
        result.push({ player: p, token: t });
      }
    }
  }
  return result;
}

/**
 * Applies a token move for the current player.
 * Returns { state, events, error }
 */
export function applyTokenMove(rawState, tokenIndex) {
  if (!rawState || rawState.phase !== 'playing' || rawState.subPhase !== 'move') {
    return { state: rawState, events: [], error: 'Not waiting for a token move.' };
  }
  if (!Number.isInteger(tokenIndex) || tokenIndex < 0 || tokenIndex > 3 || !rawState.validTokenIndices.includes(tokenIndex)) {
    return { state: rawState, events: [], error: 'Invalid token move.' };
  }

  const state = cloneState(rawState);
  const player = getCurrentPlayer(state);
  const token = player.tokens[tokenIndex];
  const dice = state.dice;
  const fromPos = token.pos;
  const isQuantum = state.options.mode === 'quantum';
  let toPos = fromPos === -1 ? 0 : fromPos + dice;
  const events = [];

  token.pos = toPos;

  const isExit = fromPos === -1 && toPos === 0;
  const isHome = toPos === MAX_POS;
  let captured = [];
  let landedOnSafeStar = false;
  let quantumWarped = false;

  events.push({
    type: 'move',
    color: player.color,
    tokenIndex,
    fromPos,
    toPos,
    dice,
    isExit,
    isHome,
    path: getMovePathCoords(player.color, tokenIndex, fromPos, toPos),
  });

  if (isQuantum && toPos >= 0 && toPos <= 50) {
    const landIdx = getGlobalTrackIndex(player.color, toPos);
    if (isQuantumPortalIndex(landIdx) && toPos + QUANTUM_WARP_JUMP <= 50) {
      const warpFromPos = toPos;
      const warpToPos = toPos + QUANTUM_WARP_JUMP;
      const warpToIdx = getGlobalTrackIndex(player.color, warpToPos);
      token.pos = warpToPos;
      toPos = warpToPos;
      token.shielded = true;
      quantumWarped = true;
      events.push({
        type: 'quantum_warp',
        color: player.color,
        tokenIndex,
        fromPos: warpFromPos,
        toPos: warpToPos,
        fromIdx: landIdx,
        toIdx: warpToIdx,
        toCoords: getTokenCoords(player.color, tokenIndex, warpToPos),
      });
    }
  }

  if (toPos >= 0 && toPos <= 50) {
    const trackIdx = getGlobalTrackIndex(player.color, toPos);
    const safeCell = isSafeTrackIndex(trackIdx);
    if (safeCell && STAR_INDICES.includes(trackIdx)) {
      landedOnSafeStar = true;
      if (isQuantum && !token.shielded) {
        token.shielded = true;
      }
      events.push({ type: 'safe_star', color: player.color, tokenIndex, trackIdx, shielded: isQuantum });
    }
    if (!safeCell) {
      const occupants = getOccupantsByTrackIndex(state, trackIdx).filter(
        (o) => o.player.color !== player.color
      );
      if (occupants.length > 0) {
        // Group opponents by color
        const byColor = new Map();
        for (const o of occupants) {
          const list = byColor.get(o.player.color) || [];
          list.push(o);
          byColor.set(o.player.color, list);
        }
        for (const [oppColor, oppList] of byColor.entries()) {
          if (state.options.safeStacks && oppList.length >= 2) {
            // Opponent safe stack — protected from single capture
            events.push({ type: 'blocked_stack', color: player.color, opponentColor: oppColor });
            continue;
          }
          // Capture opponent token(s), unless protected by a Quantum Phase Shield
          for (const target of oppList) {
            if (isQuantum && target.token.shielded) {
              target.token.shielded = false;
              events.push({
                type: 'shield_block',
                color: player.color,
                targetColor: target.player.color,
                tokenIndex: target.token.index,
              });
              continue;
            }
            const oldPos = target.token.pos;
            target.token.pos = -1;
            target.token.shielded = false;
            target.player.stats.lost += 1;
            player.stats.captures += 1;
            captured.push({
              color: target.player.color,
              tokenIndex: target.token.index,
              fromPos: oldPos,
            });
          }
        }
      }
    }
  }

  if (captured.length > 0) {
    events.push({ type: 'capture', color: player.color, captured });
  }

  if (isHome) {
    player.stats.home += 1;
    events.push({ type: 'home', color: player.color, tokenIndex });
    const homeCount = getFinishedTokenCount(player);
    if (homeCount >= state.options.tokensToWin && !player.finished) {
      player.finished = true;
      player.rank = state.rankings.length + 1;
      state.rankings.push(player.color);
      events.push({ type: 'player_finished', color: player.color, rank: player.rank });
    }
  }

  // Check if game ended — first player to bring the required tokens home wins immediately
  const remainingPlayers = state.players.filter((p) => !p.finished);
  if (player.finished || remainingPlayers.length <= 1) {
    rankRemainingPlayers(state);
    events.push({ type: 'game_over', rankings: [...state.rankings] });
    state.lastEvent = { type: 'game_over', rankings: [...state.rankings], ts: Date.now() };
    return { state, events };
  }

  // Determine bonus roll (if player is NOT already finished)
  const earnedBonus =
    !player.finished && (dice === 6 || captured.length > 0 || isHome);

  if (earnedBonus) {
    state.subPhase = 'roll';
    state.dice = null;
    state.validTokenIndices = [];
    state.bonusTurnPending = true;
    // Note: if bonus came from capture/home without rolling 6, consecutiveSixes is already 0
    if (dice !== 6) {
      state.consecutiveSixes = 0;
    }
    events.push({
      type: 'bonus_turn',
      color: player.color,
      reason: captured.length > 0 ? 'capture' : isHome ? 'home' : 'six',
    });
  } else {
    advanceTurn(state);
  }

  state.lastEvent = {
    type: captured.length > 0 ? 'capture' : isHome ? 'home' : quantumWarped ? 'quantum_warp' : isExit ? 'exit' : landedOnSafeStar ? 'safe_star' : 'move',
    color: player.color,
    ts: Date.now(),
  };

  return { state, events };
}

/**
 * Returns remaining pip distance to finish for a player (lower = closer to winning).
 */
function getPlayerRemainingPips(state, player) {
  const tokens = [...player.tokens]
    .map((t) => (t.pos === -1 ? 62 : MAX_POS - t.pos))
    .sort((a, b) => a - b);
  const need = state.options.tokensToWin;
  let total = 0;
  for (let i = 0; i < need; i += 1) {
    total += tokens[i];
  }
  return total;
}

/**
 * Exact probability [0..1] that any opponent captures a single exposed token at `trackIdx`
 * on their next roll (accounting for home-column cutoff, yard ambush, and safe squares).
 */
function computeCaptureRisk(state, myColor, trackIdx) {
  if (isSafeTrackIndex(trackIdx)) return 0;

  let probSafe = 1;
  for (const p of state.players) {
    if (p.color === myColor || p.finished) continue;
    let oppCanHit = 0;

    for (const t of p.tokens) {
      if (t.pos >= 0 && t.pos <= 50) {
        const oppIdx = getGlobalTrackIndex(p.color, t.pos);
        const dist = (trackIdx - oppIdx + 52) % 52;
        if (dist >= 1 && dist <= 6 && t.pos + dist <= 50) {
          oppCanHit += 1;
        }
      }
    }

    // Account for an opponent rolling 6 to exit their yard onto their start square
    // (already excluded by isSafeTrackIndex since start squares are safe, kept explicit for clarity)
    if (oppCanHit > 0) {
      // Each distinct opponent roll outcome 1..6 that hits adds risk (clamped at 5/6)
      const hitProb = Math.min(1, oppCanHit * (1 / 6));
      probSafe *= 1 - hitProb;
    }
  }

  return 1 - probSafe;
}

/**
 * Counts how many opponent tokens are strictly behind `trackIdx` within 1..6 steps.
 */
function countThreatsAt(state, myColor, trackIdx) {
  if (isSafeTrackIndex(trackIdx)) return 0;
  let threats = 0;
  for (const p of state.players) {
    if (p.color === myColor || p.finished) continue;
    for (const t of p.tokens) {
      if (t.pos >= 0 && t.pos <= 50) {
        const oppIdx = getGlobalTrackIndex(p.color, t.pos);
        const dist = (trackIdx - oppIdx + 52) % 52;
        if (dist >= 1 && dist <= 6 && t.pos + dist <= 50) {
          threats += 1;
        }
      }
    }
  }
  return threats;
}

/**
 * Evaluates a board position from `myColor`'s perspective.
 * Higher score = strictly better position for the AI.
 */
function evaluateBoardPosition(state, myColor, leaderColor) {
  const me = getPlayerByColor(state, myColor);
  if (!me) return 0;
  if (me.finished && me.rank === 1) return 10000;

  let score = 0;
  const need = state.options.tokensToWin;
  const homeCount = getFinishedTokenCount(me);
  score += homeCount * 220;

  const activeOut = me.tokens.filter((t) => t.pos >= 0 && t.pos < MAX_POS).length;
  const yardCount = me.tokens.filter((t) => t.pos === -1).length;
  // Optimal tempo: keep 2–3 active tokens outside in Classic (2 in Quick) when possible
  const desiredOut = state.options.mode === 'quick' ? Math.min(2, need) : Math.min(3, need - homeCount);
  if (activeOut >= desiredOut) score += 22;
  else if (yardCount > 0) score -= (desiredOut - activeOut) * 18;

  // Group our tokens by global track index to spot safe stacks
  const myStacks = new Map();
  for (const t of me.tokens) {
    if (t.pos >= 0 && t.pos <= 50) {
      const idx = getGlobalTrackIndex(myColor, t.pos);
      myStacks.set(idx, (myStacks.get(idx) || 0) + 1);
    }
  }

  for (const t of me.tokens) {
    if (t.pos === -1) {
      score -= 42;
      continue;
    }
    if (t.pos === MAX_POS) continue;

    // Non-linear progress reward: tokens closer to home are exponentially more valuable to protect
    score += t.pos * 1.85 + Math.pow(t.pos / 56, 2) * 34;

    if (t.pos >= 51) {
      // Safe home stretch! Extra bonus for staying cleanly inside
      score += 48 + (t.pos - 50) * 6;
      continue;
    }

    const gIdx = getGlobalTrackIndex(myColor, t.pos);
    const isSafe = isSafeTrackIndex(gIdx);
    const stackSize = myStacks.get(gIdx) || 1;
    const isProtectedStack = state.options.safeStacks && stackSize >= 2;

    if (isSafe) {
      score += 24;
    } else if (isProtectedStack) {
      score += 22; // Protected fortress stack
    } else if (state.options.mode === 'quantum' && t.shielded) {
      score += 20; // Phase Shield blocks 1 capture!
    } else {
      // Exact probability-weighted expected loss if captured back to yard (-pos value!)
      const risk = computeCaptureRisk(state, myColor, gIdx);
      if (risk > 0) {
        const lossCost = 34 + t.pos * 2.1;
        score -= risk * lossCost;
      }
    }

    if (state.options.mode === 'quantum' && t.pos <= 37) {
      for (let step = 1; step <= 6; step += 1) {
        const lookPos = t.pos + step;
        if (lookPos > 37) break;
        if (isQuantumPortalIndex(getGlobalTrackIndex(myColor, lookPos))) {
          score += 12; // Reward positioning near a +13 Quantum Warp Gate
          break;
        }
      }
    }

    // Offensive pressure: reward tokens poised 1..6 steps behind vulnerable opponents
    let hitChance = 0;
    for (let step = 1; step <= 6; step += 1) {
      const lookPos = t.pos + step;
      if (lookPos > 50) break;
      const aheadIdx = getGlobalTrackIndex(myColor, lookPos);
      if (isSafeTrackIndex(aheadIdx)) continue;
      const enemies = getOccupantsByTrackIndex(state, aheadIdx).filter(
        (o) => o.player.color !== myColor && !o.player.finished
      );
      if (enemies.length > 0) {
        const byColor = new Map();
        for (const e of enemies) {
          const arr = byColor.get(e.player.color) || [];
          arr.push(e);
          byColor.set(e.player.color, arr);
        }
        for (const [oppColor, oppList] of byColor.entries()) {
          if (state.options.safeStacks && oppList.length >= 2) continue;
          const victimVal = Math.max(...oppList.map((e) => e.token.pos));
          const leaderMult = oppColor === leaderColor ? 1.35 : 1.0;
          hitChance += (1 / 6) * (10 + victimVal * 0.42) * leaderMult;
        }
      }
    }
    score += Math.min(28, hitChance);
  }

  // Relative race score: penalize opponents' progress (heavily weight the leader!)
  for (const p of state.players) {
    if (p.color === myColor || p.finished) continue;
    const oppHome = getFinishedTokenCount(p);
    const weight = p.color === leaderColor ? 1.25 : 0.7;
    score -= oppHome * 165 * weight;
    for (const ot of p.tokens) {
      if (ot.pos >= 0 && ot.pos < MAX_POS) {
        score -= (ot.pos * 1.15) * weight;
      }
    }
  }

  return score;
}

/**
 * Computes expected best evaluation across a single bonus roll (1..6) for Pro Expectimax lookahead.
 */
function estimateBonusRollValue(stateAfterMove, myColor, leaderColor) {
  let expected = 0;
  for (let d = 1; d <= 6; d += 1) {
    const rolled = applyDiceRoll(stateAfterMove, d);
    if (rolled.autoPass || rolled.state.phase !== 'playing' || rolled.state.subPhase !== 'move') {
      expected += evaluateBoardPosition(rolled.state, myColor, leaderColor);
      continue;
    }
    let bestSub = -Infinity;
    for (const subIdx of rolled.state.validTokenIndices) {
      const moved = applyTokenMove(rolled.state, subIdx);
      const val = evaluateBoardPosition(moved.state, myColor, leaderColor);
      if (val > bestSub) bestSub = val;
    }
    expected += bestSub === -Infinity ? evaluateBoardPosition(rolled.state, myColor, leaderColor) : bestSub;
  }
  return expected / 6;
}

/**
 * Modern strategic AI move picker.
 * difficulty: 'easy' | 'medium' | 'pro'
 */
export function pickAiMove(state, color, difficulty = 'pro') {
  const valid = state.validTokenIndices;
  if (!valid || valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  const player = getPlayerByColor(state, color);
  const dice = state.dice;

  if (difficulty === 'easy') {
    // Approachable yet sensible casual play
    const finishToken = valid.find((idx) => player.tokens[idx].pos + dice === MAX_POS);
    if (finishToken !== undefined && Math.random() < 0.7) return finishToken;
    const yardToken = valid.find((idx) => player.tokens[idx].pos === -1);
    if (yardToken !== undefined && Math.random() < 0.55) return yardToken;
    return valid[Math.floor(Math.random() * valid.length)];
  }

  // Identify current race leader among opponents (for smart leader-hunting!)
  let leaderColor = null;
  let minOppPips = Infinity;
  for (const p of state.players) {
    if (p.color === color || p.finished) continue;
    const pips = getPlayerRemainingPips(state, p);
    if (pips < minOppPips) {
      minOppPips = pips;
      leaderColor = p.color;
    }
  }

  let bestIdx = valid[0];
  let bestScore = -Infinity;

  for (const idx of valid) {
    const simulated = applyTokenMove(state, idx);
    if (simulated.error) continue;

    // Instant victory move!
    const simPlayer = getPlayerByColor(simulated.state, color);
    if (simPlayer?.finished && simPlayer.rank === 1) {
      return idx;
    }

    const tokenBefore = player.tokens[idx];
    const fromPos = tokenBefore.pos;
    const toPos = fromPos === -1 ? 0 : fromPos + dice;

    let score = 0;

    if (difficulty === 'pro') {
      // Modern Expectimax evaluation: combine direct board position + exact bonus-turn lookahead!
      const earnedBonus =
        simulated.state.phase === 'playing' &&
        getCurrentPlayer(simulated.state)?.color === color &&
        simulated.state.subPhase === 'roll';

      const baseVal = evaluateBoardPosition(simulated.state, color, leaderColor);
      if (earnedBonus) {
        // Blend direct value with 1-ply expected bonus roll outcome
        const bonusVal = estimateBonusRollValue(simulated.state, color, leaderColor);
        score = baseVal * 0.35 + bonusVal * 0.65 + 24;
      } else {
        score = baseVal;
      }

      // Bonus for cleanly breaking out of a danger square into safety or home stretch
      if (fromPos >= 0 && fromPos <= 50) {
        const oldIdx = getGlobalTrackIndex(color, fromPos);
        const oldThreats = countThreatsAt(state, color, oldIdx);
        if (oldThreats > 0 && toPos >= 51) score += 22;
        else if (oldThreats > 0 && isSafeTrackIndex(getGlobalTrackIndex(color, toPos))) score += 16;
      }

      // Avoid double-exposing a lone ally when breaking a safe stack near threats
      if (state.options.safeStacks && fromPos >= 0 && fromPos <= 50) {
        const oldIdx = getGlobalTrackIndex(color, fromPos);
        const alliesLeft = player.tokens.filter(
          (t) => t.index !== idx && t.pos >= 0 && t.pos <= 50 && getGlobalTrackIndex(color, t.pos) === oldIdx
        );
        if (alliesLeft.length === 1 && !isSafeTrackIndex(oldIdx)) {
          const leftRisk = computeCaptureRisk(state, color, oldIdx);
          if (leftRisk > 0) {
            score -= leftRisk * (26 + alliesLeft[0].pos * 1.4);
          }
        }
      }

      // Tiny tie-breaker jitter so games never feel robotic
      score += Math.random() * 0.8;
    } else {
      // Medium: Strong tactical positional evaluation (no 1-ply bonus recursion)
      score = evaluateBoardPosition(simulated.state, color, leaderColor);
      if (toPos === MAX_POS) score += 60;
      if (fromPos === -1 && toPos === 0) score += 28;
      score += Math.random() * 14;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }

  return bestIdx;
}

/**
 * Checks whether all legal tokens sit at the exact same position (visually identical choice).
 */
export function areValidMovesEquivalent(state) {
  const valid = state.validTokenIndices;
  if (!valid || valid.length <= 1) return valid.length === 1;
  const player = getCurrentPlayer(state);
  const firstPos = player.tokens[valid[0]].pos;
  return valid.every((idx) => player.tokens[idx].pos === firstPos);
}
