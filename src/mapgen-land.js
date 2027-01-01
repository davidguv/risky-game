/* Generador de CONTINENTES para mapas temáticos.

   A diferencia del primer generador (que colocaba rombos sueltos en una cuadrícula y parecía
   un archipiélago de fichas), este construye una MASA DE TIERRA de verdad:
   - varias islas/continentes con costa irregular (ruido + suavizado)
   - mares interiores y estrechos que separan los continentes
   - reparto de territorios por crecimiento desde semillas (reparto contiguo y equilibrado)
   - cordilleras y bosques como relieve, no como decoración suelta
   - todo determinista por semilla: dos clientes ven exactamente el mismo mapa

   Salida compatible con el pintor de casillas que ya usa el mapa del mundo
   (`{ tiles, territories, depthMap }`), así los mapas temáticos se ven con el mismo motor. */

import { GRID, mulberry32 } from './island.js';

/** Ruido de valor con interpolación suave (determinista, sin dependencias). */
function makeNoise(rnd) {
  const S = 256;
  const grid = new Float32Array(S * S);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const at = (x, y) => grid[((y % S) + S) % S * S + ((x % S) + S) % S];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const a = at(x0, y0);
    const b = at(x0 + 1, y0);
    const c = at(x0, y0 + 1);
    const d = at(x0 + 1, y0 + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
}

/** Ruido fractal: varias octavas, da costas irregulares a varias escalas. */
function fbm(noise, x, y, octaves = 4) {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return sum / norm;
}

/**
 * Genera el terreno de un mapa temático.
 * @param {object} def definición del mapa (territoryCount, regions, id, ...)
 * @param {number} seed semilla
 */
export function generateThematicLand(def, seed = 1) {
  const rnd = mulberry32(seed * 7919 + 13);
  const noise = makeNoise(rnd);
  const T = def.territoryCount;
  const R = def.regions.length;

  // ---- 1) cuántas masas de tierra y de qué tamaño -------------------------------------
  // Los mapas con pocos continentes (Tierra Media, Asturias) son una sola masa grande; los
  // galácticos, varios mundos-isla. Se decide por el número de regiones.
  const masas = R <= 4 ? 2 + (R % 2) : R >= 6 ? 4 : 3;

  // ---- 2) sembrar los núcleos de cada masa -------------------------------------------
  // Se colocan en posiciones repartidas (anillo con jitter) para que no se solapen.
  // La proyección isométrica comprime la Y a la mitad. Para que el mapa acabe con una silueta
  // apaisada (que es lo que se ve bien en pantalla), los núcleos se reparten en una franja más
  // ancha que alta: la compresión los devuelve a una caja equilibrada.
  const cores = [];
  const orden = [...Array(masas).keys()];
  for (let k = orden.length - 1; k > 0; k--) {
    const j = Math.floor(rnd() * (k + 1));
    [orden[k], orden[j]] = [orden[j], orden[k]];
  }
  // Los mapas se generan ALTOS, no anchos. La pantalla del móvil es vertical y girar un mapa para
  // que quepa lo deja de lado (ilegible), así que la forma hay que conseguirla al generarlo.
  // En la proyección isométrica la pantalla vale (x-y, x+y): para salir alto y estrecho los
  // núcleos van en DIAGONAL (x≈y), que da poca anchura y mucho recorrido vertical.
  for (let m = 0; m < masas; m++) {
    const t = masas === 1 ? 0.5 : m / (masas - 1);
    const base = 0.13 + t * 0.74;
    const desvio = (rnd() - 0.5) * 0.14; // pequeña variación lateral para que no sea una línea
    cores.push({
      x: Math.min(0.92, Math.max(0.08, base + desvio)),
      y: Math.min(0.92, Math.max(0.08, base - desvio)),
      r: (masas <= 2 ? 0.30 : masas === 3 ? 0.26 : 0.22) + rnd() * 0.05,
    });
  }

  // ---- 3) campo de tierra: cada masa aporta un bulto deformado por ruido --------------
  const land = new Uint8Array(GRID * GRID);
  const centroDeMasa = new Int8Array(GRID * GRID).fill(-1);
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const u = gx / (GRID - 1);
      const v = gy / (GRID - 1);
      let best = -1;
      let bestScore = -Infinity;
      for (let m = 0; m < masas; m++) {
        const c = cores[m];
        const dx = u - c.x;
        const dy = v - c.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        // borde irregular: el radio efectivo lo modula el ruido
        const warp = fbm(noise, u * 3.2 + m * 10, v * 3.2 + m * 10, 4);
        const radius = c.r * (0.62 + warp * 0.85);
        const score = radius - d;
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
      }
      const i = gy * GRID + gx;
      // relieve suave: también rompe la silueta con pequeñas penínsulas
      const detalle = fbm(noise, u * 9 + 40, v * 9 + 40, 3) - 0.5;
      if (bestScore + detalle * 0.075 > 0) {
        land[i] = 1;
        centroDeMasa[i] = best;
      }
    }
  }

  // ---- 4) limpiar: quitar islotes de 1-2 casillas y rellenar huecos de 1 casilla ------
  const contar = (arr, i) => {
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    let n = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        if (arr[ny * GRID + nx]) n++;
      }
    return n;
  };
  for (let pasada = 0; pasada < 2; pasada++) {
    const copia = land.slice();
    for (let i = 0; i < land.length; i++) {
      const vecinos = contar(copia, i);
      if (copia[i] && vecinos <= 1) land[i] = 0;
      else if (!copia[i] && vecinos >= 6) land[i] = 1;
    }
  }

  // ---- 5) asegurar que queda tierra suficiente --------------------------------------
  let tierra = 0;
  for (let i = 0; i < land.length; i++) tierra += land[i];
  if (tierra < T * 2.4) return { error: 'no se generó suficiente tierra', seed };

  // ---- 6) reparto de territorios: crecimiento por turnos desde semillas --------------
  // Las semillas se eligen entre las casillas de tierra, separadas entre sí, para que los
  // territorios salgan contiguos y de tamaño parecido.
  const tierraIdx = [];
  for (let i = 0; i < land.length; i++) if (land[i]) tierraIdx.push(i);
  const semillas = [];
  const minDist = Math.max(3, Math.sqrt(tierraIdx.length / T) * 0.85);
  let intentos = 0;
  while (semillas.length < T && intentos++ < 40000) {
    const i = tierraIdx[Math.floor(rnd() * tierraIdx.length)];
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    let vale = true;
    for (const s of semillas) {
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < minDist * minDist) {
        vale = false;
        break;
      }
    }
    if (vale) semillas.push({ i, x, y, region: semillas.length });
  }
  // si faltan, relajar la separación
  intentos = 0;
  while (semillas.length < T && intentos++ < 60000) {
    const i = tierraIdx[Math.floor(rnd() * tierraIdx.length)];
    if (semillas.some((s) => s.i === i)) continue;
    semillas.push({ i, x: i % GRID, y: Math.floor(i / GRID), region: semillas.length });
  }
  if (semillas.length < T) return { error: 'no se pudieron sembrar territorios', seed };

  // crecimiento multi-fuente: cada casilla va al territorio cuya semilla esté más cerca,
  // con coste extra al cruzar de una masa de tierra a otra (nunca se reparte entre islas).
  const owner = new Int16Array(GRID * GRID).fill(-1);
  for (const s of semillas) owner[s.i] = s.region;
  let frontera = semillas.map((s) => s.i);
  let ronda = 0;
  while (frontera.length && ronda++ < GRID * 2) {
    const siguiente = [];
    for (const cur of frontera) {
      const x = cur % GRID;
      const y = Math.floor(cur / GRID);
      const r = owner[cur];
      const masaCur = centroDeMasa[cur];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const n = ny * GRID + nx;
        if (!land[n] || owner[n] !== -1) continue;
        // no cruzar de masa: cada isla pertenece a un solo bloque de territorios
        if (centroDeMasa[n] !== masaCur && centroDeMasa[n] !== -1 && masaCur !== -1) continue;
        owner[n] = r;
        siguiente.push(n);
      }
    }
    frontera = siguiente;
  }
  // casillas que hayan quedado sueltas: al vecino más común
  for (let i = 0; i < land.length; i++) {
    if (!land[i] || owner[i] !== -1) continue;
    const cuenta = new Map();
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const v = owner[ny * GRID + nx];
        if (v >= 0) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
      }
    let mejor = -1;
    let max = 0;
    for (const [k, v] of cuenta) if (v > max) { max = v; mejor = k; }
    owner[i] = mejor >= 0 ? mejor : 0;
  }

  // ---- 7) equilibrio y contigüidad: ningún territorio gigante, enano ni partido -----
  equilibrar(owner, land, T, 0.42);
  // El crecimiento por turnos puede dejar un territorio con dos trozos separados (se vería como
  // dos manchas del mismo color sin unión). Se le devuelven esos trozos al vecino que los toca.
  separarTrozos(owner, land, T);

  // ---- 8) casillas con relieve y clima ----------------------------------------------
  const tiles = new Array(GRID * GRID);
  for (let i = 0; i < tiles.length; i++) {
    if (!land[i]) {
      tiles[i] = { type: 'water', climate: null, region: -1 };
      continue;
    }
    const x = i % GRID;
    const y = Math.floor(i / GRID);
    const elevacion = fbm(noise, x * 0.16 + 7, y * 0.16 + 7, 3);
    const bosque = fbm(noise, x * 0.2 + 90, y * 0.2 + 90, 3);
    let type = 'grass';
    if (elevacion > 0.62) type = 'mountain';
    else if (bosque > 0.56) type = 'forest';
    tiles[i] = { type, climate: null, region: owner[i] };
  }

  // ---- 9) territorios con sus casillas ----------------------------------------------
  const territories = [];
  for (let r = 0; r < T; r++) {
    const cells = [];
    for (let i = 0; i < tiles.length; i++) if (tiles[i].region === r) cells.push(i);
    if (!cells.length) return { error: `territorio ${r} sin casillas`, seed };
    let sx = 0;
    let sy = 0;
    for (const c of cells) {
      sx += c % GRID;
      sy += Math.floor(c / GRID);
    }
    const gx = sx / cells.length;
    const gy = sy / cells.length;
    // ancla: casilla de tierra más cercana al centroide (el ejército nunca queda en el agua)
    let anchor = cells[0];
    let bestD = Infinity;
    for (const c of cells) {
      const d = (c % GRID - gx) ** 2 + (Math.floor(c / GRID) - gy) ** 2;
      if (d < bestD) {
        bestD = d;
        anchor = c;
      }
    }
    // continente: el que más presencia tenga en el territorio
    const cuentaReg = new Map();
    for (const c of cells) {
      const m = centroDeMasa[c];
      if (m >= 0) cuentaReg.set(m, (cuentaReg.get(m) ?? 0) + 1);
    }
    territories.push({
      id: `${def.id}-t${r + 1}`,
      index: r,
      cells,
      cx: anchor % GRID,
      cy: Math.floor(anchor / GRID),
      gx,
      gy,
      anchor,
      capital: anchor,
      masa: [...cuentaReg.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0,
    });
  }

  // ---- 10) continentes: reparto contiguo por masa y posición ------------------------
  asignarContinentes(territories, def.regions, rnd);

  // ---- 10.b) adyacencia: territorios cuyas casillas se tocan -------------------------
  const adj = Array.from({ length: T }, () => new Set());
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const i = y * GRID + x;
      if (!land[i]) continue;
      const a = owner[i];
      if (x + 1 < GRID && land[i + 1]) {
        const b = owner[i + 1];
        if (a !== b) { adj[a].add(b); adj[b].add(a); }
      }
      if (y + 1 < GRID && land[i + GRID]) {
        const b = owner[i + GRID];
        if (a !== b) { adj[a].add(b); adj[b].add(a); }
      }
    }
  }
  // unir componentes desconectadas por el par de territorios más cercanos
  unirComponentes(adj, territories);

  // ---- 11) profundidad del agua (mar con degradado) ---------------------------------
  const depthMap = new Uint8Array(GRID * GRID).fill(255);
  const cola = [];
  for (let i = 0; i < tiles.length; i++) {
    if (!land[i]) continue;
    depthMap[i] = 0;
    cola.push(i);
  }
  for (let head = 0; head < cola.length; head++) {
    const cur = cola[head];
    const x = cur % GRID;
    const y = Math.floor(cur / GRID);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const n = ny * GRID + nx;
      if (depthMap[n] > depthMap[cur] + 1) {
        depthMap[n] = depthMap[cur] + 1;
        cola.push(n);
      }
    }
  }

  const adjacency = adj.map((set) => [...set]);
  return { tiles, territories, seed, grid: GRID, land, depthMap, adjacency, massas: cores.length };
}

