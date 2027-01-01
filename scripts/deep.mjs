import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/TAP|APP/.test(t)) console.log(t.slice(0,140)); });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1, 'normal'));
await p.waitForTimeout(2400);
const info = await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  // instrumentar las DOS capas
  const origTapT = a.tapTerritory.bind(a);
  a.tapTerritory = (id) => { console.log('APP tap', id, 'sel', a.selected, 'myTurn', a.myTurn); return origTapT(id); };
  const bd = a.board;
  const origOnTap = bd.onTerritoryTap;
  bd.onTerritoryTap = (id) => { console.log('BOARD onTerritoryTap', id); return origOnTap(id); };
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
  const pt = bd.worldToScreenPoint(c % GRID, Math.floor(c / GRID));
  return { pt, enPantalla: pt.x > 0 && pt.x < 400 && pt.y > 70 && pt.y < 690, regionAt: bd.regionAt(pt.x, pt.y) };
}, id);
const A = await pt(info.from), B = await pt(info.to);
console.log('from', JSON.stringify(A), 'to', JSON.stringify(B));
await p.mouse.click(A.pt.x, A.pt.y);
await p.waitForTimeout(400);
console.log('sel tras 1:', await p.evaluate(()=>window.__risky.selected));
await p.mouse.click(B.pt.x, B.pt.y);
await p.waitForTimeout(2000);
console.log('attacking:', await p.evaluate(()=>window.__risky.attacking));
await b.close();
