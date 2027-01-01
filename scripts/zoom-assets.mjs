import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:3 });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3500);
// acercar a un bosque para ver el detalle
await p.evaluate(()=>{
  const bd = window.__risky.board;
  // busca una casilla de bosque y centra ahí con zoom alto
  const w = bd.worldData;
  for (let i=0;i<w.tiles.length;i++){
    if (w.tiles[i].type !== 'forest') continue;
    bd.cam.zoom = 1.5;
    const s = bd.screenOf(i%64, Math.floor(i/64));
    bd.cam.x = 210 - s.x*bd.cam.zoom;
    bd.cam.y = 400 - s.y*bd.cam.zoom;
    break;
  }
});
await p.waitForTimeout(700);
await p.screenshot({path:'/tmp/assets-zoom.png'});
await b.close();
