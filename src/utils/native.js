// Native Android bridge helpers (haptics + keep-awake) with safe web fallbacks.

let webWakeLock = null;
let wakeWanted = false;
let visibilityBound = false;

function getNativeBridge() {
  try {
    if (typeof window !== 'undefined' && window.LudooNative) {
      return window.LudooNative;
    }
  } catch {
    // Ignore sandboxed bridge access errors
  }
  return null;
}

/**
 * Triggers a subtle tactile response. Uses the native Android bridge when
 * available (real device haptics), otherwise falls back to navigator.vibrate.
 * kind: 'light' | 'medium' | 'heavy'
 */
export function haptic(kind = 'light') {
  const normalized = kind === 'heavy' || kind === 'medium' ? kind : 'light';
  const bridge = getNativeBridge();
  if (bridge && typeof bridge.haptic === 'function') {
    try {
      bridge.haptic(normalized);
      return;
    } catch {
      // Fall through to web fallback
    }
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const pattern = normalized === 'heavy' ? [14, 22, 16] : normalized === 'medium' ? 16 : 9;
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported vibration
  }
}

async function acquireWebWakeLock() {
  try {
    if (typeof navigator === 'undefined' || !navigator.wakeLock || typeof document === 'undefined') return;
    if (document.visibilityState !== 'visible') return;
    if (webWakeLock && !webWakeLock.released) return;
    const sentinel = await navigator.wakeLock.request('screen');
    webWakeLock = sentinel;
    sentinel.addEventListener?.('release', () => {
      if (webWakeLock === sentinel) webWakeLock = null;
    });
  } catch {
    webWakeLock = null;
  }
}

function releaseWebWakeLock() {
  const sentinel = webWakeLock;
  webWakeLock = null;
  try {
    sentinel?.release?.();
  } catch {
    // Ignore
  }
}

/**
 * Keeps the screen awake during a live match (native FLAG_KEEP_SCREEN_ON +
 * Web Wake Lock API), preventing mid-turn screen sleep on phones.
 */
export function setKeepAwake(active) {
  wakeWanted = Boolean(active);
  const bridge = getNativeBridge();
  if (bridge && typeof bridge.setKeepAwake === 'function') {
    try {
      bridge.setKeepAwake(wakeWanted);
    } catch {
      // Ignore native bridge errors
    }
  }
  if (wakeWanted) {
    acquireWebWakeLock();
  } else {
    releaseWebWakeLock();
  }
}

if (typeof document !== 'undefined' && !visibilityBound) {
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wakeWanted) {
      acquireWebWakeLock();
    }
  });
}
