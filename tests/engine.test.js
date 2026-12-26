import assert from 'node:assert/strict';
import {
  MAIN_TRACK,
  HOME_COLUMNS,
  SAFE_INDICES,
  START_INDEX,
  STAR_INDICES,
  MAX_POS,
  createGameState,
  applyDiceRoll,
  applyTokenMove,
  getGlobalTrackIndex,
  getTokenCoords,
  pickAiMove,
  areValidMovesEquivalent,
} from '../shared/ludoEngine.js';
import { validateUsername } from '../shared/username.js';

// 1. Validate 52 unique main track squares
assert.equal(MAIN_TRACK.length, 52, 'Main track must have 52 cells');
const uniqueTrack = new Set(MAIN_TRACK.map(([r, c]) => `${r},${c}`));
assert.equal(uniqueTrack.size, 52, 'Main track cells must all be unique');

// Check consecutive steps are adjacent (or inner-corner diagonal)
for (let i = 0; i < 52; i += 1) {
  const [r1, c1] = MAIN_TRACK[i];
  const [r2, c2] = MAIN_TRACK[(i + 1) % 52];
  const dr = Math.abs(r1 - r2);
  const dc = Math.abs(c1 - c2);
  assert.ok(dr <= 1 && dc <= 1 && dr + dc >= 1, `Invalid jump at ${i}->${(i + 1) % 52}`);
}

// 2. Validate home columns do not overlap main track or each other
for (const [color, col] of Object.entries(HOME_COLUMNS)) {
  assert.equal(col.length, 5, `${color} home column must have 5 squares`);
  for (const [r, c] of col) {
    assert.ok(!uniqueTrack.has(`${r},${c}`), `${color} home cell overlaps main track`);
  }
}

// 3. Validate safe squares & start positions
assert.equal(SAFE_INDICES.size, 8, 'Must have 8 safe squares (4 starts + 4 stars)');
assert.deepEqual(
  Object.values(START_INDEX),
  [0, 13, 26, 39],
  'Start indices must be spaced by 13'
);
for (const s of STAR_INDICES) {
  assert.ok(SAFE_INDICES.has(s), `Star index ${s} must be safe`);
}

// 4. Test yard exit requires rolling 6
{
  let s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
  });
  const r5 = applyDiceRoll(s, 5);
  assert.equal(r5.autoPass, true);
  assert.equal(r5.state.turnIndex, 1, 'Rolling 5 with all tokens in yard passes turn');

  const r6 = applyDiceRoll(r5.state, 6);
  assert.equal(r6.autoPass, false);
  assert.equal(r6.state.validTokenIndices.length, 4);
  const m = applyTokenMove(r6.state, 0);
  assert.equal(m.state.players[0].tokens[0].pos, -1, 'Bob moved his token 0');
  assert.equal(m.state.players[1].tokens[0].pos, 0, 'Bob exited yard to pos 0');
  assert.equal(m.state.turnIndex, 1, 'Rolling 6 grants bonus roll');
}

// 5. Test triple-six forfeit
{
  let s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
  });
  s = applyDiceRoll(s, 6).state;
  s = applyTokenMove(s, 0).state;
  s = applyDiceRoll(s, 6).state;
  s = applyTokenMove(s, 0).state;
  const r3 = applyDiceRoll(s, 6);
  assert.equal(r3.autoPass, true);
  assert.equal(r3.reason, 'triple_six');
  assert.equal(r3.state.turnIndex, 1, 'Triple six passes turn immediately');
}

// 6. Test capture sends opponent back to yard & grants bonus roll
{
  let s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
  });
  s.players[0].tokens[0].pos = 2; // Red at global 2
  s.players[1].tokens[0].pos = 28; // Yellow at global (26+28)%52 = 2
  // Move yellow out of the way and put red at global 2 -> actually test red capturing yellow at global 5
  s.players[0].tokens[0].pos = 2; // global 2
  s.players[1].tokens[0].pos = 31; // (26+31)%52 = 5
  s = applyDiceRoll(s, 3).state;
  const res = applyTokenMove(s, 0);
  assert.equal(res.state.players[0].tokens[0].pos, 5);
  assert.equal(res.state.players[1].tokens[0].pos, -1, 'Captured yellow token returns to yard');
  assert.equal(res.state.turnIndex, 0, 'Capture grants bonus roll');
  assert.equal(res.state.players[0].stats.captures, 1);
  assert.equal(res.state.players[1].stats.lost, 1);
}

// 7. Test safe star protects from capture
{
  let s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
  });
  s.players[0].tokens[0].pos = 5; // global 5
  s.players[1].tokens[0].pos = 34; // (26+34)%52 = 8 (STAR SAFE!)
  s = applyDiceRoll(s, 3).state;
  const res = applyTokenMove(s, 0);
  assert.equal(res.state.players[1].tokens[0].pos, 34, 'Safe star prevents capture');
  assert.equal(res.state.turnIndex, 1, 'No bonus turn when landing on safe star without capture');
}

