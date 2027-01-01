/* Fuente única de color para Risky: mapa sereno, legible y con facciones distinguibles.
   Los valores del terreno y de las facciones son los de risky-art-direction. La interfaz usa
   las variantes oscuras para mantener texto blanco con contraste WCAG AA. */

export const TERRAIN = {
  meadow: { grass: 0xa8c9a0, forest: 0x8fb387, mountain: 0xbccfa8, side: [0x9c8467, 0x7d6a52] },
  desert: { grass: 0xe3cfa8, forest: 0xd4bd92, mountain: 0xdcc7a0, side: [0xbda07a, 0x9a8160] },
  jungle: { grass: 0x8fb98a, forest: 0x7aa676, mountain: 0xa0c095, side: [0x8f7a5e, 0x6f5e47] },
  stone: { grass: 0xbfc9ab, forest: 0xaab896, mountain: 0xc8cdb8, side: [0x9d9483, 0x7d766a] },
  isles: { grass: 0xa2cdad, forest: 0x8dbd9a, mountain: 0xb4cfa5, side: [0xcbbd9c, 0xa89a7d] },
  snow: { grass: 0xe8eff4, forest: 0xdce7ee, mountain: 0xe3ebf1, side: [0xb9cddc, 0x96aec0] },
};

export const WATER = {
  shore: 0xa8d4dd,
  sea: 0x6fa8bd,
  ocean: 0x40697e,
  background: 0x35576a,
};

export const FACTIONS = [
  { id: 'carmesi', name: 'Carmesí', fill: '#c07a72', light: '#dda49c', dark: '#8a4f48', ring: '#e8c4bf' },
  { id: 'cobalto', name: 'Cobalto', fill: '#6f8fae', light: '#a0bcd4', dark: '#4a677f', ring: '#c3d6e5' },
  { id: 'verde', name: 'Jade', fill: '#6ea89a', light: '#9ccabd', dark: '#487a6e', ring: '#bcdcd4' },
  { id: 'ambar', name: 'Ámbar', fill: '#c9a663', light: '#e0c692', dark: '#937640', ring: '#e8d9b8' },
  { id: 'violeta', name: 'Violeta', fill: '#9585ab', light: '#bfb3d0', dark: '#665a7a', ring: '#d6cee2' },
  { id: 'turquesa', name: 'Turquesa', fill: '#6fa8ab', light: '#9fc9cb', dark: '#4a7679', ring: '#bcd9da' },
];

export const UI = {
  ink: '#1a202c',
  primary: '#4a677f',
  primaryDark: '#35576a',
  good: '#487a6e',
  goodDark: '#365f56',
  bad: '#8a4f48',
  badDark: '#683a35',
  gold: '#937640',
  goldLight: '#e0c692',
};

// En mundo, los contadores se compensan por el zoom para conservar un tamaño legible en pantalla.
export const MAP_LABEL = {
  minScreenPx: 12,
  maxScreenPx: 18,
  referenceTilePx: 30,
  baseFontPx: 15,
};

export const hexToInt = (hex) => Number.parseInt(hex.replace('#', ''), 16);