/* ------------------------------------------------------------------ utilidades */

/** Reparte las casillas para que ningún territorio sea enorme ni diminuto. */
function equilibrar(owner, land, T, tolerancia) {
  for (let pasada = 0; pasada < 40; pasada++) {
    const tam = new Array(T).fill(0);
    for (let i = 0; i < owner.length; i++) if (land[i] && owner[i] >= 0) tam[owner[i]] += 1;
    const media = tam.reduce((a, b) => a + b, 0) / T;
    const grande = tam.findIndex((n) => n > media * (1 + tolerancia));
    const chico = tam.findIndex((n) => n > 0 && n < media * (1 - tolerancia));
    if (grande < 0 || chico < 0) return;
    // traspasar una casilla de frontera del grande al chico
    let movida = false;
    for (let i = 0; i < owner.length && !movida; i++) {
      if (owner[i] !== grande || !land[i]) continue;
      const x = i % GRID;
      const y = Math.floor(i / GRID);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const n = ny * GRID + nx;
        if (owner[n] === chico) {
          owner[i] = chico;
          movida = true;
          break;
        }
      }
    }
    if (!movida) return;
  }
}

/**
 * Asigna un continente a cada territorio. Se agrupa por masa de tierra y posición, de forma que
 * cada continente quede como una zona contigua y con al menos 3 territorios.
 */
