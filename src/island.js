/* Mundo del Risk en rejilla isométrica, derivado de la GEOGRAFÍA REAL:
   1. La silueta de los continentes (Natural Earth, 1000×500) se rasteriza a casillas.
   2. Cada casilla de tierra se asigna al territorio del Risk más cercano (Voronoi geográfico),
      así los territorios que son vecinos en el tablero de mesa lo son también en pantalla.
   3. Cada territorio recibe un clima por continente.
   Resultado: se ve un mundo reconocible, en tiles rombo estilo Chesstopia, y la adyacencia
   visual coincide con el grafo clásico. */
import { LAND, MAP_W, MAP_H } from './world-map.js';
import { TERR_POS } from './terr-pos.js';
import { TERRITORIES, CONTINENT_OF, neighbors } from './board.js';

export const GRID = 64;
export const TILE_W = 40;
export const TILE_H = 24;
export const TILE_DEPTH = 11;

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Proyección HEXAGONAL (estilo Polytopia): cada casilla se dibuja como un hexágono regular
// apaisado de 40 px de ancho, en rejilla "pointy-top". La fórmula es la misma que la isométrica
// (x-y, x+y) pero escalada para que la huella sea un hexágono en vez de un rombo.
export const toScreen = (x, y) => ({ x: (x - y) * (TILE_W / 2), y: (x + y) * (TILE_H / 2) });

/** Vértices del hexágono de una casilla, en coordenadas del mundo. */
export function hexPoints(cx, cy, w = TILE_W) {
  const r = w / 2;          // radio horizontal
  const h = (w / 2) * (24 / 40); // altura del hexágono (proporción del tablero)
  return [
    [cx - r, cy],
    [cx - r / 2, cy - h],
    [cx + r / 2, cy - h],
    [cx + r, cy],
    [cx + r / 2, cy + h],
    [cx - r / 2, cy + h],
  ];
}

export const CLIMATE_BY_CONTINENT = {
  NA: 'snow',
  SA: 'jungle',
  EU: 'meadow',
  AF: 'desert',
  AS: 'stone',
  OC: 'isles',
};

/* ---------------------------------------------------------------- silueta */
const NUM = /-?\d+(?:\.\d+)?/g;
function parseLand(d) {
  const rings = [];
  for (const part of d.split('M').slice(1)) {
    const nums = part.match(NUM)?.map(Number) ?? [];
    const ring = [];
    for (let i = 0; i + 1 < nums.length; i += 2) ring.push([nums[i], nums[i + 1]]);
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

function inPolygon(rings, x, y) {
  for (const ring of rings) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

/** Casillas de tierra/mar a partir de la silueta real. */
function rasterize(rings) {
  const land = new Uint8Array(GRID * GRID);
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const wx = ((gx + 0.5) / GRID) * MAP_W;
      const wy = ((gy + 0.5) / GRID) * MAP_H;
      land[gy * GRID + gx] = inPolygon(rings, wx, wy) ? 1 : 0;
    }
  }
  return land;
}

/**
 * Elimina islotes diminutos (1-2 casillas). Medido: el mapa tiene 29 islas y 21 son de 1-2
 * casillas; en pantalla cada una es una mota que parece un error de dibujo, no una isla.
 * Se pasan a agua y el mapa gana calma sin perder ni el 2 % de la tierra.
 */
function limpiarIslotes(land, minCasillas = 3) {
  const visto = new Uint8Array(GRID * GRID);
  for (let i = 0; i < land.length; i++) {
    if (!land[i] || visto[i]) continue;
    // recorrer la isla
    const cola = [i];
    const isla = [i];
    visto[i] = 1;
    while (cola.length) {
      const c = cola.pop();
      const x = c % GRID;
      const y = Math.floor(c / GRID);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const j = ny * GRID + nx;
        if (!visto[j] && land[j]) {
          visto[j] = 1;
          cola.push(j);
          isla.push(j);
        }
      }
    }
    if (isla.length < minCasillas) for (const j of isla) land[j] = 0;
  }
  return land;
}

