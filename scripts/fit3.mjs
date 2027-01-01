import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 } });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.applyMap('middle', 4242);
  await new Promise(r=>setTimeout(r,500));
  const bd = a.board;
  const b = bd.customBounds ?? bd.landBounds();
  const z = bd.cam.zoom;
  // caja proyectada real de la tierra tras aplicar cámara
  const p1 = { x: b.minX * z + bd.cam.x, y: b.minY * z + bd.cam.y };
  const p2 = { x: b.maxX * z + bd.cam.x, y: b.maxY * z + bd.cam.y };
  return {
    bounds: { minX: Math.round(b.minX), maxX: Math.round(b.maxX), w: Math.round(b.maxX-b.minX), h: Math.round(b.maxY-b.minY) },
    zoom: +z.toFixed(3), cam: { x: Math.round(bd.cam.x), y: Math.round(bd.cam.y) },
    pantalla: [bd.host.clientWidth, bd.host.clientHeight],
    enPantalla: { x1: Math.round(p1.x), x2: Math.round(p2.x), y1: Math.round(p1.y), y2: Math.round(p2.y) },
    fitInfo: bd.fitInfo ? { fitZoom: +bd.fitInfo.fitZoom.toFixed(3), availW: bd.fitInfo.availW, availH: bd.fitInfo.availH } : null,
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
