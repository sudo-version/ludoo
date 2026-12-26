import React from 'react';
import { LogOut, Play } from 'lucide-react';

export function ExitConfirmModal({ kind, onCancel, onConfirm }) {
  const isOnlineMatch = kind === 'online_game';
  const isLobby = kind === 'lobby';

  const title = isOnlineMatch
    ? 'Leave Live Match?'
    : isLobby
      ? 'Leave Private Room?'
      : 'Exit Current Game?';

  const message = isOnlineMatch
    ? 'AI will step in for your seat so the other players can finish the match.'
    : isLobby
      ? 'You can rejoin anytime using the same room code before the match starts.'
      : 'Your current match progress will be lost if you leave now.';

  const confirmLabel = isOnlineMatch
    ? 'Leave Match'
    : isLobby
      ? 'Leave Room'
      : 'Exit Game';

  return (
    <div
      className="modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="exit-confirm-title"
      aria-describedby="exit-confirm-desc"
      onClick={onCancel}
      style={{ zIndex: 150 }}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 436, textAlign: 'center', padding: '24px 20px' }}>
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: 18,
            margin: '0 auto 14px',
            display: 'grid',
            placeItems: 'center',
            background: 'rgba(229, 57, 70, 0.16)',
            border: '1px solid rgba(229, 57, 70, 0.42)',
            color: '#fda4af',
          }}
        >
          <LogOut size={26} />
        </div>

        <h2
          id="exit-confirm-title"
          style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', margin: '0 0 8px' }}
        >
          {title}
        </h2>
        <p
          id="exit-confirm-desc"
          style={{ margin: '0 0 22px', color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: 1.5 }}
        >
          {message}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button
            type="button"
            id="btn-exit-confirm"
            className="btn btn-danger"
            style={{ whiteSpace: 'nowrap', padding: '12px 10px', fontSize: '0.88rem' }}
            onClick={onConfirm}
          >
            <LogOut size={15} />
            {confirmLabel}
          </button>
          <button
            type="button"
            id="btn-exit-cancel"
            className="btn btn-gold"
            style={{ whiteSpace: 'nowrap', padding: '12px 10px', fontSize: '0.88rem' }}
            onClick={onCancel}
            autoFocus
          >
            <Play size={15} />
            Keep Playing
          </button>
        </div>
      </div>
    </div>
  );
}
