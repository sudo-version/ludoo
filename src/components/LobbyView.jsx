import React, { useState } from 'react';
import {
  Copy,
  Check,
  Share2,
  Crown,
  Cpu,
  Trash2,
  Play,
  ArrowLeft,
  Plus,
  Loader2,
  Users,
  Timer,
  Shield,
  Zap,
  Trophy,
  Sparkles,
} from 'lucide-react';
import { ACTIVE_COLORS_BY_COUNT, COLOR_META } from '../../shared/ludoEngine.js';

export function PrivateLobbyView({
  room,
  onStart,
  onLeave,
  onAddBot,
  onRemoveMember,
  onNotify,
}) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [aiLevel, setAiLevel] = useState('pro');

  const isHost = Boolean(room.isViewerHost);
  const targetColors = ACTIVE_COLORS_BY_COUNT[room.options.playerCount];
  const full = room.members.length >= room.options.playerCount;

  const copyText = async (text, kind) => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
      onNotify?.(kind === 'code' ? 'Room code copied!' : 'Invite link copied!');
    } catch {
      onNotify?.(`Room code: ${room.code}`);
    }
  };

  const shareOrigin =
    typeof window !== 'undefined' &&
    window.Capacitor?.isNativePlatform?.() &&
    import.meta.env?.VITE_SERVER_URL
      ? import.meta.env.VITE_SERVER_URL.replace(/\/$/, '')
      : window.location.origin;
  const inviteUrl = `${shareOrigin}/?room=${room.code}`;

  return (
    <div className="lobby-wrap">
      <div className="lobby-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onLeave}>
            <ArrowLeft size={16} /> Leave
          </button>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge-mini">
              {room.options.mode === 'quick' ? (
                <>
                  <Zap size={10} style={{ verticalAlign: 'middle' }} /> Quick
                </>
              ) : room.options.mode === 'quantum' ? (
                <>
                  <Sparkles size={10} style={{ verticalAlign: 'middle' }} /> Quantum
                </>
              ) : (
                <>
                  <Trophy size={10} style={{ verticalAlign: 'middle' }} /> Classic
                </>
              )}
            </span>
            {room.options.turnTimer > 0 && (
              <span className="badge-mini">
                <Timer size={10} style={{ verticalAlign: 'middle' }} /> {room.options.turnTimer}s
              </span>
            )}
            {room.options.safeStacks && (
              <span className="badge-mini">
                <Shield size={10} style={{ verticalAlign: 'middle' }} /> Safe Stacks
              </span>
            )}
          </div>
        </div>

        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', margin: '18px 0 4px' }}>
          Private Room
        </h1>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Share this code with friends to join your table.
        </p>

        <div className="room-code-box">
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)' }}>
              Room Code
            </div>
            <div className="room-code-value" id="lobby-room-code">{room.code}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => copyText(room.code, 'code')}
            >
              {copiedCode ? <Check size={15} color="#4ade80" /> : <Copy size={15} />}
              {copiedCode ? 'Copied' : 'Code'}
            </button>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() => copyText(inviteUrl, 'link')}
            >
              {copiedLink ? <Check size={15} /> : <Share2 size={15} />}
              {copiedLink ? 'Copied' : 'Invite'}
            </button>
          </div>
        </div>

        <div className="slot-list">
          {targetColors.map((color) => {
            const member = room.members.find((m) => m.color === color);
            const meta = COLOR_META[color];
            if (!member) {
              return (
                <div key={color} className="slot-row empty">
                  <span className="slot-color-dot" style={{ background: meta.hex, opacity: 0.45 }} />
                  <span className="slot-name">Waiting for player…</span>
                </div>
              );
            }
            return (
              <div key={color} className="slot-row">
                <span className="slot-color-dot" style={{ background: meta.hex }} />
                <div className="slot-name">
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {member.isBot ? 'AI' : member.name}
                  </span>
                  {member.isYou && <span className="badge-mini">You</span>}
                  {member.isHost && (
                    <span className="badge-mini" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Crown size={10} /> Host
                    </span>
                  )}
                  {member.isBot && (
                    <span className="badge-mini bot" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Cpu size={10} />
                    </span>
                  )}
                </div>
                {isHost && !member.isYou && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 32, height: 32 }}
                    onClick={() => onRemoveMember(member.seatId)}
                    title="Remove"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {isHost && !full && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
            <div className="seg-group" style={{ flex: '1 1 200px' }}>
              {[
                { id: 'easy', label: 'Easy' },
                { id: 'medium', label: 'Smart' },
                { id: 'pro', label: 'Master' },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`seg-btn ${aiLevel === d.id ? 'active' : ''}`}
                  onClick={() => setAiLevel(d.id)}
                  style={{ padding: '7px 6px', fontSize: '0.8rem' }}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onAddBot(aiLevel)}
            >
              <Plus size={16} /> Add AI
            </button>
          </div>
        )}

        {isHost ? (
          <button
            type="button"
            className="btn btn-gold btn-lg btn-block"
            disabled={room.members.length < 2}
            onClick={onStart}
          >
            <Play size={18} />
            {room.members.length < 2
              ? 'Waiting for players (or add AI)'
              : full
                ? 'Start Match'
                : 'Start Match (Fill with AI)'}
          </button>
        ) : (
          <div
            style={{
              textAlign: 'center',
              padding: 14,
              borderRadius: 14,
              background: 'rgba(255,255,255,0.05)',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              fontWeight: 600,
            }}
          >
            <Loader2 size={18} className="spin-icon" /> Waiting for host to start…
          </div>
        )}
      </div>
    </div>
  );
}

export function MatchmakingView({ queueInfo, onCancel, onFillBots }) {
  return (
    <div className="lobby-wrap">
      <div className="lobby-card" style={{ textAlign: 'center', padding: '38px 26px' }}>
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: 22,
            margin: '0 auto 18px',
            display: 'grid',
            placeItems: 'center',
            background: 'rgba(232,197,107,0.14)',
            border: '1px solid var(--border-strong)',
            color: 'var(--gold-bright)',
          }}
        >
          <Loader2 size={34} className="spin-icon" />
        </div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', margin: '0 0 8px' }}>
          Finding Players…
        </h1>
        <p style={{ margin: '0 0 22px', color: 'var(--text-muted)', fontSize: '0.94rem' }}>
          <Users size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          {queueInfo.current} / {queueInfo.needed} ready
        </p>

        <div style={{ display: 'grid', gap: 10, maxWidth: 320, margin: '0 auto' }}>
          <button type="button" className="btn btn-gold btn-lg" onClick={onFillBots}>
            <Cpu size={18} /> Play Now with AI
          </button>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
