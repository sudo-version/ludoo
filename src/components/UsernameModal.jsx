import React, { useState } from 'react';
import { Lock, Shuffle, AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { validateUsername, suggestUsername } from '../../shared/username.js';

export function UsernameModal({ onConfirm, isSubmitting, externalError }) {
  const [name, setName] = useState('');
  const [step, setStep] = useState('input'); // 'input' | 'confirm'
  const [localError, setLocalError] = useState('');

  const handleNext = (e) => {
    e.preventDefault();
    const res = validateUsername(name);
    if (!res.valid) {
      setLocalError(res.error);
      return;
    }
    setLocalError('');
    setName(res.username);
    setStep('confirm');
  };

  const handleSuggest = () => {
    setName(suggestUsername());
    setLocalError('');
  };

  const handleLock = async () => {
    const res = await onConfirm(name);
    if (res && !res.ok) {
      setLocalError(res.error || 'Could not lock username.');
      setStep('input');
    }
  };

  const shownError = localError || externalError;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="username-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="username-title" style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <Lock size={22} color="#e8c56b" />
              Choose Your Username
            </h2>
            <p>No login or password needed — jump right in!</p>
          </div>
        </div>

        <div className="warning-banner">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            <strong>Permanent name:</strong> Once selected, your username is locked forever and{' '}
            <strong>cannot be changed</strong>.
          </span>
        </div>

        {step === 'input' ? (
          <form onSubmit={handleNext}>
            <div className="form-group">
              <label htmlFor="username-input" className="form-label">
                Player Username (3–18 chars)
              </label>
              <div className="input-row">
                <input
                  id="username-input"
                  className="text-input"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (localError) setLocalError('');
                  }}
                  placeholder="e.g. RoyalAce24"
                  maxLength={18}
                  autoFocus
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSuggest}
                  title="Suggest a random username"
                  style={{ padding: '0 14px' }}
                >
                  <Shuffle size={18} />
                </button>
              </div>
              {shownError && <div className="error-text">{shownError}</div>}
            </div>

            <button type="submit" className="btn btn-gold btn-lg btn-block" id="btn-username-continue">
              Continue
            </button>
          </form>
        ) : (
          <div>
            <div
              style={{
                padding: '18px 16px',
                borderRadius: 16,
                background: 'rgba(0,0,0,0.28)',
                border: '1px solid rgba(232,197,107,0.4)',
                textAlign: 'center',
                marginBottom: 18,
              }}
            >
              <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: '#e8c56b', fontWeight: 700 }}>
                Your Permanent Name
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', fontWeight: 800, marginTop: 4 }}>
                {name}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                <Sparkles size={13} color="#e8c56b" /> Double-check spelling before locking
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setStep('input')}
                disabled={isSubmitting}
              >
                Edit
              </button>
              <button
                type="button"
                className="btn btn-gold"
                id="btn-lock-username"
                onClick={handleLock}
                disabled={isSubmitting}
              >
                <CheckCircle2 size={18} />
                {isSubmitting ? 'Locking…' : 'Lock Forever'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
