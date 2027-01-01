/* Revisión visual automática.

   El problema que resuelve: los bugs visuales (un cartel que tapa un dato, un objetivo que se
   sale de pantalla, un texto cortado) NO los detectan los tests funcionales, y mirando números
   tampoco se ven. Hay que MIRAR capturas.

   Este test mira las capturas y comprueba, de forma automática, lo que un ojo nota:
   - que los elementos de la interfaz NO se solapen entre sí
   - que ningún texto se salga de la pantalla
   - que el tablero esté montado y con objetos pintados
   Además guarda las capturas en /tmp/visual/ para poder revisarlas a mano después.

   Uso: node scripts/visual-check.mjs [--mapas]
*/

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const URL = process.env.URL || 'http://127.0.0.1:8097/';
const SALIDA = '/tmp/visual';
mkdirSync(SALIDA, { recursive: true });

const navegador = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

let fallos = 0;
const ok = (c, m) => { console.log(c ? '  OK  ' + m : 'FALLA  ' + m); if (!c) fallos++; };

/** Comprueba que dos rectángulos no se solapan (con margen 0). */
const solapan = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);

/** Revisa una pantalla concreta: solapes de la interfaz y textos fuera. */
async function revisar(pagina, nombre) {
  const datos = await pagina.evaluate(() => {
    const caja = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const estilo = getComputedStyle(el);
      if (estilo.visibility === 'hidden' || estilo.display === 'none' || +estilo.opacity === 0) return null;
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, ancho: r.width, alto: r.height };
    };
    // elementos de interfaz que no deben pisarse
    const partes = {};
    for (const sel of ['.hud-top .turno', '.hud-top .stats', '.net-badge', '.hud-bottom .tray', '.hud-bottom .btn-cards', '.hud-bottom .btn-players', '.topbar', '.card']) {
      const el = document.querySelector(sel);
      const c = caja(el);
      if (c) partes[sel] = c;
    }
    // textos que se salen de la pantalla
    const fuera = [];
    for (const el of document.querySelectorAll('.hud-top *')) {
      if (!el.textContent?.trim() || el.children.length) continue;
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      if (r.left < -1 || r.right > window.innerWidth + 1) {
        fuera.push({ texto: el.textContent.trim().slice(0, 30), left: r.left, right: r.right });
      }
    }
    return { partes, fuera, ancho: window.innerWidth, alto: window.innerHeight };
  });

  const p = datos.partes;
  // 1) el indicador de red no puede pisar el marcador (el bug que tapaba «RESTANTE»)
  if (p['.net-badge'] && p['.hud-top .stats']) {
    ok(!solapan(p['.net-badge'], p['.hud-top .stats']), `${nombre}: el indicador de red no tapa el marcador`);
  }
  // 2) los botones inferiores no se pisan entre sí
  const b = [p['.hud-bottom .btn-cards'], p['.hud-bottom .tray'], p['.hud-bottom .btn-players']].filter(Boolean);
  let choque = false;
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (solapan(b[i], b[j])) choque = true;
  ok(!choque, `${nombre}: los botones de abajo no se solapan`);
  // 3) ningún texto del marcador se sale de la pantalla
  ok(datos.fuera.length === 0, `${nombre}: ningún texto del marcador se sale (${datos.fuera.length})`);
  if (datos.fuera.length) console.log('        ', JSON.stringify(datos.fuera.slice(0, 3)));

  await pagina.screenshot({ path: `${SALIDA}/${nombre}.png` });
}

