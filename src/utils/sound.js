// Procedural Web Audio API sound effects — zero external files needed

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  ensureContext() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', gain = 0.12, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.015, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.playTone({ freq: 620, endFreq: 480, duration: 0.045, type: 'triangle', gain: 0.07 });
  }

  playDiceRoll() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Layered tactile wooden cup shake & initial tumble rattle
    for (let i = 0; i < 7; i += 1) {
      const f = 260 + Math.random() * 290;
      const delay = i * 0.052 + Math.random() * 0.014;
      this.playTone({
        freq: f,
        endFreq: f * 0.58,
        duration: 0.038,
        type: 'triangle',
        gain: 0.068 - i * 0.005,
        delay,
      });
      if (i % 2 === 0) {
        this.playTone({
          freq: 760 + Math.random() * 340,
          endFreq: 420,
          duration: 0.018,
          type: 'square',
          gain: 0.014,
          delay: delay + 0.006,
        });
      }
    }
  }

  playDiceBounce(intensity = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const clamped = Math.max(0.25, Math.min(1, intensity));
    const base = 195 + Math.random() * 55;
    this.playTone({
      freq: base,
      endFreq: base * 0.52,
      duration: 0.045,
      type: 'triangle',
      gain: 0.095 * clamped,
    });
    this.playTone({
      freq: 540 + Math.random() * 140,
      endFreq: 260,
      duration: 0.02,
      type: 'square',
      gain: 0.018 * clamped,
    });
  }

  playDiceSix() {
    this.playTone({ freq: 523.25, duration: 0.11, type: 'triangle', gain: 0.1, delay: 0 });
    this.playTone({ freq: 659.25, duration: 0.11, type: 'triangle', gain: 0.1, delay: 0.08 });
    this.playTone({ freq: 783.99, duration: 0.22, type: 'triangle', gain: 0.12, delay: 0.16 });
  }

  playStep(stepIdx = 0) {
    const base = 360 + Math.min(stepIdx, 8) * 28;
    this.playTone({ freq: base, endFreq: base * 1.12, duration: 0.065, type: 'sine', gain: 0.09 });
  }

  playExitYard() {
    this.playTone({ freq: 392, duration: 0.09, type: 'triangle', gain: 0.1, delay: 0 });
    this.playTone({ freq: 587.33, duration: 0.18, type: 'triangle', gain: 0.12, delay: 0.07 });
  }

  playSafeStar() {
    this.playTone({ freq: 659.25, duration: 0.12, type: 'sine', gain: 0.09, delay: 0 });
    this.playTone({ freq: 987.77, duration: 0.2, type: 'sine', gain: 0.09, delay: 0.08 });
  }

  playCapture() {
    this.playTone({ freq: 240, endFreq: 90, duration: 0.16, type: 'sawtooth', gain: 0.1, delay: 0 });
    this.playTone({ freq: 720, endFreq: 210, duration: 0.26, type: 'triangle', gain: 0.11, delay: 0.06 });
    this.playTone({ freq: 523.25, duration: 0.12, type: 'triangle', gain: 0.1, delay: 0.22 });
    this.playTone({ freq: 783.99, duration: 0.2, type: 'triangle', gain: 0.12, delay: 0.3 });
  }

  playTripleSix() {
    this.playTone({ freq: 280, endFreq: 190, duration: 0.16, type: 'sawtooth', gain: 0.08, delay: 0 });
    this.playTone({ freq: 210, endFreq: 120, duration: 0.24, type: 'sawtooth', gain: 0.09, delay: 0.14 });
  }

  playHome() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone({ freq, duration: 0.2, type: 'triangle', gain: 0.11, delay: i * 0.075 });
    });
  }

  playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Joyful royal victory fanfare: rising triad + held triumphant chord + chime cascade
    const melody = [
      { freq: 523.25, delay: 0.0, dur: 0.14, gain: 0.13 },
      { freq: 659.25, delay: 0.12, dur: 0.14, gain: 0.13 },
      { freq: 783.99, delay: 0.24, dur: 0.18, gain: 0.14 },
      { freq: 659.25, delay: 0.42, dur: 0.13, gain: 0.12 },
      { freq: 783.99, delay: 0.54, dur: 0.15, gain: 0.13 },
      { freq: 1046.5, delay: 0.7, dur: 0.68, gain: 0.16 },
    ];
    melody.forEach((n) => {
      this.playTone({ freq: n.freq, duration: n.dur, type: 'triangle', gain: n.gain, delay: n.delay });
      this.playTone({ freq: n.freq * 0.5, duration: n.dur * 0.95, type: 'sine', gain: n.gain * 0.45, delay: n.delay });
    });
    // Warm golden major chord swell on finale
    [523.25, 659.25, 783.99, 1318.51, 1567.98].forEach((freq, i) => {
      this.playTone({
        freq,
        duration: 0.78,
        type: i < 3 ? 'triangle' : 'sine',
        gain: i < 3 ? 0.06 : 0.048,
        delay: 0.72 + i * 0.025,
      });
    });
  }

  playGameStart() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Soft crisp wooden opening pop
    this.playTone({ freq: 190, endFreq: 95, duration: 0.08, type: 'triangle', gain: 0.11, delay: 0 });
    // Joyful rising royal chime arpeggio (C5 -> E5 -> G5 -> C6)
    const arpeggio = [
      { freq: 523.25, delay: 0.04, dur: 0.18, gain: 0.11 },
      { freq: 659.25, delay: 0.13, dur: 0.18, gain: 0.11 },
      { freq: 783.99, delay: 0.22, dur: 0.22, gain: 0.12 },
      { freq: 1046.5, delay: 0.34, dur: 0.44, gain: 0.135 },
    ];
    arpeggio.forEach((n) => {
      this.playTone({ freq: n.freq, duration: n.dur, type: 'triangle', gain: n.gain, delay: n.delay });
      // Subtle warm harmonic shimmer an octave below/above
      this.playTone({
        freq: n.freq * 0.5,
        duration: n.dur * 0.9,
        type: 'sine',
        gain: n.gain * 0.38,
        delay: n.delay,
      });
    });
    // Celebratory high sparkle chord on peak note
    this.playTone({ freq: 1318.51, duration: 0.42, type: 'sine', gain: 0.065, delay: 0.36 });
    this.playTone({ freq: 1567.98, duration: 0.48, type: 'sine', gain: 0.055, delay: 0.41 });
  }

  playQuantumWarp() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Futuristic hyperspace warp sweep + crystalline harmonic ping
    this.playTone({ freq: 240, endFreq: 1180, duration: 0.28, type: 'sawtooth', gain: 0.045, delay: 0 });
    this.playTone({ freq: 380, endFreq: 1480, duration: 0.34, type: 'sine', gain: 0.09, delay: 0.03 });
    this.playTone({ freq: 1320, endFreq: 1760, duration: 0.24, type: 'triangle', gain: 0.075, delay: 0.22 });
  }

  playShieldBlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Crisp crystalline energy-shield deflection chime
    this.playTone({ freq: 980, endFreq: 520, duration: 0.16, type: 'triangle', gain: 0.1, delay: 0 });
    this.playTone({ freq: 1480, duration: 0.22, type: 'sine', gain: 0.08, delay: 0.04 });
  }

  playTick() {
    this.playTone({ freq: 880, duration: 0.035, type: 'sine', gain: 0.05 });
  }

  playChat() {
    this.playTone({ freq: 520, endFreq: 680, duration: 0.07, type: 'sine', gain: 0.07 });
  }
}

export const sound = new SoundEngine();
