import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => { const t=m.text(); if(/DBG|rechazada/.test(t)) console.log(t.slice(0,160)); });
p.on('pageerror', e=>console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(2,'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(() => {
  const a = window.__risky;
  a.autoReinforce();
  const out = { phase: a.state.phase, pending: a.state.pending };
  const from = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops > 1 && a.legalTargetsFor(k).length);
  out.from = from; out.troops = from ? a.state.territories[from].troops : 0;
  return out;
});
console.log('antes', JSON.stringify(r));
// simular los dos toques con clicks reales
const pt = await p.evaluate((id) => {
  const bd = window.__risky.board;
  const t = bd.territories.find(x=>x.id===id);
  const c = t.cells[Math.floor(t.cells.length/2)];
  const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
  const gx=c%GRID, gy=Math.floor(c/GRID);
  const s = bd.screenOf(gx,gy);
  return { x: s.x*bd.cam.zoom+bd.cam.x, y: s.y*bd.cam.zoom+bd.cam.y };
}, r.from);
const to = await p.evaluate((d) => {
  const a = window.__risky, bd = a.board;
  const id = a.legalTargetsFor(d.from)[0];
  const t = bd.territories.find(x=>x.id===id);
  const c = t.cells[Math.floor(t.cells.length/2)];
  const GRID = Math.round(Math.sqrt(bd.regionOfCell.length));
  const s = bd.screenOf(c%GRID, Math.floor(c/GRID));
  return { id, x: s.x*bd.cam.zoom+bd.cam.x, y: s.y*bd.cam.zoom+bd.cam.y };
}, r);
console.log('objetivo', JSON.stringify(to));
await p.mouse.click(pt.x, pt.y);
await p.waitForTimeout(400);
console.log('sel tras 1er toque', await p.evaluate(()=>window.__risky.selected));
await p.mouse.click(to.x, to.y);
await p.waitForTimeout(1500);
console.log('tras 2º toque', JSON.stringify(await p.evaluate(()=>({ choice: !!document.querySelector('#hud .choice-bar'), attacking: window.__risky.attacking, phase: window.__risky.state.phase }))));
await b.close();