function asignarContinentes(territories, regions, rnd) {
  const T = territories.length;
  const R = regions.length;
  const cuota = new Array(R).fill(Math.floor(T / R));
  for (let k = 0; k < T - cuota.reduce((a, b) => a + b, 0); k++) cuota[k % R] += 1;
  for (let i = 0; i < R; i++) {
    while (cuota[i] < 3) {
      const donante = cuota.findIndex((v, j) => j !== i && v > 3);
      if (donante < 0) break;
      cuota[donante] -= 1;
      cuota[i] += 1;
    }
  }
  // ordenar territorios por masa y luego por posición (barrido), y cortar en tramos
  const orden = [...territories].sort((a, b) => a.masa - b.masa || a.gy - b.gy || a.gx - b.gx);
  let cursor = 0;
  for (let r = 0; r < R; r++) {
    const n = cuota[r];
    for (let k = 0; k < n && cursor < T; k++, cursor++) {
      const t = orden[cursor];
      const def = regions[r];
      t.continent = def.id;
      t.continentName = def.name;
      t.bonus = def.bonus;
      t.region = r;
    }
  }
  // por si el barrido dejó alguno sin asignar
  for (const t of territories) {
    if (t.continent) continue;
    const def = regions[0];
    t.continent = def.id;
    t.continentName = def.name;
    t.bonus = def.bonus;
    t.region = 0;
  }
}

