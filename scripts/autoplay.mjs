/* Juega una partida de verdad: SOLO clics sobre el canvas y botones.
   No llama a act(): si el juego no responde a un toque, esto lo detecta.
   Captura una imagen por turno y anota cada fricción encontrada. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const URL = process.env.URL || 'http://127.0.0.1:8097/';
const TURNS = Number(process.env.TURNS || 8);
const OUT = '/tmp/play';
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage({ viewport: { width: 400, height: 820 }, deviceScaleFactor: 2 });

const problems = [];
const note = (msg) => {
  problems.push(msg);
  console.log('  ⚠ ' + msg);
};
p.on('pageerror', (e) => note('JS: ' + e.message.slice(0, 120)));
p.on('console', (m) => {
  const t = m.text();
  if (m.type() === 'error' && !t.includes('WebGL')) note('console: ' + t.slice(0, 120));
  if (t.includes('rechazada')) note('reducer: ' + t.slice(0, 120));
});

const wait = (ms) => p.waitForTimeout(ms);
const state = () => p.evaluate(() => {
  const a = window.__risky;
  return {
    phase: a.state.phase,
    turn: a.state.players[a.state.turn]?.name,
    mine: a.state.players[a.state.turn]?.id === a.myId,
    pending: a.state.pending,
    owned: Object.values(a.state.territories).filter((t) => t.owner === a.myId).length,
    round: a.state.round,
    selected: a.selected,
    overlays: document.querySelectorAll('#scene-root > *').length,
  };
});

/** Punto en pantalla del centro de un territorio (usa la misma proyección que el render). */
const pointOf = (id) => p.evaluate((tid) => {
  const bd = window.__risky.board;
  const t = bd.territories.find((x) => x.id === tid);
  if (!t) return null;
  // centro real de la zona en coordenadas del mundo Pixi (sin reimplementar la proyección)
  const cell = t.cells[Math.floor(t.cells.length / 2)];
  const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
  const gx = cell % GRID;
  const gy = Math.floor(cell / GRID);
  const p = bd.screenOf ? bd.screenOf(gx, gy) : null;
  if (p) return { x: p.x * bd.cam.zoom + bd.cam.x, y: p.y * bd.cam.zoom + bd.cam.y };
  // respaldo: usar el centro de la zona calculado por el propio tablero
  const c = bd.centerOf(bd.territories.findIndex((x) => x.id === tid));
  return { x: c.x * bd.cam.zoom + bd.cam.x, y: c.y * bd.cam.zoom + bd.cam.y };
}, id);

const canvasBox = await p.locator('#map-root canvas').boundingBox().catch(() => null);
let box = canvasBox;

const tapTerritory = async (id) => {
  const pt = await pointOf(id);
  if (!pt) return false;
  // clic real sobre el canvas; si el punto cae fuera de la vista, centra antes el territorio
  const inside = pt.x > 6 && pt.y > 70 && pt.x < box.width - 6 && pt.y < box.height - 130;
  if (!inside) {
    await p.evaluate((tid) => {
      const bd = window.__risky.board;
      const r = bd.territories.findIndex((t) => t.id === tid);
      const c = bd.centerOf(r);
      bd.cam.x = bd.host.clientWidth / 2 - c.x * bd.cam.zoom;
      bd.cam.y = bd.host.clientHeight / 2 - c.y * bd.cam.zoom;
      bd.tick();
    }, id);
    await wait(200);
  }
  const p2 = (await pointOf(id)) ?? pt;
  await p.mouse.click(box.x + p2.x, box.y + p2.y);
  await wait(340);
  return true;
};

const hasChoice = async () => (await p.locator('#hud .choice-bar').count()) > 0;

const closeAny = async () => {
  const n = (await state()).overlays;
  if (!n) return;
  const btn = p.locator('#global-close').first();
  if (await btn.isVisible()) await btn.click();
  else await p.keyboard.press('Escape');
  await wait(280);
  if ((await state()).overlays) note('no se pudo cerrar la ventana');
};

/* ---------------- arranque: portada → solitario 2 rivales ---------------- */
await p.goto(URL, { waitUntil: 'domcontentloaded' });
await wait(2400);
await p.fill('#scene-root .card input.input', 'David');
await p.click('#scene-root .card .btn.good.big');
await wait(650);
await p.locator('#scene-root .sheet button', { hasText: /^2$/ }).first().click();
await p.locator('#scene-root .sheet .btn.primary.big').click();
await wait(2600);
box = await p.locator('#map-root canvas').boundingBox();

let s = await state();
console.log('inicio:', JSON.stringify(s));
if (!s.mine) note('no empiezo yo la partida');
if (s.phase !== 'draft') note('no arranca en fase de reparto');

