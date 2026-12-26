// Ludoo — Local player progression (XP, levels, tiers, achievements)
// Pure deterministic helpers shared by the web client and Node tests.

export const VALID_PROGRESS_MODES = ['classic', 'quick', 'quantum'];

/**
 * Total XP required to REACH a given level (level 1 starts at 0 XP).
 * Level 2 = 150, Level 3 = 400, Level 4 = 750, Level 5 = 1200, ...
 */
export function xpThresholdForLevel(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const n = lv - 1;
  return 150 * n + 50 * n * (n - 1);
}

/** Highest level unlocked by a given total XP amount. */
export function getLevelFromXp(totalXp) {
  const xp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let level = 1;
  // xpThresholdForLevel grows quadratically; loop is tiny (capped for safety)
  while (level < 200 && xp >= xpThresholdForLevel(level + 1)) {
    level += 1;
  }
  return level;
}

export const TIERS = [
  { id: 'rookie', name: 'Rookie', minLevel: 1, color: '#cbd5e1', accent: '#64748b' },
  { id: 'bronze', name: 'Bronze', minLevel: 3, color: '#f0b27a', accent: '#b45309' },
  { id: 'silver', name: 'Silver', minLevel: 6, color: '#e2e8f0', accent: '#64748b' },
  { id: 'gold', name: 'Gold', minLevel: 10, color: '#fde047', accent: '#b89135' },
  { id: 'platinum', name: 'Platinum', minLevel: 14, color: '#99f6e4', accent: '#0f766e' },
  { id: 'diamond', name: 'Diamond', minLevel: 18, color: '#a5f3fc', accent: '#0e7490' },
  { id: 'legend', name: 'Legend', minLevel: 24, color: '#f5d0fe', accent: '#a21caf' },
];

export function getTierForLevel(level) {
  let found = TIERS[0];
  for (const tier of TIERS) {
    if (level >= tier.minLevel) found = tier;
  }
  return found;
}

export function getNextTierForLevel(level) {
  return TIERS.find((tier) => tier.minLevel > level) || null;
}

/**
 * Full progression snapshot for a total XP value.
 */
export function getProgression(totalXp) {
  const xp = Math.max(0, Math.floor(Number(totalXp) || 0));
  const level = getLevelFromXp(xp);
  const base = xpThresholdForLevel(level);
  const nextAt = xpThresholdForLevel(level + 1);
  const span = Math.max(1, nextAt - base);
  const intoLevel = Math.max(0, xp - base);
  const tier = getTierForLevel(level);
  const nextTier = getNextTierForLevel(level);
  return {
    xp,
    level,
    tier,
    nextTier,
    baseXp: base,
    nextLevelXp: nextAt,
    currentLevelXp: intoLevel,
    levelSpanXp: span,
    xpToNext: Math.max(0, nextAt - xp),
    progress: Math.max(0, Math.min(1, intoLevel / span)),
  };
}

/**
 * XP awarded for a finished match. Deterministic given the inputs.
 */
export function calcMatchXp({ won = false, rank = 4, captures = 0, sixes = 0, mode = 'classic', online = false } = {}) {
  const safeCaptures = Math.max(0, Math.min(12, Math.floor(Number(captures) || 0)));
  const safeSixes = Math.max(0, Math.min(15, Math.floor(Number(sixes) || 0)));
  const safeRank = Math.max(1, Math.floor(Number(rank) || 4));

  let xp = 40; // participation
  if (won) xp += 110;
  else if (safeRank === 2) xp += 45;
  else if (safeRank === 3) xp += 20;

  xp += safeCaptures * 12;
  xp += safeSixes * 4;

  if (mode === 'quantum') xp *= 1.25;
  else if (mode === 'quick') xp *= 0.85;

  if (online) xp *= 1.15;

  return Math.max(0, Math.round(xp));
}

/**
 * Coins awarded for a finished match (spent on cosmetic dice skins).
 */
export function calcMatchCoins({ won = false, rank = 4, captures = 0, mode = 'classic', online = false } = {}) {
  const safeCaptures = Math.max(0, Math.min(12, Math.floor(Number(captures) || 0)));
  const safeRank = Math.max(1, Math.floor(Number(rank) || 4));

  let coins = 20; // participation
  if (won) coins += 70;
  else if (safeRank === 2) coins += 30;
  else if (safeRank === 3) coins += 12;

  coins += safeCaptures * 3;

  if (mode === 'quantum') coins *= 1.25;
  else if (mode === 'quick') coins *= 0.85;

  if (online) coins *= 1.2;

  return Math.max(0, Math.round(coins));
}

