import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(() => {
  const a = window.__risky, bd = a.board;
  const out = { fase: a.state.phase };
  // ¿alaska es mía y con cuántas tropas?
  out.alaska = { owner: a.state.territories['alaska'].owner === a.myId ? 'mío' : 'ajeno', troops: a.state.territories['alaska'].troops };
  // ¿dónde está en pantalla?
  const idx = bd.territories.findIndex(t => t.id === 'alaska');
  const pt = bd.worldToScreenPoint(bd.territories[idx].cx, bd.territories[idx].cy);
  out.punto = { x: Math.round(pt.x), y: Math.round(pt.y) };
  out.enPantalla = pt.x > 0 && pt.x < 400 && pt.y > 80 && pt.y < 690;
  // ¿qué región devuelve el hit-test en ese punto?
  out.regionAt = bd.regionAt(pt.x, pt.y);
  out.esperada = idx;
  // ¿la zona de alaska tiene casillas?
  out.casillas = bd.territories[idx].cells.length;
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
