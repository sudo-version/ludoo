import React, { useEffect, useMemo, useRef } from 'react';
import { Crown, Trophy, RotateCcw, Home, Flame, Zap, Sparkles, TrendingUp, Coins } from 'lucide-react';
import { COLOR_META } from '../../shared/ludoEngine.js';
import { getProgression } from '../../shared/progress.js';
import { sound } from '../utils/sound.js';

const MODE_LABEL = {
  quick: 'Quick Match',
  quantum: 'Quantum Match',
  classic: 'Classic Match',
};

function ordinal(n) {
  const num = Number(n) || 1;
  if (num === 2) return '2nd';
  if (num === 3) return '3rd';
  return `${num}th`;
}

export function VictoryModal({ gameState, reward = null, canRematch, onRematch, onHome, skipSound = false }) {
  const ordered = gameState.rankings
    .map((color) => gameState.players.find((p) => p.color === color))
    .filter(Boolean);
  const winner = ordered[0];
  const me = gameState.players.find((p) => p.isYou || p.id === 'local-0') || null;
  const iWon = Boolean(me && me.rank === 1);
  const playedRef = useRef(false);
  const progression = useMemo(
    () => (reward ? getProgression(reward.xp) : null),
    [reward]
  );

  // Ensure victory fanfare plays once cleanly even if a user joins/reconnects at game finish
  useEffect(() => {
    if (!skipSound && !playedRef.current) {
      playedRef.current = true;
      sound.playVictory();
    }
  }, [skipSound]);

  return (
    <div className="modal-backdrop victory-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card wide victory-card">
        <div className="victory-crown-wrap">
          <div className="victory-crown-ring" aria-hidden="true" />
          <div className="victory-crown-badge">
            <Crown size={38} />
          </div>
        </div>

        <h2 className="victory-title">
          {iWon ? 'Victory!' : winner ? `${winner.name} Wins!` : 'Match Finished!'}
        </h2>
        <p className="victory-sub">
          {iWon && winner ? `${winner.name} · ` : ''}
          {MODE_LABEL[gameState.options.mode] || 'Classic Match'} &bull; {gameState.turnNumber}{' '}
          {gameState.turnNumber === 1 ? 'turn' : 'turns'}
        </p>

        {reward && progression && (
          <div className={`victory-reward ${reward.leveledUp ? 'level-up' : ''}`}>
            <div className="victory-reward-top">
              <span className="victory-pill-group">
                <span className="victory-xp-pill">
                  <Sparkles size={14} /> +{reward.xpGain} XP
                </span>
                {typeof reward.coinsGain === 'number' && (
                  <span className="victory-coin-pill">
                    <Coins size={14} /> +{reward.coinsGain} coins
                  </span>
                )}
              </span>
              {me && me.rank && (
                <span className="victory-placement">
                  {me.rank === 1 ? '1st Place' : `Finished ${ordinal(me.rank)}`}
                </span>
              )}
            </div>

            {reward.leveledUp && (
              <div className="victory-levelup-banner">
                <TrendingUp size={16} />
                <span>
                  Level Up! <strong>Level {progression.level}</strong> &middot; {progression.tier.name}
                </span>
              </div>
            )}

            <div className="victory-xp-row">
              <span className="victory-xp-level">
                Lv {progression.level} &middot; {progression.tier.name}
              </span>
              <span className="victory-xp-count">
                {progression.currentLevelXp} / {progression.levelSpanXp} XP
              </span>
            </div>
            <div
              className="victory-xp-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progression.progress * 100)}
              aria-label="Level progress"
            >
              <span
                className="victory-xp-fill"
                style={{
                  width: `${Math.max(4, Math.round(progression.progress * 100))}%`,
                  background: `linear-gradient(90deg, ${progression.tier.accent}, ${progression.tier.color})`,
                }}
              />
            </div>
          </div>
        )}

        <div className="podium-list" style={{ textAlign: 'left' }}>
          {ordered.map((p, idx) => {
            const meta = COLOR_META[p.color];
            const isMe = Boolean(me && p.color === me.color);
            return (
              <div
                key={p.color}
                className={`podium-row ${idx === 0 ? 'first' : ''} ${isMe ? 'is-me' : ''}`}
              >
                <div className="podium-rank">{idx === 0 ? <Trophy size={19} /> : `#${idx + 1}`}</div>
                <span className="slot-color-dot" style={{ background: meta.hex }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="victory-player-name">
                    {p.name}
                    {isMe && <span className="victory-you-chip">You</span>}
                  </div>
                  <div className="podium-stats">
                    <span>
                      <Flame size={13} style={{ verticalAlign: 'middle' }} /> {p.stats.captures} cuts
                    </span>
                    <span>
                      <Zap size={13} style={{ verticalAlign: 'middle' }} /> {p.stats.sixes} sixes
                    </span>
                  </div>
                </div>
                <span
                  className="victory-place-label"
                  style={{ color: idx === 0 ? '#fde047' : 'var(--text-muted)' }}
                >
                  {idx === 0 ? 'Winner' : ordinal(idx + 1)}
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: canRematch ? '1fr 1fr' : '1fr', gap: 12 }}>
          {canRematch && (
            <button type="button" className="btn btn-gold btn-lg" onClick={onRematch}>
              <RotateCcw size={20} /> Rematch
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-lg" onClick={onHome}>
            <Home size={20} /> Home
          </button>
        </div>
      </div>
    </div>
  );
}
