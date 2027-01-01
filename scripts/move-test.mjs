/* Mover tropas entre territorios propios: prueba de interfaz con clics reales. */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('pageerror', e => console.log('ERR', e.message.slice(0,100)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1, 'normal'));
await p.waitForTimeout(2400);

// preparar: repartir y pasar a fase de ataque
await p.evaluate(() => window.__risky.autoReinforce());
await p.waitForTimeout(400);

// buscar un par origen→destino AMBOS míos y adyacentes
const par = await p.evaluate(() => {
  const a = window.__risky;
  // vecinos MÍOS según el grafo de reglas, usando la propia API de la app
  a.setMode('move');
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    a.selected = id;
    const targets = a.legalTargets();
    a.selected = null;
    if (targets.length) return { from: id, to: targets[0] };
  }
  return null;
});
console.log('par', JSON.stringify(par));
await p.evaluate(() => { window.__risky.selected = null; window.__risky.setMode('move'); window.__risky.render(); });
await p.waitForTimeout(300);
ok(!!par, 'hay dos territorios míos adyacentes');

if (par) {
  // pulsar el botón "Mover" de la bandeja
  await p.locator('#hud .tray-actions button', { hasText: 'Mover' }).first().click();
  await p.waitForTimeout(400);
  const modo = await p.evaluate(() => window.__risky.mode);
  ok(modo === 'move', `el modo cambia a mover (${modo})`);

  const before = await p.evaluate((d) => ({ from: window.__risky.state.territories[d.from].troops, to: window.__risky.state.territories[d.to].troops }), par);
  // clics reales
  const pt = async (id) => p.evaluate((tid) => {
    const bd = window.__risky.board;
    const t = bd.territories.find(x => x.id === tid);
    const c = t.cells[Math.floor(t.cells.length/2)];
    const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
    return bd.worldToScreenPoint(c % GRID, Math.floor(c / GRID));
  }, id);
  const a1 = await pt(par.from), a2 = await pt(par.to);
  console.log('  coords origen', JSON.stringify(a1), 'destino', JSON.stringify(a2));
  const caja = await p.locator('#map-root canvas').boundingBox();
  console.log('  canvas', JSON.stringify(caja));
  await p.mouse.click(a1.x, a1.y); await p.waitForTimeout(350);
  const sel = await p.evaluate(() => window.__risky.selected);
  ok(sel === par.from, `selecciona el origen (${sel})`);
  await p.mouse.click(a2.x, a2.y); await p.waitForTimeout(600);
  const after = await p.evaluate((d) => ({ from: window.__risky.state.territories[d.from].troops, to: window.__risky.state.territories[d.to].troops }), par);
  console.log('antes', JSON.stringify(before), '→ después', JSON.stringify(after));
  ok(after.to > before.to, `las tropas se mueven al destino (${before.to} → ${after.to})`);
  ok(after.from < before.from, `el origen pierde tropas (${before.from} → ${after.from})`);
  ok(after.from >= 1, 'queda al menos una tropa en el origen');
}
console.log(fails ? `${fails} FALLOS` : 'MOVER OK');
await b.close();
process.exit(fails?1:0);
