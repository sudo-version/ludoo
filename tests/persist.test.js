import assert from 'node:assert/strict';

// Minimal in-memory localStorage shim so storage.js runs in Node exactly as on the web
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const {
  createGameState,
  applyDiceRoll,
  applyTokenMove,
} = await import('../shared/ludoEngine.js');
const {
  sanitizeSavedGameState,
  saveOfflineMatch,
  getSavedOfflineMatch,
  clearSavedOfflineMatch,
  getPrefs,
  savePrefs,
  getStats,
  recordMatchStats,
} = await import('../src/utils/storage.js');

// 1. Prefs round-trip including new smartHints flag
{
  const defaults = getPrefs();
  assert.equal(defaults.smartHints, true);
  assert.equal(defaults.autoMoveSingle, true);
  savePrefs({ muted: true, autoMoveSingle: false, safeStacks: false, smartHints: false });
  const saved = getPrefs();
  assert.deepEqual(saved, { muted: true, autoMoveSingle: false, safeStacks: false, smartHints: false });
  savePrefs({ muted: false, autoMoveSingle: true, safeStacks: true, smartHints: true });
}

// 2. Offline match checkpoint save + restore
{
  let gs = createGameState({
    players: [
      { id: 'local-0', name: 'Alice', color: 'red', isBot: false },
      { id: 'ai-1', name: 'AI', color: 'yellow', isBot: true, difficulty: 'pro' },
    ],
    options: { mode: 'quantum', safeStacks: true, turnTimer: 20, autoMoveSingle: true },
  });
  const rolled = applyDiceRoll(gs, 1);
  assert.equal(rolled.autoPass, false, 'Quantum mode launches on 1');
  gs = applyTokenMove(rolled.state, 0).state;
  assert.equal(gs.subPhase, 'roll');

  saveOfflineMatch(gs);
  const restored = getSavedOfflineMatch();
  assert.ok(restored, 'Saved match must restore');
  assert.equal(restored.phase, 'playing');
  assert.equal(restored.options.mode, 'quantum');
  assert.equal(restored.options.tokensToWin, 3);
  assert.equal(restored.players.length, 2);
  assert.equal(restored.players[0].tokens[0].pos, 0);
  assert.equal(restored.players[1].isBot, true);
  assert.equal(restored.players[1].name, 'AI');
  assert.equal(restored.turnIndex, gs.turnIndex);
  assert.equal(restored.subPhase, gs.subPhase);
  assert.deepEqual(restored.validTokenIndices, gs.validTokenIndices);
  assert.equal(restored.lastDice, gs.lastDice);
  assert.equal(restored.players[0].stats.rolls, 1);

  // Restored state must be directly playable by the engine
  const again = applyDiceRoll(restored, 6);
  assert.ok(!again.error, again.error);
  if (!again.autoPass) {
    const moved = applyTokenMove(again.state, again.state.validTokenIndices[0]);
    assert.ok(!moved.error, moved.error);
  }

  clearSavedOfflineMatch();
  assert.equal(getSavedOfflineMatch(), null);
}

// 3. Mid-move checkpoint (subPhase === 'move') round-trips validTokenIndices
{
  const gs = createGameState({
    players: [
      { id: 'local-0', name: 'Alice', color: 'red', isBot: false },
      { id: 'ai-1', name: 'AI', color: 'green', isBot: true, difficulty: 'medium' },
    ],
  });
  const rolled = applyDiceRoll(gs, 6);
  saveOfflineMatch(rolled.state);
  const restored = getSavedOfflineMatch();
  assert.ok(restored);
  assert.equal(restored.subPhase, 'move');
  assert.equal(restored.dice, 6);
  assert.deepEqual(restored.validTokenIndices, [0, 1, 2, 3]);
  clearSavedOfflineMatch();
}

