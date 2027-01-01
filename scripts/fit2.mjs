import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const id of ['galaxy','middle','asturias']) {
  const p = await b.newPage({ viewport: { width: 420, height: 880 } });
  await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2000);
  const r = await p.evaluate(async (mapId) => {
    const a = window.__risky;
    a.applyMap(mapId, 4242);
    await new Promise(r=>setTimeout(r,400));
    const bd = a.board;
    // medir la caja real proyectada de los territorios
    let minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
    for (const t of bd.territories) {
      const pt = bd.worldToScreenPoint(t.cx, t.cy);
      minX=Math.min(minX,pt.x); maxX=Math.max(maxX,pt.x);
      minY=Math.min(minY,pt.y); maxY=Math.max(maxY,pt.y);
    }
    return {
      mapa: mapId,
      customBounds: !!bd.customBounds,
      zoom: +bd.cam.zoom.toFixed(3),
      pantalla: [bd.host.clientWidth, bd.host.clientHeight],
      cajaVisible: { w: Math.round(maxX-minX), h: Math.round(maxY-minY), minX: Math.round(minX), maxX: Math.round(maxX), minY: Math.round(minY), maxY: Math.round(maxY) },
      cabeEnPantalla: minX > 0 && maxX < bd.host.clientWidth && minY > 80 && maxY < bd.host.clientHeight - 110,
    };
  }, id);
  console.log(JSON.stringify(r));
  await p.close();
}
await b.close();
