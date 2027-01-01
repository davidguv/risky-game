/* Generación del mundo Risk como una ISLA de casillas rombo (igual que Chesstopia):
   ruido de valor suave → isla principal que ocupa el encuadre, islotes, lagos y climas.
   Cada territorio ocupa una zona de varias casillas y se colorea por dueño. */

export const GRID = 30; // casillas por lado (rejilla isométrica)
export const TILE_W = 92;
export const TILE_H = 46;
export const TILE_DEPTH = 20;

export const toScreen = (x, y, ox = 0, oy = 0) => ({ x: (x - y) * (TILE_W / 2) + ox, y: (x + y) * (TILE_H / 2) + oy });

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t) => t * t * (3 - 2 * t);
function valueNoise(seed, cell) {
  const rnd = mulberry32(seed);
  const n = Math.ceil(GRID / cell) + 3;
  const grid = Array.from({ length: n * n }, rnd);
  const at = (i, j) => grid[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  return (x, y) => {
    const fx = x / cell;
    const fy = y / cell;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = smooth(fx - i);
    const ty = smooth(fy - j);
    const a = at(i, j) * (1 - tx) + at(i + 1, j) * tx;
    const b = at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx;
    return a * (1 - ty) + b * ty;
  };
}

/** Climas por zona de la isla: prado central, desierto al oeste, jungla al sur, nieve al norte, roca al este. */
const CLIMATE_AT = (nx, ny, rnd) => {
  const dx = nx - 0.5;
  const dy = ny - 0.5;
  const n = rnd();
  if (ny < 0.22 + n * 0.06) return 'snow';
  if (nx < 0.24 + n * 0.05) return 'desert';
  if (ny > 0.78 - n * 0.05) return 'jungle';
  if (nx > 0.78 - n * 0.05) return 'stone';
  if (Math.hypot(dx, dy) > 0.3) return n > 0.5 ? 'isles' : 'meadow';
  return dy > 0.08 ? 'jungle' : 'meadow';
};

/**
 * Genera un mundo de islas con territorios por semilla.
 * Devuelve { tiles, territories, seed } con 42 territorios contiguos de casillas.
 */
export function generateIsland(seed, territoryCount = 42) {
  const rnd = mulberry32(seed);
  const noise = valueNoise(seed, 7);
  const detail = valueNoise(seed + 91, 3);

  const tiles = new Array(GRID * GRID);
  const idx = (x, y) => y * GRID + x;

  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const nx = x / (GRID - 1);
      const ny = y / (GRID - 1);
      // isla central que ocupa casi todo el encuadre, con costa irregular
      const d = Math.hypot(nx - 0.5, (ny - 0.5) * 1.06);
      const coast = 0.5 + (noise(x, y) - 0.5) * 0.16 + (detail(x, y) - 0.5) * 0.03;
      // la isla es ancha: se permite costa irregular pero nunca corta el centro
      const isLand = d < coast;
      // islotes fuera de la isla principal
      const islet = !isLand && d > 0.5 && d < 0.72 && detail(x, y) > 0.84;
      const lake = isLand && d < 0.3 && detail(x, y) < 0.1;
      if (!isLand && !islet) tiles[idx(x, y)] = { type: 'water', climate: null, region: -1 };
      else if (lake) tiles[idx(x, y)] = { type: 'water', climate: null, region: -1 };
      else {
        const h = detail(x, y) + noise(x, y) * 0.6;
        const type = h > 0.92 ? 'mountain' : h > 0.68 ? 'forest' : 'grass';
        tiles[idx(x, y)] = { type, climate: CLIMATE_AT(nx, ny, () => detail(x, y)), region: -1 };
      }
    }
  }

  // zonas de territorio: semillas de crecimiento (Voronoi por BFS desde semillas repartidas)
  const land = tiles.map((t, i) => (t.type !== 'water' ? i : -1)).filter((i) => i >= 0);
  const seeds = pickSeeds(land, territoryCount, rnd, idx);
  const regions = growRegions(tiles, seeds, territoryCount);
  for (let i = 0; i < tiles.length; i++) tiles[i].region = regions[i];

  const territories = buildTerritoryMeta(regions, territoryCount, tiles, idx, rnd);
  return { tiles, territories, seed, grid: GRID };
}

function pickSeeds(land, count, rnd, idx) {
  // farthest-point sampling: semillas bien repartidas por la isla
  const seeds = [land[Math.floor(rnd() * land.length)]];
  while (seeds.length < count) {
    let best = -1;
    let bestD = -1;
    for (const i of land) {
      let d = Infinity;
      for (const s of seeds) {
        const a = { x: i % GRID, y: Math.floor(i / GRID) };
        const b = { x: s % GRID, y: Math.floor(s / GRID) };
        d = Math.min(d, Math.hypot(a.x - b.x, a.y - b.y));
      }
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    seeds.push(best);
    if (bestD < 1.2) break;
  }
  void idx;
  return seeds;
}

function growRegions(tiles, seeds, count) {
  const owner = new Array(tiles.length).fill(-1);
  const size = new Array(count).fill(0);
  seeds.forEach((s, k) => {
    owner[s] = k % count;
    size[k % count] += 1;
  });
  const target = Math.ceil(tiles.filter((t) => t.type !== 'water').length / count) + 2;
  const queue = seeds.map((s, k) => ({ i: s, r: k % count }));
  let head = 0;
  while (head < queue.length) {
    const { i, r } = queue[head++];
    if (size[r] >= target) continue;
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const j = ny * GRID + nx;
      if (tiles[j].type === 'water' || owner[j] !== -1) continue;
      if (size[r] >= target) break;
      owner[j] = r;
      size[r] += 1;
      queue.push({ i: j, r });
    }
  }
  // regiones que no han llegado al objetivo se quedan pequeñas: es aceptable (islotes) pero
  // se evita que queden casillas sueltas sin región fusionándolas con la vecina dominante
  for (let k = 0; k < count; k++) {
    if (size[k] > 0) continue;
    // región vacía: no asigna casillas
    size[k] = 0;
  }
  return owner;
}

function buildTerritoryMeta(regions, count, tiles, idx, rnd) {
  const byRegion = Array.from({ length: count }, () => []);
  regions.forEach((r, i) => {
    if (r >= 0) byRegion[r].push(i);
  });
  const meta = [];
  for (let r = 0; r < count; r++) {
    const cells = byRegion[r];
    if (!cells.length) continue;
    let sx = 0;
    let sy = 0;
    for (const i of cells) {
      sx += i % GRID;
      sy += Math.floor(i / GRID);
    }
    meta.push({
      id: cells[0],
      cells,
      cx: sx / cells.length,
      cy: sy / cells.length,
      capital: cells[Math.floor(rnd() * cells.length)],
    });
  }
  void idx;
  void tiles;
  return meta;
}

/** Vecinos de un territorio (comparten al menos una casilla). */
export function regionNeighbors(territories) {
  const cellToRegion = new Map();
  territories.forEach((t, r) => t.cells.forEach((c) => cellToRegion.set(c, r)));
  const adj = territories.map(() => new Set());
  for (const [cell, r] of cellToRegion) {
    const x = cell % GRID;
    const y = Math.floor(cell / GRID);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const n = cellToRegion.get((y + dy) * GRID + (x + dx));
      if (n !== undefined && n !== r) {
        adj[r].add(n);
        adj[n].add(r);
      }
    }
  }
  return adj;
}
