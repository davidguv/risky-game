import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:3 });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3500);
await p.evaluate(()=>{
  const bd = window.__risky.board;
  const id = [...bd.armyByTerritory.keys()][0];
  const i = bd.territories.findIndex(t=>t.id===id);
  const c = bd.centerOf(i);
  bd.cam.zoom = 2.6;
  bd.cam.x = 210 - c.x*bd.cam.zoom;
  bd.cam.y = 480 - c.y*bd.cam.zoom;
});
await p.waitForTimeout(700);
await p.screenshot({path:'/tmp/units-zoom.png'});
await b.close(); console.log('ok');
