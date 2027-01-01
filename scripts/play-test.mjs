/* Prueba de juego REAL: todo con clics sobre el canvas, como un humano.
   Comprueba selección, apertura de combate, tirada de dados, conquista y cierre de ventanas. */
import { chromium } from 'playwright-core';

const URL = process.env.URL || 'http://127.0.0.1:8097/';
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage({ viewport: { width: 390, height: 760 } });
const errs = [];
p.on('pageerror', (e) => errs.push('ERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200)));

let fails = 0;
const ok = (cond, msg) => {
  console.log(cond ? `  OK  ${msg}` : `FALLA  ${msg}`);
  if (!cond) fails++;
};

await p.goto(URL, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);

// --- portada: jugar solo, 1 rival, empezar
await p.fill('#scene-root .card input.input', 'David');
await p.click('#scene-root .card .btn.good.big');
await p.waitForTimeout(700);
const sheetBtns = await p.locator('#scene-root .sheet .btn').count();
console.log('botones en la hoja:', sheetBtns, await p.evaluate(() => document.querySelector('#scene-root .sheet')?.innerText.slice(0, 120)));
// elige 1 rival y nivel normal por texto (el ✕ es otro botón más de la hoja)
await p.locator('#scene-root .sheet button', { hasText: /^1$/ }).first().click();
await p.locator('#scene-root .sheet button', { hasText: /^Normal$/ }).first().click();
await p.locator('#scene-root .sheet .btn.primary.big').click();
await p.waitForTimeout(2600);
ok(await p.evaluate(() => window.__risky.state.phase !== 'lobby'), 'la partida arranca');

// --- coloca refuerzos tocando el mapa (una vez por tropa pendiente)
const box = await p.locator('#map-root canvas').boundingBox();
const pointOf = (id) =>
  p.evaluate((tid) => {
    const bd = window.__risky.board;
    const t = bd.territories.find((x) => x.id === tid);
    const cell = t.cells[Math.floor(t.cells.length / 2)];
    const gx = cell % 30;
    const gy = Math.floor(cell / 30);
    const z = bd.cam.zoom;
    return { x: (gx - gy) * 46 * z + bd.cam.x, y: (gx + gy) * 23 * z + bd.cam.y };
  }, id);

const myTerritory = () =>
  p.evaluate(() => {
    const a = window.__risky;
    return Object.keys(a.state.territories).find((k) => a.state.territories[k].owner === a.myId);
  });

let first = await myTerritory();
let pt = await pointOf(first);
const before = await p.evaluate(() => window.__risky.state.pending);
await p.mouse.click(box.x + pt.x, box.y + pt.y);
await p.waitForTimeout(400);
const after = await p.evaluate(() => window.__risky.state.pending);
ok(after < before || after === 0, `tocar el mapa coloca refuerzos (${before} → ${after})`);

// --- agota los refuerzos por código (rápido) y pasa a fase de ataque
await p.evaluate(() => {
  const a = window.__risky;
  let g = 0;
  while (a.state.pending > 0 && g++ < 40) {
    const own = Object.keys(a.state.territories).find((k) => a.state.territories[k].owner === a.myId);
    a.act({ type: 'reinforce', territories: [own], armies: 1 });
  }
});
await p.waitForTimeout(500);
ok((await p.evaluate(() => window.__risky.state.phase)) === 'attack', 'pasa a fase de ataque');
ok(await p.evaluate(() => window.__risky.myTurn), 'el turno sigue siendo mío');

// --- busca un territorio propio con vecino enemigo y simula el ataque con clics
const duel = await p.evaluate(() => {
  const a = window.__risky;
  // usa el grafo del Risk (el de las reglas), no la adyacencia del dibujo
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    const enem = a.legalTargetsFor(id);
    if (enem.length) return { from: id, to: enem[0] };
  }
  return null;
});
ok(!!duel, 'hay un territorio atacable');

if (duel) {
  const pf = await pointOf(duel.from);
  const pt2 = await pointOf(duel.to);
  await p.mouse.click(box.x + pf.x, box.y + pf.y);
  await p.waitForTimeout(350);
  ok((await p.evaluate(() => window.__risky.selected)) === duel.from, 'el primer toque selecciona mi territorio (marco visible)');
  const cursor = await p.evaluate(() => {
    const bd = window.__risky.board;
    const g = bd.cursor;
    // bounds del cursor: si hay marco pintado, tiene área no nula
    const b = g.getLocalBounds();
    return { w: Math.round(b.width), h: Math.round(b.height), targets: bd.targets ? bd.targets.getLocalBounds().width > 0 : false };
  });
  ok(cursor.w > 0 && cursor.h > 0, `el marco de selección se pinta (${cursor.w}×${cursor.h})`);
  ok(cursor.targets, 'se resaltan los territorios atacables');

  await p.mouse.click(box.x + pt2.x, box.y + pt2.y);
  await p.waitForTimeout(600);
  const atkButtons = await p.evaluate(() => [...document.querySelectorAll('#scene-root button')].map((x) => x.textContent.trim()));
  ok(atkButtons.some((t) => /Lanzar dados/i.test(t)), 'se abre la ventana de combate');

  const before = await p.evaluate((d) => ({ a: window.__risky.state.territories[d.from].troops, b: window.__risky.state.territories[d.to].troops }), duel);
  await p.locator('#scene-root .card .btn.primary.big').first().click();
  await p.waitForTimeout(1200);
  const after = await p.evaluate((d) => ({ a: window.__risky.state.territories[d.from].troops, b: window.__risky.state.territories[d.to].troops, owner: window.__risky.state.territories[d.to].owner }), duel);
  const lost = before.a - after.a + (before.b - after.b);
  ok(lost >= 1, `una tirada real causa bajas (atacante ${before.a}→${after.a}, defensor ${before.b}→${after.b})`);
  // si conquistamos, o se pide ocupar (ventana) o el territorio cambia de dueño
  if (after.b === 0) {
    const spoil = await p.evaluate(() => [...document.querySelectorAll('#scene-root button')].map((x) => x.textContent.trim()));
    ok(spoil.some((t) => /Ocupar/i.test(t)), 'al conquistar se ofrece ocupar el territorio');
  }

  // cerrar la ventana con el ✕ global
  const closeBtn = p.locator('#global-close');
  ok(await closeBtn.isVisible(), 'hay botón ✕ visible con la ventana abierta');
  await closeBtn.click();
  await p.waitForTimeout(400);
  ok((await p.evaluate(() => document.querySelectorAll('#scene-root > *').length)) === 0, 'el ✕ cierra la ventana');
}

// --- las hojas de menú también se cierran con ✕
await p.click('#hud .icon-disc');
await p.waitForTimeout(500);
ok((await p.locator('#global-close').isVisible()), 'el menú abre con ✕ disponible');
await p.locator('#global-close').click();
await p.waitForTimeout(300);
ok((await p.evaluate(() => document.querySelectorAll('#scene-root > *').length)) === 0, 'el menú se cierra');

await p.screenshot({ path: '/tmp/play-final.png' });
console.log(errs.length ? 'ERRORES JS: ' + errs.slice(0, 4).join(' | ') : 'sin errores JS');
console.log(fails === 0 ? 'TODO OK' : `${fails} FALLOS`);
await b.close();
process.exit(fails ? 1 : 0);
