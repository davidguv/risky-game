import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:3 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,140)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3200);
const info = await p.evaluate(()=>{
  const bd = window.__risky.board;
  const armies = [...(bd.armyByTerritory?.values() ?? [])];
  return { total: armies.length, con3d: armies.filter(a=>a.label==='army3d').length,
           soldados: bd.assets?.tira('soldier','idle')?.columnas ?? 0 };
});
console.log(JSON.stringify(info), 'errores:', errs.length?errs:'ninguno');
// acercar a un ejército
await p.evaluate(()=>{
  const bd = window.__risky.board;
  const primera = [...bd.armyByTerritory.keys()][0];
  bd.focusTerritory(primera, 3.0);
});
await p.waitForTimeout(600);
await p.screenshot({path:'/tmp/units3d.png'});
await b.close();
