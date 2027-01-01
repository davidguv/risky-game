/* Genera src/world-map.js a partir de un TopoJSON Natural Earth (world-atlas).
   Uso:  node tools/build-map.mjs
   Los datos son de dominio público (Natural Earth). */
import fs from 'node:fs';
import vm from 'node:vm';

const W = 1000, H = 500;
const SRC = process.env.MAP_SRC || '/tmp/geo/land-110m.json';
const OUT = new URL('../src/world-map.js', import.meta.url);

const sandbox = {};
const topo = vm.runInNewContext(`(${fs.readFileSync(SRC, 'utf8')})`, sandbox);
const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;

// arcos absolutos
const arcs = topo.arcs.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => {
    x += dx; y += dy;
    return [x * sx + tx, y * sy + ty];
  });
});

function ringPoints(ring) {
  const out = [];
  for (const ai of ring) {
    const a = arcs[ai < 0 ? ~ai : ai];
    const seq = ai < 0 ? a.slice().reverse() : a;
    out.push(...seq);
  }
  return out;
}

const proj = ([lon, lat]) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];

const d = [];
const emitPoly = (poly) => {
  const pts = [];
  for (const ring of poly) pts.push(...ringPoints(ring));
  if (pts.length < 3) return;
  let prev = null;
  const cmds = [];
  for (const ll of pts) {
    const [px, py] = proj(ll);
    if (prev && Math.abs(prev[0] - px) < 0.7 && Math.abs(prev[1] - py) < 0.7) continue;
    prev = [px, py];
    cmds.push((cmds.length ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1));
  }
  if (cmds.length > 2) d.push(cmds.join('') + 'Z');
};

for (const g of topo.objects.land.geometries) {
  if (g.type === 'Polygon') emitPoly(g.arcs);
  else if (g.type === 'MultiPolygon') for (const poly of g.arcs) emitPoly(poly);
}

const LAND = d.join('');

const TERR = {
  alaska: [-152, 63], 'territorios-del-noroeste': [-122, 61], alberta: [-113, 53], ontario: [-85, 50],
  quebec: [-70, 53], groenlandia: [-42, 72], 'estados-unidos-occidentales': [-112, 38],
  'estados-unidos-orientales': [-83, 36], 'america-central': [-92, 17],
  venezuela: [-65, 7], peru: [-75, -8], brasil: [-51, -11], argentina: [-65, -33],
  islandia: [-19, 65], 'gran-bretana': [-2, 54], escandinavia: [16, 62], 'europa-del-norte': [12, 50],
  'europa-occidental': [3, 46], 'europa-meridional': [14, 41], ucrania: [33, 50],
  'africa-del-norte': [8, 30], egipto: [30, 26], 'africa-oriental': [38, 2], congo: [20, -5],
  'africa-del-sur': [24, -25], madagascar: [47, -19],
  'medio-oriente': [44, 30], afganistan: [66, 34], india: [78, 22], siam: [101, 15], china: [104, 34],
  mongolia: [103, 46], ural: [60, 58], siberia: [88, 62], yakutsk: [130, 66], irkutsk: [108, 56],
  kamchatka: [160, 60], japon: [138, 37],
  indonesia: [112, -2], 'nueva-guinea': [143, -6], 'australia-occidental': [122, -25], 'australia-oriental': [148, -28],
};

const TERR_POS = {};
for (const [k, ll] of Object.entries(TERR)) {
  const [x, y] = proj(ll);
  TERR_POS[k] = [+x.toFixed(1), +y.toFixed(1)];
}

const file = `/* Mapa del mundo — generado por tools/build-map.mjs.
   Fuente: Natural Earth 110m (world-atlas), dominio público.
   Proyección equirectangular ${W}x${H}. No editar a mano. */
export const MAP_W = ${W};
export const MAP_H = ${H};
export const LAND = ${JSON.stringify(LAND)};
export const TERR_POS = ${JSON.stringify(TERR_POS, null, 2)};
`;
fs.writeFileSync(OUT, file);
console.log('world-map.js:', LAND.length, 'bytes de silueta,', Object.keys(TERR_POS).length, 'territorios');
