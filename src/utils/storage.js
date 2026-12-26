import {
  calcMatchXp,
  getLevelFromXp,
  calcMatchCoins,
  calcDailyBonus,
  DICE_SKINS,
  getDiceSkin,
} from '../../shared/progress.js';

const IDENTITY_KEY = 'ludoo_identity_v1';
const PREFS_KEY = 'ludoo_prefs_v1';
const STATS_KEY = 'ludoo_stats_v1';
const SAVED_MATCH_KEY = 'ludoo_saved_match_v1';

const LEGACY_IDENTITY_KEYS = ['ludo_royal_identity_v1', 'ludo_identity_v1'];
const LEGACY_PREFS_KEYS = ['ludo_royal_prefs_v1'];
const LEGACY_STATS_KEYS = ['ludo_royal_stats_v1'];

const VALID_COLORS = ['red', 'green', 'yellow', 'blue'];
const VALID_MODES = ['classic', 'quick', 'quantum'];
const VALID_DIFFICULTIES = ['easy', 'medium', 'pro'];
const VALID_TIMERS = [0, 15, 20, 30];

const DEVICE_ID_RE = /^[a-zA-Z0-9_-]{8,100}$/;
const SECRET_RE = /^[a-f0-9]{64}$/;

function safeInt(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), 1_000_000) : fallback;
}

function getNativeStore() {
  try {
    if (typeof window !== 'undefined' && window.LudooStorage) {
      const ns = window.LudooStorage;
      if (typeof ns.getItem === 'function' && typeof ns.setItem === 'function') {
        return ns;
      }
    }
  } catch {
    // Ignore sandboxed bridge access errors
  }
  return null;
}