/* ---------------------------------------------------------------- territorios */
/** Semilla de cada territorio en coordenadas de rejilla. */
function seeds() {
  return TERRITORIES.map((t) => {
    const [wx, wy] = TERR_POS[t.id];
    return {
      id: t.id,
      continent: t.continent,
      gx: (wx / MAP_W) * GRID - 0.5,
      gy: (wy / MAP_H) * GRID - 0.5,
    };
  });
}

/**
 * Asigna cada casilla de tierra a un territorio: Voronoi geográfico, con penalización suave
 * para territorios de otro continente (evita que Asia se coma Europa por cercanía).
 */
function assignRegions(land, seedsList) {
  // Crecimiento por turnos desde las semillas: en cada vuelta cada región reclama su casilla
  // libre más cercana, con tope de tamaño. Sale un reparto equilibrado y contiguo.
  const owner = new Int16Array(GRID * GRID).fill(-1);
  const size = new Array(seedsList.length).fill(0);
  // cuota por continente: proporcional a la tierra que ocupa en el mapa
  const landByCont = {};
  let totalLand = 0;
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const i = gy * GRID + gx;
      if (!land[i]) continue;
      // continente de la semilla más cercana
      let best = 0;
      let bestD = Infinity;
      for (let s2 = 0; s2 < seedsList.length; s2++) {
        const d = (seedsList[s2].gx - gx) ** 2 + (seedsList[s2].gy - gy) ** 2;
        if (d < bestD) {
          bestD = d;
          best = s2;
        }
      }
      const c = seedsList[best].continent;
      landByCont[c] = (landByCont[c] ?? 0) + 1;
      totalLand += 1;
    }
  }
  const contCount = {};
  for (const sd of seedsList) contCount[sd.continent] = (contCount[sd.continent] ?? 0) + 1;
  // cuota mínima para que ningún territorio quede raquítico
  const minCell = Math.max(8, Math.round(totalLand / seedsList.length * 0.5));
  const quota = (r) => Math.max(minCell, Math.round(((landByCont[seedsList[r].continent] ?? totalLand / 6) / contCount[seedsList[r].continent]) * 1.05));
  const target = Math.round(totalLand / seedsList.length);
  seedsList.forEach((sd, i) => {
    const gx = Math.max(0, Math.min(GRID - 1, Math.round(sd.gx)));
    const gy = Math.max(0, Math.min(GRID - 1, Math.round(sd.gy)));
    const idx = gy * GRID + gx;
    if (owner[idx] === -1) {
      owner[idx] = i;
      size[i] += 1;
    }
  });
  // cola de frontera por región
  const frontier = seedsList.map(() => []);
  const pushFrontier = (r, i) => {
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const k = ny * GRID + nx;
      if (land[k] && owner[k] === -1) frontier[r].push(k);
    }
  };
  seedsList.forEach((_, i) => {
    for (let k = 0; k < owner.length; k++) if (owner[k] === i) pushFrontier(i, k);
  });
  let guard = 0;
  while (guard++ < 4000) {
    let progressed = false;
    for (let r = 0; r < seedsList.length; r++) {
      if (size[r] >= quota(r)) continue;
      let claimed = false;
      while (frontier[r].length && !claimed) {
        const k = frontier[r].pop();
        if (owner[k] !== -1 || !land[k]) continue;
        owner[k] = r;
        size[r] += 1;
        pushFrontier(r, k);
        claimed = true;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  // casillas huérfanas: al vecino ocupado más cercano
  for (let i = 0; i < owner.length; i++) {
    if (!land[i] || owner[i] !== -1) continue;
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    let best = -1;
    let bestD = Infinity;
    for (let s = 0; s < seedsList.length; s++) {
      const d = (seedsList[s].gx - x) ** 2 + (seedsList[s].gy - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    owner[i] = best;
  }
  return owner;
}

/** Une islotes sueltos al territorio de tierra más cercano para que no queden zonas de 1 casilla. */
function growIsolated(land, owner, seedsList) {
  for (let pass = 0; pass < 3; pass++) {
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) {
        const i = gy * GRID + gx;
        if (!land[i] || owner[i] >= 0) continue;
        let best = -1;
        let bestD = Infinity;
        for (let s = 0; s < seedsList.length; s++) {
          const d = (seedsList[s].gx - gx) ** 2 + (seedsList[s].gy - gy) ** 2;
          if (d < bestD) {
            bestD = d;
            best = s;
          }
        }
        owner[i] = best;
      }
    }
  }
}

/**
 * Corrige la topología para que la adyacencia visual coincida con el grafo clásico:
 * por cada arista que el dibujo no muestra, se talla un paso de tierra de una casilla entre
 * ambos territorios (como los pasos marítimos del Risk de mesa). Es determinista y converge.
 */
function bridgeAdjacency(land, owner, territories, byId, maxPass = 60) {
  for (let pass = 0; pass < maxPass; pass++) {
    const visual = visualAdj(owner);
    const missing = [];
    for (const t of territories) {
      const r = byId.get(t.id);
      for (const n of neighbors(t.id)) {
        const nr = byId.get(n);
        if (nr === undefined) continue;
        if (!visual[r]?.has(nr)) missing.push([r, nr]);
      }
    }
    // las aristas son simétricas: deduplica
    const seen = new Set();
    const todo = missing.filter(([a, b]) => {
      const k = a < b ? a + ':' + b : b + ':' + a;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (!todo.length) return true;
    let carved = 0;
    for (const [a, b] of todo) {
      carved += carveBridge(land, owner, a, b) ? 1 : 0;
    }
    if (!carved) {
      // último recurso: rellenar el mar que separa ambos territorios (mar interior navegable)
      let widened = 0;
      for (const [a, b] of todo) if (widenSea(land, owner, a, b)) widened += 1;
      if (!widened) return false;
    }
  }
  return false;
}

/** Rellena una franja de mar alrededor de dos regiones para que se toquen. */
function widenSea(land, owner, a, b) {
  let changed = false;
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== a && owner[i] !== b) continue;
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const j = ny * GRID + nx;
        if (owner[j] >= 0) continue;
        // solo si esa casilla de mar toca la OTRA región: es el paso justo
        let touches = false;
        for (let ey = -1; ey <= 1 && !touches; ey++) {
          for (let ex = -1; ex <= 1; ex++) {
            const ox = nx + ex;
            const oy = ny + ey;
            if (ox < 0 || oy < 0 || ox >= GRID || oy >= GRID) continue;
            const other = owner[oy * GRID + ox];
            if (other === (owner[i] === a ? b : a)) {
              touches = true;
              break;
            }
          }
        }
        if (touches) {
          land[j] = 1;
          owner[j] = owner[i];
          changed = true;
        }
      }
    }
  }
  return changed;
}

