import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/TAPWHY/.test(t)) console.log(t); });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2300);
await p.evaluate(() => window.__risky.startSolo(2,'normal'));
await p.waitForTimeout(2500);
const info = await p.evaluate(() => {
  const a = window.__risky;
  const bd = a.board;
  // instrumentar para ver el camino
  const orig = a.tapTerritory.bind(a);
  a.tapTerritory = function (id) {
    console.log('TAPWHY in', id, 'phase', a.state.phase, 'pending', a.state.pending, 'myTurn', a.myTurn, 'overlays', document.querySelectorAll('#scene-root > *').length, 'lastPlaced', a.lastPlaced);
    const r = orig(id);
    console.log('TAPWHY out selected', a.selected);
    return r;
  };
  const mine = Object.keys(a.state.territories).filter(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops > 1);
  const id = mine[0];
  const t = bd.territories.find(x => x.id === id);
  const c = t.cells[Math.floor(t.cells.length/2)];
  const gx=c%64, gy=Math.floor(c/64), z=bd.cam.zoom;
  return { id, x: (gx-gy)*20*z + bd.cam.x, y: (gx+gy)*10*z + bd.cam.y, pending: a.state.pending };
});
console.log('geo', JSON.stringify(info));
await p.mouse.click(info.x, info.y);
await p.waitForTimeout(500);
await p.mouse.click(info.x, info.y);
await p.waitForTimeout(500);
console.log('final selected', await p.evaluate(() => window.__risky.selected));
await b.close();
