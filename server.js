import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import {
  ACTIVE_COLORS_BY_COUNT,
  createGameState,
  applyDiceRoll,
  applyTokenMove,
  getCurrentPlayer,
  pickAiMove,
  areValidMovesEquivalent,
} from './shared/ludoEngine.js';
import { validateUsername } from './shared/username.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 8080);
// Hosted behind a trusted reverse proxy (Cloud Run, Render, Railway, Fly, nginx, ...)
const IS_CLOUD_RUN = Boolean(process.env.K_SERVICE);
const IS_RENDER = Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL);
const IS_PROXIED = Boolean(
  IS_CLOUD_RUN ||
    IS_RENDER ||
    process.env.TRUST_PROXY === '1' ||
    process.env.NODE_ENV === 'production'
);
const HOST = process.env.HOST || (IS_PROXIED ? '0.0.0.0' : '127.0.0.1');
const DIST_DIR = path.join(__dirname, 'dist');
const DATA_DIR = path.join(__dirname, '.data');
const IDENTITIES_FILE = path.join(DATA_DIR, 'identities.json');

const MAX_ROOMS = 500;
const MAX_IDENTITIES = 50_000;
const MAX_SOCKETS = 2_000;
const AI_NAME = 'AI';

const QUICK_CHATS = new Set([
  'Good luck!',
  'Nice move!',
  'Hurry up!',
  'Oh no!',
  'So close!',
  'Well played!',
  'Oops!',
  'Rematch?',
  'Good game!',
  "Let's go!",
  'Nice try!',
  'One more!',
]);
const ALLOWED_EMOJIS = new Set([
  '🎲', '🔥', '😂', '😱', '👏', '😎', '👑', '😭', '🎉', '⚡',
  '🤝', '😅', '🙌', '💪', '🚀',
]);
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEVICE_ID_RE = /^[a-zA-Z0-9_-]{8,100}$/;
const SECRET_RE = /^[a-f0-9]{64}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// ---------------------------------------------------------------------------
// Constant-time string comparison & rate limiting helpers
// ---------------------------------------------------------------------------
function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function makeSlidingLimiter(maxHits, windowMs) {
  const buckets = new Map();
  setInterval(() => {
    const cutoff = Date.now() - windowMs * 2;
    for (const [k, hits] of buckets.entries()) {
      const kept = hits.filter((t) => t > cutoff);
      if (kept.length === 0) buckets.delete(k);
      else buckets.set(k, kept);
    }
  }, Math.max(windowMs, 30_000)).unref?.();

  return (key) => {
    const now = Date.now();
    const minTs = now - windowMs;
    const prev = buckets.get(key) || [];
    const recent = prev.filter((t) => t > minTs);
    if (recent.length >= maxHits) {
      buckets.set(key, recent);
      return false;
    }
    recent.push(now);
    buckets.set(key, recent);
    return true;
  };
}

function makeSocketLimiter(maxHits, windowMs) {
  let hits = [];
  return () => {
    const now = Date.now();
    const minTs = now - windowMs;
    if (hits.length > 0 && hits[0] <= minTs) {
      hits = hits.filter((t) => t > minTs);
    }
    if (hits.length >= maxHits) return false;
    hits.push(now);
    return true;
  };
}

const httpApiLimit = makeSlidingLimiter(80, 60_000);
const httpRegLimit = makeSlidingLimiter(12, 60_000);

function getClientIp(req) {
  // Express resolves req.ip safely using `trust proxy: 1` (last proxy hop, never spoofable [0])
  if (typeof req.ip === 'string' && req.ip.length > 0) {
    return req.ip.slice(0, 64);
  }
  return req.socket?.remoteAddress || 'unknown';
}

function normalizeOrigin(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return null;
  }
}

// Exact, environment-configurable origin allowlist (no wildcards).
// Set PUBLIC_URL and/or PUBLIC_ORIGINS (comma separated) to the domain(s) that host the web client.
// The two original domains are kept as built-in defaults so existing installs and the old backend
// keep working; they can be removed later once everything runs on your own domain.
const DEFAULT_ALLOWED_ORIGINS = [
  'https://ludooo.cloud.run',
  'https://ludo-royal-1064662560851.asia-southeast1.run.app',
];
const NATIVE_APP_ORIGINS = ['capacitor://localhost', 'https://localhost'];
const ENV_ALLOWED_ORIGINS = [
  ...(process.env.PUBLIC_ORIGINS || '').split(','),
  process.env.PUBLIC_URL || '',
  process.env.ALLOWED_ORIGIN || '',
  // Render injects RENDER_EXTERNAL_URL (e.g. https://ludoo.onrender.com) automatically
  process.env.RENDER_EXTERNAL_URL || '',
]
  .map(normalizeOrigin)
  .filter(Boolean);
const EXACT_ALLOWED_ORIGINS = new Set([
  ...DEFAULT_ALLOWED_ORIGINS,
  ...NATIVE_APP_ORIGINS,
  ...ENV_ALLOWED_ORIGINS,
]);