/* ---------------- bucle de turnos, todo con clics ---------------- */
for (let turn = 1; turn <= TURNS; turn++) {
  await closeAny();
  s = await state();
  // esperar a que sea mi turno (los bots juegan solos)
  let guard = 0;
  while (!s.mine && guard++ < 40) {
    await wait(500);
    s = await state();
    if (s.phase === 'done') break;
  }
  if (s.phase === 'done') {
    console.log(`fin del juego en el turno ${turn}`);
    break;
  }
  if (!s.mine) {
    note(`turno ${turn}: no llega mi turno (turno de ${s.turn})`);
    break;
  }

  // 1) reparto: tocar mis territorios hasta agotar refuerzos
  // como un humano: pulsar "Repartir" y, si quedan, tocar territorios propios
  const reinforceBtn = p.locator('#hud .tray-actions button').first();
  if (await reinforceBtn.isEnabled()) {
    await reinforceBtn.click();
    await wait(500);
  }
  let clicks = 0;
  while ((await state()).pending > 0 && clicks++ < 40) {
    const own = await p.evaluate(() => {
      const a = window.__risky;
      const mine = Object.entries(a.state.territories).filter(([, t]) => t.owner === a.myId);
      mine.sort((x, z) => z[1].troops - x[1].troops);
      return mine[0]?.[0];
    });
    const ok = await tapTerritory(own);
    if (!ok) {
      note('no pude tocar un territorio propio para reforzar');
      break;
    }
  }
  const afterReinf = await state();
  if (afterReinf.pending > 0) note(`quedan ${afterReinf.pending} refuerzos y no se colocan al tocar`);
  if (afterReinf.phase === 'draft') note('tras colocar todo sigue en fase de reparto (no pasa a ataque)');

  // 2) atacar: elige el mejor par (mío con tropas vs vecino legal más débil)
  let attacks = 0;
  for (let i = 0; i < 6; i++) {
    // cerrar cualquier elección pendiente antes de empezar un ataque nuevo
    const stopPending = p.locator('#hud .choice-bar .btn', { hasText: /Parar/i }).first();
    if (await stopPending.count()) {
      await stopPending.click();
      await wait(400);
    }
    const plan = await p.evaluate(() => {
      const a = window.__risky;
      let best = null;
      for (const [id, t] of Object.entries(a.state.territories)) {
        if (t.owner !== a.myId || t.troops < 2) continue;
        for (const n of a.legalTargetsFor(id)) {
          const d = a.state.territories[n];
          const score = t.troops - d.troops * 1.6;
          if (!best || score > best.score) best = { from: id, to: n, score };
        }
      }
      return best;
    });
    if (!plan) break;
    await tapTerritory(plan.from);
    let sel = (await state()).selected;
    if (sel !== plan.from) {
      // puede haber colocado un refuerzo pendiente: un segundo toque selecciona
      await tapTerritory(plan.from);
      sel = (await state()).selected;
    }
    if (sel !== plan.from) {
      note(`tocar ${plan.from} no lo selecciona (selected=${sel})`);
      break;
    }
    // el primer toque puede haber colocado un refuerzo o cerrado algo: revalidar la selección
    const selNow = (await state()).selected;
    if (selNow !== plan.from) {
      await tapTerritory(plan.from);
      const again = (await state()).selected;
      if (again !== plan.from) {
        note(`selección perdida antes de atacar (${plan.from} != ${again})`);
        break;
      }
    }
    await tapTerritory(plan.to);
    const st2 = await state();
    if (!st2.overlays) {
      note(`tocar el enemigo ${plan.to} no abre el combate`);
      break;
    }
    // tirar dados hasta 3 veces o hasta conquistar
    // combate en el mapa: elegir "Seguir" (para que se resuelvan más rondas) y luego esperar
    for (let r = 0; r < 4; r++) {
      const seguir = p.locator('#hud .choice-bar .btn', { hasText: /Seguir/i }).first();
      const parar = p.locator('#hud .choice-bar .btn', { hasText: /Parar/i }).first();
      if (await seguir.count()) {
        await seguir.click();
        await wait(2600); // deja terminar la animación de la ronda
        if (r >= 1) {
          const parar2 = p.locator('#hud .choice-bar .btn', { hasText: /Parar/i }).first();
          if (await parar2.count()) { await parar2.click(); await wait(500); }
          break;
        }
        continue;
      }
      if (await parar.count()) {
        await parar.click();
        await wait(500);
        break;
      }
      await wait(600);
    }
    // si conquistamos, el diálogo de ocupación aparece en el acto
    const occupy = p.locator('#scene-root button, #hud button', { hasText: /Ocupar/i }).first();
    if (await occupy.count()) {
      await occupy.click();
      await wait(400);
    }
    // esperar a que la animación termine del todo: si no, el siguiente ataque se pisa
    for (let w = 0; w < 30; w++) {
      if (!(await p.evaluate(() => !!window.__risky.attacking))) break;
      await wait(200);
    }
    await closeAny();
    attacks++;
  }
  if (attacks === 0) note(`turno ${turn}: no encontré ningún ataque posible`);

  // 3) terminar turno con el botón
  const endBtn = p.locator('#hud .tray-actions button').last();
  if (!(await endBtn.isEnabled())) {
    note('el botón de terminar turno está deshabilitado en mi turno');
  } else {
    await endBtn.click();
    await wait(600);
  }

  s = await state();
  console.log(`turno ${turn}: ronda ${s.round}, ${s.owned}/42 territorios, ataques ${attacks}, fase ${s.phase}`);
  await p.screenshot({ path: `${OUT}/turn-${String(turn).padStart(2, '0')}.png` });
}

await p.screenshot({ path: `${OUT}/final.png` });
console.log(problems.length ? `\n${problems.length} PROBLEMAS:\n- ` + problems.join('\n- ') : '\nSin problemas detectados');
await b.close();
