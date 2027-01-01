import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,120)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3500);
const info = await p.evaluate(()=>{
  const bd = window.__risky.board;
  return { engine: bd.assets?.estado?.(), sprites: bd.sprites3d?.children.length ?? 0, contar: bd.sprites3dCount ?? 0 };
});
console.log(JSON.stringify(info));
console.log('errores:', errs.length ? errs : 'ninguno');
await p.screenshot({path:'/tmp/assets-world.png'});
await b.close();
