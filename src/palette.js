/* Paleta y arte procedural low-poly con estética de Chesstopia:
   colores planos saturados, luz desde la izquierda-arriba, sin degradados complicados. */

export const PALETTE = {
  sea: '#2f6f8f',
  seaDeep: '#1e4f6b',
  seaShallow: '#3f8aa6',
  seaFoam: '#a8e6f0',
  land: '#7fb069',
  landLight: '#9ccf7f',
  landDark: '#4f7d43',
  landEdge: '#2f5a34',
  sand: '#e6d3a3',
  ice: '#e8f2f7',
  river: '#6fb7d6',
  ink: '#1a202c',
  gold: '#f6c92e',
  paper: '#fffdf5',
};

export function hexToRgb(h) {
  const n = parseInt(String(h).replace('#', ''), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const c = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${c(A.r, B.r)}${c(A.g, B.g)}${c(A.b, B.b)}`;
}

/** Aclara/oscurece un color hex. f>1 aclara, f<1 oscurece. */
export function shade(h, f) {
  const { r, g, b } = hexToRgb(h);
  const c = (v) => Math.min(255, Math.max(0, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function alpha(h, a) {
  const { r, g, b } = hexToRgb(h);
  return `rgba(${r},${g},${b},${a})`;
}

/* ---------------------------------------------------------------- quilates del mapa */
export const CONTINENT_TINT = {
  NA: '#8fb34a',
  SA: '#d9a441',
  EU: '#6f9bd1',
  AF: '#c4713f',
  AS: '#b8554c',
  OC: '#8a6fbf',
};

/** Color base de un territorio a partir de su dueño o, sin dueño, del continente. */
export function terColor(ownerColor, continent) {
  return ownerColor ?? CONTINENT_TINT[continent] ?? PALETTE.land;
}

/* ---------------------------------------------------------------- arbolitos y montañas */
export function decoFor(id) {
  // decoración fija por territorio, derivada del nombre (estable entre partidas)
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const seeds = [];
  for (let i = 0; i < 7; i++) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    seeds.push(h / 0x7fffffff);
  }
  const types = ['pine', 'pine', 'tree', 'mountain', 'pine', 'tree', 'mountain'];
  return seeds.map((s, i) => ({ r: s, type: types[(i + Math.abs(h)) % types.length] }));
}
