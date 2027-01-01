import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => { window.__risky.startSolo(2,'normal'); });
await p.waitForTimeout(2400);
const box = await p.locator('#map-root canvas').boundingBox();
const r = await p.evaluate(() => {
  const a = window.__risky, bd = a.board;
  a.autoReinforce();
  const id = Object.keys(a.state.territories).find(k=>a.state.territories[k].owner===a.myId && a.state.territories[k].troops>1 && a.legalTargetsFor(k).length);
  const t = bd.territories.find(x=>x.id===id);
  const c = t.cells[Math.floor(t.cells.length/2)];
  const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
  const s = bd.screenOf(c%GRID, Math.floor(c/GRID));
  const pt = { x: s.x*bd.cam.zoom+bd.cam.x, y: s.y*bd.cam.zoom+bd.cam.y };
  return { id, pt, cam: bd.cam, host: [bd.host.clientWidth, bd.host.clientHeight], regionAt: bd.regionAt(pt.x, pt.y) };
});
console.log('geometría', JSON.stringify(r));
console.log('canvas box', JSON.stringify({x:box.x,y:box.y,w:box.width,h:box.height}));
// clic y comprobar selección
await p.mouse.click(r.pt.x, r.pt.y);
await p.waitForTimeout(400);
console.log('selected', await p.evaluate(()=>window.__risky.selected), '| esperado', r.id);
await b.close();
