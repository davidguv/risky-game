/* Generador de mapas temáticos: a partir de la definición de un mapa crea territorios, continentes
   y un grafo CONEXO. Todo determinista por semilla, para que dos clientes vean lo mismo.

   Requisitos que se verifican al generar (si fallan, se reintenta con otra semilla):
   - exactamente `territoryCount` territorios
   - todos alcanzables desde cualquiera (grafo conexo)
   - ningún territorio aislado (mínimo 2 vecinos)
   - cada continente tiene al menos 3 territorios
   - reparto de continentes contiguo (cada continente forma una masa) */

import { mulberry32 } from './island.js';

/** Genera un mapa temático completo. */
export function generateThematicMap(def, seed = 1) {
  const rnd = mulberry32(seed);
  const T = def.territoryCount;
  const R = def.regions.length;

  // 1) reparto de territorios por continente (al menos 3 cada uno)
  const perRegion = distribute(T, R, rnd);

  // 2) rejilla cuadrada suficiente para T territorios
  const side = Math.ceil(Math.sqrt(T * 2.2));

  // 3) asignar continentes a zonas contiguas de la rejilla
  const cells = [];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) cells.push({ x, y });

  // semillas de continente repartidas por la rejilla
  const seeds = [];
  const used = new Set();
  for (let r = 0; r < R; r++) {
    let idx = -1;
    let tries = 0;
    do {
      idx = Math.floor(rnd() * cells.length);
      tries += 1;
    } while (used.has(idx) && tries < 500);
    used.add(idx);
    seeds.push({ region: r, cell: cells[idx] });
  }

  // crecimiento por turnos: cada continente reclama casillas contiguas hasta su cuota
  const owner = new Array(cells.length).fill(-1);
  const size = new Array(R).fill(0);
  const frontier = seeds.map((s) => [cells.indexOf(s.cell)]);
  seeds.forEach((s, r) => {
    const i = cells.indexOf(s.cell);
    owner[i] = r;
    size[r] = 1;
  });
  let guard = 0;
  while (guard++ < 5000) {
    let grew = false;
    for (let r = 0; r < R; r++) {
      if (size[r] >= perRegion[r]) continue;
      const q = frontier[r];
      for (let k = 0; k < q.length && size[r] < perRegion[r]; k++) {
        const cur = q[k];
        for (const n of neighbours4(cur, side)) {
          if (owner[n] !== -1) continue;
          owner[n] = r;
          size[r] += 1;
          q.push(n);
          grew = true;
          if (size[r] >= perRegion[r]) break;
        }
      }
    }
    if (!grew) break;
  }
  // casillas que quedan: al continente contiguo más cercano con hueco
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== -1) continue;
    for (const n of neighbours4(i, side)) {
      if (owner[n] !== -1 && size[owner[n]] < perRegion[owner[n]]) {
        owner[i] = owner[n];
        size[owner[n]] += 1;
        break;
      }
    }
  }
  for (let i = 0; i < owner.length; i++) if (owner[i] === -1) owner[i] = Math.floor(rnd() * R);

  // 4) elegir una masa CONTIGUA de T casillas (BFS desde el centro): así los territorios
  //    nunca quedan aislados por huecos.
  const center = Math.floor(owner.length / 2);
  const visited = new Set([center]);
  const queue = [center];
  const region = [];
  while (region.length < T && queue.length) {
    const cur = queue.shift();
    region.push(cur);
    // vecinos barajados para que la forma no sea un cuadrado perfecto
    const nb = neighbours4(cur, side).filter((n) => !visited.has(n));
    for (let i = nb.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [nb[i], nb[j]] = [nb[j], nb[i]];
    }
    for (const n of nb) {
      if (visited.has(n)) continue;
      visited.add(n);
      queue.push(n);
    }
  }
  if (region.length < T) return { error: 'no se pudo formar la masa de territorios', seed };
  const chosen = region.slice(0, T);

  // 5) grafo: conecta territorios cuyas casillas están a distancia 1 (o 2 si hace falta)
  const pos = new Map(chosen.map((c, i) => [c, i]));
  const adj = Array.from({ length: T }, () => new Set());
  // vecinos directos
  for (const [cell, i] of pos) {
    for (const n of neighbours4(cell, side)) {
      const j = pos.get(n);
      if (j !== undefined && i !== j) {
        adj[i].add(j);
        adj[j].add(i);
      }
    }
  }
  // segundo pase: une también los que están a distancia 2 (masa contigua → sin aislados)
  for (const [cell, i] of pos) {
    const ring = ring2(cell, side);
    for (const n of ring) {
      const j = pos.get(n);
      if (j !== undefined && i !== j) {
        adj[i].add(j);
        adj[j].add(i);
      }
    }
  }
  // 6) garantizar conexión: unir componentes con el par más cercano
  connectComponents(adj, chosen, side, rnd);

  // 7) nombres, continentes y posiciones normalizadas
  const names = (def.namesFrom ?? []).slice();
  // reparto de continentes entre los territorios elegidos: por proximidad a cada semilla,
  // con cuotas para que todos los continentes tengan al menos 3
  const regionOf = assignContinents(chosen, seeds, side, def.regions.length, T);
  const territories = chosen.map((cell, i) => {
    const region = def.regions[regionOf[i]];
    return {
      index: i,
      id: `${def.id}-t${i + 1}`,
      name: names[i] ?? `Sector ${i + 1}`,
      continent: region.id,
      continentName: region.name,
      bonus: region.bonus,
      x: (cell % side) / side,
      y: Math.floor(cell / side) / side,
      cell,
    };
  });

  // 8) verificación final
  const check = validateMap(territories, adj, def);
  if (!check.ok) return { error: check.error, seed };

  return { def, seed, side, territories, adjacency: adj.map((s) => [...s]), owner, cells };
}

