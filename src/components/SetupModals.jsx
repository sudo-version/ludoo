import React, { useState } from 'react';
import {
  X,
  Lock,
  Trophy,
  Flame,
  Sparkles,
  Zap,
  Globe,
  Users,
  Cpu,
  Shield,
  Timer,
  Play,
  Plus,
  Hash,
  Dices,
  Dice6,
  Star,
  Crown,
  Swords,
  Target,
  Gamepad2,
  Medal,
  Bolt,
  Award,
  Coins,
  Gift,
  Palette,
  Check,
} from 'lucide-react';
import { ACTIVE_COLORS_BY_COUNT, COLOR_META } from '../../shared/ludoEngine.js';
import { getProgression, evaluateAchievements, DICE_SKINS } from '../../shared/progress.js';
import { getPublicBaseUrl } from '../utils/socket.js';

export function OnlineMatchModal({ onClose, onQueue, isConnected, defaultMode = 'classic' }) {
  const [playerCount, setPlayerCount] = useState(2);
  const [mode, setMode] = useState(defaultMode);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Globe size={22} color="#e8c56b" /> Quick Online Match
            </h2>
            <p>Match live with players worldwide</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {!isConnected && (
          <div className="warning-banner">
            <WifiWarningText />
          </div>
        )}

        <div className="form-group">
          <span className="form-label">Players</span>
          <div className="seg-group">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                className={`seg-btn ${playerCount === n ? 'active' : ''}`}
                onClick={() => setPlayerCount(n)}
              >
                {n} Players
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <span className="form-label">Game Mode</span>
          <div className="seg-group">
            <button
              type="button"
              className={`seg-btn ${mode === 'classic' ? 'active' : ''}`}
              onClick={() => setMode('classic')}
            >
              <Trophy size={14} /> Classic
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'quick' ? 'active' : ''}`}
              onClick={() => setMode('quick')}
            >
              <Zap size={14} /> Quick
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'quantum' ? 'active' : ''}`}
              onClick={() => setMode('quantum')}
            >
              <Sparkles size={14} /> Quantum
            </button>
          </div>
          {mode === 'quantum' && (
            <p style={{ margin: '7px 2px 0', fontSize: '0.78rem', color: '#67e8f9', lineHeight: 1.4 }}>
              4 Warp Portals (+13 jump) &bull; Roll 1 or 6 to launch &bull; Phase Shields &bull; First to 3 home
            </p>
          )}
        </div>

        <button
          type="button"
          className="btn btn-gold btn-lg btn-block"
          disabled={!isConnected}
          onClick={() => onQueue({ playerCount, mode })}
        >
          <Play size={18} /> Find Match
        </button>
      </div>
    </div>
  );
}

function WifiWarningText() {
  return (
    <span>
      Reconnecting… You can play <strong>vs AI</strong> or <strong>Pass &amp; Play</strong> anytime!
    </span>
  );
}

