/* Constructor de sprites: convierte los modelos 3D (CC0) en hojas de sprites isométricas
   que el juego puede pintar igual que el resto del tablero.

   Por qué pre-renderizar y no 3D en vivo:
   - El juego es 2D (PixiJS) y ya tiene un estilo isométrico dibujado a mano; meter un canvas
     WebGL aparte rompería la estética y el rendimiento en móvil.
   - Pre-renderizar da sprites coherentes (misma luz, misma cámara) con coste cero en partida.

   Uso:  node scripts/build-assets.mjs [--force] [--solo=tree-1,soldier]
   Salida: assets/atlas.png + assets/atlas.json  (una hoja por tipo, con metadatos) */

import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOG } from '../tools/assets/catalog.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(RAIZ, 'assets-src');
const OUT = join(RAIZ, 'assets');
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.188.0';

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const SOLO = (args.find((a) => a.startsWith('--solo=')) ?? '').replace('--solo=', '');
const filtro = SOLO ? new Set(SOLO.split(',')) : null;

const TAM = 96;          // lado del sprite en píxeles
const ORIENTACIONES = 8; // 8 giros del objeto (para que no se vea repetido)
const CACHE = join(OUT, 'cache.json');

mkdirSync(OUT, { recursive: true });

const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};

/** Página con importmap para que el navegador resuelva 'three' y 'three/addons'. */
function htmlPuente() {
  return `<!doctype html><html><head><meta charset="utf-8">
<script type="importmap">
{"imports":{"three":"${CDN}/build/three.module.js","three/addons/":"${CDN}/examples/jsm/"}}
</script></head><body style="margin:0"><script type="module">
import * as R from '/tools/assets/render-page.js';
window.R = R;
window.listo = true;
</script></body></html>`;
}

const navegador = await chromium.launch({
  executablePath: process.env.CHROME,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--renderer-process-limit=1',
  ],
});

const pagina = await navegador.newPage({ viewport: { width: 200, height: 200 } });
pagina.on('console', (m) => {
  if (m.type() === 'error') console.log('  [navegador]', m.text().slice(0, 160));
});

// Se sirve la página puente desde el mismo origen que el servidor local del proyecto.
writeFileSync(join(RAIZ, '_render.html'), htmlPuente());

const resultado = {};
let errores = 0;

for (const obj of CATALOG) {
  if (filtro && !filtro.has(obj.id)) continue;
  const rutaSrc = join(SRC, obj.src);
  if (!existsSync(rutaSrc)) {
    console.log(`  --  ${obj.id}: falta ${obj.src}`);
    continue;
  }
  // caché por mtime: no se re-renderiza lo que no ha cambiado
  const stat = readFileSync(rutaSrc).length;
  const clave = `${obj.id}:${stat}:${TAM}`;
  if (!FORCE && cache[clave]) {
    resultado[obj.id] = cache[clave];
    console.log(`  OK  ${obj.id} (caché)`);
    continue;
  }

  await pagina.goto(`http://127.0.0.1:8097/_render.html`, { waitUntil: 'domcontentloaded' });
  await pagina.waitForFunction(() => window.listo === true, { timeout: 20000 });
  await pagina.evaluate((t) => window.R.init({ size: t }), TAM);

  // el glb se pasa como blob para no depender de rutas del servidor
  const b64 = readFileSync(rutaSrc).toString('base64');
  const info = await pagina.evaluate(async (datos) => {
    const bin = Uint8Array.from(atob(datos), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bin], { type: 'model/gltf-binary' }));
    return window.R.cargar(url);
  }, b64);

  const medidas = await pagina.evaluate((e) => window.R.encajar(e), obj.escala ?? 1);

  const sprites = {};
  if (obj.tipo === 'unit') {
    // unidades: una tira por acción, en 8 orientaciones
    for (const [accion, clip] of Object.entries(obj.acciones ?? {})) {
      const n = obj.fotogramas?.[accion] ?? 4;
      const tira = [];
      for (let f = 0; f < n; f++) {
        const png = await pagina.evaluate(
          ([c, t]) => {
            window.R.pose(c, t);
            return window.R.capturar();
          },
          [clip, n === 1 ? 0 : f / (n - 1)]
        );
        tira.push(png);
      }
      sprites[accion] = tira;
    }
  } else {
    // decorado: 8 orientaciones del mismo objeto (giro sobre su eje Y)
    const giros = [];
    for (let g = 0; g < ORIENTACIONES; g++) {
      const png = await pagina.evaluate((ang) => {
        window.R.girar(ang);
        return window.R.capturar();
      }, (g / ORIENTACIONES) * Math.PI * 2);
      giros.push(png);
    }
    sprites.base = giros;
  }

  resultado[obj.id] = { id: obj.id, tipo: obj.tipo, medidas, animaciones: info.animaciones, sprites };
  cache[clave] = resultado[obj.id];
  console.log(`  OK  ${obj.id} (${Object.keys(sprites).length} tiras, alto ${medidas.alto})`);
}

writeFileSync(CACHE, JSON.stringify(cache));

/* --- empaquetado: una sola imagen por objeto y acción, y un JSON de metadatos --- */
const meta = { generado: new Date().toISOString(), tam: TAM, objetos: {} };
const paginas = [];

for (const [id, info] of Object.entries(resultado)) {
  const entrada = { tipo: info.tipo, alto: info.medidas?.alto, acciones: {} };
  for (const [accion, tira] of Object.entries(info.sprites)) {
    const columnas = tira.length;
    const filas = 1;
    entrada.acciones[accion] = { columnas, filas, ancho: TAM, alto: TAM };
    paginas.push({ id, accion, tira, columnas, filas });
  }
  meta.objetos[id] = entrada;
}

// composición en el navegador (evita dependencias de imagen en Node)
if (paginas.length) {
  await pagina.goto(`http://127.0.0.1:8097/_render.html`, { waitUntil: 'domcontentloaded' });
  await pagina.waitForFunction(() => window.listo === true, { timeout: 20000 });
  const composicion = await pagina.evaluate(async (lista) => {
    const salida = {};
    for (const p of lista) {
      const cv = document.createElement('canvas');
      cv.width = p.columnas * 96;
      cv.height = p.filas * 96;
      const ctx = cv.getContext('2d');
      for (let i = 0; i < p.tira.length; i++) {
        const img = new Image();
        img.src = p.tira[i];
        await img.decode();
        ctx.drawImage(img, i * 96, 0);
      }
      salida[p.id + '.' + p.accion] = cv.toDataURL('image/png');
    }
    return salida;
  }, paginas);

  for (const [clave, dataUrl] of Object.entries(composicion)) {
    const [id, accion] = clave.split('.');
    const nombre = `assets/${id}.${accion}.png`;
    writeFileSync(join(RAIZ, nombre), Buffer.from(dataUrl.split(',')[1], 'base64'));
    meta.objetos[id].acciones[accion].imagen = nombre;
  }
}

writeFileSync(join(OUT, 'atlas.json'), JSON.stringify(meta, null, 1));
await navegador.close();

console.log(`\n${Object.keys(resultado).length} objetos · ${paginas.length} tiras · assets/atlas.json`);
if (errores) process.exit(1);