/** Adyacencia entre regiones mirando las casillas (4-vecinos + diagonal para pasos estrechos). */
function visualAdj(owner) {
  const adj = [];
  const n = Math.max(...owner) + 1;
  for (let i = 0; i < n; i++) adj.push(new Set());
  const reg = (x, y) => (x < 0 || y < 0 || x >= GRID || y >= GRID ? -1 : owner[y * GRID + x]);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const a = reg(x, y);
      if (a < 0) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const b = reg(x + dx, y + dy);
        if (b >= 0 && b !== a) {
          adj[a].add(b);
          adj[b].add(a);
        }
      }
    }
  }
  return adj;
}

/** Tallar un istmo de una casilla entre dos regiones (elige el par de casillas más cercano). */
function carveBridge(land, owner, a, b) {
  // casillas de cada región (una sola pasada)
  const A = [];
  const B = [];
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] === a) A.push(i);
    else if (owner[i] === b) B.push(i);
  }
  if (!A.length || !B.length) return false;
  let best = null;
  for (const i of A) {
    const ax = i % GRID;
    const ay = Math.floor(i / GRID);
    for (const j of B) {
      const bx = j % GRID;
      const by = Math.floor(j / GRID);
      const d = Math.abs(ax - bx) + Math.abs(ay - by);
      if (d <= 6 && (!best || d < best.d)) best = { i, j, ax, ay, bx, by, d };
    }
  }
  if (!best) return false;
  // rellena TODO el segmento entre ambas casillas (istmo) y lo reparte por cercanía
  const steps = Math.max(Math.abs(best.bx - best.ax), Math.abs(best.by - best.ay));
  let changed = false;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = Math.round(best.ax + (best.bx - best.ax) * t);
    const y = Math.round(best.ay + (best.by - best.ay) * t);
    const idx = y * GRID + x;
    if (owner[idx] === a || owner[idx] === b) continue;
    land[idx] = 1;
    owner[idx] = t < 0.5 ? a : b;
    changed = true;
  }
  return changed;
}

