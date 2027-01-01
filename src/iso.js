/* Proyección isométrica 2:1 (tiles en rombo), igual que Chesstopia:
   un punto (u,v) del plano del mapa se convierte en pantalla con x=(u-v)*W/2, y=(u+v)*H/2.
   Aquí el "mapa" es el mundo equirectangular 1000x500, así que el territorio se inclina 45°. */

export const TILE_W = 96;
export const TILE_H = 48;
export const TILE_DEPTH = 18;

/** Punto del mundo (0..1000, 0..500) → espacio isométrico (px) sin centrar. */
export function toIso(wx, wy) {
  const u = wx / 0.5;
  const v = wy / 0.5;
  return { x: (u - v) * (TILE_W / 2) / 100, y: (u + v) * (TILE_H / 2) / 100 };
}

/** Inverso de toIso: espacio isométrico → mundo. */
export function fromIso(x, y) {
  const a = (x * 100) / (TILE_W / 2);
  const b = (y * 100) / (TILE_H / 2);
  return { x: ((a + b) / 2) * 0.5, y: ((b - a) / 2) * 0.5 };
}

export function diamond(cx, cy, w = TILE_W, h = TILE_H) {
  return [cx, cy - h / 2, cx + w / 2, cy, cx, cy + h / 2, cx - w / 2, cy];
}

export function shade(color, f) {
  const n = typeof color === 'number' ? color : parseInt(String(color).replace('#', ''), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export const lerp = (a, b, t) => a + (b - a) * t;

export const ease = {
  linear: (t) => t,
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
};

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
