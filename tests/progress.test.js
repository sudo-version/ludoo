import assert from 'node:assert/strict';
import {
  TIERS,
  xpThresholdForLevel,
  getLevelFromXp,
  getTierForLevel,
  getProgression,
  calcMatchXp,
  calcMatchCoins,
  calcDailyBonus,
  DICE_SKINS,
  getDiceSkin,
  evaluateAchievements,
  countUnlockedAchievements,
} from '../shared/progress.js';

// 1. Threshold progression is monotonic and self-consistent
assert.equal(xpThresholdForLevel(1), 0);
assert.equal(xpThresholdForLevel(2), 150);
assert.equal(xpThresholdForLevel(3), 400);
assert.equal(xpThresholdForLevel(4), 750);
for (let lv = 1; lv <= 40; lv += 1) {
  assert.ok(xpThresholdForLevel(lv + 1) > xpThresholdForLevel(lv), 'Thresholds must strictly increase');
  assert.equal(getLevelFromXp(xpThresholdForLevel(lv)), lv, `Threshold for level ${lv} must map back`);
  assert.equal(getLevelFromXp(xpThresholdForLevel(lv) - 1), Math.max(1, lv - 1));
}
assert.equal(getLevelFromXp(0), 1);
assert.equal(getLevelFromXp(-50), 1);

// 2. Tier thresholds
assert.equal(getTierForLevel(1).id, 'rookie');
assert.equal(getTierForLevel(3).id, 'bronze');
assert.equal(getTierForLevel(6).id, 'silver');
assert.equal(getTierForLevel(10).id, 'gold');
assert.equal(getTierForLevel(14).id, 'platinum');
assert.equal(getTierForLevel(18).id, 'diamond');
assert.equal(getTierForLevel(24).id, 'legend');
assert.equal(TIERS[0].minLevel, 1);

// 3. Progression snapshot
{
  const p0 = getProgression(0);
  assert.equal(p0.level, 1);
  assert.equal(p0.progress, 0);
  assert.equal(p0.xpToNext, 150);
  assert.equal(p0.tier.id, 'rookie');
  assert.equal(p0.nextTier.id, 'bronze');

  const p1 = getProgression(225);
  assert.equal(p1.level, 2);
  assert.equal(p1.currentLevelXp, 75);
  assert.equal(p1.levelSpanXp, 250);
  assert.equal(p1.progress, 75 / 250);
  assert.equal(p1.xpToNext, 175);
}

// 4. Match XP formula
assert.equal(calcMatchXp({}), 40);
assert.equal(calcMatchXp({ won: true }), 150);
assert.equal(calcMatchXp({ won: false, rank: 2 }), 85);
assert.equal(calcMatchXp({ won: false, rank: 3 }), 60);
assert.equal(calcMatchXp({ won: false, rank: 4, captures: 2, sixes: 3 }), 40 + 24 + 12);
assert.equal(calcMatchXp({ won: false, captures: 999, sixes: 999 }), 40 + 12 * 12 + 15 * 4, 'XP bonuses are capped');
assert.equal(calcMatchXp({ won: true, mode: 'quantum' }), Math.round(150 * 1.25));
assert.equal(calcMatchXp({ won: true, mode: 'quick' }), Math.round(150 * 0.85));
assert.equal(calcMatchXp({ won: true, online: true }), Math.round(150 * 1.15));

// 5. Achievements
{
  const none = evaluateAchievements({});
  assert.equal(none.length, 14);
  assert.equal(countUnlockedAchievements({}), 0);
  assert.ok(none.every((a) => !a.unlocked));

  const busyStats = {
    games: 20,
    wins: 25,
    bestStreak: 7,
    captures: 100,
    sixes: 50,
    classicWins: 1,
    quickWins: 1,
    quantumWins: 1,
    onlineWins: 1,
  };
  const busy = evaluateAchievements(busyStats);
  assert.equal(countUnlockedAchievements(busyStats), 14);
  assert.ok(busy.every((a) => a.unlocked && a.progress === 1));

  const partial = evaluateAchievements({ games: 2, wins: 1, captures: 5, sixes: 10, bestStreak: 1, quantumWins: 1 });
  const byId = Object.fromEntries(partial.map((a) => [a.id, a]));
  assert.equal(byId.first_match.unlocked, true);
  assert.equal(byId.first_win.unlocked, true);
  assert.equal(byId.quantum_win.unlocked, true);
  assert.equal(byId.wins_5.unlocked, false);
  assert.equal(byId.wins_5.current, 1);
  assert.equal(byId.wins_5.progress, 1 / 5);
  assert.equal(byId.captures_100.current, 5);
  assert.equal(byId.quick_win.unlocked, false);
}

// 6. Match coins formula
assert.equal(calcMatchCoins({}), 20);
assert.equal(calcMatchCoins({ won: true }), 90);
assert.equal(calcMatchCoins({ won: false, rank: 2 }), 50);
assert.equal(calcMatchCoins({ won: false, rank: 3 }), 32);
assert.equal(calcMatchCoins({ won: false, rank: 4, captures: 2 }), 26);
assert.equal(calcMatchCoins({ won: false, captures: 999 }), 20 + 12 * 3, 'Capture coin bonus is capped');
assert.equal(calcMatchCoins({ won: true, mode: 'quantum' }), Math.round(90 * 1.25));
assert.equal(calcMatchCoins({ won: true, mode: 'quick' }), Math.round(90 * 0.85));
assert.equal(calcMatchCoins({ won: true, online: true }), Math.round(90 * 1.2));

// 7. Daily bonus progression
assert.equal(calcDailyBonus(1), 60);
assert.equal(calcDailyBonus(2), 80);
assert.equal(calcDailyBonus(7), 180);
assert.equal(calcDailyBonus(99), 180, 'Daily bonus is capped at day 7');
assert.equal(calcDailyBonus(0), 60);
assert.equal(calcDailyBonus('nonsense'), 60);

// 8. Dice skins catalog
assert.equal(DICE_SKINS.length, 4);
assert.equal(getDiceSkin('ivory').cost, 0);
assert.equal(getDiceSkin('ruby').cost, 250);
assert.equal(getDiceSkin('obsidian').cost, 450);
assert.equal(getDiceSkin('neon').cost, 700);
assert.equal(getDiceSkin('does-not-exist').id, 'ivory');
assert.equal(new Set(DICE_SKINS.map((s) => s.id)).size, DICE_SKINS.length, 'Skin ids must be unique');

console.log('✅ All Ludoo progression tests passed!');