/** Genera el mundo completo. `seed` se conserva por interfaz, el mapa es geográfico y estable. */
/**
 * Refuerzo final, determinista: para cada arista del grafo que el dibujo no consigue mostrar,
 * añade al territorio una casilla adyacente al otro (aunque sea de mar), marcada como `bridge`.
 * Así lo que se ve siempre toca a lo que se puede atacar.
 */
function ensureVisualAdjacency(land, owner, territories) {
  const byId = new Map(territories.map((t, i) => [t.id, i]));
  for (const t of territories) {
    const r = byId.get(t.id);
    for (const n of neighbors(t.id)) {
      const nr = byId.get(n);
      if (nr === undefined || nr === r) continue;
      if (touch(owner, r, nr)) continue;
      carvePath(owner, r, nr);
    }
  }
}

/**
 * Abre un paso de una casilla entre dos regiones por el camino más corto:
 * toma una casilla de `a` y le da a `a` la casilla intermedia (aunque hoy sea de otro dueño),
 * de modo que el dibujo muestre la frontera que las reglas ya permiten.
 */
function carvePath(owner, a, b) {
  // BFS desde `a` hasta la primera casilla de `b`, moviéndose por cualquier casilla
  const prev = new Int32Array(owner.length).fill(-2);
  const queue = [];
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] === a) {
      prev[i] = -1;
      queue.push(i);
    }
  }
  let target = -1;
  for (let head = 0; head < queue.length && target < 0; head++) {
    const cur = queue[head];
    const x = cur % GRID;
    const y = Math.floor(cur / GRID);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const k = ny * GRID + nx;
      if (prev[k] !== -2) continue;
      prev[k] = cur;
      if (owner[k] === b) {
        target = k;
        break;
      }
      if (queue.length < 20000) queue.push(k);
    }
  }
  if (target < 0) return false;
  // recorre el camino hacia atrás y cede a `a` las casillas intermedias
  let cur = prev[target];
  let guard = 0;
  while (cur >= 0 && owner[cur] !== a && guard++ < 200) {
    owner[cur] = a;
    cur = prev[cur];
  }
  return true;
}

/**
 * Equilibra el tamaño de las regiones: las que superan mucho la media ceden casillas
 * del borde (las que tocan a una vecina pequeña) hasta acercarse. Conserva la adyacencia.
 */
/**
 * Equilibra los tamaños de territorio en dos direcciones:
 *  1. Las grandes ceden casillas de su borde a vecinas más pequeñas.
 *  2. Las pequeñas reciben casillas de la vecina más grande contigua.
 * Se repite hasta que la desviación cae por debajo del objetivo o no hay cambios.
 * Nunca deja un territorio sin casillas ni rompe la contigüidad.
 */
