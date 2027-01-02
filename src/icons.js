/* SVG inline propio, estilo Chesstopia: formas planas low-poly, mitad izquierda iluminada,
   mitad derecha en sombra. Nada de emojis del sistema: cambian de un móvil a otro. */
import { UI } from './visual-theme.js';

const poly = (pts, c) => `<polygon points="${pts}" fill="${c}"/>`;
const circ = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const rect = (x, y, w, h, c, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${c}"/>`;
const path = (d, c) => `<path d="${d}" fill="${c}"/>`;

function starPts(cx, cy, R, r, n = 5, rot = -90) {
  const out = [];
  for (let i = 0; i < n * 2; i++) {
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    const rr = i % 2 ? r : R;
    out.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return out.join(' ');
}

const GOLD = [UI.goldLight, UI.gold];
const RED = ['#dda49c', UI.bad];
const BLUE = ['#a0bcd4', UI.primary];
const GREEN = ['#9ccabd', UI.good];
const GREY = ['#e2e8f0', '#94a3b8'];

const lit = (pts, [light, dark]) => poly(pts, dark) + poly(pts, light);

const SHAPES = {
  menu: [16, 29, 42].map((y) => rect(10, y, 44, 6, 'currentColor', 3)).join(''),
  // dados: uno para ataque (rojo) y otro para defensa (azul)
  dieAtk: `
    ${lit(starPts(32, 32, 27, 15, 6, -90), RED)}
    ${poly(starPts(32, 32, 27, 15, 6, -90), 'rgba(255,255,255,0.18)')}
    ${poly('32,7 57,32 32,57 7,32', '#fff8f0')}
    ${poly('32,12 52,32 32,52 12,32', '#ffe3d6')}
    ${circ(24, 24, 4, UI.bad)}${circ(40, 24, 4, UI.bad)}${circ(24, 40, 4, UI.bad)}${circ(40, 40, 4, UI.bad)}${circ(32, 32, 4, UI.bad)}`,
  dieDef: `
    ${lit(starPts(32, 32, 27, 15, 6, -90), BLUE)}
    ${poly('32,7 57,32 32,57 7,32', '#f5fbff')}
    ${poly('32,12 52,32 32,52 12,32', '#dceeff')}
    ${circ(24, 24, 4, UI.primary)}${circ(40, 24, 4, UI.primary)}${circ(32, 40, 4, UI.primary)}`,
  sword: `
    ${poly('22,58 12,48 40,20 50,30', '#e2e8f0')}
    ${poly('40,20 50,30 56,24 46,14', '#f7fafc')}
    ${poly('14,50 26,62 20,68 8,56', '#a0aec0')}
    ${rect(28, 40, 12, 12, UI.bad, 3).replace('<rect', '<rect transform="rotate(45 34 46)"')}`,
  shield: `
    ${lit('M32 6 55 14 53 36 C51 48 41 56 32 60 C23 56 13 48 11 36 L9 14 Z', BLUE)}
    ${path('M32 15 46 20 45 35 C44 43 38 48 32 51 C26 48 20 43 19 35 L18 20 Z', '#f5fbff')}
    ${poly('32 20 36 30 46 30 38 36 41 46 32 40 23 46 26 36 18 30 28 30', UI.primary)}`,
  flag: `
    ${rect(18, 8, 5, 52, '#8d5b2a', 2)}
    ${lit('23,10 56,18 23,30', GREEN)}
    ${circ(20, 8, 5, UI.goldLight)}`,
  chat: `
    ${lit('8,12 56,12 56,44 34,44 22,56 22,44 8,44', ['#f7fafc', '#cbd5e0'])}
    ${circ(20, 28, 4, '#718096')}${circ(32, 28, 4, '#718096')}${circ(44, 28, 4, '#718096')}`,
  hand: `
    ${poly('14,34 20,18 26,20 24,30 28,12 34,12 34,30 37,14 43,15 42,31 46,20 52,22 48,40 46,52 38,58 30,58 21,58 14,50 14,40', '#d69e62')}${poly('14,34 20,18 26,20 24,30 28,12 34,12 34,30 37,14 43,15 42,31 46,20 52,22 48,40 46,52 38,58 30,58 21,58 14,50 14,40', '#ffd7a8')}`,
  cards: `
    ${lit('14,16 40,10 46,46 20,52', ['#f7fafc', '#cbd5e0'])}
    ${lit('24,12 50,14 52,50 26,48', ['#fffdf5', '#e2e0d5'])}
    ${poly(starPts(38, 30, 8, 4), UI.goldLight)}`,
  crown: `
    ${lit('8,44 12,18 24,32 32,12 40,32 52,18 56,44', GOLD)}
    <rect x="8" y="44" width="48" height="10" rx="3" fill="${UI.gold}"/>`,
  globe: `
    ${circ(32, 32, 26, '#6fa8bd')}
    ${path('M32 6 C18 18 18 46 32 58 C46 46 46 18 32 6 Z', '#a8c9a0')}
    ${path('M12 40 C24 34 40 34 52 40 C48 52 40 56 32 58 C24 56 16 52 12 40 Z', '#8fb387')}
    ${path('M10 24 C24 30 40 30 54 24', 'none')}
    <path d="M10 24C24 30 40 30 54 24" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"/>
    <path d="M6 32h52" stroke="rgba(255,255,255,.25)" stroke-width="2"/>`,
  gear: `
    ${lit(starPts(32, 32, 26, 19, 8, -90), GREY)}
    ${circ(32, 32, 12, '#f7fafc')}${circ(32, 32, 7, '#94a3b8')}`,
  gearDark: `
    ${lit(starPts(32, 32, 26, 19, 8, -90), ['#cbd5e0', '#718096'])}
    ${circ(32, 32, 12, '#edf2f7')}${circ(32, 32, 7, '#718096')}`,
  eye: `
    ${path('M6 32 C16 14 48 14 58 32 C48 50 16 50 6 32 Z', '#f7fafc')}
    ${circ(32, 32, 11, UI.primary)}${circ(32, 32, 6, '#1a202c')}${circ(36, 28, 3, '#ffffff')}`,
  skull: `
    ${lit('16,30 20,18 28,13 36,13 44,18 48,30 48,40 42,44 42,52 22,52 22,44 16,40', ['#f7fafc', '#cbd5e0'])}
    ${circ(26, 30, 5, '#4a5568')}${circ(38, 30, 5, '#4a5568')}${poly('32 36 28 44 36 44', '#4a5568')}`,
};

/** Devuelve el SVG en una data URI (para <img> y canvas de PixiJS). */
export function iconSvg(name, size = 24) {
  const body = SHAPES[name] ?? SHAPES.globe;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">${body}</svg>`;
}

const cache = new Map();
export function iconUrl(name) {
  if (!cache.has(name)) cache.set(name, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg(name, 64))}`);
  return cache.get(name);
}

/** Marcado inline del icono (mismo aspecto en todas las plataformas). */
export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 64 64" width="1em" height="1em" aria-hidden="true">${SHAPES[name] ?? SHAPES.globe}</svg>`;
}

/** Icono del logo del juego: un mundo con bandera. */
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a8d4dd"/><stop offset="1" stop-color="#40697e"/></linearGradient></defs>
  <circle cx="32" cy="32" r="28" fill="url(#lg)"/>
  ${path('M32 6 C14 20 14 46 32 58 C50 46 50 20 32 6 Z', '#a8c9a0')}
  ${path('M8 30 C22 40 42 40 56 30 C56 44 46 54 32 58 C18 54 8 44 8 30 Z', '#8fb387')}
  ${path('M14 22 C26 16 38 16 50 22', 'none')}<path d="M14 22C26 16 38 16 50 22" fill="none" stroke="#ffffff55" stroke-width="2"/>
  <g transform="translate(30 12)"><rect x="0" y="0" width="2.6" height="26" fill="#8d5b2a" rx="1"/><path d="M2.6 2 20 7 2.6 13 Z" fill="${UI.bad}"/></g>
</svg>`;

export const FAVICON = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_SVG)}`;
