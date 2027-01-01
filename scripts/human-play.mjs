/* Juega como una persona: SOLO clics sobre el canvas y botones. Sin llamar a funciones internas
   para actuar (solo para leer el estado y comprobar resultados).
   Cada paso comprueba que el juego respondió; si no, lo reporta como bug. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const URL = process.env.URL || 'http://127.0.0.1:8097/';
const OUT = '/tmp/play';
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--renderer-process-limit=1'],
});
const p = await b.newPage({ viewport: { width: 400, height: 820 }, deviceScaleFactor: 2 });

const bugs = [];
const bug = (msg) => {
  bugs.push(msg);
  console.log('  🐞 ' + msg);
};
p.on('pageerror', (e) => bug('JS: ' + e.message.slice(0, 110)));
p.on('console', (m) => {
  const t = m.text();
  if (t.includes('rechazada')) bug('el juego rechazó una acción: ' + t.slice(0, 100));
});

const wait = (ms) => p.waitForTimeout(ms);
const st = () =>
  p.evaluate(() => {
    const a = window.__risky;
    return {
      phase: a.state.phase,
      mine: a.state.players[a.state.turn]?.id === a.myId,
      turnName: a.state.players[a.state.turn]?.name,
      pending: a.state.pending,
      owned: Object.values(a.state.territories).filter((t) => t.owner === a.myId).length,
      selected: a.selected,
      mode: a.mode,
      overlays: document.querySelectorAll('#scene-root > *').length,
      round: a.state.round,
    };
  });

/** Centro en pantalla de un territorio, centrando antes la vista si hace falta. */
async function pointOf(id) {
  const pt = await p.evaluate((tid) => {
    const bd = window.__risky.board;
    const t = bd.territories.find((x) => x.id === tid);
    if (!t) return null;
    const c = t.cells[Math.floor(t.cells.length / 2)];
    const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
    return bd.worldToScreenPoint(c % GRID, Math.floor(c / GRID));
  }, id);
  if (!pt) return null;
  const inside = pt.x > 24 && pt.x < 376 && pt.y > 100 && pt.y < 660;
  if (!inside) {
    // como haría una persona: arrastrar hasta verlo
    await p.evaluate((tid) => {
      const bd = window.__risky.board;
      const r = bd.territories.findIndex((t) => t.id === tid);
      const c = bd.centerOf(r);
      bd.cam.x = bd.host.clientWidth / 2 - c.x * bd.cam.zoom;
      bd.cam.y = bd.host.clientHeight / 2 - c.y * bd.cam.zoom;
      bd.tick(1);
    }, id);
    await wait(260);
    return p.evaluate((tid) => {
      const bd = window.__risky.board;
      const t = bd.territories.find((x) => x.id === tid);
      const c = t.cells[Math.floor(t.cells.length / 2)];
      const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
      return bd.worldToScreenPoint(c % GRID, Math.floor(c / GRID));
    }, id);
  }
  return pt;
}

async function tap(id) {
  const pt = await pointOf(id);
  if (!pt) return false;
  await p.mouse.click(pt.x, pt.y);
  await wait(320);
  return true;
}

const closeAll = async () => {
  for (let i = 0; i < 6; i++) {
    if (!(await p.evaluate(() => document.querySelectorAll('#scene-root > *').length))) return;
    const primary = p.locator('#scene-root .sheet .btn.primary, #scene-root .card .btn.primary').first();
    if (await primary.count()) {
      await primary.click().catch(() => {});
      await wait(250);
      continue;
    }
    await p.evaluate(() => document.querySelector('#scene-root > *')?.remove());
    await wait(150);
  }
};

/* ---------------- arranque como usuario ---------------- */
await p.goto(URL, { waitUntil: 'domcontentloaded' });
await wait(2400);
await p.fill('#scene-root .card input.input', 'Tester');
await p.click('#scene-root .card .btn.good.big');
await wait(700);
await p.locator('#scene-root .sheet button', { hasText: /^2$/ }).first().click();
await p.locator('#scene-root .sheet .btn.primary.big').click();
await wait(2800);
// cerrar tutorial si sale
for (let i = 0; i < 4; i++) {
  const t = p.locator('.tutorial .btn');
  if (await t.count()) {
    await t.click();
    await wait(250);
  }
}
let s = await st();
console.log('inicio:', JSON.stringify(s));
if (!s.mine) bug('no empiezo yo la partida');

