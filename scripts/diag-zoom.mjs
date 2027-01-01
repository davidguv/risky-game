import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(1800);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(1000);
for (const t of [500, 1500, 3500]) {
  await p.waitForTimeout(t);
  const d = await p.evaluate(()=>{
    const bd=window.__risky.board;
    return { zoom:+(bd.cam.zoom).toFixed(3), fit:+(bd.fitInfo?.fitZoom??0).toFixed(3), didFit:bd.didFit, custom:!!bd.customBounds, thematic:!!bd.thematic };
  });
  console.log('t+'+t, JSON.stringify(d));
}
await b.close();
