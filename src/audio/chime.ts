import type { PlanetId } from '../data/hd110067';

let audioCtx: AudioContext | null = null;
let unlockAttached = false;
const lastPlanetChimeMs: Partial<Record<PlanetId, number>> = {};

// Planet frequencies tuned to exact HD 110067 orbital harmonic ratios (1 : 4/3 : 16/9 : 8/3 : 4 : 6)
// anchored at g = 220 Hz (A3).
const PLANET_FREQUENCIES_HZ: Record<PlanetId, number> = {
  g: 220.0,
  f: (220.0 * 4) / 3,
  e: (220.0 * 16) / 9,
  d: (220.0 * 8) / 3,
  c: 220.0 * 4,
  b: 220.0 * 6,
};

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  return audioCtx;
}

export function initChimeAudioUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      unlockAttached = false;
    }
  };

  if (!unlockAttached) {
    unlockAttached = true;
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    unlockAttached = false;
  };
}

/**
 * Plays a gentle harmonic tone when a single planet crosses the zero line,
 * or a fuller ringing bell chord when two or more planets cross simultaneously.
 */
export function playOrbitCompletionTone(completedIds: PlanetId[]): void {
  if (completedIds.length === 0) return;

  const nowMs = performance.now();
  const activeIds = completedIds.filter((id) => {
    const prev = lastPlanetChimeMs[id] ?? 0;
    if (nowMs - prev < 45) return false;
    lastPlanetChimeMs[id] = nowMs;
    return true;
  });
  if (activeIds.length === 0) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
    return;
  }

  const isConjunction = activeIds.length >= 2;
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(isConjunction ? 0.11 : 0.055, now);
  master.connect(ctx.destination);

  const noteScale = 1 / Math.sqrt(activeIds.length);
  const decaySec = isConjunction ? 1.45 : 0.55;

  activeIds.forEach((id, idx) => {
    const freq = PLANET_FREQUENCIES_HZ[id];
    const start = now + (isConjunction ? idx * 0.015 : 0);

    // Fundamental tone
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, start);
    gain1.gain.setValueAtTime(0.0001, start);
    gain1.gain.linearRampToValueAtTime(0.76 * noteScale, start + 0.01);
    gain1.gain.exponentialRampToValueAtTime(0.0001, start + decaySec);
    osc1.connect(gain1);
    gain1.connect(master);
    osc1.start(start);
    osc1.stop(start + decaySec + 0.04);

    // Soft octave partial
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, start);
    gain2.gain.setValueAtTime(0.0001, start);
    gain2.gain.linearRampToValueAtTime((isConjunction ? 0.24 : 0.14) * noteScale, start + 0.007);
    gain2.gain.exponentialRampToValueAtTime(0.0001, start + decaySec * 0.52);
    osc2.connect(gain2);
    gain2.connect(master);
    osc2.start(start);
    osc2.stop(start + decaySec * 0.52 + 0.04);

    if (isConjunction) {
      // Subtle metallic bell shimmer partial on conjunctions
      const osc3 = ctx.createOscillator();
      const gain3 = ctx.createGain();
      osc3.type = 'triangle';
      osc3.frequency.setValueAtTime(freq * 3, start);
      gain3.gain.setValueAtTime(0.0001, start);
      gain3.gain.linearRampToValueAtTime(0.06 * noteScale, start + 0.005);
      gain3.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc3.connect(gain3);
      gain3.connect(master);
      osc3.start(start);
      osc3.stop(start + 0.26);
    }
  });
}