/** Une las componentes del grafo por el par de territorios más próximos (nunca deja islas sueltas). */
function unirComponentes(adj, territories) {
  const n = adj.length;
  for (let guard = 0; guard < 400; guard++) {
    const comp = new Array(n).fill(-1);
    let c = 0;
    for (let i = 0; i < n; i++) {
      if (comp[i] !== -1) continue;
      const cola = [i];
      comp[i] = c;
      while (cola.length) {
        const cur = cola.pop();
        for (const nb of adj[cur]) if (comp[nb] === -1) { comp[nb] = c; cola.push(nb); }
      }
      c++;
    }
    if (c <= 1) return;
    let mejor = null;
    let mejorD = Infinity;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (comp[i] === comp[j]) continue;
        const d = (territories[i].gx - territories[j].gx) ** 2 + (territories[i].gy - territories[j].gy) ** 2;
        if (d < mejorD) { mejorD = d; mejor = [i, j]; }
      }
    }
    if (!mejor) return;
    adj[mejor[0]].add(mejor[1]);
    adj[mejor[1]].add(mejor[0]);
  }
}

/** Quita los trozos sueltos de cada territorio (deja siempre el trozo mayor). */
function separarTrozos(owner, land, T) {
  for (let pasada = 0; pasada < 12; pasada++) {
    let cambiado = false;
    for (let r = 0; r < T; r++) {
      const celdas = [];
      for (let i = 0; i < owner.length; i++) if (land[i] && owner[i] === r) celdas.push(i);
      if (celdas.length < 2) continue;
      // componentes conexas de este territorio
      const visto = new Set();
      const comps = [];
      for (const c of celdas) {
        if (visto.has(c)) continue;
        const comp = [];
        const cola = [c];
        visto.add(c);
        while (cola.length) {
          const cur = cola.pop();
          comp.push(cur);
          const x = cur % GRID;
          const y = Math.floor(cur / GRID);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
            const n = ny * GRID + nx;
            if (!visto.has(n) && owner[n] === r && land[n]) {
              visto.add(n);
              cola.push(n);
            }
          }
        }
        comps.push(comp);
      }
      if (comps.length <= 1) continue;
      comps.sort((a, b) => b.length - a.length);
      // los trozos pequeños se entregan al vecino que los toque
      for (const comp of comps.slice(1)) {
        const conteo = new Map();
        for (const c of comp) {
          const x = c % GRID;
          const y = Math.floor(c / GRID);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
            const n = ny * GRID + nx;
            if (owner[n] >= 0 && owner[n] !== r) conteo.set(owner[n], (conteo.get(owner[n]) ?? 0) + 1);
          }
        }
        let destino = -1;
        let max = 0;
        for (const [k, v] of conteo) if (v > max) { max = v; destino = k; }
        if (destino < 0) continue;
        for (const c of comp) owner[c] = destino;
        cambiado = true;
      }
    }
    if (!cambiado) return;
  }
}