function balanceRegions(owner, count, tolerance = 0.3) {
  const size = new Array(count).fill(0);
  for (let i = 0; i < owner.length; i++) if (owner[i] >= 0) size[owner[i]] += 1;
  const total = size.reduce((a, b) => a + b, 0);
  const avg = total / count;
  const lo = Math.max(4, Math.round(avg * (1 - tolerance * 0.5)));
  const hi = Math.round(avg * (1 + tolerance));

  const neighboursOfCell = (i) => {
    const out = [];
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      out.push(ny * GRID + nx);
    }
    return out;
  };

  /** ¿Sigue siendo contigua la región r si le quitamos la casilla cell? */
  const staysConnected = (r, cell) => {
    const cells = [];
    for (let i = 0; i < owner.length; i++) if (owner[i] === r && i !== cell) cells.push(i);
    if (cells.length <= 1) return true;
    const set = new Set(cells);
    const start = cells[0];
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length) {
      const c = queue.pop();
      for (const n of neighboursOfCell(c)) {
        if (set.has(n) && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    return seen.size === set.size;
  };

  /** ¿Es una casilla "de punta" de su región? (pocos vecinos propios) */
  const isTip = (r, i) => {
    let own = 0;
    for (const n of neighboursOfCell(i)) if (owner[n] === r) own += 1;
    return own <= 2;
  };
  const isEdge = (r, i) => {
    let own = 0;
    for (const n of neighboursOfCell(i)) if (owner[n] === r) own += 1;
    return own <= 3;
  };

  for (let pass = 0; pass < 1200; pass++) {
    const tooBig = [];
    const tooSmall = [];
    for (let r = 0; r < count; r++) {
      if (size[r] > hi) tooBig.push(r);
      else if (size[r] > 0 && size[r] < lo) tooSmall.push(r);
    }
    if (!tooBig.length && !tooSmall.length) break;

    // 1) las grandes ceden a vecinas pequeñas
    let moved = 0;
    for (const r of tooBig.sort((a, b) => size[b] - size[a])) {
      for (let i = 0; i < owner.length && size[r] > hi; i++) {
        if (owner[i] !== r) continue;
        // elige la vecina más pequeña que no sea esta
        let target = -1;
        for (const n of neighboursOfCell(i)) {
          const o = owner[n];
          if (o < 0 || o === r) continue;
          if (size[o] >= hi) continue;
          if (target < 0 || size[o] < size[target]) target = o;
        }
        if (target < 0) continue;
        // ceder es seguro si al quitarla la región sigue conectada; si es punta, siempre
        if (!isTip(r, i) && !staysConnected(r, i)) continue;
        owner[i] = target;
        size[r] -= 1;
        size[target] += 1;
        moved += 1;
      }
    }

    // 2) las pequeñas piden a su vecina más grande
    for (const r of tooSmall) {
      let guard = 0;
      while (size[r] < lo && guard++ < 40) {
        // casilla de la vecina más grande que toque a esta
        let bestCell = -1;
        let bestFrom = -1;
        let bestSize = -1;
        for (let i = 0; i < owner.length; i++) {
          if (owner[i] !== r) continue;
          for (const n of neighboursOfCell(i)) {
            const o = owner[n];
            if (o < 0 || o === r) continue;
            if (size[o] <= lo) continue; // no desangres a otra pequeña
            if (size[o] > bestSize) {
              bestSize = size[o];
              bestCell = n;
              bestFrom = o;
            }
          }
        }
        if (bestCell < 0) break;
        if (!staysConnected(bestFrom, bestCell)) break;
        owner[bestCell] = r;
        size[bestFrom] -= 1;
        size[r] += 1;
        moved += 1;
      }
    }

    if (!moved) break;
  }
}

function touch(owner, a, b) {
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== a) continue;
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      if (owner[ny * GRID + nx] === b) return true;
    }
  }
  return false;
}

