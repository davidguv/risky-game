/* Valida el generador de mapas temáticos: muchos mapas, todas las invariantes. */
import { MAPS, MAP_NAMES } from '../src/maps.js';
import { generateThematicMap } from '../src/mapgen-thematic.js';

let fails = 0;
const ok = (c, m) => { console.log(c ? '  OK  ' + m : 'FALLA  ' + m); if (!c) fails++; };

for (const id of ['galaxy', 'middle', 'asturias']) {
  const def = { ...MAPS[id], namesFrom: MAP_NAMES[id] };
  let valid = 0;
  let minDeg = 99, maxDeg = 0;
  const regionCounts = new Set();
  for (let s = 1; s <= 40; s++) {
    const m = generateThematicMap(def, s * 31);
    if (m.error) continue;
    valid += 1;
    const degs = m.adjacency.map((a) => a.length);
    minDeg = Math.min(minDeg, ...degs);
    maxDeg = Math.max(maxDeg, ...degs);
    regionCounts.add(Object.keys(m.territories.reduce((acc, t) => ((acc[t.continent] = 1), acc), {})).length);
  }
  console.log(`\n${def.name} (${def.territoryCount} territorios, ${def.regions.length} continentes)`);
  ok(valid === 40, `40/40 mapas válidos (${valid})`);
  ok(minDeg >= 2, `ningún territorio aislado (grado mínimo ${minDeg})`);
  ok(maxDeg <= 14, `grado máximo razonable (${maxDeg})`);
  ok(regionCounts.size === 1 && [...regionCounts][0] === def.regions.length, `todos los continentes presentes (${[...regionCounts]})`);
}

// determinismo: misma semilla → mismo mapa
const a = generateThematicMap({ ...MAPS.asturias, namesFrom: MAP_NAMES.asturias }, 777);
const b = generateThematicMap({ ...MAPS.asturias, namesFrom: MAP_NAMES.asturias }, 777);
ok(JSON.stringify(a.territories) === JSON.stringify(b.territories), 'misma semilla da el mismo mapa (P2P)');

console.log(fails ? `\n${fails} FALLOS` : '\nGENERADOR DE MAPAS OK');
process.exit(fails ? 1 : 0);