// 4. Corrupted / malicious checkpoints are rejected safely
{
  localStorage.setItem('ludoo_saved_match_v1', '{not valid json');
  assert.equal(getSavedOfflineMatch(), null);

  const gs = createGameState({
    players: [
      { id: 'local-0', name: 'Alice', color: 'red', isBot: false },
      { id: 'ai-1', name: 'AI', color: 'green', isBot: true, difficulty: 'medium' },
    ],
  });
  assert.equal(sanitizeSavedGameState(null), null);
  assert.equal(sanitizeSavedGameState({ ...gs, phase: 'finished' }), null);
  assert.equal(sanitizeSavedGameState({ ...gs, options: { ...gs.options, mode: 'hacked' } }), null);

  const badPos = JSON.parse(JSON.stringify(gs));
  badPos.players[0].tokens[0].pos = 999;
  assert.equal(sanitizeSavedGameState(badPos), null, 'Out-of-range token pos must be rejected');

  const badColor = JSON.parse(JSON.stringify(gs));
  badColor.players[0].color = 'pink';
  assert.equal(sanitizeSavedGameState(badColor), null, 'Unknown color must be rejected');

  const dupColor = JSON.parse(JSON.stringify(gs));
  dupColor.players[1].color = 'red';
  assert.equal(sanitizeSavedGameState(dupColor), null, 'Duplicate player colors must be rejected');

  const missingToken = JSON.parse(JSON.stringify(gs));
  missingToken.players[0].tokens.pop();
  assert.equal(sanitizeSavedGameState(missingToken), null, 'Missing token must be rejected');

  const badMove = JSON.parse(JSON.stringify(gs));
  badMove.subPhase = 'move';
  badMove.dice = null;
  assert.equal(sanitizeSavedGameState(badMove), null, 'Move phase without dice must be rejected');

  // XSS-ish strings in names are capped, never trusted as markup
  const longName = JSON.parse(JSON.stringify(gs));
  longName.players[0].name = '<img src=x onerror=alert(1)>' + 'A'.repeat(200);
  const sanitized = sanitizeSavedGameState(longName);
  assert.ok(sanitized);
  assert.ok(sanitized.players[0].name.length <= 24);
  clearSavedOfflineMatch();
}

// 5. Stats: XP, level-ups, per-mode and online wins, backward compatibility
{
  const before = getStats();
  assert.equal(before.xp, 0);
  assert.equal(before.classicWins, 0);

  // Legacy stats payload without the new fields must load with safe defaults
  localStorage.setItem(
    'ludoo_stats_v1',
    JSON.stringify({ games: 3, wins: 1, captures: 4, sixes: 9, streak: 0, bestStreak: 1 })
  );
  const legacy = getStats();
  assert.equal(legacy.games, 3);
  assert.equal(legacy.xp, 0);
  assert.equal(legacy.quantumWins, 0);

  // Fresh stats: first classic win (0 extra) = 150 XP -> Level 2 + level up
  localStorage.removeItem('ludoo_stats_v1');
  const r1 = recordMatchStats({ won: true, rank: 1, captures: 0, sixes: 0, mode: 'classic', online: false });
  assert.equal(r1.xpGain, 150);
  assert.equal(r1.leveledUp, true);
  assert.equal(r1.level, 2);
  assert.equal(r1.stats.xp, 150);
  assert.equal(r1.stats.classicWins, 1);
  assert.equal(getStats().xp, 150);

  // Online quantum win awards mode + online counters
  const r2 = recordMatchStats({ won: true, rank: 1, captures: 2, sixes: 2, mode: 'quantum', online: true });
  assert.equal(r2.xpGain, Math.round((40 + 110 + 24 + 8) * 1.25 * 1.15));
  assert.equal(getStats().quantumWins, 1);
  assert.equal(getStats().onlineWins, 1);

  // Loss resets streak but still grants base XP
  const r3 = recordMatchStats({ won: false, rank: 2, captures: 0, sixes: 0, mode: 'quick', online: false });
  assert.ok(r3.xpGain > 0);
  assert.equal(getStats().streak, 0);
  assert.equal(getStats().quickWins, 0);
}

console.log('✅ All Ludoo persistence & stats tests passed!');
