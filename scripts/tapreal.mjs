import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
const logs = [];
p.on('console', m => logs.push(m.type() + ':' + m.text().slice(0, 100)));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(2, 'normal'));
await p.waitForTimeout(2400);
const geo = await p.evaluate(() => {
  const a = window.__risky, bd = a.board;
  // instrumentar tap
  const orig = bd.tap.bind(bd);
  bd.tap = (pt) => { console.log('TAPRAW', Math.round(pt.x), Math.round(pt.y), 'regionAt', bd.regionAt(pt.x, pt.y)); orig(pt); };
  bd.onTerritoryTap = (id) => { console.log('TAPID', id); a.tapTerritory(id); console.log('SEL', a.selected); };
  const own = Object.entries(a.state.territories).filter(([, t]) => t.owner === a.myId);
  const id = own[0][0];
  const t = bd.territories.find(x => x.id === id);
  const c = t.cells[Math.floor(t.cells.length / 2)];
  const gx = c % 30, gy = Math.floor(c / 30), z = bd.cam.zoom;
  return { id, x: (gx-gy)*46*z + bd.cam.x, y: (gx+gy)*23*z + bd.cam.y, pending: a.state.pending, layerHit: document.elementFromPoint(200, 400)?.id };
});
console.log('geo', JSON.stringify(geo));
await p.mouse.click(geo.x, geo.y);
await p.waitForTimeout(700);
console.log('logs:', logs.filter(l => /TAP|SEL/.test(l)).join(' | '));
console.log('selected final:', await p.evaluate(() => window.__risky.selected));
console.log('pending final:', await p.evaluate(() => window.__risky.state.pending));
await b.close();