function readLocalRaw(key) {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeLocalRaw(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

function readNativeRaw(key) {
  const ns = getNativeStore();
  if (!ns) return null;
  try {
    const val = ns.getItem(key);
    return typeof val === 'string' && val.length > 0 ? val : null;
  } catch {
    return null;
  }
}

function writeNativeRaw(key, value) {
  const ns = getNativeStore();
  if (!ns) return;
  try {
    ns.setItem(key, value);
  } catch {
    // Ignore native bridge write errors
  }
}

function writeDualRaw(key, value) {
  writeLocalRaw(key, value);
  writeNativeRaw(key, value);
}

function parseIdentityRaw(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const deviceId =
      typeof parsed.deviceId === 'string' && DEVICE_ID_RE.test(parsed.deviceId) ? parsed.deviceId : null;
    const username = typeof parsed.username === 'string' ? parsed.username.trim().slice(0, 18) : null;
    const authSecret =
      typeof parsed.authSecret === 'string' && SECRET_RE.test(parsed.authSecret) ? parsed.authSecret : null;
    const locked = Boolean(parsed.locked && username);
    return {
      deviceId,
      username: username || null,
      authSecret,
      locked,
      lockedAt: safeInt(parsed.lockedAt, 0) || undefined,
    };
  } catch {
    return null;
  }
}

function generateDeviceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return `dev-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function serializeIdentity(idObj) {
  const clean = {
    deviceId: idObj.deviceId && DEVICE_ID_RE.test(idObj.deviceId) ? idObj.deviceId : null,
    username: typeof idObj.username === 'string' && idObj.username.trim() ? idObj.username.trim().slice(0, 18) : null,
    authSecret: typeof idObj.authSecret === 'string' && SECRET_RE.test(idObj.authSecret) ? idObj.authSecret : null,
    locked: Boolean(idObj.locked && idObj.username && idObj.username.trim()),
  };
  const lockedAt = safeInt(idObj.lockedAt, 0);
  if (lockedAt) clean.lockedAt = lockedAt;
  return JSON.stringify(clean);
}

/**
 * Loads the player's identity across WebView localStorage, native Android
 * SharedPreferences (survives WebView cache resets/updates), and legacy keys.
 */
export function getIdentity() {
  const localRaw = readLocalRaw(IDENTITY_KEY);
  const nativeRaw = readNativeRaw(IDENTITY_KEY);
  const localParsed = parseIdentityRaw(localRaw);
  const nativeParsed = parseIdentityRaw(nativeRaw);

  let chosen = null;

  // Prefer a locked identity over an unlocked/partial record (self-heals after WebView update)
  if (nativeParsed?.locked && !localParsed?.locked) {
    chosen = nativeParsed;
  } else if (localParsed?.locked && !nativeParsed?.locked) {
    chosen = localParsed;
  } else if (nativeParsed?.locked && localParsed?.locked) {
    // Both locked: merge missing deviceId / authSecret safely without losing either
    chosen = {
      ...localParsed,
      deviceId: localParsed.deviceId || nativeParsed.deviceId,
      authSecret: localParsed.authSecret || nativeParsed.authSecret,
      lockedAt: localParsed.lockedAt || nativeParsed.lockedAt,
    };
  } else {
    chosen = localParsed || nativeParsed;
  }

  // Fallback migration from legacy pre-rename keys (e.g. ludo_royal_identity_v1)
  if (!chosen?.locked) {
    for (const legacyKey of LEGACY_IDENTITY_KEYS) {
      const legacyParsed =
        parseIdentityRaw(readNativeRaw(legacyKey)) || parseIdentityRaw(readLocalRaw(legacyKey));
      if (legacyParsed?.locked) {
        chosen = {
          ...legacyParsed,
          deviceId: legacyParsed.deviceId || chosen?.deviceId || null,
          authSecret: legacyParsed.authSecret || chosen?.authSecret || null,
        };
        break;
      }
      if (!chosen && legacyParsed) {
        chosen = legacyParsed;
      }
    }
  }

  if (chosen) {
    const serialized = serializeIdentity(chosen);
    // Keep both stores strictly in sync whenever one was missing, stale, or migrated
    if (localRaw !== serialized) writeLocalRaw(IDENTITY_KEY, serialized);
    if (nativeRaw !== serialized) writeNativeRaw(IDENTITY_KEY, serialized);
  }

  return chosen;
}

export function getOrCreateDeviceId() {
  const existing = getIdentity();
  if (existing?.deviceId && DEVICE_ID_RE.test(existing.deviceId)) {
    return existing.deviceId;
  }
  const generated = generateDeviceId();
  // Preserve any existing username / locked / authSecret state instead of overwriting it!
  const next = existing
    ? { ...existing, deviceId: generated }
    : { deviceId: generated, username: null, authSecret: null, locked: false };
  writeDualRaw(IDENTITY_KEY, serializeIdentity(next));
  return generated;
}

export function lockIdentityLocally(deviceId, username, authSecret = null, options = {}) {
  const existing = getIdentity();
  const safeDeviceId =
    (typeof deviceId === 'string' && DEVICE_ID_RE.test(deviceId) ? deviceId : null) ||
    existing?.deviceId ||
    generateDeviceId();
  const safeName = typeof username === 'string' ? username.trim().slice(0, 18) : '';
  const safeSecret = typeof authSecret === 'string' && SECRET_RE.test(authSecret) ? authSecret : null;
  const replaceSecret = Boolean(options?.replaceSecret);

  if (existing?.locked && existing?.username) {
    let changed = false;
    const upgraded = { ...existing };

    if (!upgraded.deviceId && safeDeviceId) {
      upgraded.deviceId = safeDeviceId;
      changed = true;
    }
    if (safeSecret && (!upgraded.authSecret || (replaceSecret && upgraded.authSecret !== safeSecret))) {
      upgraded.authSecret = safeSecret;
      changed = true;
    }
    if (changed) {
      writeDualRaw(IDENTITY_KEY, serializeIdentity(upgraded));
    } else {
      // Ensure native backup always holds a copy even if unchanged
      const serialized = serializeIdentity(upgraded);
      if (readNativeRaw(IDENTITY_KEY) !== serialized) writeNativeRaw(IDENTITY_KEY, serialized);
    }
    return upgraded;
  }

  if (!safeName) {
    return existing || null;
  }

  const next = {
    deviceId: safeDeviceId,
    username: safeName,
    authSecret: safeSecret,
    locked: true,
    lockedAt: Date.now(),
  };
  writeDualRaw(IDENTITY_KEY, serializeIdentity(next));
  return next;
}

function readJsonWithBackup(key, legacyKeys = []) {
  const localRaw = readLocalRaw(key);
  const nativeRaw = readNativeRaw(key);
  const raw = localRaw || nativeRaw;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        if (!localRaw) writeLocalRaw(key, raw);
        if (!nativeRaw) writeNativeRaw(key, raw);
        return parsed;
      }
    } catch {
      // Fallback to other store / legacy
    }
  }
  const altRaw = localRaw ? nativeRaw : null;
  if (altRaw) {
    try {
      const parsed = JSON.parse(altRaw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        writeDualRaw(key, altRaw);
        return parsed;
      }
    } catch {
      // Ignore
    }
  }
  for (const legacyKey of legacyKeys) {
    const legRaw = readNativeRaw(legacyKey) || readLocalRaw(legacyKey);
    if (!legRaw) continue;
    try {
      const parsed = JSON.parse(legRaw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        writeDualRaw(key, legRaw);
        return parsed;
      }
    } catch {
      // Ignore
    }
  }
  return null;
}

const VALID_SKIN_IDS = new Set(DICE_SKINS.map((s) => s.id));

function sanitizeOwnedSkins(raw) {
  const owned = Array.isArray(raw) ? raw.filter((id) => typeof id === 'string' && VALID_SKIN_IDS.has(id)) : [];
  if (!owned.includes('ivory')) owned.unshift('ivory');
  return Array.from(new Set(owned));
}

export function getPrefs() {
  const parsed = readJsonWithBackup(PREFS_KEY, LEGACY_PREFS_KEYS);
  if (parsed) {
    return {
      muted: Boolean(parsed.muted),
      autoMoveSingle: parsed.autoMoveSingle !== false,
      safeStacks: parsed.safeStacks !== false,
      smartHints: parsed.smartHints !== false,
      diceSkin: VALID_SKIN_IDS.has(parsed.diceSkin) ? parsed.diceSkin : 'ivory',
      ownedSkins: sanitizeOwnedSkins(parsed.ownedSkins),
    };
  }
  return {
    muted: false,
    autoMoveSingle: true,
    safeStacks: true,
    smartHints: true,
    diceSkin: 'ivory',
    ownedSkins: ['ivory'],
  };
}

export function savePrefs(next) {
  const clean = {
    muted: Boolean(next?.muted),
    autoMoveSingle: next?.autoMoveSingle !== false,
    safeStacks: next?.safeStacks !== false,
    smartHints: next?.smartHints !== false,
    diceSkin: VALID_SKIN_IDS.has(next?.diceSkin) ? next.diceSkin : 'ivory',
    ownedSkins: sanitizeOwnedSkins(next?.ownedSkins),
  };
  writeDualRaw(PREFS_KEY, JSON.stringify(clean));
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

const EMPTY_STATS = {
  games: 0,
  wins: 0,
  captures: 0,
  sixes: 0,
  streak: 0,
  bestStreak: 0,
  xp: 0,
  classicWins: 0,
  quickWins: 0,
  quantumWins: 0,
  onlineWins: 0,
  coins: 0,
  dailyStreak: 0,
  lastDailyClaim: null,
};

export function getStats() {
  const parsed = readJsonWithBackup(STATS_KEY, LEGACY_STATS_KEYS);
  if (parsed) {
    return {
      games: safeInt(parsed.games, 0),
      wins: safeInt(parsed.wins, 0),
      captures: safeInt(parsed.captures, 0),
      sixes: safeInt(parsed.sixes, 0),
      streak: safeInt(parsed.streak, 0),
      bestStreak: safeInt(parsed.bestStreak, 0),
      xp: safeInt(parsed.xp, 0),
      classicWins: safeInt(parsed.classicWins, 0),
      quickWins: safeInt(parsed.quickWins, 0),
      quantumWins: safeInt(parsed.quantumWins, 0),
      onlineWins: safeInt(parsed.onlineWins, 0),
      coins: safeInt(parsed.coins, 0),
      dailyStreak: safeInt(parsed.dailyStreak, 0),
      lastDailyClaim: typeof parsed.lastDailyClaim === 'string' && DATE_KEY_RE.test(parsed.lastDailyClaim)
        ? parsed.lastDailyClaim
        : null,
    };
  }
  return { ...EMPTY_STATS };
}

export function recordMatchStats({
  won = false,
  rank = 4,
  captures = 0,
  sixes = 0,
  mode = 'classic',
  online = false,
}) {
  const s = getStats();
  const safeMode = VALID_MODES.includes(mode) ? mode : 'classic';
  const levelBefore = getLevelFromXp(s.xp);
  const xpGain = calcMatchXp({ won, rank, captures, sixes, mode: safeMode, online });
  const coinsGain = calcMatchCoins({ won, rank, captures, mode: safeMode, online });

  s.games = safeInt(s.games + 1);
  s.captures = safeInt(s.captures + safeInt(captures));
  s.sixes = safeInt(s.sixes + safeInt(sixes));
  s.xp = safeInt(s.xp + xpGain);
  s.coins = safeInt(s.coins + coinsGain);
  if (won) {
    s.wins = safeInt(s.wins + 1);
    s.streak = safeInt(s.streak + 1);
    if (s.streak > s.bestStreak) s.bestStreak = s.streak;
    if (safeMode === 'quick') s.quickWins = safeInt(s.quickWins + 1);
    else if (safeMode === 'quantum') s.quantumWins = safeInt(s.quantumWins + 1);
    else s.classicWins = safeInt(s.classicWins + 1);
    if (online) s.onlineWins = safeInt(s.onlineWins + 1);
  } else {
    s.streak = 0;
  }
  const levelAfter = getLevelFromXp(s.xp);
  writeDualRaw(STATS_KEY, JSON.stringify(s));
  return {
    stats: s,
    xpGain,
    coinsGain,
    leveledUp: levelAfter > levelBefore,
    level: levelAfter,
  };
}

// ---------------------------------------------------------------------------
// Daily bonus & cosmetic dice skins (coins economy, stored locally)
// ---------------------------------------------------------------------------

function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetweenDateKeys(fromKey, toKey) {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const from = Date.UTC(fy, fm - 1, fd);
  const to = Date.UTC(ty, tm - 1, td);
  return Math.round((to - from) / 86_400_000);
}

export function getDailyBonusState(now = new Date()) {
  const s = getStats();
  const today = localDateKey(now);
  const last = s.lastDailyClaim;
  if (!last) {
    return { canClaim: true, streakDay: 1, coins: calcDailyBonus(1), claimedToday: false };
  }
  if (last === today) {
    const streakDay = Math.max(1, s.dailyStreak || 1);
    return { canClaim: false, streakDay, coins: calcDailyBonus(streakDay), claimedToday: true };
  }
  const diff = daysBetweenDateKeys(last, today);
  const nextStreak = diff === 1 ? Math.min(7, (s.dailyStreak || 0) + 1) : 1;
  return { canClaim: true, streakDay: nextStreak, coins: calcDailyBonus(nextStreak), claimedToday: false };
}

export function claimDailyBonus(now = new Date()) {
  const s = getStats();
  const state = getDailyBonusState(now);
  if (!state.canClaim) {
    return { ok: false, error: 'Daily bonus already claimed today.', stats: s, state };
  }
  s.coins = safeInt(s.coins + state.coins);
  s.dailyStreak = state.streakDay;
  s.lastDailyClaim = localDateKey(now);
  writeDualRaw(STATS_KEY, JSON.stringify(s));
  return { ok: true, coins: state.coins, streakDay: state.streakDay, stats: s };
}

export function purchaseDiceSkin(skinId) {
  const skin = getDiceSkin(skinId);
  if (!skin || skin.id !== skinId) {
    return { ok: false, error: 'Unknown dice skin.', stats: getStats(), prefs: getPrefs() };
  }
  const prefs = getPrefs();
  if (prefs.ownedSkins.includes(skinId)) {
    return { ok: true, alreadyOwned: true, stats: getStats(), prefs };
  }
  const s = getStats();
  if (skin.cost > 0 && s.coins < skin.cost) {
    return {
      ok: false,
      error: `Need ${skin.cost - s.coins} more coins for ${skin.name}.`,
      stats: s,
      prefs,
    };
  }
  s.coins = safeInt(s.coins - skin.cost);
  writeDualRaw(STATS_KEY, JSON.stringify(s));
  const nextPrefs = { ...prefs, ownedSkins: [...prefs.ownedSkins, skinId] };
  savePrefs(nextPrefs);
  return { ok: true, alreadyOwned: false, stats: s, prefs: nextPrefs };
}

// ---------------------------------------------------------------------------
// Offline match checkpoint (auto-save & resume across refreshes / app restarts)
// ---------------------------------------------------------------------------

function sanitizeToken(raw, color) {
  if (!raw || typeof raw !== 'object') return null;
  const index = Number(raw.index);
  const pos = Number(raw.pos);
  if (!Number.isInteger(index) || index < 0 || index > 3) return null;
  if (!Number.isInteger(pos) || pos < -1 || pos > 56) return null;
  return {
    id: `${color}-${index}`,
    index,
    color,
    pos,
    shielded: Boolean(raw.shielded),
  };
}

function sanitizePlayer(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!VALID_COLORS.includes(raw.color)) return null;
  if (!Array.isArray(raw.tokens) || raw.tokens.length !== 4) return null;
  const tokens = [];
  for (const t of raw.tokens) {
    const token = sanitizeToken(t, raw.color);
    if (!token) return null;
    tokens.push(token);
  }
  // Ensure token indices 0..3 are all present exactly once
  for (let i = 0; i < 4; i += 1) {
    if (!tokens.some((t) => t.index === i)) return null;
  }
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 60) : raw.color,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 24) : 'Player',
    color: raw.color,
    isBot: Boolean(raw.isBot),
    difficulty: VALID_DIFFICULTIES.includes(raw.difficulty) ? raw.difficulty : 'medium',
    tokens,
    finished: Boolean(raw.finished),
    rank: Number.isInteger(raw.rank) ? raw.rank : null,
    stats: {
      rolls: safeInt(stats.rolls, 0),
      sixes: safeInt(stats.sixes, 0),
      captures: safeInt(stats.captures, 0),
      lost: safeInt(stats.lost, 0),
      home: safeInt(stats.home, 0),
    },
  };
}

/**
 * Validates and normalizes a saved offline game state. Returns null if invalid.
 */
export function sanitizeSavedGameState(rawState) {
  if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)) return null;
  if (rawState.phase !== 'playing') return null;

  const rawOpts = rawState.options && typeof rawState.options === 'object' ? rawState.options : {};
  if (!VALID_MODES.includes(rawOpts.mode)) return null;
  if (!Array.isArray(rawState.players) || rawState.players.length < 2 || rawState.players.length > 4) {
    return null;
  }

  const players = [];
  const seenColors = new Set();
  for (const rawPlayer of rawState.players) {
    const player = sanitizePlayer(rawPlayer);
    if (!player || seenColors.has(player.color)) return null;
    seenColors.add(player.color);
    players.push(player);
  }

  const turnIndex =
    Number.isInteger(rawState.turnIndex) && rawState.turnIndex >= 0 && rawState.turnIndex < players.length
      ? rawState.turnIndex
      : 0;

  const subPhase = rawState.subPhase === 'move' ? 'move' : 'roll';
  const dice = Number.isInteger(rawState.dice) && rawState.dice >= 1 && rawState.dice <= 6 ? rawState.dice : null;
  if (subPhase === 'move' && dice === null) return null;

  let validTokenIndices = [];
  if (subPhase === 'move') {
    if (!Array.isArray(rawState.validTokenIndices)) return null;
    validTokenIndices = Array.from(
      new Set(
        rawState.validTokenIndices.filter(
          (i) => Number.isInteger(i) && i >= 0 && i <= 3
        )
      )
    );
    if (validTokenIndices.length === 0) return null;
  }

  const rankings = Array.isArray(rawState.rankings)
    ? rawState.rankings.filter((c) => VALID_COLORS.includes(c) && seenColors.has(c))
    : [];

  const consecutiveSixes = Number.isInteger(rawState.consecutiveSixes)
    ? Math.max(0, Math.min(2, rawState.consecutiveSixes))
    : 0;

  const turnNumber =
    Number.isInteger(rawState.turnNumber) && rawState.turnNumber > 0
      ? Math.min(1_000_000, rawState.turnNumber)
      : 1;

  return {
    phase: 'playing',
    turnIndex,
    subPhase,
    dice,
    lastDice: Number.isInteger(rawState.lastDice) && rawState.lastDice >= 1 && rawState.lastDice <= 6 ? rawState.lastDice : dice,
    consecutiveSixes,
    validTokenIndices,
    bonusTurnPending: Boolean(rawState.bonusTurnPending),
    rankings,
    turnNumber,
    lastEvent: null,
    players,
    options: {
      mode: rawOpts.mode,
      tokensToWin: rawOpts.mode === 'quick' ? 2 : rawOpts.mode === 'quantum' ? 3 : 4,
      safeStacks: rawOpts.safeStacks !== false,
      turnTimer: VALID_TIMERS.includes(Number(rawOpts.turnTimer)) ? Number(rawOpts.turnTimer) : 0,
      autoMoveSingle: rawOpts.autoMoveSingle !== false,
    },
  };
}

export function saveOfflineMatch(state) {
  try {
    if (!state || state.phase !== 'playing') {
      clearSavedOfflineMatch();
      return;
    }
    const clean = sanitizeSavedGameState(state);
    if (!clean) return;
    writeDualRaw(SAVED_MATCH_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage errors — autosave must never interrupt gameplay
  }
}

export function clearSavedOfflineMatch() {
  try {
    writeDualRaw(SAVED_MATCH_KEY, '');
  } catch {
    // Ignore
  }
}

export function getSavedOfflineMatch() {
  try {
    const parsed = readJsonWithBackup(SAVED_MATCH_KEY);
    return sanitizeSavedGameState(parsed);
  } catch {
    return null;
  }
}