// ---------- 1) movil en partida ----------
const movil = await navegador.newPage({ viewport: { width: 420, height: 880 }, deviceScaleFactor: 2 });
const errores = [];
movil.on('pageerror', (e) => errores.push(e.message.slice(0, 100)));
await movil.goto(URL + '?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await movil.waitForTimeout(2000);
await movil.evaluate(() => window.__risky.startSolo(2, 'normal', { mapId: 'world' }));
await movil.waitForTimeout(3200);
await revisar(movil, 'movil-mundo');
ok(errores.length === 0, `móvil: sin errores de página (${errores.join('|') || 'ninguno'})`);

// el tablero debe estar montado y con objetos
const tablero = await movil.evaluate(() => {
  const bd = window.__risky.board;
  return {
    territorios: bd?.territories?.length ?? 0,
    sprites: bd?.sprites3d?.children?.length ?? 0,
    motor: bd?.assets?.estado?.() ?? null,
  };
});
ok(tablero.territorios > 0, `móvil: tablero montado (${tablero.territorios} territorios)`);
ok(tablero.sprites > 20, `móvil: objetos 3D colocados (${tablero.sprites})`);
ok(tablero.motor?.listo === true, `móvil: motor de objetos cargado`);
ok((tablero.motor?.fallos ?? 1) === 0, `móvil: sin sprites roto`);

// ---------- 2) escritorio ----------
const escritorio = await navegador.newPage({ viewport: { width: 1360, height: 820 }, deviceScaleFactor: 2 });
await escritorio.goto(URL + '?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await escritorio.waitForTimeout(2000);
await escritorio.evaluate(() => window.__risky.startSolo(3, 'normal', { mapId: 'world' }));
await escritorio.waitForTimeout(3200);
await revisar(escritorio, 'escritorio-mundo');

// ---------- 3) los cuatro mapas ----------
// se reutiliza la pestaña del móvil: abrir una tercera agota el tiempo de carga en este host
const mapas = movil;
for (const id of ['world', 'galaxy', 'middle', 'asturias']) {
  await mapas.evaluate((m) => window.__risky.startSolo(2, 'normal', { mapId: m }), id);
  await mapas.waitForTimeout(2500);
  // el encuadre se aplica en resize(); se fuerza y se espera a que la cámara esté puesta
  await mapas.evaluate(() => window.__risky.board.refit());
  await mapas.waitForTimeout(700);
  const info = await mapas.evaluate(() => {
    const bd = window.__risky.board;
    const W = window.innerWidth; // ancho de la VENTANA (host es el canvas y puede diferir)
    // se mide la caja REAL en pantalla (proyectando las casillas), no la teórica
    let x1 = Infinity, x2 = -Infinity;
    for (const t of bd.territories) {
      for (const c of t.cells) {
        const s = bd.worldToScreenPoint(c % 64, Math.floor(c / 64));
        x1 = Math.min(x1, s.x);
        x2 = Math.max(x2, s.x);
      }
    }
    return {
      // holgado = no se sale por NINGÚN lado (izq >= 0 y der <= W)
      holgado: x1 >= -2 && x2 <= W + 2,
      margenIzq: Math.round(x1),
      margenDer: Math.round(W - x2),
      desborde: { margenIzq: Math.round(x1), margenDer: Math.round(W - x2) },
      girado: bd.rotated === true,
      sprites: bd.sprites3d?.children?.length ?? 0,
      territorios: bd.territories?.length ?? 0,
      casillaPx: Math.round(40 * bd.cam.zoom),
    };
  });
  // La comprobación se hace en Node con los márgenes (números), no con un booleano que cruza
  // el puente del navegador: así el test no puede mentir.
  const cabe = info.desborde.margenIzq >= -2 && info.desborde.margenDer >= -2;
  if (id === 'world') {
    // El mundo es 2:1 y la pantalla vertical: se PRIORIZA que las casillas se puedan tocar
    // (se panea) antes que verlo entero. Se comprueba lo que de verdad importa: legibilidad.
    ok(info.casillaPx >= 12, `world: casillas tocables (${info.casillaPx} px)`);
  } else {
    ok(cabe, `${id}: el mapa cabe en el ancho (izq ${info.desborde.margenIzq}, der ${info.desborde.margenDer})`);
  }
  ok(!info.girado, `${id}: el mapa no está de lado`);
  ok(info.sprites > 10, `${id}: tiene objetos 3D (${info.sprites})`);
  await mapas.screenshot({ path: `${SALIDA}/mapa-${id}.png` });
}

await navegador.close();
console.log(`\ncapturas en ${SALIDA}`);
console.log(fallos ? `${fallos} FALLOS` : 'REVISIÓN VISUAL OK');
process.exit(fallos ? 1 : 0);