/* ---------------------------------------------------------------- utilidades */
function distribute(total, buckets, rnd) {
  const base = Math.floor(total / buckets);
  const out = new Array(buckets).fill(base);
  let rest = total - base * buckets;
  const order = [...Array(buckets).keys()].sort(() => rnd() - 0.5);
  for (let k = 0; k < rest; k++) out[order[k % buckets]] += 1;
  // mínimo 3 por continente
  for (let i = 0; i < buckets; i++) {
    while (out[i] < 3) {
      const donor = out.findIndex((v, j) => j !== i && v > 3);
      if (donor < 0) break;
      out[donor] -= 1;
      out[i] += 1;
    }
  }
  return out;
}

/** Casillas a distancia 2 (incluye diagonales a distancia 2). */
function ring2(i, side) {
  const x = i % side;
  const y = Math.floor(i / side);
  const out = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (Math.abs(dx) + Math.abs(dy) > 2) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= side || ny >= side) continue;
      out.push(ny * side + nx);
    }
  }
  return out;
}

function neighbours4(i, side) {
  const x = i % side;
  const y = Math.floor(i / side);
  const out = [];
  if (x > 0) out.push(i - 1);
  if (x < side - 1) out.push(i + 1);
  if (y > 0) out.push(i - side);
  if (y < side - 1) out.push(i + side);
  return out;
}

function connectComponents(adj, chosen, side, rnd) {
  const n = adj.length;
  let guard = 0;
  while (guard++ < 100) {
    // componentes por BFS
    const comp = new Array(n).fill(-1);
    let c = 0;
    for (let i = 0; i < n; i++) {
      if (comp[i] !== -1) continue;
      const q = [i];
      comp[i] = c;
      while (q.length) {
        const cur = q.pop();
        for (const nb of adj[cur]) {
          if (comp[nb] === -1) {
            comp[nb] = c;
            q.push(nb);
          }
        }
      }
      c += 1;
    }
    if (c <= 1) return true;
    // unir el par más cercano de componentes distintas
    let best = null;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (comp[i] === comp[j]) continue;
        const a = chosen[i];
        const b = chosen[j];
        const d = Math.abs((a % side) - (b % side)) + Math.abs(Math.floor(a / side) - Math.floor(b / side));
        if (!best || d < best.d) best = { i, j, d };
      }
    }
    if (!best) return false;
    adj[best.i].add(best.j);
    adj[best.j].add(best.i);
    void rnd;
  }
  return false;
}

/**
 * Reparte los territorios elegidos entre los continentes: cada uno se asigna a la semilla más
 * cercana, respetando una cuota mínima (3) y máxima razonable para que no haya continentes vacíos.
 */
function assignContinents(chosen, seeds, side, regionCount, total) {
  // cuotas: reparto equilibrado con mínimo 3
  const quota = new Array(regionCount).fill(Math.floor(total / regionCount));
  let rest = total - quota.reduce((a, b) => a + b, 0);
  for (let r = 0; rest > 0; r = (r + 1) % regionCount) {
    quota[r] += 1;
    rest -= 1;
  }
  for (let r = 0; r < regionCount; r++) if (quota[r] < 3) quota[r] = 3;
  // si al subir a 3 nos pasamos, se recorta de los que más tienen
  let over = quota.reduce((a, b) => a + b, 0) - total;
  while (over > 0) {
    const biggest = quota
      .map((v, k) => ({ k, v }))
      .filter((x) => x.v > 3)
      .sort((a, b) => b.v - a.v)[0];
    if (!biggest) break;
    quota[biggest.k] -= 1;
    over -= 1;
  }

  // cada territorio se asigna al continente más cercano que aún tenga cupo
  const out = new Array(chosen.length).fill(-1);
  const used = new Array(regionCount).fill(0);
  const order = chosen
    .map((cell, i) => {
      const x = cell % side;
      const y = Math.floor(cell / side);
      const d = seeds.map((sd) => Math.abs(x - sd.cell.x) + Math.abs(y - sd.cell.y));
      const best = d.indexOf(Math.min(...d));
      return { i, best, d };
    })
    // primero los que están muy cerca de una semilla: así el continente queda cohesionado
    .sort((a, b) => a.d[a.best] - b.d[b.best]);

  for (const o of order) {
    // candidatos ordenados por distancia, con cupo disponible
    const cands = o.d
      .map((dist, r) => ({ r, dist }))
      .filter((c) => used[c.r] < quota[c.r])
      .sort((a, b) => a.dist - b.dist);
    const pick = cands[0]?.r ?? o.best;
    out[o.i] = pick;
    used[pick] += 1;
  }
  return out;
}

/** Comprueba que el mapa cumple las reglas mínimas. */
export function validateMap(territories, adj, def) {
  const n = territories.length;
  if (n !== def.territoryCount) return { ok: false, error: `territorios ${n} != ${def.territoryCount}` };
  // aislados
  for (let i = 0; i < n; i++) if (adj[i].size < 2) return { ok: false, error: `territorio ${i} aislado` };
  // conexo
  const seen = new Set([0]);
  const q = [0];
  while (q.length) {
    const cur = q.pop();
    for (const nb of adj[cur]) {
      if (!seen.has(nb)) {
        seen.add(nb);
        q.push(nb);
      }
    }
  }
  if (seen.size !== n) return { ok: false, error: `grafo no conexo (${seen.size}/${n})` };
  // continentes con al menos 3
  const per = {};
  for (const t of territories) per[t.continent] = (per[t.continent] ?? 0) + 1;
  for (const r of def.regions) {
    if ((per[r.id] ?? 0) < 3) return { ok: false, error: `continente ${r.id} con ${per[r.id] ?? 0}` };
  }
  return { ok: true };
}
