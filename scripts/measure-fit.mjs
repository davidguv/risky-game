import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:2 });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(1800);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'middle'}));
await p.waitForTimeout(2500);
const m = await p.evaluate(()=>{
  const a=window.__risky, bd=a.board;
  const b=bd.landBounds();
  const W=bd.host.clientWidth,H=bd.host.clientHeight;
  return { W,H, zoom:bd.cam.zoom, rotated:bd.rotated,
    bounds:{x1:b.minX,x2:b.maxX,y1:b.minY,y2:b.maxY,w:b.w,h:b.h},
    cam:{x:bd.cam.x,y:bd.cam.y}, fitInfo:bd.fitInfo ? {fitZoom:bd.fitInfo.fitZoom, availW:bd.fitInfo.availW, availH:bd.fitInfo.availH} : null };
});
console.log(JSON.stringify(m,null,1));
await b.close();
