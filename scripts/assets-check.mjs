/* Comprueba que los sprites del atlas son SANOS mirando sus COLORES.

   Por qué existe: un modelo (.glb) puede traer una textura inútil. El caso real que pasó: el
   atlas de `Bush_Common.glb` eran MANCHAS ROJAS por dentro, así que el arbusto se pintaba
   rojo-negro roto y en el mapa parecía una mancha. Ni el test de "el .glb es válido" ni el de
   "la textura está incrustada" lo detectaban: el fichero estaba perfecto, su contenido no.

   Lo que sí lo detecta es MIRAR LOS PÍXELES del sprite resultante:
   - vegetación: el verde debe dominar sobre el rojo
   - ningún sprite debe salir de un color plano saturado (modelo sin textura)

   Uso: node scripts/assets-check.mjs
*/

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { CATALOG } from '../tools/assets/catalog.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const meta = JSON.parse(readFileSync(join(RAIZ, 'assets/atlas.json'), 'utf8'));

let fallos = 0;
const ok = (c, m) => { console.log(c ? '  OK  ' + m : 'FALLA  ' + m); if (!c) fallos++; };

// objetos cuya vegetación debe ser VERDE (si salen rojos, la textura está mal)
const DEBE_SER_VERDE = new Set(['tree-1', 'tree-2', 'tree-3', 'tree-4', 'bush', 'fern', 'grass', 'pine-1', 'pine-2']);

/** Saca el color medio de cada sprite en el navegador (decodificar PNG a mano en Node no
 *  merece la pena: el navegador ya tiene el decodificador y lo hace en milisegundos). */
async function medirColores() {
  const navegador = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  const pagina = await navegador.newPage();
  await pagina.setContent('<html></html>');

  const ficheros = new Map();
  for (const entrada of Object.values(meta.objetos)) {
    for (const info of Object.values(entrada.acciones)) {
      const url = 'data:image/png;base64,' + readFileSync(join(RAIZ, info.imagen)).toString('base64');
      ficheros.set(info.imagen, url);
    }
  }
  const colores = await pagina.evaluate(async (lista) => {
    const out = {};
    for (const [nombre, url] of lista) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = img.width;
      cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, img.width, img.height).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 40) continue; // transparente
        r += d[i]; g += d[i + 1]; b += d[i + 2]; n += 1;
      }
      out[nombre] = n ? { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n), px: n } : { px: 0 };
    }
    return out;
  }, [...ficheros.entries()]);

  await navegador.close();
  return colores;
}

const colores = await medirColores();

// ---- 1) todos los objetos del catálogo tienen su imagen y no está vacía ----
for (const obj of CATALOG) {
  const entrada = meta.objetos?.[obj.id];
  ok(!!entrada, `${obj.id}: está en el atlas`);
  if (!entrada) continue;
  for (const [accion, info] of Object.entries(entrada.acciones)) {
    const c = colores[info.imagen];
    ok(!!c && c.px > 200, `${obj.id}.${accion}: el sprite tiene dibujo (${c?.px ?? 0} px)`);
  }
}

// ---- 2) la vegetación es VERDE ----
for (const obj of CATALOG) {
  if (!DEBE_SER_VERDE.has(obj.id)) continue;
  const entrada = meta.objetos[obj.id];
  const info = entrada.acciones.base;
  const c = colores[info.imagen];
  if (!c || !c.px) continue;
  // Un árbol sano con tronco marrón grande promedia casi neutro (tree-4: r60 g59), así que el
  // umbral no puede ser "verde > rojo". Lo que distingue un sprite ROTO es que el rojo domine
  // claramente porque la copa entera salió mal.
  const verde = c.g >= c.r * 0.9;
  ok(verde, `${obj.id}: vegetación verde (r${c.r} g${c.g} b${c.b})`);
}

// ---- 3) ningún sprite es un color plano saturado (modelo sin textura) ----
for (const [imagen, c] of Object.entries(colores)) {
  if (!c.px) continue;
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);
  const planoYSaturado = max - min > 90 && max < 120;
  ok(!planoYSaturado, `${imagen}: no es un color plano roto (r${c.r} g${c.g} b${c.b})`);
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nSPRITES SANOS');
process.exit(fallos ? 1 : 0);