function isAllowedOrigin(origin) {
  if (!origin) return true; // Non-browser clients / same-origin
  try {
    const parsed = new URL(origin);
    const normalized = `${parsed.protocol}//${parsed.host}`.toLowerCase();
    if (EXACT_ALLOWED_ORIGINS.has(normalized)) return true;
    const host = parsed.hostname.toLowerCase();
    // Allow local dev origins only outside hosted/production mode
    if (!IS_PROXIED && (host === 'localhost' || host === '127.0.0.1')) {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    return false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Identity registry (permanent locked username + SHA-256 hashed 256-bit secret)
// ---------------------------------------------------------------------------
// deviceId -> { username, secretHash }
const deviceRecords = new Map();
const usernameToDevice = new Map(); // lowercase username -> deviceId

function hashSecret(secret) {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

function loadIdentities() {
  try {
    if (!fs.existsSync(IDENTITIES_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(IDENTITIES_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    for (const [deviceId, value] of Object.entries(raw)) {
      if (FORBIDDEN_KEYS.has(deviceId) || !DEVICE_ID_RE.test(deviceId)) continue;
      if (
        value &&
        typeof value === 'object' &&
        typeof value.username === 'string' &&
        typeof value.secretHash === 'string' &&
        SECRET_RE.test(value.secretHash)
      ) {
        deviceRecords.set(deviceId, { username: value.username, secretHash: value.secretHash });
        usernameToDevice.set(value.username.toLowerCase(), deviceId);
      }
    }
  } catch {
    // Ignore read errors on ephemeral storage
  }
}

let saveTimer = null;
function writeIdentitiesNow() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const obj = Object.create(null);
    for (const [k, v] of deviceRecords.entries()) {
      obj[k] = { username: v.username, secretHash: v.secretHash };
    }
    const tmpFile = `${IDENTITIES_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, IDENTITIES_FILE);
  } catch {
    // Ignore write errors on read-only storage
  }
}

function scheduleSaveIdentities() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    writeIdentitiesNow();
  }, 600);
}

loadIdentities();

function registerOrVerifyIdentity(deviceId, rawUsername, providedSecret) {
  if (typeof deviceId !== 'string' || !DEVICE_ID_RE.test(deviceId)) {
    return { ok: false, error: 'Unable to verify profile. Please refresh and try again.' };
  }

  // Already registered -> require matching cryptographic secret!
  if (deviceRecords.has(deviceId)) {
    const rec = deviceRecords.get(deviceId);
    if (typeof providedSecret !== 'string' || !SECRET_RE.test(providedSecret)) {
      return { ok: false, error: 'This username is already locked.' };
    }
    if (!safeEqualHex(hashSecret(providedSecret), rec.secretHash)) {
      return { ok: false, error: 'Unable to verify username ownership.' };
    }
    return { ok: true, username: rec.username, alreadyLocked: true };
  }

  if (deviceRecords.size >= MAX_IDENTITIES) {
    return { ok: false, error: 'Too many active profiles right now. Please try later.' };
  }

  const check = validateUsername(rawUsername);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const lower = check.username.toLowerCase();
  const owner = usernameToDevice.get(lower);
  if (owner && owner !== deviceId) {
    return { ok: false, error: 'That username is already taken. Try another one.' };
  }

  const authSecret =
    typeof providedSecret === 'string' && SECRET_RE.test(providedSecret)
      ? providedSecret
      : crypto.randomBytes(32).toString('hex');
  deviceRecords.set(deviceId, {
    username: check.username,
    secretHash: hashSecret(authSecret),
  });
  usernameToDevice.set(lower, deviceId);
  scheduleSaveIdentities();

  return {
    ok: true,
    username: check.username,
    authSecret,
    alreadyLocked: false,
  };
}

// ---------------------------------------------------------------------------
// Room & matchmaking state (zero exposure of private deviceIds to peers!)
// ---------------------------------------------------------------------------
const rooms = new Map();
const deviceToRoom = new Map();
const queues = new Map();
const onlineSockets = new Map();

function generateRoomCode() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += ROOM_CHARS[crypto.randomInt(0, ROOM_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `LR${crypto.randomInt(1000, 9999)}`;
}

function generateSeatId() {
  return `s_${crypto.randomBytes(6).toString('hex')}`;
}

function sanitizeOptions(opts = {}) {
  if (!opts || typeof opts !== 'object') opts = {};
  const playerCount = [2, 3, 4].includes(Number(opts.playerCount)) ? Number(opts.playerCount) : 4;
  const mode = ['classic', 'quick', 'quantum'].includes(opts.mode) ? opts.mode : 'classic';
  const safeStacks = opts.safeStacks !== false;
  const allowedTimers = [0, 15, 20, 30];
  const turnTimer = allowedTimers.includes(Number(opts.turnTimer)) ? Number(opts.turnTimer) : 20;
  const autoMoveSingle = opts.autoMoveSingle !== false;
  return { playerCount, mode, safeStacks, turnTimer, autoMoveSingle };
}

/**
 * Serializes room state safely — NEVER leaks any player's private deviceId or authSecret!
 */
function serializeRoom(room, viewerDeviceId = null) {
  const hostMember = room.members.find((m) => m.id === room.hostId);
  const idToSeat = new Map(room.members.map((m) => [m.id, m.seatId]));

  let safeGameState = null;
  if (room.gameState) {
    safeGameState = {
      ...room.gameState,
      players: room.gameState.players.map((p) => ({
        ...p,
        id: idToSeat.get(p.id) || p.color,
        isYou: viewerDeviceId ? p.id === viewerDeviceId : false,
      })),
    };
  }

  return {
    code: room.code,
    hostSeatId: hostMember?.seatId || null,
    isViewerHost: Boolean(viewerDeviceId && room.hostId === viewerDeviceId),
    status: room.status,
    isQuickMatch: Boolean(room.isQuickMatch),
    options: room.options,
    members: room.members.map((m) => ({
      seatId: m.seatId,
      name: m.isBot ? AI_NAME : m.name,
      color: m.color,
      isBot: m.isBot,
      difficulty: m.isBot ? (m.difficulty || 'pro') : undefined,
      connected: m.isBot ? true : m.connected,
      isHost: m.id === room.hostId,
      isYou: viewerDeviceId ? m.id === viewerDeviceId : false,
    })),
    gameState: safeGameState,
    turnEndsAt: room.turnEndsAt || null,
    seq: room.seq,
    updatedAt: room.updatedAt,
  };
}

function clearRoomTimers(room) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (room.turnTimerHandle) {
    clearTimeout(room.turnTimerHandle);
    room.turnTimerHandle = null;
  }
  if (room.autoMoveTimer) {
    clearTimeout(room.autoMoveTimer);
    room.autoMoveTimer = null;
  }
  for (const timer of room.disconnectTimers.values()) {
    clearTimeout(timer);
  }
  room.disconnectTimers.clear();
}

function emitRoomState(room, events = []) {
  room.seq += 1;
  room.updatedAt = Date.now();
  // Send personalized view per socket so `isYou` & `isViewerHost` are accurate with zero ID leakage
  const roomSockets = io.sockets.adapter.rooms.get(room.code);
  if (!roomSockets) return;
  for (const socketId of roomSockets) {
    const s = io.sockets.sockets.get(socketId);
    if (!s) continue;
    s.emit('room:state', {
      room: serializeRoom(room, s.data.deviceId || null),
      events,
    });
  }
}

function removeFromAllQueues(deviceId) {
  for (const [key, list] of queues.entries()) {
    const next = list.filter((entry) => entry.deviceId !== deviceId);
    queues.set(key, next);
    if (next.length !== list.length) {
      broadcastQueueUpdate(key);
    }
  }
}

function broadcastQueueUpdate(key) {
  const list = queues.get(key) || [];
  const [countStr] = key.split('-');
  const needed = Number(countStr) || 2;
  for (const entry of list) {
    io.to(entry.socketId).emit('match:waiting', {
      key,
      current: list.length,
      needed,
    });
  }
}

function scheduleRoomTurnTimer(room) {
  if (room.turnTimerHandle) {
    clearTimeout(room.turnTimerHandle);
    room.turnTimerHandle = null;
  }
  room.turnEndsAt = null;
  if (room.status !== 'playing' || !room.gameState || room.gameState.phase !== 'playing') return;

  const current = getCurrentPlayer(room.gameState);
  if (!current || current.isBot) return;

  const seconds = room.options.turnTimer;
  if (!seconds || seconds <= 0) return;

  room.turnEndsAt = Date.now() + seconds * 1000;
  room.turnTimerHandle = setTimeout(() => {
    room.turnTimerHandle = null;
    if (room.status !== 'playing' || !room.gameState || room.gameState.phase !== 'playing') return;
    const p = getCurrentPlayer(room.gameState);
    if (!p || p.id !== current.id) return;

    if (room.gameState.subPhase === 'roll') {
      performServerRoll(room, p.id, true);
    } else if (room.gameState.subPhase === 'move') {
      const pick = pickAiMove(room.gameState, p.color, 'pro');
      if (pick !== null) {
        performServerMove(room, p.id, pick, true);
      }
    }
  }, seconds * 1000);
}

function scheduleBotIfNeeded(room) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (room.status !== 'playing' || !room.gameState || room.gameState.phase !== 'playing') return;

  const current = getCurrentPlayer(room.gameState);
  if (!current || !current.isBot) {
    scheduleRoomTurnTimer(room);
    return;
  }

  room.turnEndsAt = null;
  const delay = room.gameState.subPhase === 'roll' ? 1650 : 1500;
  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (room.status !== 'playing' || !room.gameState || room.gameState.phase !== 'playing') return;
    const p = getCurrentPlayer(room.gameState);
    if (!p || !p.isBot) return;

    if (room.gameState.subPhase === 'roll') {
      performServerRoll(room, p.id, false);
    } else if (room.gameState.subPhase === 'move') {
      const pick = pickAiMove(room.gameState, p.color, p.difficulty || 'pro');
      if (pick !== null) {
        performServerMove(room, p.id, pick, false);
      }
    }
  }, delay);
}

function performServerRoll(room, actorId, wasAuto = false) {
  if (room.status !== 'playing' || !room.gameState) return { ok: false, error: 'Match is not active.' };
  const current = getCurrentPlayer(room.gameState);
  if (!current || current.id !== actorId) return { ok: false, error: 'Not your turn.' };
  if (room.gameState.subPhase !== 'roll') return { ok: false, error: 'Move a token first.' };

  const dice = crypto.randomInt(1, 7);
  const result = applyDiceRoll(room.gameState, dice);
  if (result.error) return { ok: false, error: result.error };

  room.gameState = result.state;
  const events = [...result.events];
  if (wasAuto) events.push({ type: 'auto_action', color: current.color });

  const nextCurrent = getCurrentPlayer(room.gameState);
  const shouldAutoMove =
    room.options.autoMoveSingle &&
    !result.autoPass &&
    room.gameState.phase === 'playing' &&
    room.gameState.subPhase === 'move' &&
    nextCurrent &&
    !nextCurrent.isBot &&
    areValidMovesEquivalent(room.gameState);

  scheduleRoomTurnTimer(room);
  emitRoomState(room, events);

  if (shouldAutoMove) {
    const autoToken = room.gameState.validTokenIndices[0];
    if (room.autoMoveTimer) clearTimeout(room.autoMoveTimer);
    room.autoMoveTimer = setTimeout(() => {
      room.autoMoveTimer = null;
      if (
        room.status === 'playing' &&
        room.gameState &&
        room.gameState.phase === 'playing' &&
        room.gameState.subPhase === 'move' &&
        getCurrentPlayer(room.gameState)?.id === actorId &&
        room.gameState.validTokenIndices.includes(autoToken)
      ) {
        performServerMove(room, actorId, autoToken, false);
      }
    }, 1500);
  } else {
    scheduleBotIfNeeded(room);
  }

  return { ok: true, dice };
}

function performServerMove(room, actorId, tokenIndex, wasAuto = false) {
  if (room.status !== 'playing' || !room.gameState) return { ok: false, error: 'Match is not active.' };
  const current = getCurrentPlayer(room.gameState);
  if (!current || current.id !== actorId) return { ok: false, error: 'Not your turn.' };
  if (room.gameState.subPhase !== 'move') return { ok: false, error: 'Roll the dice first.' };
  const idx = Number(tokenIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx > 3) return { ok: false, error: 'Invalid token.' };

  if (room.autoMoveTimer) {
    clearTimeout(room.autoMoveTimer);
    room.autoMoveTimer = null;
  }

  const result = applyTokenMove(room.gameState, idx);
  if (result.error) return { ok: false, error: result.error };

  room.gameState = result.state;
  const events = [...result.events];
  if (wasAuto) events.push({ type: 'auto_action', color: current.color });

  if (room.gameState.phase === 'finished') {
    room.status = 'finished';
    room.turnEndsAt = null;
    if (room.turnTimerHandle) {
      clearTimeout(room.turnTimerHandle);
      room.turnTimerHandle = null;
    }
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
    emitRoomState(room, events);
    return { ok: true };
  }

  scheduleRoomTurnTimer(room);
  emitRoomState(room, events);
  scheduleBotIfNeeded(room);
  return { ok: true };
}

function createRoom({ hostId, hostName, options, isQuickMatch = false }) {
  if (rooms.size >= MAX_ROOMS) return null;
  const safeOpts = sanitizeOptions(options);
  const colors = ACTIVE_COLORS_BY_COUNT[safeOpts.playerCount];
  const code = generateRoomCode();
  const room = {
    code,
    hostId,
    status: 'lobby',
    isQuickMatch,
    options: safeOpts,
    members: [
      {
        id: hostId,
        seatId: generateSeatId(),
        name: hostName,
        color: colors[0],
        isBot: false,
        connected: true,
      },
    ],
    gameState: null,
    turnEndsAt: null,
    botTimer: null,
    turnTimerHandle: null,
    autoMoveTimer: null,
    disconnectTimers: new Map(),
    seq: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  rooms.set(code, room);
  deviceToRoom.set(hostId, code);
  return room;
}

function reassignAvailableColor(room) {
  const colors = ACTIVE_COLORS_BY_COUNT[room.options.playerCount];
  const used = new Set(room.members.map((m) => m.color));
  return colors.find((c) => !used.has(c)) || null;
}

function startRoomGame(room) {
  const neededColors = ACTIVE_COLORS_BY_COUNT[room.options.playerCount];
  room.members.forEach((m, i) => {
    if (!neededColors.includes(m.color)) {
      m.color = reassignAvailableColor(room) || neededColors[i % neededColors.length];
    }
  });
  room.status = 'playing';
  room.gameState = createGameState({
    players: room.members.map((m) => ({
      id: m.id,
      name: m.isBot ? AI_NAME : m.name,
      color: m.color,
      isBot: m.isBot,
      difficulty: m.difficulty || 'pro',
    })),
    options: room.options,
  });
  scheduleRoomTurnTimer(room);
  emitRoomState(room, [{ type: 'game_start' }]);
  scheduleBotIfNeeded(room);
}

function leaveRoomInternal(deviceId, explicitLeave = false) {
  const code = deviceToRoom.get(deviceId);
  if (!code) return;
  const room = rooms.get(code);
  if (!room) {
    deviceToRoom.delete(deviceId);
    return;
  }

  const member = room.members.find((m) => m.id === deviceId);
  if (!member) {
    deviceToRoom.delete(deviceId);
    return;
  }

  if (room.status === 'lobby') {
    if (explicitLeave) {
      const pendingTimer = room.disconnectTimers.get(deviceId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        room.disconnectTimers.delete(deviceId);
      }
      room.members = room.members.filter((m) => m.id !== deviceId);
      deviceToRoom.delete(deviceId);
      const remainingHumans = room.members.filter((m) => !m.isBot);
      if (remainingHumans.length === 0) {
        clearRoomTimers(room);
        rooms.delete(code);
        return;
      }
      if (room.hostId === deviceId) {
        room.hostId = remainingHumans[0].id;
      }
      emitRoomState(room, [{ type: 'player_left', name: member.name }]);
      return;
    }
    // Brief disconnect / app switch in lobby (e.g. sharing room code): hold seat for 120s
    member.connected = false;
    emitRoomState(room, [{ type: 'player_disconnected', color: member.color, name: member.name }]);
    const existingTimer = room.disconnectTimers.get(deviceId);
    if (existingTimer) clearTimeout(existingTimer);
    const timer = setTimeout(() => {
      room.disconnectTimers.delete(deviceId);
      if (!member.connected && rooms.has(code)) {
        leaveRoomInternal(deviceId, true);
      }
    }, 120_000);
    room.disconnectTimers.set(deviceId, timer);
    return;
  }

  if (room.status === 'playing' || room.status === 'finished') {
    if (explicitLeave) {
      const pendingTimer = room.disconnectTimers.get(deviceId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        room.disconnectTimers.delete(deviceId);
      }
      deviceToRoom.delete(deviceId);
      const oldName = member.name;
      const wasCurrentTurn =
        room.gameState && getCurrentPlayer(room.gameState)?.id === deviceId;
      const aiId = `ai-${crypto.randomUUID()}`;
      member.id = aiId;
      member.connected = false;
      member.isBot = true;
      member.difficulty = 'pro';
      member.name = AI_NAME;
      if (room.gameState) {
        const gp = room.gameState.players.find((p) => p.id === deviceId);
        if (gp) {
          gp.id = aiId;
          gp.isBot = true;
          gp.difficulty = 'pro';
          gp.name = AI_NAME;
        }
      }
      if (wasCurrentTurn) {
        if (room.turnTimerHandle) {
          clearTimeout(room.turnTimerHandle);
          room.turnTimerHandle = null;
        }
        if (room.autoMoveTimer) {
          clearTimeout(room.autoMoveTimer);
          room.autoMoveTimer = null;
        }
      }
      const remainingHumans = room.members.filter((m) => !m.isBot);
      if (remainingHumans.length === 0) {
        clearRoomTimers(room);
        rooms.delete(code);
        return;
      }
      if (room.hostId === deviceId) {
        room.hostId = remainingHumans[0].id;
      }
      emitRoomState(room, [{ type: 'player_replaced_by_bot', color: member.color, name: oldName }]);
      scheduleBotIfNeeded(room);
    } else {
      member.connected = false;
      emitRoomState(room, [{ type: 'player_disconnected', color: member.color, name: member.name }]);
      const existingTimer = room.disconnectTimers.get(deviceId);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        room.disconnectTimers.delete(deviceId);
        if (!member.connected && rooms.has(code)) {
          leaveRoomInternal(deviceId, true);
        }
      }, 120_000);
      room.disconnectTimers.set(deviceId, timer);
    }
  }
}

setInterval(() => {
  const now = Date.now();
  const cutoff = now - 60 * 60 * 1000;
  const idleDisconnectCutoff = now - 180_000;
  for (const [code, room] of rooms.entries()) {
    const anyConnected = room.members.some((m) => !m.isBot && m.connected);
    const safelyIdle =
      !anyConnected && room.disconnectTimers.size === 0 && room.updatedAt < idleDisconnectCutoff;
    if (safelyIdle || room.updatedAt < cutoff) {
      clearRoomTimers(room);
      for (const m of room.members) {
        if (!m.isBot && deviceToRoom.get(m.id) === code) {
          deviceToRoom.delete(m.id);
        }
      }
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000).unref?.();

// ---------------------------------------------------------------------------
// Express + Security Headers + Socket.IO server
// ---------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Origin-Agent-Cluster', '?1');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  const connectOrigins = [...EXACT_ALLOWED_ORIGINS].filter(
    (o) => o.startsWith('https://') && o !== 'https://localhost'
  );
  const connectSrc = IS_PROXIED
    ? `connect-src 'self'${connectOrigins
        .map((o) => ` ${o} wss://${o.slice('https://'.length)}`)
        .join('')}`
    : "connect-src 'self' wss: https: ws://localhost:* http://localhost:* ws://127.0.0.1:* http://127.0.0.1:*";
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; manifest-src 'self'; media-src 'self'; worker-src 'none'; child-src 'none'; frame-src 'none'; ${connectSrc}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(express.json({ limit: '8kb' }));

app.use('/api', (req, res, next) => {
  if (!httpApiLimit(getClientIp(req))) {
    return res.status(429).json({ ok: false, error: 'Too many requests. Please slow down.' });
  }
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/stats', (_req, res) => {
  res.json({ onlinePlayers: onlineSockets.size });
});

app.post('/api/identity/register', (req, res) => {
  if (!httpRegLimit(getClientIp(req))) {
    return res.status(429).json({ ok: false, error: 'Too many attempts. Please wait a minute.' });
  }
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const { deviceId, username, authSecret } = body;
  const result = registerOrVerifyIdentity(deviceId, username, authSecret);
  if (!result.ok) {
    return res.status(409).json(result);
  }
  return res.json(result);
});

if (fs.existsSync(DIST_DIR)) {
  app.get('/privacy', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'privacy.html'));
  });
  app.get('/terms', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'terms.html'));
  });
  app.use(
    express.static(DIST_DIR, {
      dotfiles: 'deny',
      etag: true,
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (path.basename(filePath) === 'index.html') {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) return next();
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Express error handler — never leak stack traces
app.use((_err, _req, res, _next) => {
  res.status(400).json({ ok: false, error: 'Invalid request.' });
});

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 16 * 1024,
  allowRequest: (req, callback) => {
    const origin = req.headers?.origin;
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback('Origin not allowed', false);
  },
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed'));
    },
    methods: ['GET', 'POST'],
  },
  pingTimeout: 35_000,
  pingInterval: 12_000,
});

const MAX_SOCKETS_PER_IP = 15;
const socketsByIp = new Map(); // ip -> count
const ipConnLimit = makeSlidingLimiter(25, 60_000);
const ipCreateLimit = makeSlidingLimiter(10, 60_000);
const ipRegLimit = makeSlidingLimiter(15, 60_000);
const ipJoinLimit = makeSlidingLimiter(90, 60_000);

function getSocketIp(socket) {
  // Behind a single trusted proxy hop, the last X-Forwarded-For entry is appended by that proxy
  if (IS_PROXIED) {
    const fwd = socket.handshake?.headers?.['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.length > 0) {
      const parts = fwd.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length > 0) return parts[parts.length - 1].slice(0, 64);
    }
  }
  return socket.handshake?.address || 'unknown';
}

function broadcastOnlineCount() {
  io.emit('server:stats', { onlinePlayers: onlineSockets.size });
}

io.on('connection', (socket) => {
  const clientIp = getSocketIp(socket);
  const ipCount = socketsByIp.get(clientIp) || 0;
  if (onlineSockets.size >= MAX_SOCKETS || ipCount >= MAX_SOCKETS_PER_IP || !ipConnLimit(clientIp)) {
    socket.disconnect(true);
    return;
  }
  socketsByIp.set(clientIp, ipCount + 1);

  // Zero-timer per-socket limiters (GC'd immediately on disconnect)
  const allowAction = makeSocketLimiter(24, 2_000);
  const allowCreate = makeSocketLimiter(6, 60_000);
  const allowJoin = makeSocketLimiter(16, 60_000);
  const allowReg = makeSocketLimiter(16, 60_000);
  let lastChatAt = 0;

  onlineSockets.set(socket.id, { deviceId: null });
  broadcastOnlineCount();

  socket.on('identity:register', (payload, ack) => {
    if (!allowReg(socket.id) || !ipRegLimit(clientIp)) {
      return ack?.({ ok: false, error: 'Please wait a moment.' });
    }
    const { deviceId, username, authSecret } = payload && typeof payload === 'object' ? payload : {};
    const res = registerOrVerifyIdentity(deviceId, username, authSecret);
    if (res.ok) {
      socket.data.deviceId = deviceId;
      socket.data.username = res.username;
      onlineSockets.set(socket.id, { deviceId });

      const activeCode = deviceToRoom.get(deviceId);
      if (activeCode && rooms.has(activeCode)) {
        const room = rooms.get(activeCode);
        const member = room.members.find((m) => m.id === deviceId);
        if (member) {
          const wasConnected = member.connected;
          member.connected = true;
          const t = room.disconnectTimers.get(deviceId);
          if (t) {
            clearTimeout(t);
            room.disconnectTimers.delete(deviceId);
          }
          socket.join(activeCode);
          if (!wasConnected) {
            emitRoomState(room, [{ type: 'player_reconnected', color: member.color, name: member.name }]);
          }
          res.activeRoom = serializeRoom(room, deviceId);
        }
      }
    }
    if (typeof ack === 'function') ack(res);
  });

  socket.on('room:create', (options, ack) => {
    if (!allowCreate(socket.id) || !ipCreateLimit(clientIp)) {
      return ack?.({ ok: false, error: 'Please wait before creating another room.' });
    }
    const { deviceId, username } = socket.data;
    if (!deviceId || !username) return ack?.({ ok: false, error: 'Please pick a username first.' });
    removeFromAllQueues(deviceId);
    leaveRoomInternal(deviceId, true);

    const room = createRoom({ hostId: deviceId, hostName: username, options });
    if (!room) return ack?.({ ok: false, error: 'Rooms are busy right now. Please try again shortly.' });
    socket.join(room.code);
    emitRoomState(room, [{ type: 'room_created' }]);
    ack?.({ ok: true, room: serializeRoom(room, deviceId) });
  });

  socket.on('room:join', (payload, ack) => {
    if (!allowJoin(socket.id) || !ipJoinLimit(clientIp)) return ack?.({ ok: false, error: 'Too many join attempts.' });
    const { deviceId, username } = socket.data;
    if (!deviceId || !username) return ack?.({ ok: false, error: 'Please pick a username first.' });
    const cleanCode = String(payload?.code || '').trim().toUpperCase().slice(0, 8);
    if (!/^[A-Z0-9]{4,8}$/.test(cleanCode)) {
      return ack?.({ ok: false, error: 'Enter a valid room code.' });
    }
    const room = rooms.get(cleanCode);
    if (!room) return ack?.({ ok: false, error: 'Room not found. Please check the code.' });

    const existingMember = room.members.find((m) => m.id === deviceId);
    if (existingMember) {
      const wasConnected = existingMember.connected;
      existingMember.connected = true;
      const t = room.disconnectTimers.get(deviceId);
      if (t) {
        clearTimeout(t);
        room.disconnectTimers.delete(deviceId);
      }
      socket.join(room.code);
      if (!wasConnected) {
        emitRoomState(room, [{ type: 'player_reconnected', color: existingMember.color, name: existingMember.name }]);
      }
      return ack?.({ ok: true, room: serializeRoom(room, deviceId) });
    }

    if (room.status !== 'lobby') return ack?.({ ok: false, error: 'This match has already started.' });
    if (room.members.length >= room.options.playerCount) return ack?.({ ok: false, error: 'This room is full.' });

    removeFromAllQueues(deviceId);
    leaveRoomInternal(deviceId, true);

    const color = reassignAvailableColor(room);
    room.members.push({
      id: deviceId,
      seatId: generateSeatId(),
      name: username,
      color,
      isBot: false,
      connected: true,
    });
    deviceToRoom.set(deviceId, room.code);
    socket.join(room.code);
    emitRoomState(room, [{ type: 'player_joined', name: username, color }]);
    ack?.({ ok: true, room: serializeRoom(room, deviceId) });
  });

  socket.on('room:add_bot', (payload, ack) => {
    if (!allowAction(socket.id)) return ack?.({ ok: false, error: 'Please slow down.' });
    const { deviceId } = socket.data;
    const code = deviceToRoom.get(deviceId);
    const room = code ? rooms.get(code) : null;
    if (!room || room.status !== 'lobby') return ack?.({ ok: false, error: 'Room is not ready.' });
    if (room.hostId !== deviceId) return ack?.({ ok: false, error: 'Only the host can add AI.' });
    if (room.members.length >= room.options.playerCount) return ack?.({ ok: false, error: 'Room is full.' });

    const color = reassignAvailableColor(room);
    const rawDiff = payload?.difficulty;
    const validDiff = ['easy', 'medium', 'pro'].includes(rawDiff) ? rawDiff : 'pro';
    room.members.push({
      id: `ai-${crypto.randomUUID()}`,
      seatId: generateSeatId(),
      name: AI_NAME,
      color,
      isBot: true,
      difficulty: validDiff,
      connected: true,
    });
    emitRoomState(room, [{ type: 'bot_added', name: AI_NAME, color }]);
    ack?.({ ok: true });
  });

  socket.on('room:remove_member', (payload, ack) => {
    if (!allowAction(socket.id)) return ack?.({ ok: false, error: 'Please slow down.' });
    const { deviceId } = socket.data;
    const code = deviceToRoom.get(deviceId);
    const room = code ? rooms.get(code) : null;
    if (!room || room.status !== 'lobby') return ack?.({ ok: false, error: 'Cannot edit right now.' });
    if (room.hostId !== deviceId) return ack?.({ ok: false, error: 'Only the host can remove players.' });

    const seatId = typeof payload?.seatId === 'string' ? payload.seatId : '';
    const target = room.members.find((m) => m.seatId === seatId);
    if (!target || target.id === deviceId) return ack?.({ ok: false, error: 'Player not found.' });

    room.members = room.members.filter((m) => m.seatId !== seatId);
    if (!target.isBot) {
      deviceToRoom.delete(target.id);
      for (const s of io.sockets.sockets.values()) {
        if (s.data.deviceId === target.id) {
          s.leave(room.code);
          s.emit('room:kicked', { code: room.code });
        }
      }
    }
    emitRoomState(room, [{ type: 'player_left', name: target.name }]);
    ack?.({ ok: true });
  });

  socket.on('room:start', (ack) => {
    if (!allowAction(socket.id)) return ack?.({ ok: false, error: 'Please slow down.' });
    const { deviceId } = socket.data;
    const code = deviceToRoom.get(deviceId);
    const room = code ? rooms.get(code) : null;
    if (!room || room.status !== 'lobby') return ack?.({ ok: false, error: 'Room is not ready.' });
    if (room.hostId !== deviceId) return ack?.({ ok: false, error: 'Only the host can start.' });
    if (room.members.length < 2) return ack?.({ ok: false, error: 'Add at least one more player or AI.' });

    while (room.members.length < room.options.playerCount) {
      room.members.push({
        id: `ai-${crypto.randomUUID()}`,
        seatId: generateSeatId(),
        name: AI_NAME,
        color: reassignAvailableColor(room),
        isBot: true,
        difficulty: 'pro',
        connected: true,
      });
    }
    startRoomGame(room);
    ack?.({ ok: true });
  });

  socket.on('match:queue', (payload, ack) => {
    if (!allowAction(socket.id)) return ack?.({ ok: false, error: 'Please slow down.' });
    const { deviceId, username } = socket.data;
    if (!deviceId || !username) return ack?.({ ok: false, error: 'Please pick a username first.' });
    const count = [2, 3, 4].includes(Number(payload?.playerCount)) ? Number(payload.playerCount) : 2;
    const safeMode = ['classic', 'quick', 'quantum'].includes(payload?.mode) ? payload.mode : 'classic';
    const key = `${count}-${safeMode}`;

    removeFromAllQueues(deviceId);
    leaveRoomInternal(deviceId, true);

    const list = (queues.get(key) || []).filter((e) => io.sockets.sockets.has(e.socketId) && e.deviceId !== deviceId);
    if (list.length >= 200) {
      return ack?.({ ok: false, error: 'Queue is busy right now. Please try again shortly.' });
    }
    list.push({ deviceId, username, socketId: socket.id, joinedAt: Date.now() });
    queues.set(key, list);

    if (list.length >= count) {
      const matched = list.splice(0, count);
      queues.set(key, list);
      const colors = ACTIVE_COLORS_BY_COUNT[count];
      const host = matched[0];
      const room = createRoom({
        hostId: host.deviceId,
        hostName: host.username,
        options: { playerCount: count, mode: safeMode, safeStacks: true, turnTimer: 20, autoMoveSingle: true },
        isQuickMatch: true,
      });
      if (!room) {
        queues.set(key, [...matched, ...list]);
        return ack?.({ ok: false, error: 'Please try again shortly.' });
      }

      for (let i = 1; i < matched.length; i += 1) {
        if (room.members.some((m) => m.id === matched[i].deviceId)) continue;
        room.members.push({
          id: matched[i].deviceId,
          seatId: generateSeatId(),
          name: matched[i].username,
          color: colors[i],
          isBot: false,
          connected: true,
        });
        deviceToRoom.set(matched[i].deviceId, room.code);
      }
      for (const entry of matched) {
        const s = io.sockets.sockets.get(entry.socketId);
        if (s) s.join(room.code);
      }
      startRoomGame(room);
      io.to(room.code).emit('match:found', { code: room.code });
      broadcastQueueUpdate(key);
      return ack?.({ ok: true, matched: true, code: room.code });
    }

    broadcastQueueUpdate(key);
    ack?.({ ok: true, matched: false, key, current: list.length, needed: count });
  });

  socket.on('match:cancel', () => {
    const { deviceId } = socket.data;
    if (deviceId) removeFromAllQueues(deviceId);
  });

  socket.on('match:fill_bots', (payload, ack) => {
    if (!allowAction(socket.id)) return ack?.({ ok: false, error: 'Please slow down.' });
    const { deviceId, username } = socket.data;
    if (!deviceId || !username) return ack?.({ ok: false, error: 'Please pick a username first.' });
    const rawKey = typeof payload?.key === 'string' ? payload.key : '2-classic';
    const [countStr, modeStr] = rawKey.split('-');
    const count = [2, 3, 4].includes(Number(countStr)) ? Number(countStr) : 2;
    const safeMode = ['classic', 'quick', 'quantum'].includes(modeStr) ? modeStr : 'classic';
    const queueKey = `${count}-${safeMode}`;
    const list = queues.get(queueKey) || [];
    queues.set(queueKey, list.filter((e) => e.deviceId !== deviceId));
    broadcastQueueUpdate(queueKey);

    leaveRoomInternal(deviceId, true);
    const room = createRoom({
      hostId: deviceId,
      hostName: username,
      options: { playerCount: count, mode: safeMode, safeStacks: true, turnTimer: 20, autoMoveSingle: true },
      isQuickMatch: true,
    });
    if (!room) return ack?.({ ok: false, error: 'Please try again shortly.' });

    const rawDiff = payload?.difficulty;
    const validDiff = ['easy', 'medium', 'pro'].includes(rawDiff) ? rawDiff : 'pro';
    while (room.members.length < count) {
      room.members.push({
        id: `ai-${crypto.randomUUID()}`,
        seatId: generateSeatId(),
        name: AI_NAME,
        color: reassignAvailableColor(room),
        isBot: true,
        difficulty: validDiff,
        connected: true,
      });
    }
    socket.join(room.code);
    startRoomGame(room);
    io.to(room.code).emit('match:found', { code: room.code });
    ack?.({ ok: true, code: room.code });
  });

  socket.on('game:roll', (ack) => {
    if (!allowAction(socket.id)) return ack?.({ ok: false, error: 'Please slow down.' });
    const { deviceId } = socket.data;
    const code = deviceToRoom.get(deviceId);
    const room = code ? rooms.get(code) : null;
    if (!room) return ack?.({ ok: false, error: 'Not in a match.' });
    ack?.(performServerRoll(room, deviceId, false));
  });

  socket.on('game:move', (payload, ack) => {
    if (!allowAction(socket.id)) return ack?.({ ok: false, error: 'Please slow down.' });
    const { deviceId } = socket.data;
    const code = deviceToRoom.get(deviceId);
    const room = code ? rooms.get(code) : null;
    if (!room) return ack?.({ ok: false, error: 'Not in a match.' });
    ack?.(performServerMove(room, deviceId, payload?.tokenIndex, false));
  });

  socket.on('game:rematch', (ack) => {
    if (!allowAction(socket.id)) return ack?.({ ok: false, error: 'Please slow down.' });
    const { deviceId } = socket.data;
    const code = deviceToRoom.get(deviceId);
    const room = code ? rooms.get(code) : null;
    if (!room || room.status !== 'finished') return ack?.({ ok: false, error: 'Match not finished.' });
    if (room.hostId !== deviceId && !room.isQuickMatch) {
      return ack?.({ ok: false, error: 'Only the host can start a rematch.' });
    }
    startRoomGame(room);
    ack?.({ ok: true });
  });

  socket.on('game:chat', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    const now = Date.now();
    if (now - lastChatAt < 800) return;
    lastChatAt = now;

    const { deviceId, username } = socket.data;
    const code = deviceToRoom.get(deviceId);
    const room = code ? rooms.get(code) : null;
    if (!room || (room.status !== 'playing' && room.status !== 'finished')) return;
    const member = room.members.find((m) => m.id === deviceId);
    if (!member || member.isBot) return;

    const msg = {
      id: crypto.randomUUID(),
      color: member.color,
      name: username,
      ts: now,
    };
    if (typeof payload.emoji === 'string' && ALLOWED_EMOJIS.has(payload.emoji)) {
      msg.emoji = payload.emoji;
    } else if (typeof payload.text === 'string' && QUICK_CHATS.has(payload.text)) {
      msg.text = payload.text;
    } else {
      return;
    }
    io.to(room.code).emit('game:chat', msg);
  });

  socket.on('room:leave', (ack) => {
    const { deviceId } = socket.data;
    if (deviceId) {
      const code = deviceToRoom.get(deviceId);
      if (code) socket.leave(code);
      removeFromAllQueues(deviceId);
      leaveRoomInternal(deviceId, true);
    }
    ack?.({ ok: true });
  });

  socket.on('disconnect', () => {
    const next = (socketsByIp.get(clientIp) || 1) - 1;
    if (next <= 0) socketsByIp.delete(clientIp);
    else socketsByIp.set(clientIp, next);
    onlineSockets.delete(socket.id);
    const { deviceId } = socket.data;
    if (deviceId) {
      let hasActiveDuplicate = false;
      for (const entry of onlineSockets.values()) {
        if (entry?.deviceId === deviceId) {
          hasActiveDuplicate = true;
          break;
        }
      }
      if (!hasActiveDuplicate) {
        removeFromAllQueues(deviceId);
        leaveRoomInternal(deviceId, false);
      }
    }
    broadcastOnlineCount();
  });
});

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err?.message || err);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err?.message || err);
});

const shutdown = () => {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  writeIdentitiesNow();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref?.();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, HOST, () => {
  console.log(`Ludoo ready on http://localhost:${PORT}`);
});
