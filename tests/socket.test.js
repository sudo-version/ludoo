import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const URL = process.env.TEST_URL || 'http://127.0.0.1:8080';

function connectClient() {
  return new Promise((resolve, reject) => {
    const s = io(URL, { transports: ['websocket'], reconnection: false });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

function emitAck(socket, event, ...args) {
  return new Promise((resolve) => {
    socket.emit(event, ...args, (res) => resolve(res));
  });
}

async function run() {
  // 1. Health + Security headers check
  const resHealth = await fetch(`${URL}/api/health`);
  const health = await resHealth.json();
  assert.equal(health.ok, true);
  assert.equal(health.uptime, undefined, 'Health must not leak internal uptime');
  assert.equal(resHealth.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(resHealth.headers.get('x-frame-options'), 'DENY');
  assert.equal(resHealth.headers.get('x-powered-by'), null, 'X-Powered-By must be disabled');
  assert.equal(resHealth.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal(resHealth.headers.get('x-permitted-cross-domain-policies'), 'none');
  assert.equal(resHealth.headers.get('origin-agent-cluster'), '?1');
  assert.ok(resHealth.headers.get('content-security-policy'), 'CSP header must be set');

  const c1 = await connectClient();
  const c2 = await connectClient();
  const attacker = await connectClient();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const dev1 = `test-device-1-${suffix}`;
  const dev2 = `test-device-2-${suffix}`;
  const name1 = `KingSec${suffix}`;
  const name2 = `QueenSec${suffix}`;

  try {
    // 2. Permanent username registration returns 64-hex authSecret
    const reg1 = await emitAck(c1, 'identity:register', { deviceId: dev1, username: name1 });
    assert.equal(reg1.ok, true);
    assert.equal(reg1.username, name1);
    assert.match(reg1.authSecret, /^[a-f0-9]{64}$/, 'Must issue 256-bit authSecret');

    // Attacker trying to hijack dev1 without secret or with fake secret -> REJECTED!
    const hijack1 = await emitAck(attacker, 'identity:register', { deviceId: dev1, username: name1 });
    assert.equal(hijack1.ok, false, 'Hijack without secret must be rejected');
    const hijack2 = await emitAck(attacker, 'identity:register', {
      deviceId: dev1,
      username: name1,
      authSecret: '0'.repeat(64),
    });
    assert.equal(hijack2.ok, false, 'Hijack with wrong secret must be rejected');

    // Owner with valid secret attempting to rename -> stays locked!
    const rename = await emitAck(c1, 'identity:register', {
      deviceId: dev1,
      username: `Other${suffix}`,
      authSecret: reg1.authSecret,
    });
    assert.equal(rename.ok, true);
    assert.equal(rename.alreadyLocked, true);
    assert.equal(rename.username, name1, 'Username must remain permanently locked');

    // Duplicate username rejected case-insensitively
    const dupe = await emitAck(c2, 'identity:register', { deviceId: dev2, username: name1.toLowerCase() });
    assert.equal(dupe.ok, false, 'Duplicate username must be rejected');

    const reg2 = await emitAck(c2, 'identity:register', { deviceId: dev2, username: name2 });
    assert.equal(reg2.ok, true);

    // 3. Private Room: AI named strictly "AI", zero deviceId/secret leakage!
    const created = await emitAck(c1, 'room:create', {
      playerCount: 3,
      mode: 'quick',
      turnTimer: 20,
      safeStacks: true,
    });
    assert.equal(created.ok, true);
    const code = created.room.code;

    const joined = await emitAck(c2, 'room:join', { code });
    assert.equal(joined.ok, true);
    const rawJson = JSON.stringify(joined.room);
    assert.ok(!rawJson.includes(dev1), 'Peer room payload must NOT leak host deviceId');
    assert.ok(!rawJson.includes(dev2), 'Room payload must NOT leak player deviceId');
    assert.ok(!rawJson.includes(reg1.authSecret), 'Room payload must NOT leak authSecret');

    // Add AI slot and verify its name is strictly "AI"
    // (wait for the specific room:state that includes the AI — a late-arriving join broadcast over
    //  high-latency networks must not be mistaken for the add_bot state)
    const aiStatePromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        c1.off('room:state', handler);
        reject(new Error('Timed out waiting for the room:state containing the AI member'));
      }, 8000);
      const handler = (payload) => {
        if (payload?.room?.members?.some((m) => m.isBot)) {
          clearTimeout(timer);
          c1.off('room:state', handler);
          resolve(payload);
        }
      };
      c1.on('room:state', handler);
    });
    const added = await emitAck(c1, 'room:add_bot', { difficulty: 'pro' });
    assert.equal(added.ok, true);
    const aiState = await aiStatePromise;
    const aiMember = aiState.room.members.find((m) => m.isBot);
    assert.equal(aiMember.name, 'AI', 'Bot display name must be strictly AI');

    const started = await emitAck(c1, 'room:start');
    assert.equal(started.ok, true);

    // Out-of-turn & invalid move checks
    const wrongTurn = await emitAck(c2, 'game:roll');
    assert.equal(wrongTurn.ok, false, 'Cannot roll out of turn');
    const badMove = await emitAck(c1, 'game:move', { tokenIndex: 99 });
    assert.equal(badMove.ok, false, 'Invalid tokenIndex rejected');

    // Valid roll
    const rolled = await emitAck(c1, 'game:roll');
    assert.equal(rolled.ok, true);

    // Chat broadcast
    const chatPromise = new Promise((resolve) => c2.once('game:chat', resolve));
    c1.emit('game:chat', { emoji: '🎲' });
    const chatMsg = await chatPromise;
    assert.equal(chatMsg.emoji, '🎲');

    await emitAck(c1, 'room:leave');
    await emitAck(c2, 'room:leave');

    // 4. Matchmaking: duplicate queue by same device must NOT self-match!
    const qSelf1 = await emitAck(c1, 'match:queue', { playerCount: 2, mode: 'classic' });
    assert.equal(qSelf1.matched, false);
    const qSelf2 = await emitAck(c1, 'match:queue', { playerCount: 2, mode: 'classic' });
    assert.equal(qSelf2.matched, false, 'Same device must never match against itself');

    // Matchmaking pairs two distinct live players
    const matchFound = new Promise((resolve) => c1.once('match:found', resolve));
    const q2 = await emitAck(c2, 'match:queue', { playerCount: 2, mode: 'classic' });
    assert.equal(q2.matched, true);
    await matchFound;

    // 5. Reserved impersonation username rejected
    const reserved = await emitAck(attacker, 'identity:register', {
      deviceId: `test-reserved-${suffix}`,
      username: 'admin',
    });
    assert.equal(reserved.ok, false, 'Reserved username must be rejected');

    // 6. CSP includes worker-src 'none' and form-action 'self'
    const csp = resHealth.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("worker-src 'none'"), 'CSP must include worker-src none');
    assert.ok(csp.includes("form-action 'self'"), 'CSP must include form-action self');
    assert.ok(csp.includes("frame-src 'none'"), 'CSP must include frame-src none');
    assert.ok(csp.includes("child-src 'none'"), 'CSP must include child-src none');
    assert.ok(csp.includes("manifest-src 'self'"), 'CSP must include manifest-src self');

    // 7. Rogue Cloud Run origin rejected by Socket.IO allowRequest / CORS
    const evilBlocked = await new Promise((resolve) => {
      const evil = io(URL, {
        transports: ['websocket'],
        reconnection: false,
        extraHeaders: { Origin: 'https://evil-attacker.run.app' },
      });
      const timer = setTimeout(() => {
        evil.disconnect();
        resolve(false);
      }, 2500);
      evil.on('connect_error', () => {
        clearTimeout(timer);
        evil.disconnect();
        resolve(true);
      });
      evil.on('connect', () => {
        clearTimeout(timer);
        evil.disconnect();
        resolve(false);
      });
    });
    assert.equal(evilBlocked, true, 'Cross-origin *.run.app attacker must be blocked');

    // 8. Departed player is completely detached from replacement AI
    await emitAck(c1, 'room:leave');
    const ghostRoll = await emitAck(c1, 'game:roll');
    assert.equal(ghostRoll.ok, false, 'Departed player cannot roll after leaving');
    await emitAck(c2, 'room:leave');

    // 9. Returning client after server restart preserves its existing 64-hex authSecret
    const keptSecret = 'a'.repeat(64);
    const restartDev = `test-restart-${suffix}`;
    const restartName = `KeepSec${suffix}`;
    const reReg = await emitAck(c1, 'identity:register', {
      deviceId: restartDev,
      username: restartName,
      authSecret: keptSecret,
    });
    assert.equal(reReg.ok, true);
    assert.equal(reReg.authSecret, keptSecret, 'Server must preserve client authSecret on fresh registration');
    const reVerify = await emitAck(c1, 'identity:register', {
      deviceId: restartDev,
      username: restartName,
      authSecret: keptSecret,
    });
    assert.equal(reVerify.ok, true);
    assert.equal(reVerify.alreadyLocked, true);
    const wrongVerify = await emitAck(attacker, 'identity:register', {
      deviceId: restartDev,
      username: restartName,
      authSecret: 'b'.repeat(64),
    });
    assert.equal(wrongVerify.ok, false, 'Wrong secret must still be rejected');

    // 10. Overlapping socket reconnect: disconnecting stale socket keeps player connected
    const dupRoom = await emitAck(c1, 'room:create', { playerCount: 2, mode: 'classic' });
    assert.equal(dupRoom.ok, true);
    const c1Dup = await connectClient();
    try {
      const dupReg = await emitAck(c1Dup, 'identity:register', {
        deviceId: restartDev,
        username: restartName,
        authSecret: keptSecret,
      });
      assert.equal(dupReg.ok, true);
      assert.ok(dupReg.activeRoom, 'Duplicate socket should reattach to active room');
      c1.disconnect();
      await new Promise((r) => setTimeout(r, 150));
      const checkStillThere = await emitAck(c1Dup, 'room:add_bot', { difficulty: 'pro' });
      assert.equal(checkStillThere.ok, true, 'Room must remain active after stale socket disconnects');

      // 11. Brief disconnect from lobby holds host seat & keeps room alive (e.g. sharing room code)
      const lobbyCode = dupRoom.room.code;
      c1Dup.disconnect();
      await new Promise((r) => setTimeout(r, 200));
      const c1Back = await connectClient();
      try {
        const backReg = await emitAck(c1Back, 'identity:register', {
          deviceId: restartDev,
          username: restartName,
          authSecret: keptSecret,
        });
        assert.equal(backReg.ok, true);
        assert.ok(backReg.activeRoom, 'Lobby must survive brief host disconnect');
        assert.equal(backReg.activeRoom.code, lobbyCode, 'Must reattach to the exact same lobby');
        await emitAck(c1Back, 'room:leave');
      } finally {
        c1Back.disconnect();
      }
    } finally {
      c1Dup.disconnect();
    }

    // 12. 3-player online matchmaking (Ludo King style 2 / 3 / 4 player queues)
    const c3 = await connectClient();
    const c4 = await connectClient();
    const c5 = await connectClient();
    try {
      for (const [idx, cli] of [c3, c4, c5].entries()) {
        const reg = await emitAck(cli, 'identity:register', {
          deviceId: `test-three-${idx}-${suffix}`,
          username: `Tri${idx}${suffix}`,
        });
        assert.equal(reg.ok, true, `3p registration ${idx} must succeed`);
      }
      const tri1 = await emitAck(c3, 'match:queue', { playerCount: 3, mode: 'classic' });
      assert.equal(tri1.matched, false, 'First of three stays queued');
      const tri2 = await emitAck(c4, 'match:queue', { playerCount: 3, mode: 'classic' });
      assert.equal(tri2.matched, false, 'Second of three stays queued');
      const foundOnC3 = new Promise((resolve) => c3.once('match:found', resolve));
      const stateOnC3 = new Promise((resolve) => {
        const handler = (payload) => {
          if (payload?.room?.status === 'playing') {
            c3.off('room:state', handler);
            resolve(payload);
          }
        };
        c3.on('room:state', handler);
      });
      const tri3 = await emitAck(c5, 'match:queue', { playerCount: 3, mode: 'classic' });
      assert.equal(tri3.matched, true, 'Third player completes the 3-player match');
      await foundOnC3;
      const triState = await stateOnC3;
      assert.equal(triState.room.members.length, 3, 'Room must contain exactly 3 players');
      assert.equal(triState.room.gameState.players.length, 3, 'Game must start with 3 players');
      assert.deepEqual(triState.room.members.map((m) => m.color).sort(), ['green', 'red', 'yellow']);
      for (const cli of [c3, c4, c5]) {
        await emitAck(cli, 'room:leave');
      }
    } finally {
      c3.disconnect();
      c4.disconnect();
      c5.disconnect();
    }

    console.log('✅ All hardened security & Socket.IO multiplayer tests passed!');
  } finally {
    c1.disconnect();
    c2.disconnect();
    attacker.disconnect();
  }
}

run().catch((err) => {
  console.error('❌ Security/socket test failed:', err);
  process.exit(1);
});
