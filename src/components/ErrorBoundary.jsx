import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Keep error details hidden from players
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            background: 'linear-gradient(160deg, #0b2e2b 0%, #061c1d 100%)',
            color: '#f8f5ec',
            textAlign: 'center',
            fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
          }}
        >
          <div
            style={{
              maxWidth: 340,
              padding: '28px 24px',
              borderRadius: 22,
              background: 'rgba(9, 36, 35, 0.94)',
              border: '1.5px solid rgba(232, 197, 107, 0.4)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.5)',
            }}
          >
            <h1 style={{ margin: '0 0 10px', fontSize: '1.45rem', color: '#fde047' }}>
              Ludoo
            </h1>
            <p style={{ margin: '0 0 20px', fontSize: '0.95rem', opacity: 0.85, lineHeight: 1.5 }}>
              Something unexpected happened. Tap below to refresh and jump right back in.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '12px 28px',
                borderRadius: 14,
                border: 'none',
                cursor: 'pointer',
                fontWeight: 800,
                fontSize: '1rem',
                background: 'linear-gradient(160deg, #f5db8c 0%, #e8c56b 45%, #b89135 100%)',
                color: '#191306',
              }}
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
