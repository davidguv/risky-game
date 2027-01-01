import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/DBG/.test(t)) console.log(t.slice(0,200)); });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => {
  window.__risky.startSolo(2,'normal');
});
await p.waitForTimeout(2400);
await p.evaluate(() => { window.__risky.autoReinforce(); });
await p.waitForTimeout(400);
// replicar el cálculo del test: plan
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
console.log('DBG plan', JSON.stringify(plan));
// verificar que el toque llega al territorio correcto
const geo = await p.evaluate((plan) => {
  const a = window.__risky, bd = a.board;
  const pos = (id) => {
    const t = bd.territories.find(x=>x.id===id);
    const c = t.cells[Math.floor(t.cells.length/2)];
    const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
    const s = bd.screenOf(c%GRID, Math.floor(c/GRID));
    return { x: s.x*bd.cam.zoom+bd.cam.x, y: s.y*bd.cam.zoom+bd.cam.y };
  };
  const pf = pos(plan.from), pt = pos(plan.to);
  return { pf, pt, hitFrom: bd.regionAt(pf.x, pf.y), hitTo: bd.regionAt(pt.x, pt.y), gridLen: bd.regionOfCell.length };
}, plan);
console.log('DBG geo', JSON.stringify(geo));
await b.close();
