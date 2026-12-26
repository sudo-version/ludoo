import { io } from 'socket.io-client';

let socketInstance = null;

// Backend used by the native Android/iOS shell when VITE_SERVER_URL is not provided at build time.
// Set VITE_SERVER_URL in .env (or the build command) to point the mobile app at your own server.
const FALLBACK_NATIVE_SERVER_URL = 'https://ludooo.cloud.run';

function configuredServerUrl() {
  const configured = import.meta.env?.VITE_SERVER_URL;
  return typeof configured === 'string' && configured.trim()
    ? configured.trim().replace(/\/+$/, '')
    : '';
}

function isNativeShell() {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:' ||
    window.Capacitor?.isNativePlatform?.() === true
  );
}

/**
 * Public base URL for links shown inside the app (privacy policy, terms, ...).
 * - Web: the current origin (same-origin server serves /privacy and /terms).
 * - Native shell: the configured VITE_SERVER_URL backend.
 */
export function getPublicBaseUrl() {
  const configured = configuredServerUrl();
  if (typeof window !== 'undefined') {
    if (isNativeShell()) return configured || FALLBACK_NATIVE_SERVER_URL;
    if (window.location.hostname === 'localhost' && configured && window.location.protocol === 'https:' && !window.location.port) {
      return configured;
    }
    return window.location.origin;
  }
  return configured || FALLBACK_NATIVE_SERVER_URL;
}

function resolveServerUrl() {
  const configured = configuredServerUrl();
  if (typeof window !== 'undefined') {
    // Inside Capacitor Android/iOS native WebView, connect to the configured backend
    if (isNativeShell()) {
      return configured || FALLBACK_NATIVE_SERVER_URL;
    }
    const { protocol, hostname } = window.location;
    if (hostname === 'localhost' && configured && protocol === 'https:' && !window.location.port) {
      return configured;
    }
  }
  return undefined; // Same-origin on web
}

export function getSocket() {
  if (!socketInstance) {
    const url = resolveServerUrl();
    socketInstance = io(url, {
      autoConnect: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 3000,
      timeout: 15000,
    });
  }
  return socketInstance;
}
