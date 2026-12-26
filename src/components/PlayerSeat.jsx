import React from 'react';
import { Cpu, Crown, Flame, WifiOff } from 'lucide-react';
import { COLOR_META, getFinishedTokenCount } from '../../shared/ludoEngine.js';
import { DiceCube } from './DiceCube.jsx';

export const PlayerSeat = React.memo(function PlayerSeat({
  color,
  player,
  isActive,
  canRoll,
  diceValue,
  rolling,
  rollTarget = null,
  rollNonce = 0,
  onRoll,
  onRollLand,
  timerProgress = null,
  connected = true,
  tokensToWin = 4,
  chatBubble = null,
  diceSkin = 'ivory',
}) {
  const meta = COLOR_META[color];
  const isRightSide = color === 'yellow' || color === 'blue';

  if (!player) {
    return <div className={`seat-pod seat-${color} empty-pod`} aria-hidden="true" />;
  }

  const displayName = player.isBot ? 'AI' : player.name;
  const finishedCount = getFinishedTokenCount(player);
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    timerProgress !== null ? ringCircumference * (1 - Math.max(0, Math.min(1, timerProgress))) : 0;
  const ringColor = timerProgress !== null && timerProgress < 0.28 ? '#ef4444' : '#e8c56b';

  return (
    <div
      className={`seat-pod seat-${color} ${isRightSide ? 'pod-right' : 'pod-left'} ${(isActive || rolling) && !player.finished ? 'active' : ''} ${player.finished ? 'finished' : ''}`}
      style={{ '--seat-color': meta.hex }}
    >
      {chatBubble && (
        <div
          key={chatBubble.id}
          className={`chat-bubble ${chatBubble.emoji ? 'emoji-only' : ''}`}
        >
          {chatBubble.emoji || chatBubble.text}
        </div>
      )}

      <div className="pod-player">
        <div className="pod-avatar-wrap">
          {isActive && timerProgress !== null && !player.finished && (
            <svg className="pod-timer-svg" viewBox="0 0 46 46" aria-hidden="true">
              <circle
                cx="23"
                cy="23"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="3"
              />
              <circle
                cx="23"
                cy="23"
                r={ringRadius}
                fill="none"
                stroke={ringColor}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                style={{ transition: 'stroke-dashoffset 0.12s linear' }}
              />
            </svg>
          )}
          <div
            className="pod-avatar"
            style={{ background: `linear-gradient(145deg, ${meta.hex}, ${meta.dark})` }}
          >
            {player.isBot ? <Cpu size={16} /> : displayName.slice(0, 2).toUpperCase()}
          </div>
        </div>

        <div className="pod-info">
          <div className="pod-name-row">
            <span className="pod-name" title={displayName}>{displayName}</span>
            {!connected && !player.isBot && <WifiOff size={12} color="#fdba74" />}
          </div>
          <div className="pod-pips-row">
            <div className="home-pips" aria-label={`${finishedCount} of ${tokensToWin} home`}>
              {Array.from({ length: tokensToWin }).map((_, idx) => (
                <span key={idx} className={`home-pip ${idx < finishedCount ? 'filled' : ''}`} />
              ))}
            </div>
            {player.stats.captures > 0 && (
              <span className="pod-cuts">
                <Flame size={10} />
                {player.stats.captures}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="pod-dice-slot">
        {player.finished ? (
          <span className="rank-ribbon">
            <Crown size={12} /> #{player.rank}
          </span>
        ) : (
          <DiceCube
            value={diceValue}
            rolling={rolling}
            rollTarget={rollTarget}
            rollNonce={rollNonce}
            canRoll={isActive && canRoll}
            dimmed={!isActive && !rolling}
            onClick={onRoll}
            onLand={onRollLand}
            label={`Roll dice for ${displayName}`}
            skin={diceSkin}
          />
        )}
      </div>
    </div>
  );
});
