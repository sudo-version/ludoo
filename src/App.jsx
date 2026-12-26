import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Dices,
  Globe,
  Users,
  Cpu,
  Gamepad2,
  Lock,
  Volume2,
  VolumeX,
  HelpCircle,
  ArrowLeft,
  ChevronRight,
  Trophy,
  Flame,
  MessageCircle,
  Wifi,
  WifiOff,
  AlertCircle,
  Sparkles,
  Crown,
} from 'lucide-react';
import {
  COLORS,
  COLOR_META,
  createGameState,
  applyDiceRoll,
  applyTokenMove,
  getCurrentPlayer,
  getMovePathCoords,
  getTokenCoords,
  pickAiMove,
  areValidMovesEquivalent,
} from '../shared/ludoEngine.js';
import { sound } from './utils/sound.js';
import { haptic, setKeepAwake } from './utils/native.js';
import {
  getIdentity,
  getOrCreateDeviceId,
  lockIdentityLocally,
  getPrefs,
  savePrefs,
  getStats,
  recordMatchStats,
  getSavedOfflineMatch,
  saveOfflineMatch,
  clearSavedOfflineMatch,
  getDailyBonusState,
  claimDailyBonus,
  purchaseDiceSkin,
} from './utils/storage.js';
import { getSocket } from './utils/socket.js';
import { LudoBoard } from './components/LudoBoard.jsx';
import { PlayerSeat } from './components/PlayerSeat.jsx';
import { UsernameModal } from './components/UsernameModal.jsx';
import {
  OnlineMatchModal,
  FriendsRoomModal,
  OfflineSetupModal,
  ProfileModal,
  RulesModal,
  QuantumModeModal,
} from './components/SetupModals.jsx';
import { PrivateLobbyView, MatchmakingView } from './components/LobbyView.jsx';
import { VictoryModal } from './components/VictoryModal.jsx';
import { ExitConfirmModal } from './components/ExitConfirmModal.jsx';

const QUICK_EMOJIS = ['🎲', '🔥', '😂', '😱', '👏', '😎', '👑', '😭', '🎉', '⚡', '🤝', '😅', '🙌', '💪', '🚀'];
const QUICK_PHRASES = [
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
];

const INITIAL_SEAT_DICE = { red: 6, green: 6, yellow: 6, blue: 6 };

