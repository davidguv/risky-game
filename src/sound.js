/* Efectos sonoros sintetizados con WebAudio: sin ficheros, sin licencias, sin descargas.
   Todo se genera al vuelo con osciladores y ruido filtrado. Respeta el silencio del sistema
   y recuerda la preferencia del jugador. */

let ctx = null;
let master = null;
let enabled = true;

const PREF_KEY = 'risky:sound';

export function initSound() {
  try {
    const v = localStorage.getItem(PREF_KEY);
    if (v !== null) enabled = v === '1';
  } catch {
    /* sin localStorage */
  }
  return enabled;
}

export function isSoundOn() {
  return enabled;
}

export function setSound(on) {
  enabled = !!on;
  try {
    localStorage.setItem(PREF_KEY, enabled ? '1' : '0');
  } catch {
    /* nada */
  }
  if (enabled) ensureCtx();
}

function ensureCtx() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.32;
  master.connect(ctx.destination);
  return ctx;
}

/** Un tono con envolvente suave. */
function tone({ freq = 440, type = 'sine', dur = 0.18, gain = 0.4, slide = 0, delay = 0 }) {
  const c = ensureCtx();
  if (!c || !enabled) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Ruido filtrado: golpes, choques, tambores. */
function noise({ dur = 0.16, gain = 0.3, freq = 800, q = 1.2, delay = 0, sweep = 0 }) {
  const c = ensureCtx();
  if (!c || !enabled) return;
  const t0 = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(freq, t0);
  if (sweep) bp.frequency.exponentialRampToValueAtTime(Math.max(80, freq + sweep), t0 + dur);
  bp.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(bp).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

/* ---------------------------------------------------------------- efectos */
export const sfx = {
  /** Tambor seco: colocar refuerzos. */
  reinforce() {
    noise({ dur: 0.12, gain: 0.35, freq: 220, q: 0.9 });
    tone({ freq: 140, type: 'triangle', dur: 0.1, gain: 0.2, slide: -60 });
  },
  /** Selección de territorio: tic corto. */
  select() {
    tone({ freq: 620, type: 'sine', dur: 0.07, gain: 0.18 });
  },
  /** Choque de armas al asaltar. */
  clash() {
    noise({ dur: 0.2, gain: 0.42, freq: 1800, q: 1.6, sweep: -1200 });
    tone({ freq: 320, type: 'square', dur: 0.06, gain: 0.12, slide: -120 });
  },
  /** Ronda perdida: golpe grave. */
  hit() {
    noise({ dur: 0.22, gain: 0.38, freq: 300, q: 0.8, sweep: -180 });
    tone({ freq: 110, type: 'sine', dur: 0.18, gain: 0.22, slide: -40 });
  },
  /** Conquista: fanfarria corta ascendente. */
  conquer() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.16, gain: 0.26, delay: i * 0.09 }));
    noise({ dur: 0.3, gain: 0.15, freq: 2400, delay: 0.3 });
  },
  /** Pérdida de territorio: campana descendente. */
  lost() {
    tone({ freq: 392, type: 'sine', dur: 0.3, gain: 0.26, slide: -90 });
    tone({ freq: 196, type: 'sine', dur: 0.4, gain: 0.18, slide: -40, delay: 0.12 });
  },
  /** Nuevo turno propio. */
  turn() {
    tone({ freq: 440, type: 'sine', dur: 0.12, gain: 0.2 });
    tone({ freq: 660, type: 'sine', dur: 0.16, gain: 0.18, delay: 0.1 });
  },
  /** Victoria final: acorde. */
  victory() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.5, gain: 0.22, delay: i * 0.13 }));
  },
  /** Derrota: acorde menor descendente. */
  defeat() {
    [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.45, gain: 0.2, delay: i * 0.16 }));
  },
  /** Clic de interfaz. */
  click() {
    tone({ freq: 880, type: 'sine', dur: 0.05, gain: 0.12 });
  },
};

/** WebAudio necesita un gesto del usuario: se llama al primer toque. */
export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}
