import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 }, deviceScaleFactor: 2 });
await p.goto('http://127.0.0.1:8097/?fast=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(2,'normal'));
await p.waitForTimeout(2400);
await p.evaluate(() => window.__risky.autoReinforce());
await p.waitForTimeout(500);
await p.screenshot({ path: '/tmp/portrait.png' });
// comprobar que un toque cae en el territorio correcto con el mapa girado
const r = await p.evaluate(() => {
  const a = window.__risky, bd = a.board;
  const id = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId);
  const t = bd.territories.find(x => x.id === id);
  const c = t.cells[Math.floor(t.cells.length/2)];
  const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
  const pt = bd.worldToScreenPoint(c % GRID, Math.floor(c / GRID));
  return { id, pt, rotated: bd.rotated, hit: bd.regionAt(pt.x, pt.y), expect: bd.territories.findIndex(x => x.id === id) };
});
console.log(JSON.stringify(r));
await p.mouse.click(r.pt.x, r.pt.y);
await p.waitForTimeout(500);
console.log('seleccionado:', await p.evaluate(() => window.__risky.selected), '| esperado:', r.id);
await b.close();
