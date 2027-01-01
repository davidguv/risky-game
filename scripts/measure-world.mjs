import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:2 });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(1800);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(2200);
const m = await p.evaluate(()=>{
  const a=window.__risky, bd=a.board; const bd2=bd.landBounds();
  const W=bd.host.clientWidth,H=bd.host.clientHeight;
  // bbox real en pantalla de todas las casillas de tierra
  let x1=1e9,x2=-1e9,y1=1e9,y2=-1e9;
  for (const t of bd.territories) for (const c of t.cells) {
    const s = bd.worldToScreenPoint(c%64, Math.floor(c/64));
    x1=Math.min(x1,s.x); x2=Math.max(x2,s.x); y1=Math.min(y1,s.y); y2=Math.max(y2,s.y);
  }
  return {W,H,rotated:bd.rotated,zoom:+bd.cam.zoom.toFixed(3),
    tierra:{x1:Math.round(x1),x2:Math.round(x2),y1:Math.round(y1),y2:Math.round(y2)},
    ocupacion:{ancho:+((x2-x1)/W*100).toFixed(1), alto:+((y2-y1)/H*100).toFixed(1)}};
});
console.log(JSON.stringify(m,null,1));
await b.close();