function secureRandomDie() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(1);
    // Rejection sampling prevents modulo bias across 1..6 (252 is largest multiple of 6 <= 256)
    do {
      crypto.getRandomValues(buf);
    } while (buf[0] >= 252);
    return (buf[0] % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function App() {
  // Identity & Preferences (reads localStorage + native Android SharedPreferences backup)
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [identity, setIdentity] = useState(() => {
    const existing = getIdentity();
    return existing?.locked && existing?.username ? existing : null;
  });
  const [usernameSubmitting, setUsernameSubmitting] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const [prefs, setPrefs] = useState(() => {
    const p = getPrefs();
    sound.setMuted(p.muted);
    return p;
  });
  const [stats, setStats] = useState(() => getStats());

  // Resume an unfinished offline match (auto-saved after every move) on launch/refresh
  const restoredSessionRef = useRef(undefined);
  if (restoredSessionRef.current === undefined) {
    let restored = null;
    if (identity?.locked && identity?.username) {
      const savedState = getSavedOfflineMatch();
      if (savedState) {
        restored = {
          state: savedState,
          config: {
            players: savedState.players.map((p) => ({
              id: p.id,
              name: p.name,
              color: p.color,
              isBot: p.isBot,
              difficulty: p.difficulty,
            })),
            options: savedState.options,
          },
        };
      }
    }
    restoredSessionRef.current = restored;
  }

  // Network / Socket status
  const [isConnected, setIsConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);

  // Navigation & Modals
  // view: 'home' | 'queue' | 'lobby' | 'offline_game' | 'online_game'
  const [view, setView] = useState(() => (restoredSessionRef.current ? 'offline_game' : 'home'));
  const [modal, setModal] = useState(null); // null | 'online' | 'friends' | 'ai' | 'local' | 'profile' | 'rules' | 'quantum'
  const [preferredMode, setPreferredMode] = useState('classic');
  const [pendingRoomCode, setPendingRoomCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('room') || '').trim().toUpperCase().slice(0, 8);
    return /^[A-Z0-9]{4,8}$/.test(raw) ? raw : '';
  });

  // Matchmaking & Online room
  const [queueInfo, setQueueInfo] = useState(null);
  const [onlineRoom, setOnlineRoom] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatBubbles, setChatBubbles] = useState({}); // color -> { id, text?, emoji? }

  // Offline game state
  const [offlineState, setOfflineState] = useState(() => restoredSessionRef.current?.state || null);
  const [offlineConfig, setOfflineConfig] = useState(() => restoredSessionRef.current?.config || null);

  // Reward summary for the Victory modal (XP / level up)
  const [matchReward, setMatchReward] = useState(null);

  // Visual animation state shared by Online & Offline boards
  const [seatDice, setSeatDice] = useState(() => ({ ...INITIAL_SEAT_DICE }));
  const [rollingDice, setRollingDice] = useState(false);
  const [rollingColor, setRollingColor] = useState(null);
  const [rollTarget, setRollTarget] = useState(null);
  const [rollNonce, setRollNonce] = useState(0);
  const [overrideCoords, setOverrideCoords] = useState({});
  const [hoppingTokenId, setHoppingTokenId] = useState(null);
  const [landedTokenId, setLandedTokenId] = useState(null);
  const [capturingTokenIds, setCapturingTokenIds] = useState([]);
  const [banner, setBanner] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [timerProgress, setTimerProgress] = useState(null);
  const [exitConfirm, setExitConfirm] = useState(false);

  const busyRef = useRef(false);
  const sessionTokenRef = useRef(0);
  const offlineTimerRef = useRef(null);
  const offlineTurnEndRef = useRef(null);
  const recordedMatchKeyRef = useRef(null);
  const historyGuardRef = useRef(false);
  const prevViewRef = useRef(view);
  prevViewRef.current = view;
  const rollingColorRef = useRef(rollingColor);
  rollingColorRef.current = rollingColor;
  const rollingDiceRef = useRef(rollingDice);
  rollingDiceRef.current = rollingDice;
  const rollLandResolverRef = useRef(null);
  const rollLandTimerRef = useRef(null);
  const landedTimerRef = useRef(null);
  const onlineQueueRef = useRef([]);
  const drainingOnlineRef = useRef(false);
  const confettiTimersRef = useRef([]);
  const victoryPlayedRef = useRef(false);
  const confettiCannonRef = useRef(null);

  const getConfettiCannon = useCallback(() => {
    if (!confettiCannonRef.current && typeof document !== 'undefined') {
      try {
        confettiCannonRef.current = confetti.create(null, {
          useWorker: false,
          resize: true,
        });
      } catch {
        return null;
      }
    }
    return confettiCannonRef.current;
  }, []);

  const clearConfetti = useCallback(() => {
    for (const id of confettiTimersRef.current) {
      clearTimeout(id);
    }
    confettiTimersRef.current = [];
    try {
      confettiCannonRef.current?.reset();
    } catch {
      // Ignore if unavailable
    }
  }, []);

  const pushToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const showBanner = useCallback((text) => {
    setBanner({ id: `${Date.now()}-${Math.random()}`, text });
  }, []);

  // Friendly notice when an unfinished offline match is restored on launch
  const resumeNoticeShownRef = useRef(false);
  useEffect(() => {
    if (!resumeNoticeShownRef.current && restoredSessionRef.current) {
      resumeNoticeShownRef.current = true;
      pushToast('Match resumed where you left off');
    }
  }, [pushToast]);

  const triggerConfetti = useCallback(() => {
    clearConfetti();
    const fire = getConfettiCannon();
    if (!fire) return;
    const baseOpts = {
      ticks: 135,
      gravity: 1.05,
      decay: 0.92,
      zIndex: 250,
      disableForReducedMotion: true,
    };
    try {
      fire({ ...baseOpts, particleCount: 70, spread: 72, origin: { y: 0.56 } });
      confettiTimersRef.current.push(
        setTimeout(() => {
          try {
            fire({ ...baseOpts, particleCount: 42, angle: 60, spread: 55, origin: { x: 0.12, y: 0.65 } });
          } catch {
            // ignore
          }
        }, 280)
      );
      confettiTimersRef.current.push(
        setTimeout(() => {
          try {
            fire({ ...baseOpts, particleCount: 42, angle: 120, spread: 55, origin: { x: 0.88, y: 0.65 } });
          } catch {
            // ignore
          }
        }, 480)
      );
      // Guarantee canvas cleans up completely so nothing ever stays frozen on screen
      confettiTimersRef.current.push(setTimeout(() => clearConfetti(), 3400));
    } catch {
      // Ignore if canvas unavailable
    }
  }, [clearConfetti, getConfettiCannon]);

  const togglePref = useCallback((key) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      savePrefs(next);
      if (key === 'muted') sound.setMuted(next.muted);
      return next;
    });
  }, []);

  const handleClaimDailyBonus = useCallback(() => {
    const res = claimDailyBonus();
    if (res.ok) {
      setStats(res.stats);
      sound.playHome();
      pushToast(`Daily bonus claimed: +${res.coins} coins!`);
    } else {
      pushToast(res.error || 'Daily bonus already claimed today.');
    }
  }, [pushToast]);

  const handleSelectDiceSkin = useCallback((skinId) => {
    const alreadyOwned = Array.isArray(prefs.ownedSkins) && prefs.ownedSkins.includes(skinId);
    if (!alreadyOwned) {
      const res = purchaseDiceSkin(skinId);
      if (!res.ok) {
        pushToast(res.error || 'Not enough coins.');
        return;
      }
      setStats(res.stats);
    }
    setPrefs((prev) => {
      const owned = Array.isArray(prev.ownedSkins) ? prev.ownedSkins : ['ivory'];
      const next = {
        ...prev,
        diceSkin: skinId,
        ownedSkins: owned.includes(skinId) ? owned : [...owned, skinId],
      };
      savePrefs(next);
      return next;
    });
    sound.playClick();
  }, [prefs.ownedSkins, pushToast]);

  const resolvePendingRoll = useCallback(() => {
    if (rollLandTimerRef.current) {
      clearTimeout(rollLandTimerRef.current);
      rollLandTimerRef.current = null;
    }
    const fn = rollLandResolverRef.current;
    rollLandResolverRef.current = null;
    if (fn) fn();
  }, []);

  const handleDiceLanded = useCallback(() => {
    resolvePendingRoll();
  }, [resolvePendingRoll]);

  const pulseTokenLanding = useCallback((tokenId) => {
    if (!tokenId) return;
    if (landedTimerRef.current) clearTimeout(landedTimerRef.current);
    setLandedTokenId(tokenId);
    landedTimerRef.current = setTimeout(() => {
      landedTimerRef.current = null;
      setLandedTokenId(null);
    }, 380);
  }, []);

  useEffect(() => () => {
    if (landedTimerRef.current) clearTimeout(landedTimerRef.current);
  }, []);

  const animateDiceRoll = useCallback((color, targetDice, myToken) => new Promise((resolve) => {
    if (sessionTokenRef.current !== myToken) {
      resolve(false);
      return;
    }
    resolvePendingRoll();
    const alreadySpinningThisSeat =
      rollingColorRef.current === color && rollingDiceRef.current;

    rollingColorRef.current = color;
    rollingDiceRef.current = true;
    setBanner(null);
    setRollingColor(color);
    setRollingDice(true);
    setRollTarget(targetDice);
    setRollNonce((n) => n + 1);
    if (!alreadySpinningThisSeat) {
      sound.playDiceRoll();
    }

    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (rollLandTimerRef.current) {
        clearTimeout(rollLandTimerRef.current);
        rollLandTimerRef.current = null;
      }
      rollLandResolverRef.current = null;
      resolve(ok);
    };

    rollLandResolverRef.current = () => finish(sessionTokenRef.current === myToken);
    // Safety fallback if background tab throttles requestAnimationFrame
    rollLandTimerRef.current = setTimeout(() => finish(sessionTokenRef.current === myToken), 1850);
  }), [resolvePendingRoll]);

  // Animate a list of engine events (strictly before committing post-roll/post-move room state!)
  const playGameEvents = useCallback(async (events = [], roomToCommit = null) => {
    const myToken = sessionTokenRef.current;
    let committed = false;
    const commitNow = () => {
      if (!committed && roomToCommit && sessionTokenRef.current === myToken) {
        committed = true;
        setOnlineRoom(roomToCommit);
      }
    };

    const hasRoll = events.some((e) => e.type === 'roll');
    const hasAutoPass = events.some((e) => e.type === 'no_moves' || e.type === 'triple_six');
    const hasGameOver = events.some((e) => e.type === 'game_over');

    for (const ev of events) {
      if (sessionTokenRef.current !== myToken) return;
      if (ev.type === 'roll') {
        const ok = await animateDiceRoll(ev.color, ev.dice, myToken);
        if (!ok || sessionTokenRef.current !== myToken) return;

        // Only reveal the rolled value AFTER the 3D physics cube physically settles!
        setSeatDice((prev) => ({ ...prev, [ev.color]: ev.dice }));
        rollingDiceRef.current = false;
        setRollingDice(false);
        setRollTarget(null);
        if (ev.dice === 6) {
          sound.playDiceSix();
        }
        // On normal rolls (moves available), commit board highlights right after a readable beat;
        // on auto-pass (no_moves / triple_six), hold pre-roll state until banner finishes!
        if (!hasAutoPass) {
          await sleep(280);
          if (sessionTokenRef.current !== myToken) return;
          commitNow();
          rollingColorRef.current = null;
          setRollingColor(null);
        }
      } else if (ev.type === 'triple_six') {
        setRollingColor(ev.color);
        sound.playTripleSix();
        showBanner('Triple 6! Turn Forfeited');
        await sleep(1450);
        if (sessionTokenRef.current !== myToken) return;
        commitNow();
        rollingColorRef.current = null;
        setRollingColor(null);
      } else if (ev.type === 'no_moves') {
        setRollingColor(ev.color);
        showBanner(`Rolled ${ev.dice} — No Moves`);
        await sleep(1150);
        if (sessionTokenRef.current !== myToken) return;
        commitNow();
        rollingColorRef.current = null;
        setRollingColor(null);
      } else if (ev.type === 'move') {
        const tokenId = `${ev.color}-${ev.tokenIndex}`;
        const path = ev.path || getMovePathCoords(ev.color, ev.tokenIndex, ev.fromPos, ev.toPos);
        if (ev.isExit) sound.playExitYard();
        for (let i = 0; i < path.length; i += 1) {
          if (sessionTokenRef.current !== myToken) return;
          setHoppingTokenId(tokenId);
          setOverrideCoords((prev) => ({ ...prev, [tokenId]: path[i] }));
          if (!ev.isExit) sound.playStep(i);
          await sleep(225);
        }
        if (sessionTokenRef.current !== myToken) return;
        setHoppingTokenId(null);
        pulseTokenLanding(tokenId);
        setOverrideCoords((prev) => {
          const copy = { ...prev };
          delete copy[tokenId];
          return copy;
        });
        await sleep(180);
      } else if (ev.type === 'quantum_warp') {
        const tokenId = `${ev.color}-${ev.tokenIndex}`;
        sound.playQuantumWarp();
        haptic('medium');
        showBanner('Quantum Warp! +13');
        if (ev.toCoords) {
          setOverrideCoords((prev) => ({ ...prev, [tokenId]: ev.toCoords }));
        }
        await sleep(520);
        if (sessionTokenRef.current !== myToken) return;
        setOverrideCoords((prev) => {
          const copy = { ...prev };
          delete copy[tokenId];
          return copy;
        });
      } else if (ev.type === 'shield_block') {
        sound.playShieldBlock();
        showBanner('Phase Shield Absorbed!');
        await sleep(480);
      } else if (ev.type === 'safe_star') {
        sound.playSafeStar();
        showBanner(ev.shielded ? 'Phase Shield Active!' : 'Safe Star!');
      } else if (ev.type === 'blocked_stack') {
        showBanner('Blocked by Safe Stack!');
      } else if (ev.type === 'capture') {
        sound.playCapture();
        haptic('heavy');
        showBanner('Captured! +1 Bonus Roll');
        const capIds = ev.captured.map((c) => `${c.color}-${c.tokenIndex}`);
        setCapturingTokenIds(capIds);
        const yardCoords = {};
        for (const c of ev.captured) {
          yardCoords[`${c.color}-${c.tokenIndex}`] = getTokenCoords(c.color, c.tokenIndex, -1);
        }
        setOverrideCoords((prev) => ({ ...prev, ...yardCoords }));
        await sleep(720);
        if (sessionTokenRef.current !== myToken) return;
        setCapturingTokenIds([]);
        setOverrideCoords((prev) => {
          const copy = { ...prev };
          for (const id of capIds) delete copy[id];
          return copy;
        });
      } else if (ev.type === 'home') {
        sound.playHome();
        haptic('medium');
        showBanner('Home! +1 Bonus Roll');
        if (!hasGameOver) {
          try {
            getConfettiCannon()?.({
              particleCount: 34,
              spread: 48,
              ticks: 100,
              zIndex: 250,
              disableForReducedMotion: true,
              origin: { y: 0.5 },
            });
          } catch {
            // ignore
          }
        }
      } else if (ev.type === 'player_finished') {
        showBanner(`${COLOR_META[ev.color].label} finished #${ev.rank}!`);
      } else if (ev.type === 'game_over') {
        commitNow();
        if (!victoryPlayedRef.current) {
          victoryPlayedRef.current = true;
          sound.playVictory();
        }
        triggerConfetti();
      } else if (ev.type === 'player_joined') {
        pushToast(`${ev.name} joined the room!`);
      } else if (ev.type === 'player_left') {
        pushToast(`${ev.name} left the room.`);
      } else if (ev.type === 'player_disconnected') {
        pushToast(`${ev.name} disconnected.`, 'error');
      } else if (ev.type === 'player_reconnected') {
        pushToast(`${ev.name} is back!`);
      } else if (ev.type === 'player_replaced_by_bot') {
        pushToast(`AI stepped in for ${ev.name}.`);
      }
    }

    commitNow();
    if (sessionTokenRef.current === myToken && !hasRoll && roomToCommit?.gameState?.dice) {
      const turnColor = getCurrentPlayer(roomToCommit.gameState)?.color;
      if (turnColor && !events.some((e) => e.type === 'move' || e.type === 'game_start')) {
        setSeatDice((prev) => ({ ...prev, [turnColor]: roomToCommit.gameState.dice }));
      }
    }
  }, [animateDiceRoll, pushToast, showBanner, triggerConfetti, pulseTokenLanding]);

  // Keep latest playGameEvents ref for socket listener
  const playEventsRef = useRef(playGameEvents);
  playEventsRef.current = playGameEvents;

  const drainOnlineQueue = useCallback(async () => {
    if (drainingOnlineRef.current) return;
    drainingOnlineRef.current = true;
    const myToken = sessionTokenRef.current;
    try {
      while (onlineQueueRef.current.length > 0 && sessionTokenRef.current === myToken) {
        const { room, events } = onlineQueueRef.current.shift();
        if (room.status === 'lobby') {
          setOnlineRoom(room);
          setView('lobby');
          if (events.length > 0) {
            await playEventsRef.current(events, null);
          }
        } else if (room.status === 'playing' || room.status === 'finished') {
          setQueueInfo(null);
          setView('online_game');
          if (events.some((e) => e.type === 'game_start')) {
            clearConfetti();
            victoryPlayedRef.current = false;
            setMatchReward(null);
            sound.playGameStart();
            resolvePendingRoll();
            rollingDiceRef.current = false;
            rollingColorRef.current = null;
            setRollingDice(false);
            setRollingColor(null);
            setRollTarget(null);
            setSeatDice({ ...INITIAL_SEAT_DICE });
            setOverrideCoords({});
            setHoppingTokenId(null);
            setLandedTokenId(null);
            setCapturingTokenIds([]);
            setBanner(null);
            setChatOpen(false);
            setChatBubbles({});
            setOnlineRoom(room);
          } else if (events.length > 0) {
            await playEventsRef.current(events, room);
          } else {
            setOnlineRoom(room);
            if (room.gameState?.dice) {
              const c = getCurrentPlayer(room.gameState)?.color;
              if (c) setSeatDice((prev) => ({ ...prev, [c]: room.gameState.dice }));
            }
          }
        } else {
          setOnlineRoom(room);
        }
      }
    } finally {
      drainingOnlineRef.current = false;
      // If a reconnect/room switch interrupted the previous drain while fresh events
      // were already queued, make sure they still get processed.
      if (onlineQueueRef.current.length > 0) {
        setTimeout(() => drainOnlineQueueRef.current?.(), 0);
      }
    }
  }, [clearConfetti, resolvePendingRoll]);

  const drainOnlineQueueRef = useRef(drainOnlineQueue);
  drainOnlineQueueRef.current = drainOnlineQueue;

  // Socket.IO connection & listeners
  useEffect(() => {
    const socket = getSocket();

    const syncIdentity = () => {
      const saved = getIdentity();
      if (saved?.locked && saved?.username) {
        const activeDeviceId = saved.deviceId || deviceId;
        socket.emit(
          'identity:register',
          { deviceId: activeDeviceId, username: saved.username, authSecret: saved.authSecret || undefined },
          (res) => {
            if (res?.ok && res.authSecret) {
              setIdentity(
                lockIdentityLocally(activeDeviceId, res.username, res.authSecret, {
                  replaceSecret: res.alreadyLocked === false,
                })
              );
            }
            if (res?.ok && res.activeRoom) {
              // Invalidate any in-flight animations from the previous socket session so they
              // can never commit a stale room snapshot over the freshly reattached room.
              sessionTokenRef.current += 1;
              onlineQueueRef.current = [];
              resolvePendingRoll();
              rollingDiceRef.current = false;
              rollingColorRef.current = null;
              setRollingDice(false);
              setRollingColor(null);
              setRollTarget(null);
              setOverrideCoords({});
              setHoppingTokenId(null);
              setLandedTokenId(null);
              setCapturingTokenIds([]);
              setOnlineRoom(res.activeRoom);
              if (res.activeRoom.gameState?.dice) {
                const c = getCurrentPlayer(res.activeRoom.gameState)?.color;
                if (c) setSeatDice((prev) => ({ ...prev, [c]: res.activeRoom.gameState.dice }));
              }
              if (prevViewRef.current === 'home' || prevViewRef.current === 'queue') {
                setQueueInfo(null);
                setView(res.activeRoom.status === 'lobby' ? 'lobby' : 'online_game');
              }
            }
          }
        );
      }
    };

    const reconnectIfNeeded = () => {
      if (!socket.connected) {
        socket.connect();
      } else {
        syncIdentity();
      }
    };

    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        const restored = getIdentity();
        if (restored?.locked && restored?.username) {
          setIdentity((prev) =>
            prev?.locked && prev?.username === restored.username && prev?.authSecret === restored.authSecret
              ? prev
              : restored
          );
        }
        reconnectIfNeeded();
      }
    };

    const onConnect = () => {
      setIsConnected(true);
      syncIdentity();
    };
    const onDisconnect = () => setIsConnected(false);
    const onStats = (data) => {
      if (typeof data?.onlinePlayers === 'number') setOnlineCount(data.onlinePlayers);
    };
    const onRoomState = ({ room, events = [] }) => {
      if (!room) return;
      // Enqueue strictly so rolls, moves, and turn changes never jump ahead of animations
      if (events.length === 0 && room.status === 'lobby') {
        onlineQueueRef.current = [];
        setOnlineRoom(room);
        setView('lobby');
        return;
      }
      onlineQueueRef.current.push({ room, events });
      drainOnlineQueueRef.current();
    };
    const onRoomKicked = () => {
      sessionTokenRef.current += 1;
      onlineQueueRef.current = [];
      resolvePendingRoll();
      setMatchReward(null);
      setRollingDice(false);
      setRollingColor(null);
      setRollTarget(null);
      setOnlineRoom(null);
      setChatBubbles({});
      setView('home');
      pushToast('You were removed from the room.', 'error');
    };
    const onMatchWaiting = (info) => {
      setQueueInfo(info);
      setView('queue');
    };
    const onChat = (payload) => {
      if (!payload || !COLORS.includes(payload.color)) return;
      // Strict allowlist validation — ignore anything outside the quick-chat presets
      const safeEmoji =
        typeof payload.emoji === 'string' && QUICK_EMOJIS.includes(payload.emoji) ? payload.emoji : undefined;
      const safeText =
        typeof payload.text === 'string' && QUICK_PHRASES.includes(payload.text) ? payload.text : undefined;
      if (!safeEmoji && !safeText) return;
      const bubbleId = payload.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tokenAtReceive = sessionTokenRef.current;
      sound.playChat();
      setChatBubbles((prev) => ({
        ...prev,
        [payload.color]: { id: bubbleId, text: safeText, emoji: safeEmoji },
      }));
      setTimeout(() => {
        if (sessionTokenRef.current !== tokenAtReceive) return;
        setChatBubbles((prev) => {
          if (prev[payload.color]?.id !== bubbleId) return prev;
          const copy = { ...prev };
          delete copy[payload.color];
          return copy;
        });
      }, 2900);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('server:stats', onStats);
    socket.on('room:state', onRoomState);
    socket.on('room:kicked', onRoomKicked);
    socket.on('match:waiting', onMatchWaiting);
    socket.on('game:chat', onChat);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', reconnectIfNeeded);
    }

    if (socket.connected) onConnect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('server:stats', onStats);
      socket.off('room:state', onRoomState);
      socket.off('room:kicked', onRoomKicked);
      socket.off('match:waiting', onMatchWaiting);
      socket.off('game:chat', onChat);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', reconnectIfNeeded);
      }
    };
  }, [deviceId, pushToast, resolvePendingRoll]);

  // If URL had ?room=CODE, open Friends modal pre-filled once username is locked
  useEffect(() => {
    if (identity?.locked && pendingRoomCode && view === 'home' && !onlineRoom) {
      setModal('friends');
    }
  }, [identity, pendingRoomCode, view, onlineRoom]);

  // Username registration (locks permanently once selected)
  const handleConfirmUsername = async (chosenName) => {
    setUsernameSubmitting(true);
    setUsernameError('');
    try {
      const socket = getSocket();
      if (socket.connected) {
        let timedOut = false;
        const res = await new Promise((resolve) => {
          const timer = setTimeout(() => {
            timedOut = true;
            resolve({ ok: true, username: chosenName, offlineFallback: true });
          }, 4000);
          socket.emit('identity:register', { deviceId, username: chosenName }, (r) => {
            clearTimeout(timer);
            if (timedOut) {
              // Persist delayed server authSecret instead of dropping it on cold starts
              if (r?.ok && r.authSecret) {
                setIdentity(
                  lockIdentityLocally(deviceId, r.username, r.authSecret, {
                    replaceSecret: r.alreadyLocked === false,
                  })
                );
              }
              return;
            }
            resolve(r);
          });
        });
        if (!res?.ok) {
          setUsernameError(res?.error || 'That username is already taken.');
          return res || { ok: false, error: 'That username is already taken.' };
        }
        const locked = lockIdentityLocally(deviceId, res.username, res.authSecret || null, {
          replaceSecret: res.alreadyLocked === false,
        });
        setIdentity(locked);
        sound.playHome();
        pushToast(`Welcome, ${locked.username}!`);
        return { ok: true };
      }
      const locked = lockIdentityLocally(deviceId, chosenName);
      setIdentity(locked);
      sound.playHome();
      pushToast(`Welcome, ${locked.username}!`);
      return { ok: true };
    } finally {
      setUsernameSubmitting(false);
    }
  };

  // Active unified gameState
  const activeGameState = view === 'online_game' ? onlineRoom?.gameState : offlineState;
  const currentPlayer = activeGameState ? getCurrentPlayer(activeGameState) : null;

  // Record match stats once when a game finishes
  useEffect(() => {
    if (!activeGameState || activeGameState.phase !== 'finished') {
      recordedMatchKeyRef.current = null;
      return;
    }
    const key = `${view}-${activeGameState.turnNumber}-${activeGameState.rankings.join(',')}`;
    if (recordedMatchKeyRef.current === key) return;
    recordedMatchKeyRef.current = key;

    const myPlayer =
      view === 'online_game'
        ? activeGameState.players.find((p) => p.isYou)
        : activeGameState.players.find((p) => p.id === 'local-0');
    if (myPlayer) {
      const reward = recordMatchStats({
        won: myPlayer.rank === 1,
        rank: myPlayer.rank || 4,
        captures: myPlayer.stats.captures,
        sixes: myPlayer.stats.sixes,
        mode: activeGameState.options?.mode || 'classic',
        online: view === 'online_game',
      });
      setStats(reward.stats);
      setMatchReward({
        xpGain: reward.xpGain,
        coinsGain: reward.coinsGain,
        leveledUp: reward.leveledUp,
        level: reward.level,
        xp: reward.stats.xp,
      });
    }
  }, [activeGameState, view]);

  // Auto-save the offline match after every committed move/roll, and clear it once left or finished
  useEffect(() => {
    if (view === 'offline_game' && offlineState && offlineState.phase === 'playing') {
      saveOfflineMatch(offlineState);
    } else if (view !== 'offline_game' || (offlineState && offlineState.phase !== 'playing')) {
      clearSavedOfflineMatch();
    }
  }, [view, offlineState]);

  // Keep the screen awake while a live match is in progress (native flag + Web Wake Lock)
  const isLiveMatch = Boolean(
    (view === 'offline_game' && offlineState?.phase === 'playing') ||
      (view === 'online_game' && onlineRoom?.gameState?.phase === 'playing')
  );
  useEffect(() => {
    setKeepAwake(isLiveMatch);
  }, [isLiveMatch]);
  useEffect(() => () => setKeepAwake(false), []);

  // -------------------------------------------------------------------------
  // Offline game runner (complete local rules, AI, animations, turn timer)
  // -------------------------------------------------------------------------
  const startOfflineGame = ({ players, options }) => {
    clearConfetti();
    victoryPlayedRef.current = false;
    sound.playGameStart();
    sessionTokenRef.current += 1;
    recordedMatchKeyRef.current = null;
    setMatchReward(null);
    if (offlineTimerRef.current) {
      clearTimeout(offlineTimerRef.current);
      offlineTimerRef.current = null;
    }
    offlineTurnEndRef.current = null;
    setModal(null);
    setExitConfirm(false);
    setChatOpen(false);
    setChatBubbles({});
    const mergedOpts = { ...options, autoMoveSingle: prefs.autoMoveSingle };
    const gs = createGameState({ players, options: mergedOpts });
    setOfflineConfig({ players, options: mergedOpts });
    resolvePendingRoll();
    rollingDiceRef.current = false;
    rollingColorRef.current = null;
    setOfflineState(gs);
    setSeatDice({ ...INITIAL_SEAT_DICE });
    setRollingDice(false);
    setRollingColor(null);
    setRollTarget(null);
    setOverrideCoords({});
    setHoppingTokenId(null);
    setLandedTokenId(null);
    setCapturingTokenIds([]);
    setBanner(null);
    busyRef.current = false;
    setView('offline_game');
  };

  const executeOfflineMove = useCallback(async (stateBefore, tokenIndex, forceToken = null) => {
    if (forceToken === null && busyRef.current) return;
    const myToken = forceToken ?? sessionTokenRef.current;
    busyRef.current = true;
    try {
      const res = applyTokenMove(stateBefore, tokenIndex);
      if (res.error) return;
      const hasGameOver = res.events.some((e) => e.type === 'game_over');
      // Show move events while keeping state visual updates smooth & relaxed like Ludo King
      const moveEv = res.events.find((e) => e.type === 'move');
      if (moveEv) {
        const tokenId = `${moveEv.color}-${moveEv.tokenIndex}`;
        const path = moveEv.path;
        if (moveEv.isExit) sound.playExitYard();
        for (let i = 0; i < path.length; i += 1) {
          if (sessionTokenRef.current !== myToken) return;
          setHoppingTokenId(tokenId);
          setOverrideCoords((prev) => ({ ...prev, [tokenId]: path[i] }));
          if (!moveEv.isExit) sound.playStep(i);
          await sleep(225);
        }
        if (sessionTokenRef.current !== myToken) return;
        setHoppingTokenId(null);
        pulseTokenLanding(tokenId);
        await sleep(160);
      }

      // Check Quantum Warp jump animation before capture / settle
      const warpEv = res.events.find((e) => e.type === 'quantum_warp');
      if (warpEv) {
        const tokenId = `${warpEv.color}-${warpEv.tokenIndex}`;
        sound.playQuantumWarp();
        haptic('medium');
        showBanner('Quantum Warp! +13');
        if (warpEv.toCoords) {
          setOverrideCoords((prev) => ({ ...prev, [tokenId]: warpEv.toCoords }));
        }
        await sleep(520);
        if (sessionTokenRef.current !== myToken) return;
      }

      // Check capture fly-back animation before clearing overrides
      const captureEv = res.events.find((e) => e.type === 'capture');
      if (captureEv) {
        sound.playCapture();
        haptic('heavy');
        showBanner('Captured! +1 Bonus Roll');
        const capIds = captureEv.captured.map((c) => `${c.color}-${c.tokenIndex}`);
        setCapturingTokenIds(capIds);
        const yardCoords = {};
        for (const c of captureEv.captured) {
          yardCoords[`${c.color}-${c.tokenIndex}`] = getTokenCoords(c.color, c.tokenIndex, -1);
        }
        setOverrideCoords((prev) => ({ ...prev, ...yardCoords }));
        await sleep(720);
        if (sessionTokenRef.current !== myToken) return;
        setCapturingTokenIds([]);
      }

      setOverrideCoords({});
      setOfflineState(res.state);

      for (const ev of res.events) {
        if (ev.type === 'shield_block') {
          sound.playShieldBlock();
          showBanner('Phase Shield Absorbed!');
        } else if (ev.type === 'safe_star' && !captureEv && !warpEv) {
          sound.playSafeStar();
          showBanner(ev.shielded ? 'Phase Shield Active!' : 'Safe Star!');
        } else if (ev.type === 'blocked_stack') {
          showBanner('Blocked by Safe Stack!');
        } else if (ev.type === 'home') {
          sound.playHome();
          haptic('medium');
          showBanner('Home! +1 Bonus Roll');
          if (!hasGameOver) {
            try {
              getConfettiCannon()?.({
                particleCount: 34,
                spread: 48,
                ticks: 100,
                zIndex: 250,
                disableForReducedMotion: true,
                origin: { y: 0.5 },
              });
            } catch {
              // ignore
            }
          }
        } else if (ev.type === 'player_finished') {
          showBanner(`${COLOR_META[ev.color].label} finished #${ev.rank}!`);
        } else if (ev.type === 'game_over') {
          if (!victoryPlayedRef.current) {
            victoryPlayedRef.current = true;
            sound.playVictory();
          }
          triggerConfetti();
        }
      }
    } finally {
      if (sessionTokenRef.current === myToken) {
        busyRef.current = false;
      }
    }
  }, [showBanner, triggerConfetti, pulseTokenLanding]);

  const executeOfflineRoll = useCallback(async (stateBefore) => {
    if (busyRef.current || stateBefore.phase !== 'playing' || stateBefore.subPhase !== 'roll') return;
    const myToken = sessionTokenRef.current;
    const rollColor = getCurrentPlayer(stateBefore)?.color || null;
    if (!rollColor) return;
    busyRef.current = true;
    try {
      const dice = secureRandomDie();
      const res = applyDiceRoll(stateBefore, dice);
      if (res.error) return;

      const ok = await animateDiceRoll(rollColor, dice, myToken);
      if (!ok || sessionTokenRef.current !== myToken) return;

      // Only reveal face value AFTER the 3D cube physically settles
      setSeatDice((prev) => ({ ...prev, [rollColor]: dice }));
      rollingDiceRef.current = false;
      setRollingDice(false);
      setRollTarget(null);
      if (dice === 6) sound.playDiceSix();

      if (res.autoPass) {
        if (res.reason === 'triple_six') {
          sound.playTripleSix();
          showBanner('Triple 6! Turn Forfeited');
          await sleep(1450);
        } else {
          showBanner(`Rolled ${dice} — No Moves`);
          await sleep(1150);
        }
        if (sessionTokenRef.current !== myToken) return;
        rollingColorRef.current = null;
        setRollingColor(null);
        setOfflineState(res.state);
        return;
      }

      await sleep(280);
      if (sessionTokenRef.current !== myToken) return;
      rollingColorRef.current = null;
      setRollingColor(null);
      setOfflineState(res.state);
      const current = getCurrentPlayer(res.state);
      if (
        prefs.autoMoveSingle &&
        !current.isBot &&
        areValidMovesEquivalent(res.state)
      ) {
        const autoIdx = res.state.validTokenIndices[0];
        // Keep busyRef locked during pulse so user clearly sees the rolled number and piece move
        await sleep(650);
        if (sessionTokenRef.current !== myToken) return;
        await executeOfflineMove(res.state, autoIdx, myToken);
      }
    } finally {
      if (sessionTokenRef.current === myToken) {
        busyRef.current = false;
      }
    }
  }, [animateDiceRoll, executeOfflineMove, prefs.autoMoveSingle, showBanner]);

  // Offline AI automatic turn driver (relaxed Ludo King rhythm)
  useEffect(() => {
    if (view !== 'offline_game' || !offlineState || offlineState.phase !== 'playing' || exitConfirm) return;
    const player = getCurrentPlayer(offlineState);
    if (!player || !player.isBot) return;

    const timer = setTimeout(() => {
      if (busyRef.current) return;
      if (offlineState.subPhase === 'roll') {
        executeOfflineRoll(offlineState);
      } else if (offlineState.subPhase === 'move') {
        const pick = pickAiMove(offlineState, player.color, player.difficulty || 'pro');
        if (pick !== null) executeOfflineMove(offlineState, pick);
      }
    }, offlineState.subPhase === 'roll' ? 1100 : 950);

    return () => clearTimeout(timer);
  }, [view, offlineState, exitConfirm, executeOfflineRoll, executeOfflineMove]);

  // Turn countdown ring (Online uses server deadline; Offline uses local deadline)
  useEffect(() => {
    if (offlineTimerRef.current) {
      clearTimeout(offlineTimerRef.current);
      offlineTimerRef.current = null;
    }
    if (view === 'offline_game' && offlineState?.phase === 'playing' && !exitConfirm) {
      const sec = offlineState.options.turnTimer;
      const p = getCurrentPlayer(offlineState);
      if (sec > 0 && p && !p.isBot) {
        offlineTurnEndRef.current = { end: Date.now() + sec * 1000, total: sec * 1000 };
        offlineTimerRef.current = setTimeout(() => {
          if (busyRef.current) return;
          if (offlineState.subPhase === 'roll') {
            executeOfflineRoll(offlineState);
          } else if (offlineState.subPhase === 'move') {
            const pick = pickAiMove(offlineState, p.color, 'pro');
            if (pick !== null) executeOfflineMove(offlineState, pick);
          }
        }, sec * 1000);
      } else {
        offlineTurnEndRef.current = null;
      }
    } else {
      offlineTurnEndRef.current = null;
    }
    return () => {
      if (offlineTimerRef.current) {
        clearTimeout(offlineTimerRef.current);
        offlineTimerRef.current = null;
      }
    };
  }, [view, offlineState, exitConfirm, executeOfflineRoll, executeOfflineMove]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (view === 'online_game' && onlineRoom?.turnEndsAt && onlineRoom.options.turnTimer > 0) {
        const total = onlineRoom.options.turnTimer * 1000;
        const left = onlineRoom.turnEndsAt - Date.now();
        setTimerProgress(Math.max(0, Math.min(1, left / total)));
      } else if (view === 'offline_game' && offlineTurnEndRef.current) {
        const left = offlineTurnEndRef.current.end - Date.now();
        setTimerProgress(Math.max(0, Math.min(1, left / offlineTurnEndRef.current.total)));
      } else {
        setTimerProgress(null);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [view, onlineRoom]);

  // -------------------------------------------------------------------------
  // Actions (Roll, Move, Online Room Handlers, Chat)
  // -------------------------------------------------------------------------
  const canLocalHumanAct = useMemo(() => {
    if (!activeGameState || activeGameState.phase !== 'playing' || !currentPlayer) return false;
    if (view === 'online_game') {
      return Boolean(currentPlayer.isYou && !currentPlayer.isBot);
    }
    return !currentPlayer.isBot;
  }, [activeGameState, currentPlayer, view]);

  // Offline Smart Move Hint (Coach): highlights the AI-recommended legal move when
  // multiple distinct options exist. Never active in online matches.
  const hintedTokenId = useMemo(() => {
    if (view !== 'offline_game' || !prefs.smartHints) return null;
    if (!activeGameState || activeGameState.phase !== 'playing' || activeGameState.subPhase !== 'move') return null;
    if (!currentPlayer || currentPlayer.isBot || rollingDice || hoppingTokenId || capturingTokenIds.length > 0) return null;
    const valid = activeGameState.validTokenIndices || [];
    if (valid.length < 2 || areValidMovesEquivalent(activeGameState)) return null;
    const pick = pickAiMove(activeGameState, currentPlayer.color, 'pro');
    if (pick === null || !valid.includes(pick)) return null;
    return `${currentPlayer.color}-${pick}`;
  }, [view, prefs.smartHints, activeGameState, currentPlayer, rollingDice, hoppingTokenId, capturingTokenIds]);

  const handleRoll = useCallback(() => {
    if (!canLocalHumanAct || !activeGameState || activeGameState.subPhase !== 'roll' || rollingDice || rollingDiceRef.current || drainingOnlineRef.current) return;
    if (view === 'online_game') {
      const color = currentPlayer?.color || null;
      rollingColorRef.current = color;
      rollingDiceRef.current = true;
      setBanner(null);
      setRollingColor(color);
      setRollingDice(true);
      setRollTarget(null);
      setRollNonce((n) => n + 1);
      sound.playDiceRoll();
      getSocket().emit('game:roll', (res) => {
        if (res && !res.ok && onlineQueueRef.current.length === 0 && !drainingOnlineRef.current) {
          resolvePendingRoll();
          rollingDiceRef.current = false;
          rollingColorRef.current = null;
          setRollingDice(false);
          setRollingColor(null);
          setRollTarget(null);
          pushToast(res.error || 'Could not roll.', 'error');
        }
      });
    } else {
      executeOfflineRoll(activeGameState);
    }
  }, [canLocalHumanAct, activeGameState, rollingDice, view, currentPlayer, executeOfflineRoll, pushToast, resolvePendingRoll]);

  const handleTokenClick = useCallback((tokenIndex) => {
    if (!canLocalHumanAct || !activeGameState || activeGameState.subPhase !== 'move') return;
    if (!activeGameState.validTokenIndices.includes(tokenIndex)) return;
    haptic('light');
    if (view === 'online_game') {
      getSocket().emit('game:move', { tokenIndex }, (res) => {
        if (res && !res.ok) pushToast(res.error || 'Invalid move.', 'error');
      });
    } else {
      executeOfflineMove(activeGameState, tokenIndex);
    }
  }, [canLocalHumanAct, activeGameState, view, executeOfflineMove, pushToast]);

  // Keyboard shortcuts: Space to roll, Escape to dismiss exit dialog / reactions
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (exitConfirm) {
          setExitConfirm(false);
          return;
        }
        if (chatOpen) {
          setChatOpen(false);
          return;
        }
        if (modal) {
          setModal(null);
        }
        return;
      }
      if (
        e.code === 'Space' &&
        (view === 'offline_game' || view === 'online_game') &&
        !modal &&
        !exitConfirm
      ) {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        e.preventDefault();
        handleRoll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, modal, exitConfirm, chatOpen, handleRoll]);

  const handleQueueOnline = ({ playerCount, mode }) => {
    sound.playClick();
    setModal(null);
    getSocket().emit('match:queue', { playerCount, mode }, (res) => {
      if (res && !res.ok) {
        pushToast(res.error || 'Matchmaking failed.', 'error');
      } else if (res && !res.matched) {
        setQueueInfo({ key: res.key, current: res.current, needed: res.needed });
        setView('queue');
      }
    });
  };

  const handleCreateRoom = (options) => {
    sound.playClick();
    getSocket().emit('room:create', options, (res) => {
      if (res?.ok) {
        setModal(null);
        setOnlineRoom(res.room);
        setView('lobby');
      } else {
        pushToast(res?.error || 'Could not create room.', 'error');
      }
    });
  };

  const handleJoinRoom = (code, cb) => {
    sound.playClick();
    getSocket().emit('room:join', { code }, (res) => {
      if (res?.ok) {
        setModal(null);
        setPendingRoomCode('');
        setOnlineRoom(res.room);
        setView(res.room.status === 'lobby' ? 'lobby' : 'online_game');
        if (window.location.search) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      }
      cb?.(res);
    });
  };

  const handleLeaveToHome = useCallback(() => {
    sound.playClick();
    clearConfetti();
    victoryPlayedRef.current = false;
    sessionTokenRef.current += 1;
    onlineQueueRef.current = [];
    resolvePendingRoll();
    recordedMatchKeyRef.current = null;
    if (offlineTimerRef.current) {
      clearTimeout(offlineTimerRef.current);
      offlineTimerRef.current = null;
    }
    offlineTurnEndRef.current = null;
    setExitConfirm(false);
    setMatchReward(null);
    clearSavedOfflineMatch();
    if (prevViewRef.current === 'online_game' || prevViewRef.current === 'lobby' || prevViewRef.current === 'queue') {
      getSocket().emit('room:leave');
      setOnlineRoom(null);
      setQueueInfo(null);
    }
    rollingDiceRef.current = false;
    rollingColorRef.current = null;
    setOfflineState(null);
    setSeatDice({ ...INITIAL_SEAT_DICE });
    setRollingDice(false);
    setRollingColor(null);
    setRollTarget(null);
    setOverrideCoords({});
    setHoppingTokenId(null);
    setLandedTokenId(null);
    setCapturingTokenIds([]);
    setBanner(null);
    setChatOpen(false);
    setChatBubbles({});
    setTimerProgress(null);
    busyRef.current = false;
    setView('home');
  }, [clearConfetti, resolvePendingRoll]);

  const needsExitConfirm =
    (view === 'online_game' && onlineRoom?.gameState?.phase === 'playing') ||
    (view === 'offline_game' && offlineState?.phase === 'playing') ||
    view === 'lobby';

  const requestExit = useCallback(() => {
    sound.playClick();
    setChatOpen(false);
    if (needsExitConfirm) {
      setExitConfirm(true);
    } else {
      handleLeaveToHome();
    }
  }, [needsExitConfirm, handleLeaveToHome]);

  // Warn before refreshing/closing tab during an active match
  useEffect(() => {
    const isPlayingMatch =
      (view === 'online_game' && onlineRoom?.gameState?.phase === 'playing') ||
      (view === 'offline_game' && offlineState?.phase === 'playing');
    if (!isPlayingMatch) return;

    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [view, onlineRoom, offlineState]);

  // Unified mobile & browser back navigation handler (Android + Web)
  const backActionRef = useRef(() => false);
  backActionRef.current = () => {
    if (exitConfirm) {
      sound.playClick();
      setExitConfirm(false);
      return true;
    }
    if (chatOpen) {
      setChatOpen(false);
      return true;
    }
    if (modal) {
      sound.playClick();
      setModal(null);
      return true;
    }
    if (view === 'queue') {
      sound.playClick();
      getSocket().emit('match:cancel');
      setQueueInfo(null);
      setView('home');
      return true;
    }
    if (needsExitConfirm) {
      sound.playClick();
      setExitConfirm(true);
      return true;
    }
    if (view === 'online_game' || view === 'offline_game') {
      handleLeaveToHome();
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.__ludooHandleBack = () => backActionRef.current();
    return () => {
      delete window.__ludooHandleBack;
    };
  }, []);

  const canNavigateBack = Boolean(exitConfirm || chatOpen || modal || view !== 'home');

  useEffect(() => {
    if (!canNavigateBack) {
      historyGuardRef.current = false;
      return undefined;
    }
    if (!historyGuardRef.current) {
      window.history.pushState({ ludooNavGuard: true }, '');
      historyGuardRef.current = true;
    }
    const onPopState = () => {
      const handled = backActionRef.current();
      if (handled) {
        // Re-arm if still inside an active session/lobby (e.g. exit confirm dialog just opened)
        if (needsExitConfirm) {
          window.history.pushState({ ludooNavGuard: true }, '');
          historyGuardRef.current = true;
        } else {
          historyGuardRef.current = false;
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [canNavigateBack, needsExitConfirm]);

  const handleSendChat = (payload) => {
    setChatOpen(false);
    if (view === 'online_game') {
      getSocket().emit('game:chat', payload);
      return;
    }
    const players = activeGameState?.players || [];
    const humanPlayers = players.filter((p) => !p.isBot);
    const sender =
      humanPlayers.length === 1
        ? humanPlayers[0]
        : currentPlayer && !currentPlayer.isBot
          ? currentPlayer
          : humanPlayers[0] || currentPlayer;
    if (!sender) return;

    const senderColor = sender.color;
    const tokenAtSend = sessionTokenRef.current;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    sound.playChat();
    setChatBubbles((prev) => ({ ...prev, [senderColor]: { id, ...payload } }));
    setTimeout(() => {
      if (sessionTokenRef.current !== tokenAtSend) return;
      setChatBubbles((prev) => {
        if (prev[senderColor]?.id !== id) return prev;
        const copy = { ...prev };
        delete copy[senderColor];
        return copy;
      });
    }, 2900);
  };

  // Map colors to online member connection state
  const memberByColor = useMemo(() => {
    const map = {};
    if (onlineRoom?.members) {
      for (const m of onlineRoom.members) map[m.color] = m;
    }
    return map;
  }, [onlineRoom]);

  const isInGame = view === 'offline_game' || view === 'online_game';

  return (
    <div className="app-shell">
      {/* Toasts */}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>
            {t.type === 'error' ? <AlertCircle size={16} /> : <Sparkles size={16} color="#e8c56b" />}
            {t.message}
          </div>
        ))}
      </div>

      {/* Top Navigation Bar (hidden during gameplay for full-size board) */}
      {!isInGame && (
      <header className="top-bar">
        <button
          type="button"
          className="brand-btn"
          onClick={() => {
            if (view === 'lobby' || view === 'queue') {
              requestExit();
            }
          }}
        >
          <span className="brand-mark">
            <Dices size={20} />
          </span>
          <span className="brand-text">
            <span className="brand-title">Ludoo</span>
          </span>
        </button>

        <div className="top-actions">
          {identity?.username && (
            <button
              type="button"
              className="profile-chip"
              onClick={() => setModal('profile')}
              id="btn-profile"
              title="Profile & stats"
            >
              <span className="profile-avatar">{identity.username.slice(0, 2).toUpperCase()}</span>
              <span className="profile-name">{identity.username}</span>
              <Lock size={13} className="profile-lock" />
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            onClick={() => togglePref('muted')}
            aria-label={prefs.muted ? 'Unmute sound' : 'Mute sound'}
            title={prefs.muted ? 'Unmute sound' : 'Mute sound'}
          >
            {prefs.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setModal('rules')}
            aria-label="Game rules"
            title="Rules"
          >
            <HelpCircle size={19} />
          </button>
        </div>
      </header>
      )}

      {/* Main Views */}
      {view === 'home' && (
        <main className="hub-container lk-hub">
          <section className="lk-home-hero">
            <div className="lk-crest-wrap">
              <div className="lk-crest-glow" aria-hidden="true" />
              <img
                src="/images/ludoo-crest.webp"
                alt="Ludoo"
                className="lk-crest-img"
                width="96"
                height="96"
              />
            </div>

            <h1 className="lk-logo-title">
              <Crown size={26} className="lk-logo-crown" aria-hidden="true" />
              <span>LUDOO</span>
            </h1>
          </section>

          <section className="lk-mode-grid" aria-label="Game modes">
            <button
              type="button"
              id="mode-play-online"
              className="lk-mode-card theme-online"
              onClick={() => {
                sound.playClick();
                setPreferredMode('classic');
                setModal('online');
              }}
            >
              <div className="lk-card-art">
                <img
                  src="/images/mode-online.webp?v=2"
                  alt="Play Online"
                  className="lk-card-img"
                  loading="eager"
                />
                <span className="lk-card-sheen" aria-hidden="true" />
              </div>
              <div className="lk-card-ribbon">
                <span className="lk-ribbon-icon">
                  <Globe size={20} />
                </span>
                <h2>Play Online</h2>
              </div>
            </button>

            <button
              type="button"
              id="mode-friends"
              className="lk-mode-card theme-friends"
              onClick={() => {
                sound.playClick();
                setPreferredMode('classic');
                setModal('friends');
              }}
            >
              <div className="lk-card-art">
                <img
                  src="/images/mode-friends.webp?v=2"
                  alt="Friends"
                  className="lk-card-img"
                  loading="eager"
                />
                <span className="lk-card-sheen" aria-hidden="true" />
              </div>
              <div className="lk-card-ribbon">
                <span className="lk-ribbon-icon">
                  <Users size={20} />
                </span>
                <h2>Friends</h2>
              </div>
            </button>

            <button
              type="button"
              id="mode-vs-ai"
              className="lk-mode-card theme-ai"
              onClick={() => {
                sound.playClick();
                setPreferredMode('classic');
                setModal('ai');
              }}
            >
              <div className="lk-card-art">
                <img
                  src="/images/mode-ai.webp?v=2"
                  alt="vs AI"
                  className="lk-card-img"
                  loading="eager"
                />
                <span className="lk-card-sheen" aria-hidden="true" />
              </div>
              <div className="lk-card-ribbon">
                <span className="lk-ribbon-icon">
                  <Cpu size={20} />
                </span>
                <h2>vs AI</h2>
              </div>
            </button>

            <button
              type="button"
              id="mode-pass-play"
              className="lk-mode-card theme-local"
              onClick={() => {
                sound.playClick();
                setPreferredMode('classic');
                setModal('local');
              }}
            >
              <div className="lk-card-art">
                <img
                  src="/images/mode-pass-play.webp?v=2"
                  alt="Pass and Play"
                  className="lk-card-img"
                  loading="eager"
                />
                <span className="lk-card-sheen" aria-hidden="true" />
              </div>
              <div className="lk-card-ribbon">
                <span className="lk-ribbon-icon">
                  <Gamepad2 size={20} />
                </span>
                <h2>Pass &amp; Play</h2>
              </div>
            </button>
          </section>

          <button
            type="button"
            id="mode-quantum"
            className="lk-quantum-card"
            onClick={() => {
              sound.playClick();
              setPreferredMode('quantum');
              setModal('quantum');
            }}
          >
            <div className="lk-quantum-art">
              <img
                src="/images/mode-quantum.webp?v=1"
                alt="Quantum Mode"
                className="lk-quantum-img"
                loading="eager"
              />
            </div>
            <div className="lk-quantum-body">
              <div className="lk-quantum-title">
                <Sparkles size={19} color="#22d3ee" />
                <span>Quantum</span>
                <span className="lk-quantum-chip">New</span>
              </div>
              <div className="lk-quantum-sub">Warp Portals &bull; Phase Shields &bull; 1 or 6 Launch</div>
            </div>
          </button>
        </main>
      )}

      {view === 'queue' && queueInfo && (
        <MatchmakingView
          queueInfo={queueInfo}
          onCancel={() => {
            getSocket().emit('match:cancel');
            setQueueInfo(null);
            setView('home');
          }}
          onFillBots={() => {
            getSocket().emit('match:fill_bots', { key: queueInfo.key, difficulty: 'pro' }, (res) => {
              if (!res?.ok) pushToast(res?.error || 'Could not start match.', 'error');
            });
          }}
        />
      )}

      {view === 'lobby' && onlineRoom && (
        <PrivateLobbyView
          room={onlineRoom}
          onStart={() =>
            getSocket().emit('room:start', (res) => {
              if (!res?.ok) pushToast(res?.error || 'Could not start match.', 'error');
            })
          }
          onLeave={requestExit}
          onAddBot={(difficulty) =>
            getSocket().emit('room:add_bot', { difficulty }, (res) => {
              if (!res?.ok) pushToast(res?.error || 'Could not add AI.', 'error');
            })
          }
          onRemoveMember={(seatId) =>
            getSocket().emit('room:remove_member', { seatId }, (res) => {
              if (!res?.ok) pushToast(res?.error || 'Could not remove player.', 'error');
            })
          }
          onNotify={(msg) => pushToast(msg)}
        />
      )}

      {isInGame && activeGameState && (
        <main
          className="arena arena-full"
          onClick={() => {
            if (chatOpen) setChatOpen(false);
          }}
        >
          <div className="hud-strip" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              id="btn-exit-game"
              className="hud-icon-btn"
              onClick={requestExit}
              aria-label="Exit game"
              title="Exit"
            >
              <ArrowLeft size={17} />
            </button>

            {view === 'online_game' && onlineRoom?.code && !onlineRoom.isQuickMatch ? (
              <span className="hud-code-pill">{onlineRoom.code}</span>
            ) : (
              <span />
            )}

            <div className="hud-right">
              <button
                type="button"
                className="hud-icon-btn"
                onClick={() => togglePref('muted')}
                aria-label={prefs.muted ? 'Unmute sound' : 'Mute sound'}
                title={prefs.muted ? 'Unmute' : 'Mute'}
              >
                {prefs.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>

              <div className="quick-chat-bar">
                <button
                  type="button"
                  className="hud-icon-btn"
                  onClick={() => setChatOpen((v) => !v)}
                  aria-label="Reactions"
                  title="React"
                >
                  <MessageCircle size={17} />
                </button>
                {chatOpen && (
                  <div className="chat-popover hud-chat-popover">
                    <div className="emoji-grid">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          className="emoji-btn"
                          onClick={() => handleSendChat({ emoji: em })}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <div className="phrase-list">
                      {QUICK_PHRASES.map((txt) => (
                        <button
                          key={txt}
                          type="button"
                          className="phrase-btn"
                          onClick={() => handleSendChat({ text: txt })}
                        >
                          {txt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {COLORS.map((color) => {
            const p = activeGameState.players.find((pl) => pl.color === color) || null;
            const isActive = currentPlayer?.color === color && activeGameState.phase === 'playing';
            const seatLocalControl = p
              ? view === 'online_game'
                ? Boolean(p.isYou && !p.isBot)
                : !p.isBot
              : false;
            const connected =
              view === 'online_game' ? Boolean(memberByColor[color]?.connected ?? true) : true;

            const isRollingThisSeat = rollingDice && (rollingColor ? rollingColor === color : isActive);
            const isHighlighted = (rollingColor ? rollingColor === color : isActive) && activeGameState.phase === 'playing';
            return (
              <PlayerSeat
                key={color}
                color={color}
                player={p}
                isActive={isHighlighted}
                isLocalControl={seatLocalControl}
                canRoll={isActive && seatLocalControl && activeGameState.subPhase === 'roll' && !rollingDice}
                diceValue={seatDice[color] ?? 6}
                rolling={isRollingThisSeat}
                rollTarget={isRollingThisSeat ? rollTarget : null}
                rollNonce={isRollingThisSeat ? rollNonce : 0}
                onRoll={handleRoll}
                onRollLand={handleDiceLanded}
                timerProgress={isActive && !rollingColor ? timerProgress : null}
                connected={connected}
                tokensToWin={activeGameState.options.tokensToWin}
                chatBubble={chatBubbles[color]}
                diceSkin={prefs.diceSkin}
              />
            );
          })}

          <section className="board-stage">
            <LudoBoard
              gameState={activeGameState}
              canHumanMove={canLocalHumanAct && !rollingDice}
              onTokenClick={handleTokenClick}
              overrideCoords={overrideCoords}
              hoppingTokenId={hoppingTokenId}
              capturingTokenIds={capturingTokenIds}
              banner={banner}
              hintedTokenId={hintedTokenId}
              landedTokenId={landedTokenId}
            />
          </section>
        </main>
      )}

      {/* Permanent First-Time Username Lock Modal */}
      {!identity && (
        <UsernameModal
          onConfirm={handleConfirmUsername}
          isSubmitting={usernameSubmitting}
          externalError={usernameError}
        />
      )}

      {/* Feature Modals */}
      {identity && modal === 'quantum' && (
        <QuantumModeModal
          onClose={() => setModal(null)}
          onPick={(target) => {
            sound.playClick();
            setPreferredMode('quantum');
            setModal(target);
          }}
        />
      )}
      {identity && modal === 'online' && (
        <OnlineMatchModal
          onClose={() => setModal(null)}
          onQueue={handleQueueOnline}
          isConnected={isConnected}
          defaultMode={preferredMode}
        />
      )}
      {identity && modal === 'friends' && (
        <FriendsRoomModal
          onClose={() => setModal(null)}
          onCreate={handleCreateRoom}
          onJoin={handleJoinRoom}
          isConnected={isConnected}
          initialCode={pendingRoomCode}
          defaultMode={preferredMode}
        />
      )}
      {identity && (modal === 'ai' || modal === 'local') && (
        <OfflineSetupModal
          kind={modal}
          username={identity.username}
          defaultSafeStacks={prefs.safeStacks}
          defaultMode={preferredMode}
          onClose={() => setModal(null)}
          onStart={startOfflineGame}
        />
      )}
      {identity && modal === 'profile' && (
        <ProfileModal
          username={identity.username}
          stats={stats}
          prefs={prefs}
          dailyBonus={getDailyBonusState()}
          onClaimDaily={handleClaimDailyBonus}
          onSelectDiceSkin={handleSelectDiceSkin}
          onTogglePref={togglePref}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'rules' && <RulesModal onClose={() => setModal(null)} />}

      {/* Victory Podium */}
      {isInGame && activeGameState?.phase === 'finished' && (
        <VictoryModal
          gameState={activeGameState}
          reward={matchReward}
          skipSound={victoryPlayedRef.current}
          canRematch={
            view === 'offline_game' ||
            (view === 'online_game' &&
              (Boolean(onlineRoom?.isViewerHost) || Boolean(onlineRoom?.isQuickMatch)))
          }
          onRematch={() => {
            if (view === 'offline_game' && offlineConfig) {
              startOfflineGame(offlineConfig);
            } else if (view === 'online_game') {
              getSocket().emit('game:rematch', (res) => {
                if (!res?.ok) pushToast(res?.error || 'Could not start rematch.', 'error');
              });
            }
          }}
          onHome={handleLeaveToHome}
        />
      )}

      {/* Exit Session Confirmation */}
      {exitConfirm && needsExitConfirm && (
        <ExitConfirmModal
          kind={view}
          onCancel={() => {
            sound.playClick();
            setExitConfirm(false);
          }}
          onConfirm={handleLeaveToHome}
        />
      )}
    </div>
  );
}