export function FriendsRoomModal({ onClose, onCreate, onJoin, isConnected, initialCode = '', defaultMode = 'classic' }) {
  const [joinCode, setJoinCode] = useState(initialCode);
  const [playerCount, setPlayerCount] = useState(4);
  const [mode, setMode] = useState(defaultMode);
  const [turnTimer, setTurnTimer] = useState(20);
  const [safeStacks, setSafeStacks] = useState(true);
  const [error, setError] = useState('');

  const handleJoin = (e) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 4) {
      setError('Enter the 6-character room code.');
      return;
    }
    setError('');
    onJoin(clean, (res) => {
      if (res && !res.ok) setError(res.error || 'Could not join room.');
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={22} color="#e8c56b" /> Play with Friends
            </h2>
            <p>Create a private room or join with a code</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {!isConnected && (
          <div className="warning-banner">
            <WifiWarningText />
          </div>
        )}

        <form onSubmit={handleJoin}>
          <label className="form-label" htmlFor="room-code-input">
            Join Private Room
          </label>
          <div className="input-row">
            <input
              id="room-code-input"
              className="text-input code-input"
              type="text"
              maxLength={8}
              value={joinCode}
              onChange={(e) => {
                setJoinCode(e.target.value.toUpperCase());
                setError('');
              }}
              placeholder="LUDO8K"
            />
            <button
              type="submit"
              className="btn btn-gold"
              disabled={!isConnected}
              style={{ minWidth: 110 }}
            >
              <Hash size={17} /> Join
            </button>
          </div>
          {error && <div className="error-text">{error}</div>}
        </form>

        <div className="divider-or">Or create a new room</div>

        <div className="form-group">
          <span className="form-label">Room Size</span>
          <div className="seg-group">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                className={`seg-btn ${playerCount === n ? 'active' : ''}`}
                onClick={() => setPlayerCount(n)}
              >
                {n} Players
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <span className="form-label">Mode &amp; Turn Timer</span>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="seg-group">
              <button
                type="button"
                className={`seg-btn ${mode === 'classic' ? 'active' : ''}`}
                onClick={() => setMode('classic')}
              >
                Classic
              </button>
              <button
                type="button"
                className={`seg-btn ${mode === 'quick' ? 'active' : ''}`}
                onClick={() => setMode('quick')}
              >
                Quick
              </button>
              <button
                type="button"
                className={`seg-btn ${mode === 'quantum' ? 'active' : ''}`}
                onClick={() => setMode('quantum')}
              >
                Quantum
              </button>
            </div>
            <div className="seg-group">
              {[0, 15, 20, 30].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`seg-btn ${turnTimer === sec ? 'active' : ''}`}
                  onClick={() => setTurnTimer(sec)}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="toggle-row">
          <div>
            <div className="toggle-row-title">Safe Stacks (Ludo King Rule)</div>
            <div className="toggle-row-sub">2+ same-color tokens stacked together cannot be cut</div>
          </div>
          <button
            type="button"
            className={`switch ${safeStacks ? 'on' : ''}`}
            onClick={() => setSafeStacks((v) => !v)}
            aria-label="Toggle safe stacks"
          />
        </div>

        <button
          type="button"
          className="btn btn-gold btn-lg btn-block"
          disabled={!isConnected}
          onClick={() => onCreate({ playerCount, mode, turnTimer, safeStacks })}
          style={{ marginTop: 8 }}
        >
          <Plus size={18} /> Create Private Room
        </button>
      </div>
    </div>
  );
}