// 8. Test safe stack protects opponent pair
{
  let s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
    options: { safeStacks: true },
  });
  s.players[0].tokens[0].pos = 2; // global 2
  s.players[1].tokens[0].pos = 31; // global 5
  s.players[1].tokens[1].pos = 31; // global 5 (safe stack of 2!)
  s = applyDiceRoll(s, 3).state;
  const res = applyTokenMove(s, 0);
  assert.equal(res.state.players[1].tokens[0].pos, 31, 'Safe stack protects token 0');
  assert.equal(res.state.players[1].tokens[1].pos, 31, 'Safe stack protects token 1');
  assert.equal(res.state.players[0].stats.captures, 0);
}

// 9. Test exact home roll & quick mode victory
{
  let s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
    options: { mode: 'quick' },
  });
  assert.equal(s.players[0].tokens[0].pos, 0, 'Quick mode unlocks 1 token');
  s.players[0].tokens[0].pos = 54;
  s.players[0].tokens[1].pos = MAX_POS; // 1 already home
  const over = applyDiceRoll(s, 4);
  assert.equal(over.autoPass, true, 'Cannot overshoot home (54+4 > 56)');

  s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
    options: { mode: 'quick' },
  });
  s.players[0].tokens[0].pos = 54;
  s.players[0].tokens[1].pos = MAX_POS;
  s = applyDiceRoll(s, 2).state;
  const win = applyTokenMove(s, 0);
  assert.equal(win.state.phase, 'finished', 'Quick mode ends when 2 tokens reach home');
  assert.deepEqual(win.state.rankings, ['red', 'yellow']);
}

// 9b. First player home ends a 4-player match immediately and ranks everyone by progress
{
  let s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'green' },
      { id: 'p3', name: 'Cara', color: 'yellow' },
      { id: 'p4', name: 'Dan', color: 'blue' },
    ],
  });
  s.players[0].tokens[0].pos = MAX_POS;
  s.players[0].tokens[1].pos = MAX_POS;
  s.players[0].tokens[2].pos = MAX_POS;
  s.players[0].tokens[3].pos = 54; // red needs an exact 2
  s.players[3].tokens[0].pos = MAX_POS; // blue has 1 home -> should be ranked 2nd
  s.players[2].tokens[0].pos = 40; // yellow furthest along among the rest -> 3rd
  const rolled = applyDiceRoll(s, 2);
  assert.equal(rolled.autoPass, false);
  const win = applyTokenMove(rolled.state, 3);
  assert.equal(win.state.phase, 'finished', '4-player match must end as soon as first player finishes');
  assert.equal(win.state.rankings[0], 'red');
  assert.equal(win.state.rankings.length, 4, 'All four places must be ranked');
  assert.deepEqual(win.state.rankings, ['red', 'blue', 'yellow', 'green']);
  assert.equal(win.state.players.find((p) => p.color === 'green').rank, 4);
  assert.ok(win.events.some((e) => e.type === 'game_over'), 'game_over event must be emitted');
  assert.equal(win.state.subPhase, 'done');
  assert.equal(win.state.bonusTurnPending, false);
}

// 10. Test equivalent moves & coords
{
  const s = createGameState({
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
  });
  const rolled = applyDiceRoll(s, 6).state;
  assert.equal(areValidMovesEquivalent(rolled), true);
  assert.equal(getGlobalTrackIndex('yellow', 50), 24);
  const [ry, cy] = getTokenCoords('yellow', 0, 56);
  assert.ok(ry > 6 && ry < 7.5 && cy > 6 && cy < 9);
}

// 11. Test full simulated 4-bot game reaches completion without errors
{
  let s = createGameState({
    players: [
      { id: 'b1', name: 'Bot1', color: 'red', isBot: true, difficulty: 'pro' },
      { id: 'b2', name: 'Bot2', color: 'green', isBot: true, difficulty: 'medium' },
      { id: 'b3', name: 'Bot3', color: 'yellow', isBot: true, difficulty: 'easy' },
      { id: 'b4', name: 'Bot4', color: 'blue', isBot: true, difficulty: 'pro' },
    ],
  });
  let guard = 0;
  while (s.phase === 'playing' && guard < 2500) {
    guard += 1;
    const dice = Math.floor(Math.random() * 6) + 1;
    const rolled = applyDiceRoll(s, dice);
    assert.ok(!rolled.error, rolled.error);
    s = rolled.state;
    if (s.phase === 'playing' && s.subPhase === 'move') {
      const p = s.players[s.turnIndex];
      const pick = pickAiMove(s, p.color, p.difficulty);
      assert.ok(pick !== null, 'AI must pick a valid move');
      const moved = applyTokenMove(s, pick);
      assert.ok(!moved.error, moved.error);
      s = moved.state;
    }
  }
  assert.equal(s.phase, 'finished', `Full 4-bot game should finish (steps=${guard})`);
  assert.equal(s.rankings.length, 4);
}

// 12. Username validation tests
assert.equal(validateUsername('Player_1').valid, true);
assert.equal(validateUsername('ab').valid, false);
assert.equal(validateUsername('12345').valid, false);
assert.equal(validateUsername('bad name!').valid, false);
assert.equal(validateUsername('a'.repeat(19)).valid, false);

console.log('✅ All Ludoo engine tests passed!');