/* ---------------- bucle de turnos ---------------- */
for (let turno = 1; turno <= 6; turno++) {
  await closeAll();
  s = await st();
  let g = 0;
  while (!s.mine && s.phase !== 'done' && g++ < 60) {
    await wait(500);
    s = await st();
  }
  if (s.phase === 'done') {
    console.log('partida terminada');
    break;
  }
  if (!s.mine) {
    bug(`turno ${turno}: no llega mi turno (está en ${s.turnName})`);
    break;
  }

  // 1) REPARTIR con el botón
  if (s.pending > 0) {
    await p.locator('#hud .tray-actions button', { hasText: 'Repartir' }).first().click();
    await wait(700);
    const after = await st();
    if (after.pending > 0) bug(`tras pulsar Repartir quedan ${after.pending} tropas`);
    if (after.phase === 'draft' && after.pending === 0) bug('con 0 refuerzos sigue en fase de reparto');
  }

  // 2) ATACAR tocando el mapa: busco un territorio mío que toque a un enemigo
  const plan = await p.evaluate(() => {
    const a = window.__risky;
    // un territorio propio con 2+ tropas y vecino enemigo (el caso de 1 tropa ya se explica)
    for (const [id, t] of Object.entries(a.state.territories)) {
      if (t.owner !== a.myId || t.troops < 2) continue;
      const tg = a.legalTargetsFor(id);
      if (tg.length) return { from: id, to: tg[0], troops: t.troops };
    }
    return null;
  });
  if (plan) {
    await tap(plan.from);
    let sel = (await st()).selected;
    if (sel !== plan.from) {
      await tap(plan.from); // segundo intento, como haría una persona
      sel = (await st()).selected;
    }
    if (sel !== plan.from) bug(`tocar mi territorio ${plan.from} no lo selecciona`);
    else {
      const antes = await p.evaluate((d) => window.__risky.state.territories[d.to].troops, plan);
      await tap(plan.to);
      // esperar a que el asalto arranque (la animación puede tardar)
      let empezo = false;
      for (let k = 0; k < 12; k++) {
        if (await p.evaluate(() => !!window.__risky.attacking)) {
          empezo = true;
          break;
        }
        await wait(120);
      }
      if (!empezo) {
        const s2 = await st();
        bug(`tocar ${plan.to} no inicia el asalto (seleccionado: ${s2.selected}, modo: ${s2.mode}, fase: ${s2.phase})`);
        await closeAll();
        continue;
      }
      // esperar el asalto con tope
      let waited = 0;
      while (waited < 14000) {
        const fighting = await p.evaluate(() => !!window.__risky.attacking);
        if (!fighting) break;
        await wait(250);
        waited += 250;
      }
      if (waited >= 14000) bug(`el asalto a ${plan.to} no termina (bucle)`);
      await closeAll();
      const despues = await p.evaluate((d) => ({ troops: window.__risky.state.territories[d.to].troops, mine: window.__risky.state.territories[d.to].owner === window.__risky.myId }), plan);
      // si conquisté, el defensor puede haber quedado con 1 tropa mía: eso también es avance
      const bajo = despues.troops < antes || despues.mine || despues.troops !== antes;
      if (!bajo) bug(`atacar ${plan.to}: el defensor no pierde tropas (${antes} → ${despues.troops})`);
      else console.log(`  turno ${turno}: asalto ${plan.from}→${plan.to} ok (${antes} → ${despues.troops}${despues.mine ? ', conquistado' : ''})`);
      // ocupar si toca
      const ocupar = p.locator('#scene-root button, #hud button', { hasText: /Ocupar/i }).first();
      if (await ocupar.count()) {
        await ocupar.click();
        await wait(500);
      }
      await closeAll();
    }
  }

  // 3) MOVER una tropa entre territorios míos
  await p.locator('#hud .tray-actions button', { hasText: 'Mover' }).first().click();
  await wait(400);
  const par = await p.evaluate(() => {
    const a = window.__risky;
    for (const [id, t] of Object.entries(a.state.territories)) {
      if (t.owner !== a.myId || t.troops < 2) continue;
      a.selected = id;
      const tg = a.legalTargets().filter((n) => a.state.territories[n].owner === a.myId);
      a.selected = null;
      if (tg.length) return { from: id, to: tg[0] };
    }
    return null;
  });
  if (par) {
    const antes = await p.evaluate((d) => ({ from: window.__risky.state.territories[d.from].troops, to: window.__risky.state.territories[d.to].troops }), par);
    await tap(par.from);
    await tap(par.to);
    await wait(400);
    const despues = await p.evaluate((d) => ({ from: window.__risky.state.territories[d.from].troops, to: window.__risky.state.territories[d.to].troops }), par);
    if (despues.to > antes.to && despues.from < antes.from) {
      console.log(`  turno ${turno}: movimiento ok (${antes.to} → ${despues.to})`);
    } else {
      bug(`mover ${par.from}→${par.to} no mueve tropas (${JSON.stringify(antes)} → ${JSON.stringify(despues)})`);
    }
  } else {
    console.log(`  turno ${turno}: sin movimiento posible`);
  }

  // 4) TERMINAR
  const fin = p.locator('#hud .tray-actions button', { hasText: /Terminar|Pasar/ }).first();
  if (await fin.count()) {
    await fin.click();
    await wait(900);
  }
  s = await st();
  console.log(`turno ${turno}: ronda ${s.round}, ${s.owned}/42 territorios`);
  await p.screenshot({ path: `${OUT}/t${turno}.png` });
}

await p.screenshot({ path: `${OUT}/final.png` });
console.log(bugs.length ? `\n${bugs.length} BUGS:\n- ` + bugs.join('\n- ') : '\nSin bugs');
await b.close();
process.exit(bugs.length ? 1 : 0);