export function OfflineSetupModal({ kind, username, onClose, onStart, defaultSafeStacks, defaultMode = 'classic' }) {
  const isAI = kind === 'ai';
  const [playerCount, setPlayerCount] = useState(isAI ? 4 : 2);
  const [mode, setMode] = useState(defaultMode);
  const [difficulty, setDifficulty] = useState('pro');
  const [turnTimer, setTurnTimer] = useState(0);
  const [safeStacks, setSafeStacks] = useState(defaultSafeStacks);
  const [customNames, setCustomNames] = useState({});

  const colors = ACTIVE_COLORS_BY_COUNT[playerCount];

  const handleLaunch = () => {
    const players = colors.map((color, idx) => {
      if (idx === 0) {
        return { id: 'local-0', name: username, color, isBot: false };
      }
      if (isAI) {
        return {
          id: `ai-${idx}`,
          name: 'AI',
          color,
          isBot: true,
          difficulty,
        };
      }
      const fallback = `Player ${idx + 1}`;
      const chosen = (customNames[color] || '').trim() || fallback;
      return { id: `local-${idx}`, name: chosen, color, isBot: false };
    });
    onStart({
      players,
      options: { mode, safeStacks, turnTimer },
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {isAI ? <Cpu size={22} color="#e8c56b" /> : <Users size={22} color="#e8c56b" />}
              {isAI ? 'Play vs AI' : 'Pass & Play'}
            </h2>
            <p>
              {isAI
                ? 'Challenge our intelligent AI anytime — no internet needed'
                : 'Share one screen with friends & family'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="form-group">
          <span className="form-label">Players</span>
          <div className="seg-group">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                className={`seg-btn ${playerCount === n ? 'active' : ''}`}
                onClick={() => setPlayerCount(n)}
              >
                {n} Players
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <span className="form-label">Game Mode</span>
          <div className="seg-group">
            <button
              type="button"
              className={`seg-btn ${mode === 'classic' ? 'active' : ''}`}
              onClick={() => setMode('classic')}
            >
              <Trophy size={14} /> Classic
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'quick' ? 'active' : ''}`}
              onClick={() => setMode('quick')}
            >
              <Zap size={14} /> Quick
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'quantum' ? 'active' : ''}`}
              onClick={() => setMode('quantum')}
            >
              <Sparkles size={14} /> Quantum
            </button>
          </div>
          {mode === 'quantum' && (
            <p style={{ margin: '7px 2px 0', fontSize: '0.78rem', color: '#67e8f9', lineHeight: 1.4 }}>
              4 Warp Portals (+13 jump) &bull; Roll 1 or 6 to launch &bull; Phase Shields &bull; First to 3 home
            </p>
          )}
        </div>

        {isAI ? (
          <div className="form-group">
            <span className="form-label">AI Level</span>
            <div className="seg-group">
              {[
                { id: 'easy', label: 'Easy' },
                { id: 'medium', label: 'Smart' },
                { id: 'pro', label: 'Master' },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`seg-btn ${difficulty === d.id ? 'active' : ''}`}
                  onClick={() => setDifficulty(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="form-group">
            <span className="form-label">Player Names</span>
            <div style={{ display: 'grid', gap: 8 }}>
              {colors.map((color, idx) => {
                const meta = COLOR_META[color];
                return (
                  <div key={color} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      className="slot-color-dot"
                      style={{ background: meta.hex }}
                      title={meta.label}
                    />
                    {idx === 0 ? (
                      <div
                        className="text-input"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          opacity: 0.9,
                        }}
                      >
                        <span>{username}</span>
                        <Lock size={14} color="#e8c56b" />
                      </div>
                    ) : (
                      <input
                        className="text-input"
                        type="text"
                        maxLength={16}
                        value={customNames[color] || ''}
                        placeholder={`Player ${idx + 1}`}
                        onChange={(e) =>
                          setCustomNames((prev) => ({ ...prev, [color]: e.target.value }))
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="form-group">
          <span className="form-label">Turn Timer</span>
          <div className="seg-group">
            {[0, 15, 20, 30].map((sec) => (
              <button
                key={sec}
                type="button"
                className={`seg-btn ${turnTimer === sec ? 'active' : ''}`}
                onClick={() => setTurnTimer(sec)}
              >
                <Timer size={13} /> {sec === 0 ? 'Off' : `${sec}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-row">
          <div>
            <div className="toggle-row-title">Safe Stacks</div>
            <div className="toggle-row-sub">2+ same-color tokens on one square are protected</div>
          </div>
          <button
            type="button"
            className={`switch ${safeStacks ? 'on' : ''}`}
            onClick={() => setSafeStacks((v) => !v)}
            aria-label="Toggle safe stacks"
          />
        </div>

        <button
          type="button"
          className="btn btn-gold btn-lg btn-block"
          id="btn-start-offline"
          onClick={handleLaunch}
          style={{ marginTop: 8 }}
        >
          <Play size={18} /> Start Game
        </button>
      </div>
    </div>
  );
}

const ACHIEVEMENT_ICONS = {
  dice: Dices,
  trophy: Trophy,
  star: Star,
  crown: Crown,
  flame: Flame,
  zap: Zap,
  swords: Swords,
  target: Target,
  dice6: Dice6,
  gamepad: Gamepad2,
  medal: Medal,
  bolt: Bolt,
  sparkles: Sparkles,
  globe: Globe,
};

export function ProfileModal({
  username,
  stats,
  onClose,
  prefs,
  onTogglePref,
  dailyBonus = null,
  onClaimDaily,
  onSelectDiceSkin,
}) {
  const winRate = stats.games > 0 ? Math.round((stats.wins / stats.games) * 100) : 0;
  const progression = getProgression(stats.xp || 0);
  const achievements = evaluateAchievements(stats);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const ownedSkins = Array.isArray(prefs.ownedSkins) ? prefs.ownedSkins : ['ivory'];
  const activeSkin = prefs.diceSkin || 'ivory';
  const daily = dailyBonus || { canClaim: false, streakDay: 1, coins: 0, claimedToday: true };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              className="profile-avatar"
              style={{ width: 48, height: 48, fontSize: '1.15rem', borderRadius: 14 }}
            >
              {username.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                {username}
                <Lock size={16} color="#e8c56b" title="Username is permanently locked" />
              </h2>
              <p>Permanent locked username</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* Coins wallet + Daily Bonus */}
        <div className="profile-wallet-row">
          <div className="profile-wallet-pill" title="Coins earned from matches — spend them on dice skins">
            <span className="profile-wallet-icon">
              <Coins size={16} />
            </span>
            <span className="profile-wallet-amount">{(stats.coins || 0).toLocaleString()}</span>
            <span className="profile-wallet-label">Coins</span>
          </div>
          <button
            type="button"
            className={`profile-daily-btn ${daily.canClaim ? 'ready' : 'claimed'}`}
            onClick={onClaimDaily}
            disabled={!daily.canClaim}
            title={
              daily.canClaim
                ? `Claim your day-${daily.streakDay} bonus`
                : 'Come back tomorrow to keep your streak going!'
            }
          >
            {daily.canClaim ? <Gift size={15} /> : <Check size={15} />}
            {daily.canClaim
              ? `Daily Bonus +${daily.coins}`
              : `Claimed${daily.streakDay > 1 ? ` · ${daily.streakDay}-day streak` : ''}`}
          </button>
        </div>

        {/* Level & Tier progression */}
        <div
          className="profile-level-card"
          style={{
            '--tier-color': progression.tier.color,
            '--tier-accent': progression.tier.accent,
          }}
        >
          <div className="profile-level-top">
            <div className="profile-tier-badge">
              <Medal size={18} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="profile-level-title">
                Level {progression.level} &middot; {progression.tier.name}
              </div>
              <div className="profile-level-sub">
                {progression.nextTier
                  ? `${progression.xpToNext.toLocaleString()} XP to Level ${progression.level + 1}`
                  : 'Top tier reached'}
              </div>
            </div>
            <div className="profile-xp-total">{progression.xp.toLocaleString()} XP</div>
          </div>
          <div
            className="profile-xp-bar"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progression.progress * 100)}
            aria-label="Level progress"
          >
            <span
              className="profile-xp-fill"
              style={{ width: `${Math.max(3, Math.round(progression.progress * 100))}%` }}
            />
          </div>
          <div className="profile-xp-meta">
            <span>
              {progression.currentLevelXp.toLocaleString()} / {progression.levelSpanXp.toLocaleString()} XP
            </span>
            <span>{winRate}% win rate</span>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 10,
            marginBottom: 18,
          }}
        >
          {[
            { label: 'Wins', value: stats.wins, icon: <Trophy size={15} color="#e8c56b" /> },
            { label: 'Win Rate', value: `${winRate}%`, icon: <Sparkles size={15} color="#34d399" /> },
            { label: 'Matches', value: stats.games, icon: <Shield size={15} color="#60a5fa" /> },
            { label: 'Captures', value: stats.captures, icon: <Flame size={15} color="#f87171" /> },
            { label: 'Sixes', value: stats.sixes, icon: <Zap size={15} color="#facc15" /> },
            { label: 'Best Streak', value: stats.bestStreak, icon: <Trophy size={15} color="#e8c56b" /> },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                padding: '12px 10px',
                borderRadius: 14,
                background: 'rgba(0,0,0,0.22)',
                border: '1px solid var(--border-subtle)',
                textAlign: 'center',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
                {item.icon}
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.2rem' }}>
                {item.value}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{item.label}</div>
            </div>
          ))}
        </div>

        {/* Achievements */}
        <div className="profile-section-head">
          <span>Achievements</span>
          <span className="profile-section-count">
            {unlockedCount} / {achievements.length}
          </span>
        </div>
        <div className="achievement-grid">
          {achievements.map((a) => {
            const Icon = ACHIEVEMENT_ICONS[a.icon] || Award;
            return (
              <div
                key={a.id}
                className={`achievement-cell ${a.unlocked ? 'unlocked' : 'locked'}`}
                title={`${a.title} — ${a.desc}${a.unlocked ? ' ✓' : ` (${a.current}/${a.target})`}`}
              >
                <span className="achievement-icon">
                  <Icon size={16} />
                </span>
                <span className="achievement-name">{a.title}</span>
              </div>
            );
          })}
        </div>

        {/* Dice skins (cosmetics bought with coins) */}
        <div className="profile-section-head">
          <span>Dice Skins</span>
          <span className="profile-section-count">
            <Palette size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {ownedSkins.length} / {DICE_SKINS.length} owned
          </span>
        </div>
        <div className="skin-grid">
          {DICE_SKINS.map((skin) => {
            const owned = ownedSkins.includes(skin.id);
            const selected = activeSkin === skin.id;
            const affordable = (stats.coins || 0) >= skin.cost;
            return (
              <button
                key={skin.id}
                type="button"
                className={`skin-card dice-skin-${skin.id} ${selected ? 'selected' : ''} ${owned ? 'owned' : 'locked'}`}
                onClick={() => onSelectDiceSkin?.(skin.id)}
                title={owned ? skin.name : `${skin.name} — ${skin.cost} coins`}
                aria-pressed={selected}
              >
                <span className="skin-preview" aria-hidden="true">
                  <span className="skin-die">
                    <span className="skin-pip" />
                    <span className="skin-pip" />
                    <span className="skin-pip" />
                    <span className="skin-pip" />
                  </span>
                </span>
                <span className="skin-name">{skin.name}</span>
                <span className={`skin-meta ${owned ? 'owned' : affordable ? 'buyable' : 'locked'}`}>
                  {selected ? (
                    <>
                      <Check size={11} /> Equipped
                    </>
                  ) : owned ? (
                    'Tap to equip'
                  ) : (
                    <>
                      <Coins size={11} /> {skin.cost}
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="toggle-row">
          <div>
            <div className="toggle-row-title">Auto-move single legal token</div>
            <div className="toggle-row-sub">Speeds up gameplay when only one move is possible</div>
          </div>
          <button
            type="button"
            className={`switch ${prefs.autoMoveSingle ? 'on' : ''}`}
            onClick={() => onTogglePref('autoMoveSingle')}
            aria-label="Toggle auto move"
          />
        </div>

        <div className="toggle-row">
          <div>
            <div className="toggle-row-title">Smart Move Hints</div>
            <div className="toggle-row-sub">Sparkles the strongest move in offline games</div>
          </div>
          <button
            type="button"
            className={`switch ${prefs.smartHints ? 'on' : ''}`}
            onClick={() => onTogglePref('smartHints')}
            aria-label="Toggle smart move hints"
          />
        </div>

        <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', textAlign: 'center', marginTop: 12 }}>
          <Lock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Usernames are locked permanently once selected and cannot be renamed.
        </div>
      </div>
    </div>
  );
}

export function RulesModal({ onClose }) {
  const legalBase = getPublicBaseUrl();
  const rules = [
    { title: 'Roll 6 to Start', body: 'Each player has 4 tokens in the Home Yard. Roll a 6 to bring a token onto your colored start square.' },
    { title: 'Bonus Rolls', body: 'Earn an extra roll whenever you roll a 6, capture an opponent token, or reach the Home center.' },
    { title: 'Triple-Six Rule', body: 'Rolling three 6s in a row forfeits the third roll and immediately passes your turn.' },
    { title: 'Safe Stars & Starts', body: 'All 4 colored start squares and 4 Star squares are safe zones — tokens can never be captured there.' },
    { title: 'Safe Stacks', body: 'When enabled, 2 or more tokens of the same color sitting together form a protected stack.' },
    { title: 'Exact Finish', body: 'You must roll the exact number needed to enter the center triangle. Classic = 4 home, Quick = 2 home (starts with 1 out).' },
    { title: 'Quantum Mode (Futuristic)', body: 'First to 3 home! Roll 1 or 6 to launch from yard. Landing on any of the 4 orbiting Warp Portals jumps you +13 squares forward and grants a glowing Phase Shield. Safe Stars also grant Phase Shields that block 1 capture!' },
  ];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>How to Play Ludoo</h2>
            <p>Classic Ludo King rules, Quantum mode &amp; controls</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {rules.map((r) => (
            <div
              key={r.title}
              style={{
                padding: '11px 14px',
                borderRadius: 13,
                background: 'rgba(0,0,0,0.2)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: r.title.startsWith('Quantum') ? '#67e8f9' : 'var(--gold-bright)' }}>
                {r.title}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.45 }}>
                {r.body}
              </div>
            </div>
          ))}
        </div>

        <button type="button" className="btn btn-gold btn-block" style={{ marginTop: 18 }} onClick={onClose}>
          Got It
        </button>
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 16,
            marginTop: 14,
            fontSize: '0.78rem',
            color: 'var(--text-dim)',
          }}
        >
          <a
            href={`${legalBase}/privacy`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--gold)', textDecoration: 'none' }}
          >
            Privacy Policy
          </a>
          <span>•</span>
          <a
            href={`${legalBase}/terms`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--gold)', textDecoration: 'none' }}
          >
            Terms of Use
          </a>
        </div>
      </div>
    </div>
  );
}

export function QuantumModeModal({ onClose, onPick }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ borderColor: '#22d3ee' }}>
        <div className="modal-header">
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#ecfeff' }}>
              <Sparkles size={22} color="#22d3ee" /> Quantum Ludoo
            </h2>
            <p style={{ color: '#67e8f9' }}>Futuristic warp-portal edition</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gap: 8,
            marginBottom: 18,
            padding: '12px 14px',
            borderRadius: 14,
            background: 'rgba(6, 182, 212, 0.1)',
            border: '1px solid rgba(34, 211, 238, 0.3)',
            fontSize: '0.84rem',
            lineHeight: 1.45,
            color: '#e0f2fe',
          }}
        >
          <div><strong>Warp Portals:</strong> 4 orbiting gates jump +13 squares forward.</div>
          <div><strong>Quantum Launch:</strong> Roll <strong>1 or 6</strong> to exit your yard.</div>
          <div><strong>Phase Shields:</strong> Warps &amp; stars block 1 capture. First to <strong>3 home</strong> wins!</div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button type="button" className="btn btn-gold" onClick={() => onPick('ai')}>
            <Cpu size={16} /> vs AI
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onPick('local')}>
            <Users size={16} /> Pass &amp; Play
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onPick('online')}>
            <Globe size={16} /> Play Online
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onPick('friends')}>
            <Hash size={16} /> Friends Room
          </button>
        </div>
      </div>
    </div>
  );
}
