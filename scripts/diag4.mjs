import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
for (let i=0;i<40;i++) {
  if (await p.evaluate(()=>{const a=window.__risky,s=a.state; return s.players[s.turn]?.id===a.myId;})) break;
  await p.waitForTimeout(700);
}
// ¿el botón está tapado por algo? ¿tiene listener?
const info = await p.evaluate(()=>{
  const btns = [...document.querySelectorAll('*')].filter(e=>e.textContent?.trim()==='Repartir');
  return btns.map(el=>{
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
    return {
      tag: el.tagName, clase: el.className, visible: r.width>0,
      rect: [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
      elementoEncima: top?.textContent?.trim().slice(0,20),
      esElMismo: top === el || el.contains(top),
    };
  });
});
console.log(JSON.stringify(info, null, 1));
await b.close();
