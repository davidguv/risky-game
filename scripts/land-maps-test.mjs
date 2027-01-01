/* Los mapas temáticos son CONTINENTES jugables: se generan, son conexos y se puede jugar una
   partida entera en cada uno con los bots. Esto es lo que fallaba: el bot solo conocía el mapa
   del mundo y en cualquier otro mapa no sabía ni empezar el turno. */
import { MAPS, MAP_NAMES, MAP_IDS } from '../src/maps.js';
import { generateThematicLand } from '../src/mapgen-land.js';
import { newState, applyAction, PHASE, reinforcementsFor } from '../src/rules.js';
import { activateMap, mapTerritoryIds } from '../src/board.js';
import { planReinforce, planTurn } from '../src/bot.js';

let fallos = 0;
const ok = (c, m) => { console.log(c ? '  OK  ' + m : 'FALLA  ' + m); if (!c) fallos++; };

for (const id of MAP_IDS) {
  const def0 = MAPS[id];
  if (!def0.generated) continue;
  const def = { ...def0, namesFrom: MAP_NAMES[id] ?? [] };

  // 1) determinismo: la misma semilla da el mismo mapa (necesario para el P2P)
  const a = generateThematicLand(def, 42);
  const b = generateThematicLand(def, 42);
  ok(!a.error && !b.error, `${id}: se genera`);
  if (a.error) continue;
  ok(
    JSON.stringify(a.tiles.map((t) => t.region)) === JSON.stringify(b.tiles.map((t) => t.region)),
    `${id}: misma semilla, mismo mapa`
  );

  // 2) tamaño exacto y todas las casillas con dueño
  ok(a.territories.length === def.territoryCount, `${id}: ${def.territoryCount} territorios`);
  ok(a.tiles.every((t) => t.type === 'water' || t.region >= 0), `${id}: ninguna casilla sin dueño`);

  // 3) grafo conexo y sin territorios aislados
  const n = a.territories.length;
  const vistos = new Set([0]);
  const cola = [0];
  while (cola.length) {
    const cur = cola.pop();
    for (const nb of a.adjacency[cur]) if (!vistos.has(nb)) { vistos.add(nb); cola.push(nb); }
  }
  ok(vistos.size === n, `${id}: grafo conexo (${vistos.size}/${n})`);
  ok(a.adjacency.every((arr) => arr.length >= 2), `${id}: ningún territorio aislado`);

  // 4) cada continente tiene al menos 3 territorios
  const porContinente = {};
  for (const t of a.territories) porContinente[t.continent] = (porContinente[t.continent] ?? 0) + 1;
  ok(Object.keys(porContinente).length === def.regions.length, `${id}: todos los continentes presentes`);
  ok(Object.values(porContinente).every((v) => v >= 3), `${id}: continentes con 3+ territorios`);

  // 5) la tierra es una masa compacta, no fichas sueltas: cada territorio es contiguo
  let contiguos = 0;
  for (const t of a.territories) {
    const set = new Set(t.cells);
    const v = new Set([t.cells[0]]);
    const q = [t.cells[0]];
    while (q.length) {
      const cur = q.pop();
      const x = cur % 64;
      const y = Math.floor(cur / 64);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= 64 || ny >= 64) continue;
        const k = ny * 64 + nx;
        if (set.has(k) && !v.has(k)) { v.add(k); q.push(k); }
      }
    }
    if (v.size === t.cells.length) contiguos++;
  }
  ok(contiguos === n, `${id}: los ${n} territorios son contiguos (${contiguos})`);

  // 6) partida completa jugable en ese mapa
  const pairs = [];
  a.territories.forEach((t, i) => { for (const j of a.adjacency[i]) pairs.push([t.id, a.territories[j].id]); });
  activateMap({
    id,
    regions: def.regions,
    territories: a.territories.map((t) => ({ id: t.id, name: t.name, continent: t.continent })),
    adjacency: pairs,
  });
  let terminadas = 0;
  let errores = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const s = newState('t');
    s.players = [{ id: 'a', name: 'A', hand: [] }, { id: 'b', name: 'B', hand: [] }, { id: 'c', name: 'C', hand: [] }];
    mapTerritoryIds().forEach((tid, i) => { s.territories[tid] = { owner: ['a', 'b', 'c'][i % 3], troops: 1 }; });
    s.phase = PHASE.DRAFT;
    s.turn = 0;
    s.pending = reinforcementsFor(s, 'a');
    let t = 0;
    while (s.phase !== PHASE.DONE && t < 400) {
      const me = s.players[s.turn]?.id;
      if (!me) break;
      for (const act of planReinforce(s, me, 'normal')) { if (applyAction(s, act)?.error) errores++; }
      for (const act of planTurn(s, me, 'normal')) { if (applyAction(s, act)?.error) errores++; }
      applyAction(s, { type: 'endTurn' });
      t++;
    }
    if (s.phase === PHASE.DONE) terminadas++;
  }
  ok(terminadas === 4, `${id}: 4/4 partidas completas (${terminadas})`);
  ok(errores === 0, `${id}: sin acciones rechazadas (${errores})`);
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nMAPAS CONTINENTALES OK');
process.exit(fallos ? 1 : 0);
