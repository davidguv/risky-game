/* Reproducir el bucle: atacar con clics reales y ver si attacking se queda en true. */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('pageerror', e => console.log('ERR', e.message));
p.on('console', m => { const t = m.text(); if (/rechazada/.test(t)) console.log(t.slice(0,140)); });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1, 'normal'));
await p.waitForTimeout(2400);
// preparar: colocar refuerzos y buscar duelo
const info = await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  let pick = null;
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    const tg = a.legalTargetsFor(id);
    if (tg.length && (!pick || t.troops > pick.troops)) pick = { from: id, to: tg[0], troops: t.troops };
  }
  return pick;
});
console.log('duelo', JSON.stringify(info));
const pt = async (id) => p.evaluate((tid) => {
  const bd = window.__risky.board;
  const t = bd.territories.find(x => x.id === tid);
  const c = t.cells[Math.floor(t.cells.length/2)];
  const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
  return bd.worldToScreenPoint(c % GRID, Math.floor(c / GRID));
}, id);
const a1 = await pt(info.from), a2 = await pt(info.to);
await p.mouse.click(a1.x, a1.y); await p.waitForTimeout(350);
await p.mouse.click(a2.x, a2.y);
// vigilar 20 s
for (let i = 0; i < 20; i++) {
  await p.waitForTimeout(1000);
  const st = await p.evaluate(() => ({ attacking: window.__risky.attacking, rounds: window.__risky.state.territories, choice: !!document.querySelector('#hud .choice-bar') }));
  const t = st.rounds;
  console.log(i+1, 's attacking=', st.attacking, 'choice=', st.choice, `${info.from}:${t[info.from].troops} → ${info.to}:${t[info.to].troops} owner=${t[info.to].owner}`);
  if (!st.attacking && i > 2) break;
}
await b.close();