/**
 * Daily login bonus — grows with consecutive-day streak, capped at day 7.
 */
export function calcDailyBonus(streakDay = 1) {
  const day = Math.max(1, Math.min(7, Math.floor(Number(streakDay) || 1)));
  return 60 + (day - 1) * 20; // day 1 = 60, day 7+ = 180
}

/**
 * Cosmetic dice skins (unlocked with coins).
 */
export const DICE_SKINS = [
  { id: 'ivory', name: 'Classic Ivory', cost: 0, swatch: '#f4efe2' },
  { id: 'ruby', name: 'Royal Ruby', cost: 250, swatch: '#b91c1c' },
  { id: 'obsidian', name: 'Obsidian Gold', cost: 450, swatch: '#1f2937' },
  { id: 'neon', name: 'Quantum Neon', cost: 700, swatch: '#0891b2' },
];

export function getDiceSkin(id) {
  return DICE_SKINS.find((s) => s.id === id) || DICE_SKINS[0];
}

/**
 * Achievement definitions. Each has a `value(stats)` accessor and a `target`.
 * `icon` is a stable key mapped to a lucide icon in the UI.
 */
export const ACHIEVEMENTS = [
  { id: 'first_match', title: 'First Roll', desc: 'Play your first match', icon: 'dice', target: 1, value: (s) => s.games },
  { id: 'first_win', title: 'First Victory', desc: 'Win a match', icon: 'trophy', target: 1, value: (s) => s.wins },
  { id: 'wins_5', title: 'Rising Star', desc: 'Win 5 matches', icon: 'star', target: 5, value: (s) => s.wins },
  { id: 'wins_25', title: 'Table Master', desc: 'Win 25 matches', icon: 'crown', target: 25, value: (s) => s.wins },
  { id: 'streak_3', title: 'Hot Streak', desc: 'Win 3 matches in a row', icon: 'flame', target: 3, value: (s) => s.bestStreak },
  { id: 'streak_7', title: 'Unstoppable', desc: 'Win 7 matches in a row', icon: 'zap', target: 7, value: (s) => s.bestStreak },
  { id: 'captures_10', title: 'Hunter', desc: 'Capture 10 tokens', icon: 'swords', target: 10, value: (s) => s.captures },
  { id: 'captures_100', title: 'Predator', desc: 'Capture 100 tokens', icon: 'target', target: 100, value: (s) => s.captures },
  { id: 'sixes_50', title: 'Lucky Dice', desc: 'Roll 50 sixes', icon: 'dice6', target: 50, value: (s) => s.sixes },
  { id: 'games_20', title: 'Regular', desc: 'Play 20 matches', icon: 'gamepad', target: 20, value: (s) => s.games },
  { id: 'classic_win', title: 'Classic Champion', desc: 'Win a Classic match', icon: 'medal', target: 1, value: (s) => s.classicWins },
  { id: 'quick_win', title: 'Speed Runner', desc: 'Win a Quick match', icon: 'bolt', target: 1, value: (s) => s.quickWins },
  { id: 'quantum_win', title: 'Quantum Navigator', desc: 'Win a Quantum match', icon: 'sparkles', target: 1, value: (s) => s.quantumWins },
  { id: 'online_win', title: 'Globetrotter', desc: 'Win an online match', icon: 'globe', target: 1, value: (s) => s.onlineWins },
];

export function evaluateAchievements(stats = {}) {
  const clean = stats && typeof stats === 'object' ? stats : {};
  return ACHIEVEMENTS.map((def) => {
    const raw = Number(def.value(clean) || 0);
    const current = Math.max(0, Math.min(def.target, Math.floor(raw)));
    return {
      ...def,
      current,
      unlocked: current >= def.target,
      progress: Math.max(0, Math.min(1, current / def.target)),
    };
  });
}

export function countUnlockedAchievements(stats = {}) {
  return evaluateAchievements(stats).filter((a) => a.unlocked).length;
}
