import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => console.log('LOG', m.text().slice(0,120)));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1, 'normal'));
await p.waitForTimeout(2400);
const info = await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  const origTap = a.tapTerritory.bind(a);
  a.tapTerritory = (id) => {
    console.log('TAP', id, 'sel=', a.selected, 'myTurn=', a.myTurn, 'overlays=', document.querySelectorAll('#scene-root > *').length, 'pending=', a.state.pending);
    origTap(id);
    console.log('  → sel=', a.selected, 'attacking=', a.attacking);
  };
  let pick = null;
  for (const [id, t] of Object.entries(a.state.territories)) {
    if (t.owner !== a.myId || t.troops < 2) continue;
    const tg = a.legalTargetsFor(id);
    if (tg.length) { pick = { from: id, to: tg[0] }; break; }
  }
  return pick;
});
const pt = async (id) => p.evaluate((tid) => {
  const bd = window.__risky.board;
  const t = bd.territories.find(x => x.id === tid);
  const c = t.cells[Math.floor(t.cells.length/2)];
  const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
  return bd.worldToScreenPoint(c % GRID, Math.floor(c / GRID));
}, id);
const a1 = await pt(info.from), a2 = await pt(info.to);
console.log('puntos', JSON.stringify({a1,a2}));
await p.mouse.click(a1.x, a1.y);
await p.waitForTimeout(400);
await p.mouse.click(a2.x, a2.y);
await p.waitForTimeout(2500);
console.log('final:', JSON.stringify(await p.evaluate(()=>({ attacking: window.__risky.attacking, sel: window.__risky.selected }))));
await b.close();
