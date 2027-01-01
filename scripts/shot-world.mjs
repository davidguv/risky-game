import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const [name,vp] of [['movil',{width:420,height:880}],['desk',{width:1360,height:820}]]) {
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(1800);
  await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
  await p.waitForTimeout(2400);
  if (process.env.REFIT) await p.evaluate(()=>{ window.__risky.board.refit(); });
  await p.waitForTimeout(600);
  await p.screenshot({ path:`/tmp/world-${name}.png` });
  await p.close();
}
await b.close(); console.log('ok');