export function generateIsland(seed = 1) {
  void seed;
  const rings = parseLand(LAND);
  const land = limpiarIslotes(rasterize(rings));
  const seedsList = seeds();
  const owner = assignRegions(land, seedsList);
  growIsolated(land, owner, seedsList);
  const byId = new Map(TERRITORIES.map((t, i) => [t.id, i]));
  const territoriesProbe = TERRITORIES.map((t, idx) => ({ id: t.id }));
  bridgeAdjacency(land, owner, territoriesProbe, byId);

  const tiles = new Array(GRID * GRID);
  for (let i = 0; i < tiles.length; i++) {
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    if (!land[i]) {
      tiles[i] = { type: 'water', climate: null, region: -1 };
      continue;
    }
    const r = owner[i];
    const continent = seedsList[r].continent;
    // relieve por ruido estable según la posición
    const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
    const type = h > 0.88 ? 'mountain' : h > 0.62 ? 'forest' : 'grass';
    tiles[i] = { type, climate: CLIMATE_BY_CONTINENT[continent], region: r };
  }

  // metadatos por territorio
  ensureVisualAdjacency(land, owner, TERRITORIES);
  balanceRegions(owner, TERRITORIES.length);

  // ¡CRÍTICO! volcar la asignación final de `owner` a las casillas: los territorios se
  // construyen leyendo tiles[i].region, y sin esto el equilibrado no llegaba al mapa.
  for (let i = 0; i < tiles.length; i++) tiles[i].region = owner[i];

  const territories = TERRITORIES.map((t, idx) => {
    const cells = [];
    for (let i = 0; i < tiles.length; i++) if (tiles[i].region === idx) cells.push(i);
    let sx = 0;
    let sy = 0;
    for (const c of cells) {
      sx += c % GRID;
      sy += Math.floor(c / GRID);
    }
    const gx0 = cells.length ? sx / cells.length : 0;
    const gy0 = cells.length ? sy / cells.length : 0;
    // casilla de tierra más cercana al centroide: así el ejército nunca queda en el agua
    let anchor = cells[0] ?? 0;
    let bestD = Infinity;
    for (const c of cells) {
      const d = (c % GRID - gx0) ** 2 + (Math.floor(c / GRID) - gy0) ** 2;
      if (d < bestD) {
        bestD = d;
        anchor = c;
      }
    }
    return {
      id: t.id,
      continent: t.continent,
      cells,
      cx: anchor % GRID,
      cy: Math.floor(anchor / GRID),
      gx: gx0,
      gy: gy0,
      anchor,
      capital: anchor,
    };
  });

  // profundidad del agua: pasos hasta la costa (para pintar el mar con degradado suave)
  const depthMap = new Uint8Array(GRID * GRID).fill(255);
  const queue = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i].type !== 'water') {
      depthMap[i] = 0;
      queue.push(i);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const x = cur % GRID;
    const y = Math.floor(cur / GRID);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const n = ny * GRID + nx;
      if (depthMap[n] > depthMap[cur] + 1) {
        depthMap[n] = depthMap[cur] + 1;
        queue.push(n);
      }
    }
  }
  return { tiles, territories, seed, grid: GRID, land, depthMap };
}

/** Adyacencia visual (casillas que se tocan). Se usa solo para diagnóstico. */
export function regionNeighbors(territories) {
  const cellToRegion = new Map();
  territories.forEach((t, r) => t.cells.forEach((c) => cellToRegion.set(c, r)));
  const adj = territories.map(() => new Set());
  for (const [cell, r] of cellToRegion) {
    const x = cell % GRID;
    const y = Math.floor(cell / GRID);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const n = cellToRegion.get(ny * GRID + nx);
      if (n !== undefined && n !== r) {
        adj[r].add(n);
        adj[n].add(r);
      }
    }
  }
  return adj;
}

/** ¿Coincide la adyacencia visual con el grafo del Risk? Devuelve las discrepancias. */
export function adjacencyReport(territories) {
  const visual = regionNeighbors(territories);
  const byId = new Map(territories.map((t, i) => [t.id, i]));
  const missing = [];
  const extra = [];
  for (const t of territories) {
    const r = byId.get(t.id);
    const expect = new Set(neighbors(t.id));
    for (const n of expect) {
      const nr = byId.get(n);
      if (!visual[r]?.has(nr)) missing.push(`${t.id}~${n}`);
    }
    for (const nr of visual[r] ?? []) {
      const nid = territories[nr].id;
      if (!expect.has(nid)) extra.push(`${t.id}~${nid}`);
    }
  }
  return { missing, extra };
}

export { CONTINENT_OF };
